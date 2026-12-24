'use strict';
// The real page in Node. Loads the scripts that public/index.html names, in its order, into one vm context with a
// small stand-in for the browser's document, and answers its requests with the real rules (the offline client).
// Not a browser: nothing is laid out, painted or styled. The tests/*.py suites look at that in a real one.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const E = require('../src/engine'), N = require('../src/narrator'), P = require('../src/progression');
const { createClient, PREFIX } = require('../src/public-preview');
const { createSeededRng } = require('../src/rules');
const PUBLIC = path.join(__dirname, '../public');
const read = file => fs.readFileSync(path.join(PUBLIC, file), 'utf8');
const clone = x => JSON.parse(JSON.stringify(x));
const later = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; };

// ---------------------------------------------------------------- the document
class Event { constructor(type, init = {}) { Object.assign(this, { bubbles: false, detail: null, ...init, type, defaultPrevented: false, stopped: false }); } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this.stopped = true; } }
class Target {
  addEventListener(type, fn, options = {}) { ((this._listeners ||= {})[type] ||= []).push({ fn, capture: options === true || Boolean(options.capture), once: Boolean(options.once) }); }
  removeEventListener(type, fn) { if (this._listeners?.[type]) this._listeners[type] = this._listeners[type].filter(l => l.fn !== fn); }
  dispatchEvent(event) {
    event.target ||= this;
    const line = []; for (let n = this; n; n = n.parentNode || (n.nodeType === 9 ? n.defaultView : null)) line.push(n);
    const run = (node, capture) => {
      event.currentTarget = node;
      for (const l of [...(node._listeners?.[event.type] || [])]) if (l.capture === capture) { if (l.once) node.removeEventListener(event.type, l.fn); l.fn.call(node, event); }
      if (!capture && node.nodeType === 1 && typeof node['on' + event.type] === 'function') node['on' + event.type](event);
    };
    for (const n of [...line].reverse()) if (!event.stopped) run(n, true);
    for (const n of event.bubbles ? line : [this]) if (!event.stopped) run(n, false);
    return !event.defaultPrevented;
  }
}
class Node extends Target {
  constructor(type, name, document) { super(); this.nodeType = type; this.nodeName = name; this.ownerDocument = document; this.childNodes = []; this.parentNode = null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get firstChild() { return this.childNodes[0] || null; }
  get nextSibling() { const all = this.parentNode?.childNodes; return all?.[all.indexOf(this) + 1] || null; }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children.at(-1) || null; }
  get nextElementSibling() { const all = this.parentNode?.children; return all?.[all.indexOf(this) + 1] || null; }
  get previousElementSibling() { const all = this.parentNode?.children; return all?.[all.indexOf(this) - 1] || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n.nodeType === 9; }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map(n => n.textContent).join(''); }
  set textContent(text) { for (const n of [...this.childNodes]) n.remove(); if (String(text)) this.append(String(text)); }
  insertBefore(node, before) { node.remove(); this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, node); node.parentNode = this; return node; }
  append(...nodes) { for (const n of nodes) this.insertBefore(n instanceof Node ? n : this.ownerDocument.createTextNode(n), null); }
  before(...nodes) { for (const n of nodes) this.parentNode.insertBefore(n, this); }
  remove() { if (!this.parentNode) return; this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1); this.parentNode = null; }
  contains(node) { for (let n = node; n; n = n.parentNode) if (n === this) return true; return false; }
  querySelectorAll(selector) { const want = compile(selector), out = [], walk = n => { for (const c of n.children) { if (want(c)) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
const kebab = k => 'data-' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
class Element extends Node {
  constructor(name, document) {
    super(1, name, document); this._attributes = new Map();
    this.dataset = new Proxy({}, { get: (_, k) => typeof k === 'string' ? this.getAttribute(kebab(k)) ?? undefined : undefined, set: (_, k, v) => (this.setAttribute(kebab(k), v), true), deleteProperty: (_, k) => (this.removeAttribute(kebab(k)), true) });
    const words = () => (this.getAttribute('class') || '').split(/\s+/).filter(Boolean), put = list => { if (list.length || this.hasAttribute('class')) this.setAttribute('class', [...new Set(list)].join(' ')); };
    this.classList = { contains: c => words().includes(c), add: (...c) => put([...words(), ...c]), remove: (...c) => put(words().filter(w => !c.includes(w))), toggle: (c, on = !words().includes(c)) => (put(on ? [...words(), c] : words().filter(w => w !== c)), on) };
    const styles = new Map(); this.style = { setProperty: (k, v) => { styles.set(k, v); this.setAttribute('style', [...styles].map(([a, b]) => `${a}: ${b}`).join('; ')); } };
  }
  get tagName() { return this.nodeName; }
  get attributes() { return [...this._attributes].map(([name, value]) => ({ name, value })); }
  getAttribute(name) { return this._attributes.has(name) ? this._attributes.get(name) : null; }
  setAttribute(name, value) { this._attributes.set(name, String(value)); }
  hasAttribute(name) { return this._attributes.has(name); }
  removeAttribute(name) { this._attributes.delete(name); }
  get id() { return this.getAttribute('id') || ''; } set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') || ''; } set className(v) { this.setAttribute('class', v); }
  get type() { return this.getAttribute('type') || { INPUT: 'text', BUTTON: 'submit', SELECT: 'select-one', TEXTAREA: 'textarea' }[this.nodeName] || ''; } set type(v) { this.setAttribute('type', v); }
  get value() {
    if (this.nodeName === 'BUTTON' || this.nodeName === 'OPTION') return this.getAttribute('value') ?? (this.nodeName === 'OPTION' ? this.textContent : '');
    if (this.nodeName === 'SELECT') return this._value ?? this.querySelector('option')?.value ?? '';
    return this._value ?? this.getAttribute('value') ?? '';
  }
  set value(v) { if (this.nodeName === 'BUTTON' || this.nodeName === 'OPTION') this.setAttribute('value', v); else this._value = String(v ?? ''); }
  get checked() { return this._checked ?? this.hasAttribute('checked'); } set checked(v) { this._checked = Boolean(v); }
  matches(selector) { return compile(selector)(this); }
  closest(selector) { const want = compile(selector); for (let n = this; n?.nodeType === 1; n = n.parentNode) if (want(n)) return n; return null; }
  get form() { return this.closest('form'); }
  set innerHTML(text) { for (const n of [...this.childNodes]) n.remove(); parse(text, this); }
  focus() { const d = this.ownerDocument; if (!this.isConnected || this.disabled || d.activeElement === this) return; d.activeElement.blur?.(); d._active = this; this.dispatchEvent(new Event('focus')); }
  blur() { if (this.ownerDocument._active !== this) return; this.ownerDocument._active = null; this.dispatchEvent(new Event('blur')); }
  click() {
    if (this.disabled || !this.dispatchEvent(new Event('click', { bubbles: true, detail: 1 }))) return;
    const field = this.nodeName === 'LABEL' ? this.querySelector('input') : this;
    if (field?.nodeName === 'INPUT' && ['radio', 'checkbox'].includes(field.type)) { field.checked = field.type === 'radio' || !field.checked; field.dispatchEvent(new Event('change', { bubbles: true })); }
    else if (this.nodeName === 'SUMMARY') this.parentNode.open = !this.parentNode.open;
    else if (this.nodeName === 'BUTTON' && this.type === 'submit') this.form?._submit(this);
  }
  requestSubmit() { this._submit(null); }
  _submit(by) { if (this.dispatchEvent(new Event('submit', { bubbles: true, submitter: by })) && this.getAttribute('method') === 'dialog') this.closest('dialog').close(by?.value); }
  showModal() { this.open = true; this.returnValue ??= ''; (this.querySelector('[autofocus]') || this.querySelector('button'))?.focus(); }
  close(value) { if (!this.open) return; this.open = false; if (value !== undefined) this.returnValue = value; setImmediate(() => this.dispatchEvent(new Event('close'))); }
  // Out of sight: hidden, or inside a fold that is closed.
  get hiddenHere() { for (let n = this; n; n = n.parentElement) if (n.hidden || (n.nodeName === 'DETAILS' && !n.open && n !== this && !n.firstElementChild.contains(this))) return true; return false; }
  getClientRects() { return this.isConnected && !this.hiddenHere ? [{}] : []; }
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; }
  scrollIntoView() {} select() {} getScreenCTM() { return null; } // nothing is laid out here
  get scrollHeight() { return 0; }
}
for (const name of ['disabled', 'hidden', 'open', 'autofocus', 'selected']) Object.defineProperty(Element.prototype, name, { get() { return this.hasAttribute(name); }, set(v) { if (v) this.setAttribute(name, ''); else this.removeAttribute(name); } });

// Selectors as the page uses them: tag, #id, .class, [attribute], :not(), :enabled, :disabled, "a b", "a > b", "a, b".
const compiled = new Map();
function compile(selector) {
  if (compiled.has(selector)) return compiled.get(selector);
  const one = text => {
    const tests = [];
    text.replace(/:not\(([^)]*)\)|\[([\w-]+)(?:=(?:"([^"]*)"|([^\]]*)))?\]|([#.:]?)([\w-]+|\*)/g, (_, not, attr, quoted, bare, mark, word) => {
      if (not) { const inner = one(not); tests.push(n => !inner(n)); }
      else if (attr) { const value = quoted ?? bare; tests.push(n => value === undefined ? n.hasAttribute(attr) : n.getAttribute(attr) === value); }
      else if (mark === '#') tests.push(n => n.id === word);
      else if (mark === '.') tests.push(n => n.classList.contains(word));
      else if (mark === ':') { if (!['enabled', 'disabled'].includes(word)) throw new Error('helpers-page.js does not know :' + word); tests.push(n => n.disabled === (word === 'disabled')); }
      else if (word !== '*') tests.push(n => n.nodeName.toLowerCase() === word.toLowerCase());
    });
    return n => tests.every(t => t(n));
  };
  const paths = (selector.match(/(?:"[^"]*"|\([^)]*\)|[^,"(])+/g) || []).map(p => p.trim().match(/>|(?:"[^"]*"|\([^)]*\)|[^\s">(])+/g));
  const chain = parts => { const test = one(parts.at(-1)), direct = parts.at(-2) === '>', rest = parts.slice(0, direct ? -2 : -1), up = rest.length ? chain(rest) : null;
    return n => { if (!test(n)) return false; if (!up) return true; for (let p = n.parentElement; p; p = p.parentElement) { if (up(p)) return true; if (direct) return false; } return false; }; };
  const all = paths.map(chain), out = n => all.some(t => t(n));
  compiled.set(selector, out); return out;
}
// Enough of HTML and SVG for index.html and the pictures.
const VOID = new Set(['meta', 'link', 'input', 'br', 'hr', 'img']);
function parse(text, into) {
  let at = into; const svg = () => Boolean(at.closest?.('svg'));
  for (const [, comment, close, name, attributes, self, words] of text.matchAll(/(<!--[\s\S]*?-->|<![^>]*>)|<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g)) {
    if (comment) continue;
    if (words !== undefined) { if (words.trim()) at.append(words); continue; }
    if (close) { at = at.parentNode; continue; }
    const node = new Element(svg() || name === 'svg' ? name : name.toUpperCase(), into.ownerDocument || into);
    for (const [, k, v = ''] of attributes.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) node.setAttribute(k, v);
    at.append(node); if (!self && !VOID.has(name)) at = node;
  }
}
const markup = read('index.html');
const SCRIPTS = [...markup.matchAll(/<script src="\/([\w.-]+)"><\/script>/g)].map(m => m[1]);

