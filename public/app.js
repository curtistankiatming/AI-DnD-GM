"use strict";
/* The heart of the interface: what game is open, sending a move to the rules, and drawing the frame around
 * the screens (poster, tabs, dialogs, messages). Every rule lives in the engine; a screen only shows `view`
 * and sends actions. Each screen is its own file and registers itself with Game.screen(). */

const { h, s: svgNode, patch } = window.BriarwatchDom;
const byId = (id) => document.getElementById(id);

let catalog = null;
let narratorInfo = null;
let state = null;
let view = null;
let busy = false;
let busyMode = ""; // "model" while the game master may be writing

// ---------------------------------------------------------------- small helpers
const signed = (value) => (Number(value || 0) >= 0 ? `+${Number(value || 0)}` : `−${Math.abs(Number(value))}`);
const titleCase = (value) => String(value || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const number = (n) => Number(n || 0).toLocaleString("en-US");
const firstName = (name) => String(name || "").replace(/^(Sister|Brother|Mother|Captain) /, "").split(" ")[0];
const icon = (name) => window.BriarwatchIcons.svg(name);
const srOnly = (text) => h("span.sr-only", text);

// Preferences and the browser copy of a hosted guest's game. Storage can be blocked: the game still runs.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* nothing was kept */ } }
};

function button(label, onclick, props = {}) {
  const { cls = "", ...rest } = props;
  return h("button.btn", { onclick, ...rest, class: cls }, label);
}

// A small arc that fills with a number out of a hundred: health around a face, or the odds of a choice.
function ring(share, { size = 44, width = 4, tone = "" } = {}) {
  const r = (size - width) / 2, c = 2 * Math.PI * r, part = Math.max(0, Math.min(1, share));
  const arc = svgNode("circle", { class: "ring-fill", cx: size / 2, cy: size / 2, r, fill: "none", "stroke-width": width, "stroke-dasharray": `${(c * part).toFixed(1)} ${c.toFixed(1)}`, transform: `rotate(-90 ${size / 2} ${size / 2})` });
  const track = svgNode("circle", { class: "ring-track", cx: size / 2, cy: size / 2, r, fill: "none", "stroke-width": width });
  return svgNode("svg", { class: `ring${tone ? " is-" + tone : ""}`, viewBox: `0 0 ${size} ${size}`, "aria-hidden": "true", focusable: "false" }, track, arc);
}
const healthTone = (a) => (a.hp <= 0 ? "down" : a.hp / Math.max(1, a.maxHp) <= 0.3 ? "low" : a.hp / Math.max(1, a.maxHp) <= 0.6 ? "hurt" : "ok");
const share = (a) => Math.max(0, Math.min(1, Number(a.hp || 0) / Math.max(1, Number(a.maxHp || 1))));
// Someone's face: their icon inside a ring of health.
function medallion(actor, { foe = false, size = 56 } = {}) {
  return h("span.medallion", { data: { health: healthTone(actor), foe: foe || undefined } }, ring(share(actor), { size, width: 4, tone: healthTone(actor) }), icon(foe ? window.BriarwatchIcons.foe(actor) : window.BriarwatchIcons.person(actor)));
}
const heroCard = () => ({ ...view.player, hero: true });
const partyMembers = () => (view ? [heroCard(), ...(view.party || [])] : []);

// ---------------------------------------------------------------- talking to the server
async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = { error: `Unexpected ${response.status} response.` };
  }
  if (!response.ok && response.status !== 422) throw new Error(payload.error || `Request failed (${response.status}).`);
  return { response, payload };
}

// ---------------------------------------------------------------- messages
// Read aloud by a screen reader. An open sheet silences the page behind it, so it carries a line of its own.
function announce(text) { const node = [...document.querySelectorAll("dialog[open] .sheet-status")].pop() || byId("workspaceAnnouncement"); node.textContent = ""; window.setTimeout(() => { node.textContent = text; }, 30); }

