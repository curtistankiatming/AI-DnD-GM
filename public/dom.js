/* Two small tools every screen is built with.
 * h() makes an element. patch() makes the page match freshly made elements by changing only what differs, so a
 * redraw never loses the keyboard focus, the scroll position, a half-typed name or a health bar mid-slide. */
(function (root) {
  'use strict';
  const SVG = 'http://www.w3.org/2000/svg';
  const flatten = kids => kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false && k !== true && k !== '');
  const isProps = x => x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Node);

  // h('button.btn.is-lit#go', { onclick, data: { id: 3 }, aria: { pressed: true }, key: 'go' }, 'Go', icon('run'))
  function h(spec, ...rest) {
    const props = isProps(rest[0]) ? rest.shift() : {};
    const [, tag, tail] = /^([a-z0-9-]*)(.*)$/i.exec(spec), node = document.createElement(tag || 'div');
    for (const m of tail.matchAll(/([.#])([^.#]+)/g)) { if (m[1] === '#') node.id = m[2]; else node.classList.add(m[2]); }
    if (node.tagName === 'BUTTON') node.type = 'button';
    node.append(...flatten(rest));
    node._on = {}; node._set = {};
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null) continue;
      if (k === 'class') node.classList.add(...String(v).split(/\s+/).filter(Boolean));
      else if (k === 'data') { for (const [d, x] of Object.entries(v)) if (x !== undefined && x !== null && x !== false) node.dataset[d] = String(x); }
      else if (k === 'aria') { for (const [a, x] of Object.entries(v)) if (x !== undefined && x !== null) node.setAttribute('aria-' + a, String(x)); }
      else if (k === 'style') { for (const [p, x] of Object.entries(v)) node.style.setProperty(p, String(x)); }
      else if (k === 'key') node.dataset.key = v;
      else if (k === 'keep') node._keep = Boolean(v); // someone else fills this element
      else if (k.startsWith('on')) { node[k] = v; node._on[k] = v; }
      else if (k === 'value' || k === 'checked' || k === 'open') { node[k] = v; node._set[k] = v; }
      else if (typeof v === 'boolean') { if (v) node.setAttribute(k, ''); }
      else node.setAttribute(k === 'for' ? 'for' : k, String(v));
    }
    return node;
  }
  function s(tag, attrs = {}, ...kids) { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, String(v)); n.append(...flatten(kids)); return n; }

  const keyOf = n => n.nodeType === 1 ? n.dataset?.key || n.id || '' : '';
  const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b) && (a.type || '') === (b.type || '');

  function morph(a, b) {
    if (a === b) return;
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(a._keep && b._keep) && !(name === 'open' && a.nodeName === 'DETAILS' && !('open' in (b._set || {})))) a.removeAttribute(name);
    for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const on = b._on || {}; for (const k of new Set([...Object.keys(a._on || {}), ...Object.keys(on)])) a[k] = on[k] || null; a._on = on;
    if (!a._keep && !b._keep) patch(a, [...b.childNodes]);
    const set = b._set || {}; a._set = set;
    if ('value' in set && a.value !== String(set.value) && document.activeElement !== a) a.value = set.value;
    if ('checked' in set) a.checked = Boolean(set.checked);
    if ('open' in set) a.open = Boolean(set.open);
  }
  function patch(parent, ...next) {
    const list = flatten(next).map(k => k instanceof Node ? k : document.createTextNode(String(k)));
    const keyed = new Map(); for (const c of parent.childNodes) { const k = keyOf(c); if (k) keyed.set(k, c); }
    let at = parent.firstChild;
    for (const n of list) {
      const k = keyOf(n); let m = k ? keyed.get(k) : at && !keyOf(at) ? at : null;
      if (m && !alike(m, n)) m = null;
      if (m) { keyed.delete(k); if (m === at) at = at.nextSibling; else parent.insertBefore(m, at); morph(m, n); }
      else parent.insertBefore(n, at);
    }
    while (at) { const gone = at; at = at.nextSibling; gone.remove(); }
    return parent;
  }
  root.BriarwatchDom = { h, s, patch, flatten };
})(window);