function storage(blocked = false) {
  const kept = new Map(), refuse = () => { if (blocked) throw new Error('Storage is blocked'); };
  return { kept, get length() { return kept.size; }, key: i => [...kept.keys()][i] ?? null, getItem(k) { refuse(); return kept.get(k) ?? null; }, setItem(k, v) { refuse(); kept.set(k, String(v)); }, removeItem(k) { refuse(); kept.delete(k); } };
}
let offlineScript = null;
// The one script of the single-file edition, as scripts/build-public.js writes it.
function buildOffline() {
  if (offlineScript) return offlineScript;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'briarwatch-page-'));
  try { const { html } = require('../scripts/build-public').buildPublic(out); offlineScript = new vm.Script(/<script>([\s\S]*)<\/script><\/body>/.exec(html)[1].replace(/<\\\/script/g, '</script'), { filename: 'briarwatch-playtest.html' }); }
  finally { fs.rmSync(out, { recursive: true, force: true }); }
  return offlineScript;
}
const compiledScripts = new Map();
const script = name => { if (!compiledScripts.has(name)) compiledScripts.set(name, new vm.Script(read(name), { filename: path.join(PUBLIC, name) })); return compiledScripts.get(name); };

/* Opens the page and waits until it stands on the title. Options:
 *   game      a state to open straight away, as the server would hand it over
 *   saves     { slot: state } that the server already holds
 *   routes    { '/api/ai/settings': (body, method) => payload } answered instead of by the rules; `status` in it sets the HTTP status
 *   phone     a narrow screen        offline  the built single-file edition        blocked  the browser keeps nothing
 *   kept      what the browser's storage holds at the start        seed  for the dice */