function toast(message, tone = "neutral") {
  const region = byId("toastRegion");
  while (region.children.length >= 2) region.firstElementChild.remove(); // never a wall of messages on a phone
  const item = h("div.toast", { data: { tone } }, message);
  region.append(item);
  if (document.querySelector("dialog[open]") && region.showPopover) { region.popover = "manual"; if (region.matches(":popover-open")) region.hidePopover(); region.showPopover(); } // above the sheet
  announce(message);
  window.setTimeout(() => item.classList.add("is-leaving"), 4200);
  window.setTimeout(() => item.remove(), 4600);
}

// The answer to a press appears beside what was pressed. A row that can hold it carries data-row.
let pressed = null; // { node, key, row }
let receipt = null; // { text, tone, row, asked, shown }
document.addEventListener("click", (event) => {
  const node = event.target.closest?.("button, summary, select");
  if (node) pressed = { node, key: node.dataset.key || node.id || "", row: node.closest("[data-row]")?.dataset.row || "" };
}, true);
document.addEventListener("change", (event) => { if (event.target.matches?.("select, input")) pressed = { node: event.target, key: event.target.dataset.key || event.target.id || "", row: event.target.closest("[data-row]")?.dataset.row || "" }; }, true);

function setReceipt(text, tone = "good") {
  const asked = pressed?.asked || ""; // what somebody said is left as they said it
  receipt = text ? { text: asked ? text : window.BriarwatchPassage.words(text), tone, row: pressed?.row || "", asked } : null;
}
// A typed question has no button: its answer belongs in the row it was typed in, under the question.
function answerAt(row, asked) { pressed = { node: null, key: "", row, asked }; }
function placeReceipt() {
  for (const old of document.querySelectorAll(".receipt")) old.remove();
  if (!receipt) return;
  const open = document.querySelector("dialog[open]"), scope = open || byId("workspace-" + current);
  const row = receipt.row && [...scope.querySelectorAll("[data-row]")].find((n) => n.dataset.row === receipt.row && n.getClientRects().length);
  const { text, tone } = receipt;
  if (row) {
    const words = window.BriarwatchPassage.plain(text);
    row.append(receipt.asked && tone === "good"
      ? h("div.receipt.is-answer", { data: { tone } }, h("strong", receipt.asked), String(text).split(/\n+/).filter(Boolean).map((p) => h("p", p)))
      : h("p.receipt", { data: { tone } }, icon(tone === "good" ? "check-mark" : "info"), h("span", words + (/[.!?…]["”’]?$/.test(words) ? "" : "."))));
    if (!receipt.shown) announce(text);
    receipt.shown = true;
  } else { const late = receipt.shown; receipt = null; if (!late) toast(text, tone); } // its row has gone since: it was read there
}

// ---------------------------------------------------------------- dialogs
// Native dialogs give the keyboard behaviour; Escape always means the safe answer.
function askSessionDecision({ title, message, choices, primary }) {
  const asked = pressed; // the answer still belongs beside what was pressed before the question
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const lit = primary || choices.find(([value]) => value !== "cancel")?.[0];
    const dialog = h("dialog.sheet.sheet-ask#sessionDecision", { aria: { labelledby: "sessionDecisionTitle", describedby: "sessionDecisionMessage" } },
      h("form.sheet-inner", { method: "dialog" },
        h("h2#sessionDecisionTitle", title),
        h("div#sessionDecisionMessage.sheet-text", String(message || "").split(/\n+/).map((p) => h("p", p))),
        h("div.sheet-actions", choices.map(([value, label]) => {
          const b = h("button.btn", { value, class: value === lit ? "is-lit" : "" }, label); b.type = "submit"; if (value === "cancel") b.autofocus = true; return b;
        }))));
    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      const result = dialog.returnValue || "cancel"; dialog.remove(); pressed = asked;
      if (previous?.isConnected) previous.focus();
      resolve(result);
    }, { once: true });
    if (typeof dialog.showModal !== "function") { dialog.remove(); toast("This browser cannot show the safety question. Nothing was changed.", "warn"); resolve("cancel"); }
    else dialog.showModal();
  });
}

// A sheet: details about one thing, drawn again after every move while it is open. body() returns its contents,
// or null when the thing is gone, which closes it.
const sheets = [];
function openSheet({ id, title, body, cls = "", onclose }) {
  const previous = document.activeElement;
  const heading = h("h2", { tabindex: "-1" }), inner = h("div.sheet-body");
  const dialog = h("dialog.sheet", { class: cls, id, aria: { labelledby: `${id}Title` } },
    h("div.sheet-inner", h("header.sheet-head", heading, h("button.btn.btn-quiet.sheet-close", { onclick: () => dialog.close(), aria: { label: "Close" } }, "Close")), inner, h("p.sr-only.sheet-status", { role: "status" })));
  heading.id = `${id}Title`;
  const sheet = {
    dialog,
    close: () => dialog.close(),
    draw() { const content = body(sheet); if (!content) { dialog.close(); return; } heading.textContent = typeof title === "function" ? title() : title; patch(inner, content); }
  };
  document.body.append(dialog); sheets.push(sheet); sheet.draw();
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { sheets.splice(sheets.indexOf(sheet), 1); dialog.remove(); onclose?.(); if (previous?.isConnected) previous.focus({ preventScroll: true }); }, { once: true });
  dialog.showModal(); heading.focus({ preventScroll: true });
  return sheet;
}