async function openPage({ game = null, saves = {}, routes = {}, phone = false, offline = false, blocked = false, kept = {}, seed = 7 } = {}) {
  const disk = storage(), local = storage(blocked), rng = createSeededRng(seed), client = createClient(disk, {}, rng);
  for (const [k, v] of Object.entries(kept)) local.kept.set(k, v);
  for (const [slot, state] of Object.entries(saves)) disk.setItem(`${PREFIX}save:${slot}`, state === 'broken' ? '{' : JSON.stringify({ savedAt: '2026-12-01T10:00:00.000Z', state }));
  const document = new Node(9, '#document', null), sent = [], held = [], failing = [], problems = [];
  Object.assign(document, { ownerDocument: document, createElement: n => new Element(n.toUpperCase(), document), createElementNS: (_, n) => new Element(n, document), createTextNode: t => Object.assign(new Node(3, '#text', document), { nodeValue: String(t) }), getElementById: id => document.querySelector('#' + id) });
  parse(/<html[\s\S]*<\/html>/.exec(markup.replace(/<script[\s\S]*?<\/script>/g, ''))[0], document);
  document.documentElement = document.firstElementChild; document.body = document.documentElement.lastElementChild;
  Object.defineProperty(document, 'activeElement', { get: () => document._active?.isConnected ? document._active : document.body });
  const window = new Target(), scrolls = [];
  const ctx = vm.createContext({ document, Node, Element, Event, CustomEvent: Event, URL, Blob, performance, crypto: globalThis.crypto, console: { ...console, warn() {}, error: (...x) => problems.push(x.join(' ')) },
    localStorage: local, navigator: { userAgent: 'node' }, location: { hostname: 'localhost', reload() { sent.push({ path: 'reload' }); } }, CSS: { escape: s => s }, innerWidth: phone ? 390 : 1440, innerHeight: phone ? 844 : 900, scrollY: 0,
    scrollTo: (x, y) => { ctx.scrollY = typeof x === 'object' ? x.top : y; scrolls.push(ctx.scrollY); }, scrollBy() {}, getComputedStyle: () => ({ paddingTop: '0' }),
    matchMedia: q => ({ matches: /reduced-motion/.test(q) || (phone && /max-width/.test(q) && !/max-height/.test(q)), addEventListener() {} }), requestAnimationFrame: fn => setImmediate(() => fn(performance.now())),
    setTimeout: later, clearTimeout, setInterval: (fn, ms) => { const t = setInterval(fn, ms); t.unref?.(); return t; }, clearInterval,
    addEventListener: (...x) => window.addEventListener(...x), removeEventListener: (...x) => window.removeEventListener(...x),
    async fetch(route, options = {}) {
      const at = new URL(route, 'http://page.invalid').pathname, body = options.body ? JSON.parse(options.body) : null, method = options.method || 'GET';
      sent.push({ path: at, route, method, body });
      const wait = held.find(x => x.path === at); if (wait) await wait.gate;
      const bad = failing.find(x => x.path === at); if (bad) { if (!bad.status) throw new (vm.runInContext('TypeError', ctx))('Failed to fetch'); return { ok: false, status: bad.status, json: async () => ({ error: bad.error }) }; }
      // A refused move is a 422 with the unchanged game in it, as from server.js.
      if (routes[at]) { const payload = clone(await routes[at](body, method)), status = payload.status >= 100 ? payload.status : payload.result?.ok === false ? 422 : 200; return { ok: status < 300, status, json: async () => payload }; }
      return client.request(route, options);
    } });
  document.defaultView = window;
  vm.runInContext('var window = globalThis;', ctx);
  if (offline) buildOffline().runInContext(ctx); else for (const name of SCRIPTS) script(name).runInContext(ctx);

  const run = code => vm.runInContext(code, ctx);
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
  // Hidden parts are left out, and a new line reads as a space.
  const LINE = /^(P|LI|H\d|DIV|SECTION|ARTICLE|HEADER|UL|OL|BUTTON|DT|DD|DL|LABEL|SUMMARY|SMALL|STRONG|OPTION|LEGEND)$/;
  const seen = n => { if (n.nodeType === 3) return n.nodeValue; if (n.hidden) return ''; const inner = (n.nodeName === 'DETAILS' && !n.open ? [n.firstElementChild] : n.childNodes).map(seen).join(''); return LINE.test(n.nodeName) ? ` ${inner} ` : inner; };
  const text = where => { const n = typeof where === 'string' ? document.querySelector(where) : where || document.body; return n ? seen(n).replace(/\s+/g, ' ').trim() : ''; };
  const say = n => (n.getAttribute('aria-label') || text(n));
  const dialog = () => document.querySelectorAll('dialog[open]').at(-1) || null;
  const page = {
    document, sent, scrolls, disk, local, client, problems, run, settle, text, dialog,
    get game() { return ctx.Game; }, get state() { return ctx.Game.state; }, get view() { return ctx.Game.view; },
    $: s => document.querySelector(s), $$: s => document.querySelectorAll(s),
    // What was asked of the rules, in order.
    actions: () => sent.filter(x => x.path === '/api/action').map(x => x.body.action),
    // The buttons a player can see, by the name a screen reader gives them. An open dialog covers the page.
    buttons: (within = null) => (within ? (typeof within === 'string' ? document.querySelector(within) : within) : dialog() || document.body)?.querySelectorAll('button').filter(b => !b.hiddenHere) || [],
    names: within => page.buttons(within).map(say),
    find(name, within) { const all = page.buttons(within), ok = b => typeof name === 'string' ? [say(b), text(b)].includes(name) : name.test(say(b)); return all.find(b => ok(b) && !b.disabled) || all.find(ok) || null; },
    async press(what, within) {
      const node = typeof what === 'string' || what instanceof RegExp || Object.prototype.toString.call(what) === '[object RegExp]' ? page.find(what, within) : what;
      if (!node) throw new Error(`No button ${what}. There are: ${page.names(within).join(' | ')}`);
      if (node.hiddenHere) throw new Error(`${what} is out of sight, so nobody can press it.`);
      node.focus(); node.click(); await settle(); return node;
    },
    async type(where, words) { const node = typeof where === 'string' ? document.querySelector(where) : where; node.focus(); node.value = words; node.dispatchEvent(new Event('input', { bubbles: true })); await settle(); return node; },
    async key(key, more = {}, target = document.activeElement) { const event = new Event('keydown', { bubbles: true, key, ...more }); target.dispatchEvent(event); await settle(); return event; },
    tab: id => page.press(document.getElementById('nav-' + id)),
    // Escape closes a dialog without an answer.
    async escape() { dialog().close(); await settle(); },
    hold(at) { let open; const entry = { path: at, gate: new Promise(r => { open = r; }) }; held.push(entry); return async () => { held.splice(held.indexOf(entry), 1); open(); await settle(); }; },
    fail(at, status = 0, error = '') { const entry = { path: at, status, error }; failing.push(entry); return () => failing.splice(failing.indexOf(entry), 1); },
    async open(state, more = {}) { ctx.__open = clone(payload(state, more)); const ok = run('window.Game.session.replace(async () => window.__open)'); await settle(); return ok; }
  };
  await settle();
  if (game) { await page.open(game); sent.length = 0; }
  return page;
}
// What the server sends when a game is opened (server.js, src/public-preview.js).
function payload(state, more = {}) {
  const now = E.normalizeIncomingState(clone(state)), view = E.buildView(now);
  return { state: now, view, narration: N.savedNarration(now, view), events: [], result: null, ...more };
}
// A hero in town after the first book, with something on the story page. `done`: chapters finished before now.
function inTown({ name = 'Rowan', classId = 'fighter', level = 5, gold = 400, town = 'briarwatch', done = ['bell'], flags = {}, reading = 'The square is quiet.' } = {}) {
  const s = E.createNewGame({ name, classId });
  if (level > 1) E.awardXp(s, P.XP_NEXT[level - 1], [], 'test fixture');
  for (const id of done) s.world.completed[id] = { day: 1, quality: 'force', method: 'force', xp: 0, gold: 0 };
  Object.assign(s.story.flags, flags); s.player.gold = gold; s.world.unlockedTowns = [...new Set(['briarwatch', 'ashford', 'highpass', town])]; s.world.townId = town; s.story.nodeId = 'town-' + town; s.lastNarration = reading;
  return E.normalizeIncomingState(s);
}
module.exports = { openPage, payload, inTown, SCRIPTS, clone };