// ---------------------------------------------------------------- the frame
const TABS = [["adventure", "Story", "open-book"], ["party", "Party", "three-friends"], ["journal", "Journal", "quill-ink"], ["prepare", "Town", "village"], ["settings", "Settings", "settings-knobs"]];
const screens = {}; // id -> { draw(root), enter?() }
let current = "adventure";
let unread = false;
const places = {}; // how far each tab was scrolled
const phone = window.matchMedia("(max-width: 899px)");
const still = window.matchMedia("(prefers-reduced-motion: reduce)");

// Level-up choices waiting to be made.
function waitingChoices() {
  const p = view?.progression;
  return p ? (p.pending?.length || 0) + (p.specializationOptions?.length ? 1 : 0) + (p.renown?.pending || 0) : 0;
}

// The picture of the place, and the whole screen's colours with it.
function art(root, format, place = window.BriarwatchPlaces.place(view)) {
  const key = JSON.stringify([place.scene, place.options || {}, format]);
  if (root.dataset.art === key) return false;
  const old = root.firstElementChild, holder = document.createElement("div"); holder.className = "art-frame";
  holder.innerHTML = window.BriarwatchArt.svg(place.scene, format, place.options || {});
  root.dataset.art = key; root.append(holder);
  if (old && !still.matches) { holder.classList.add("is-arriving"); window.setTimeout(() => old.remove(), 700); } else old?.remove();
  return true;
}
function paintPlace(place) {
  const ink = window.BriarwatchArt.INKS[place.options?.storm ? "storm" : place.scene] || window.BriarwatchArt.INKS.briarwatch;
  for (const [name, value] of Object.entries(window.BriarwatchTheme.properties(ink))) document.documentElement.style.setProperty(name, value);
}
function drawPoster() {
  const place = window.BriarwatchPlaces.place(view);
  paintPlace(place);
  art(byId("posterArt"), phone.matches ? "band" : "tall", place);
  const scene = view.scene, members = partyMembers();
  patch(byId("posterText"),
    h("p#sceneLocation.poster-where", scene.location),
    h("h1#sceneTitle.poster-title", scene.title),
    scene.objective ? h("p#sceneObjective.poster-goal", icon("pennant"), h("span", srOnly("Goal: "), scene.objective)) : null,
    h("button#partySnapshot.faces", { onclick: () => go("party"), aria: { label: `${window.BriarwatchView.partySummary(view)}. Open the party page.` } },
      members.map((a) => h("span.face", { key: "face-" + a.id, data: { health: healthTone(a) } }, medallion(a), h("strong", a.hero ? a.name : firstName(a.name)), h("small", a.hp <= 0 ? "Down" : `${a.hp}/${a.maxHp}`)))));
}
// On a phone the poster scrolls away with the page, so a running head keeps the place and everyone's health in sight.
const runningHead = byId("runningHead");
runningHead.addEventListener("click", () => go("party"));
function drawRunningHead() {
  const show = phone.matches && view && !view.combat?.active && ["adventure", "prepare"].includes(current) && byId("poster").getBoundingClientRect().bottom < 40;
  runningHead.hidden = !show; if (!show) return;
  runningHead.setAttribute("aria-label", `${view.scene.title}. ${window.BriarwatchView.partySummary(view)}. Open the party page.`);
  patch(runningHead, h("b", view.scene.title), partyMembers().map((a) => medallion(a)));
}
window.addEventListener("scroll", () => requestAnimationFrame(drawRunningHead), { passive: true });

function drawTabs() {
  const waiting = waitingChoices();
  patch(byId("workspaceNav"), TABS.map(([id, label, picture]) => {
    const on = id === current, note = id === "party" && waiting ? waiting : 0, dot = id === "adventure" && unread && !on;
    return h(`button.tab#nav-${id}`, { role: "tab", tabindex: on ? "0" : "-1", data: { section: id, waiting: note || undefined }, aria: { selected: on, controls: `workspace-${id}` }, onclick: () => go(id) },
      icon(picture), h("span", label),
      note ? h("span.tab-note", srOnly(`, ${plural(note, "choice")} waiting: `), String(note)) : null, dot ? h("span.tab-dot", srOnly(", something new")) : null);
  }));
  const kept = sessionUI.status(), auto = autosaves();
  patch(byId("topbarActions"),
    h("span.purse", { title: "Your gold" }, icon("two-coins"), srOnly("Gold: "), number(view.player.gold)),
    h("button.btn.btn-quiet#saveQuickBtn", { onclick: () => sessionUI.quickSave(), title: `Keep a named save as “${saveSlot || "a new name"}”` },
      icon("ribbon"), h("span#saveStatus", { data: { dirty: kept.dirty } }, !kept.dirty ? "Saved" : auto ? "Autosaved" : "Not saved")));
}
byId("workspaceNav").addEventListener("keydown", (event) => {
  const tabs = [...byId("workspaceNav").children], at = tabs.indexOf(document.activeElement), next = window.BriarwatchView.nextIndex(event.key, at, tabs.length);
  if (at < 0 || next === null) return;
  event.preventDefault(); go(tabs[next].dataset.section); byId("workspaceNav").children[next].focus();
});

function render() {
  if (!state || !view) return;
  byId("gameLayout").hidden = false;
  document.body.classList.toggle("in-combat", Boolean(view.combat?.active));
  document.body.dataset.screen = current;
  drawPoster(); drawTabs();
  screens[current]?.draw(byId("workspace-" + current));
  for (const sheet of [...sheets]) sheet.draw();
  placeReceipt(); drawRunningHead();
  document.dispatchEvent(new CustomEvent("briarwatch:drawn"));
}

function go(id, options = {}) {
  const next = window.BriarwatchView.section(id), changed = next !== current;
  if (changed) { places[current] = window.scrollY; receipt = null; }
  current = next;
  if (next === "adventure") unread = false;
  for (const [tab] of TABS) byId("workspace-" + tab).hidden = tab !== next;
  if (changed || options.part) screens[next]?.enter?.(options.part);
  render();
  if (changed) window.scrollTo(0, options.top ? 0 : places[next] || 0);
}

function setBusy(next, mode = "") {
  busy = Boolean(next); busyMode = busy ? mode || busyMode : "";
  document.body.classList.toggle("is-busy", busy);
  document.body.classList.toggle("is-writing", busy && busyMode === "model");
  byId("screens").setAttribute("aria-busy", String(busy));
  document.dispatchEvent(new CustomEvent("briarwatch:busy", { detail: { busy, mode: busyMode } }));
}

// ---------------------------------------------------------------- the story so far, page by page
// Every page read in this game stays readable. Pages are presentation only and are never part of a save.
const PAGES = "briarwatch-pages";
let pages = [];
const gameKey = () => [state?.createdAt, state?.campaignId, state?.player?.name, state?.publicTest?.mode || "campaign"].join("|");
function keepPages() { store.set(PAGES, JSON.stringify({ game: gameKey(), pages: pages.slice(-40) })); }
function openPages() {
  try { const kept = JSON.parse(store.get(PAGES) || "null"); pages = kept?.game === gameKey() && Array.isArray(kept.pages) ? kept.pages : []; } catch { pages = []; }
}
const page = () => pages[pages.length - 1] || null;
// What the hero owns and can do, before and after a move: the page counts what was won from the difference.
const standing = () => ({ scene: view.scene?.id, fight: Boolean(view.combat?.active), level: view.player?.level, gold: view.player?.gold || 0, xp: view.player?.xp || 0, skills: skillNames() });
const skillNames = () => { const p = view.progression || {}; return [...(p.techniques || []), ...(p.job?.skills || []).filter((x) => x.learnt)].map((x) => x.name); };
// Who left a fight badly hurt, in words.
const badlyHurt = () => partyMembers().filter((a) => a.hp / Math.max(1, a.maxHp) < .5).map((a) => `${a.hero ? "You" : firstName(a.name)} ${a.hp} of ${a.maxHp}`);
function addPage(payload, { did = "", mode = "", was = null } = {}) {
  const n = payload.narration || {}, before = page(), scene = view.scene, fight = (was?.fight && !view.combat && payload.result?.fight) || null;
  const gained = fight ? { xp: view.player.xp - was.xp, gold: view.player.gold - was.gold, hurt: badlyHurt(), ...(view.world?.town ? { place: view.world.town.name } : { place: scene.title, at: "at" }) } : {};
  const made = window.BriarwatchPassage.compose({ text: n.text, events: (payload.events || []).filter((e) => e.type !== "level"), lastOutcome: scene.lastOutcome, heading: `${scene.act}: ${scene.title}`, foes, fight, gained });
  if (fight) did = ""; // the strip says what was fought; the last blow is not the news
  if (was && view.player.level > was.level) made.level = { to: view.player.level, skills: skillNames().filter((x) => !was.skills.includes(x)) };
  const next = { ...made, id: `${state.turnCount || 0}-${Date.now().toString(36)}`, did, mode, source: n.source || "", text: n.text || "", scene: scene.id, title: scene.title, location: scene.location, turn: state.turnCount || 0 };
  // Opening the same page again after a reload is not a new page.
  if (before && !did && before.text === next.text && before.scene === next.scene) return before;
  pages.push(next); if (pages.length > 40) pages = pages.slice(-40);
  keepPages(); return next;
}
let foes = []; // names of the enemies in the latest fight, so their hits read as bad news

// ---------------------------------------------------------------- playing a move
const roomy = (payload) => payload.narration?.receipt === true;
function ingestPayload(payload, { played = true, action = null, did = "", mode = "", quiet = false } = {}) {
  const was = view ? standing() : null;
  if (payload.state) state = payload.state;
  if (payload.view) view = payload.view;
  if (view?.combat?.active) foes = view.combat.actors.filter((a) => a.team === "enemy").map((a) => a.name);
  document.dispatchEvent(new CustomEvent("briarwatch:payload", { detail: payload }));
  if (payload.result?.ok === false) {
    // A refused move changes nothing, so the page being read stays the saved one too.
    if (state && page()) state.lastNarration = page().text;
    setReceipt(payload.result.error || "That was not possible just now.", "warn");
    render(); sessionUI.changed(); return false;
  }
  keepInBrowser();
  if (played && payload.state && !browserKeeps) sessionUI.played("autosave");
  const fight = Boolean(view.combat?.active), moved = was && was.scene !== view.scene.id, started = fight && !was?.fight, ended = was?.fight && !fight;
  const combatTurn = action?.type === "combat" && fight && !started;
  if (played && payload.result?.kind === "clarification" && payload.narration?.source === "deterministic" && page()) {
    // The game only asks whether it understood: the question stands on the page being read, and is not a page itself.
    state.lastNarration = page().text; setReceipt(""); render();
    const asks = byId("chatPending"); asks?.scrollIntoView({ block: "center" }); asks?.focus({ preventScroll: true });
  } else if (roomy(payload) && !started && !ended) { setReceipt(payload.narration.text, "good"); render(); }
  else if (payload.narration) {
    setReceipt("");
    addPage(payload, { did, mode, was: played ? was : null });
    if (!played) { render(); }
    else if (combatTurn || quiet) render();
    else { const from = current; if (current !== "adventure") go("adventure", { top: true }); else render(); screens.adventure?.land?.({ moved: moved || from !== "adventure", started, ended }); }
  } else render();
  if (played && was && view.player.level > was.level) document.dispatchEvent(new CustomEvent("briarwatch:level", { detail: { level: view.player.level } }));
  sessionUI.changed();
  return true;
}

// Sends one move. did: the player's words for it, shown at the top of the page that answers it.
async function act(action, { did = "", quiet = false } = {}) {
  if (!state || busy) return null;
  setBusy(true, ["story-choice", "combat", "confirm-intent"].includes(action.type) ? "model" : "rules");
  try {
    const { payload } = await api("/api/action", { method: "POST", body: JSON.stringify({ state, action }) });
    ingestPayload(payload, { action, did, quiet });
    return payload;
  } catch (error) {
    setReceipt(""); toast(error.message, "bad");
    return null;
  } finally { setBusy(false); }
}
// Moves that ask first. The question belongs to the move, wherever its button is.
let asking = false;
async function sendAction(action, options = {}) {
  if (asking || busy || !state) return null;
  const before = state, still_ = () => !busy && state === before;
  if (action?.type === "combat" && action.actionId === "retreat") {
    asking = true;
    try {
      const info = view.combat?.actions?.find((a) => a.id === "retreat");
      const answer = await askSessionDecision({ title: "Retreat from this fight?", message: info?.description || "You leave the fight and return to safety.", choices: [["cancel", "Keep fighting"], ["confirm", "Retreat"]], primary: "cancel" });
      if (answer !== "confirm" || !still_()) return null;
    } finally { asking = false; }
  }
  if (action?.type === "specialize") {
    const option = view.progression?.specializationOptions?.find((x) => x.id === action.specializationId);
    if (option) {
      asking = true;
      const skill = option.skills?.[0], firstSkill = skill ? `It starts with ${skill.name}. ${window.BriarwatchCombat?.power?.(option, view.player) || skill.description}` : option.description;
      try {
        const answer = await askSessionDecision({ title: `Become ${/^[aeiou]/i.test(option.name) ? "an" : "a"} ${option.name}?`, message: `${option.style || ""} ${firstSkill}`.trim() + `\n\nYou cannot change it later. It also decides your later jobs${option.third ? `: ${option.third} at level 40 and ${option.fourth} at level 70` : ""}.`, choices: [["cancel", "Keep deciding"], ["confirm", `Choose ${option.name}`]] });
        if (answer !== "confirm" || !still_()) return null;
      } finally { asking = false; }
    }
  }
  return act(action, options);
}

// ---------------------------------------------------------------- saves
// A hosted visitor without an account keeps no saves on the server, so the browser keeps the
// current game (sealed by the server, so it cannot be edited) and the title page offers it back.
const BROWSER_GAME = "briarwatch-browser-game";
let browserKeeps = false;
let saveSlot = "";
function keepInBrowser() { if (browserKeeps && state) store.set(BROWSER_GAME, JSON.stringify(state)); }
function browserGame() {
  if (!browserKeeps) return null;
  try { const kept = JSON.parse(store.get(BROWSER_GAME) || "null"); return kept?.player ? kept : null; } catch { return null; }
}
function resumeBrowserGame() {
  const kept = browserGame();
  if (!kept) return;
  void sessionUI.replace(async () => (await api("/api/session/resume", { method: "POST", body: JSON.stringify({ state: kept }) })).payload, { label: "continuing" });
}
// The rolling autosave covers every move of an ordinary game. A sandbox character is saved by hand only.
const autosaves = () => Boolean(state) && state.publicTest?.mode !== "sandbox";

let saveInfo = { saves: [], continueSave: null, activeSlot: null, dirty: false };
const sessionUI = window.BriarwatchSession.create({
  autosaved: () => autosaves() && !browserKeeps,
  state: () => state,
  draft: () => byId("actionInput")?.value || "",
  clearDraft: () => { const box = byId("actionInput"); if (box) box.value = ""; },
  slot: (value) => (value === undefined ? saveSlot : (saveSlot = value)),
  storage: () => localStorage,
  busy: () => busy, setBusy, api, ask: askSessionDecision, notify: (message, tone) => (/^Loaded /.test(message) ? announce(message) : toast(message, { warning: "warn" }[tone] || tone)),
  activate: (payload) => {
    receipt = null; pages = []; for (const k of Object.keys(places)) delete places[k];
    state = payload.state; view = payload.view; openPages();
    current = "adventure"; for (const [tab] of TABS) byId("workspace-" + tab).hidden = tab !== "adventure";
    byId("setupOverlay").hidden = true; byId("gameLayout").hidden = false;
    document.dispatchEvent(new CustomEvent("briarwatch:opened"));
    ingestPayload(payload, { played: false });
    window.scrollTo(0, 0);
  },
  changed: (info) => { saveInfo = info; if (state && view) drawTabs(); document.dispatchEvent(new CustomEvent("briarwatch:saves", { detail: info })); }
});
async function saveGame(slot) { return sessionUI.save(slot); }
async function loadGame(slot) { return sessionUI.load(slot); }
async function deleteGame(slot) { return sessionUI.delete(slot); }
async function refreshSaves() {
  try { await sessionUI.list(); return true; }
  catch { toast("Your saved games could not be listed just now. None of them was changed.", "warn"); return false; }
}
window.addEventListener("beforeunload", (event) => {
  if (busy || sessionUI.hasDraft() || (sessionUI.dirty() && !autosaves())) { event.preventDefault(); event.returnValue = ""; }
});
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
  event.preventDefault();
  if (state && byId("setupOverlay").hidden && !document.querySelector("dialog[open]")) void sessionUI.quickSave();
});

// ---------------------------------------------------------------- reading settings
const PAGE_COLOUR = "briarwatch-page-colour", READING = "briarwatch-reading-size";
const dark = window.matchMedia("(prefers-color-scheme: dark)");
const settings = {
  page: () => window.BriarwatchTheme.mode(store.get(PAGE_COLOUR)),
  setPage(value) { store.set(PAGE_COLOUR, window.BriarwatchTheme.mode(value)); settings.apply(); },
  reading: () => window.BriarwatchView.readingSize(store.get(READING)),
  setReading(value) { store.set(READING, window.BriarwatchView.readingSize(value)); settings.apply(); },
  apply() {
    const mode = settings.page();
    document.documentElement.dataset.page = mode === "auto" ? (dark.matches ? "night" : "day") : mode;
    document.documentElement.dataset.reading = settings.reading();
  }
};
dark.addEventListener?.("change", settings.apply);
phone.addEventListener?.("change", render);

window.Game = {
  get state() { return state; }, get view() { return view; }, get catalog() { return catalog; }, get narrator() { return narratorInfo; },
  get busy() { return busy; }, get busyMode() { return busyMode; }, get current() { return current; }, get pages() { return pages; }, get page() { return page(); },
  get saves() { return saveInfo; }, get saveSlot() { return saveSlot; }, get browserKeeps() { return browserKeeps; }, get foes() { return foes; },
  send: sendAction, ingest: ingestPayload, go, render, art, paintPlace, screen(id, screen) { screens[id] = screen; },
  toast, announce, ask: askSessionDecision, sheet: openSheet, waitingChoices, partyMembers, receipt: setReceipt, answerAt,
  markUnread() { unread = true; }, store, settings, phone, still, session: sessionUI, api, setBusy
};
settings.apply();
