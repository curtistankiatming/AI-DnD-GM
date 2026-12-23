/* Place art: flat, cut-paper pictures of the places in the story, drawn as SVG in code.
 * Presentation only. The same place always draws the same picture (seeded by its name).
 * Every picture is made from six inks, and the interface takes its tint from the same six,
 * so travelling to a new town changes the colour of the whole screen. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BriarwatchArt = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  // sky (top), haze (near the horizon), far, mid, near (foreground), light (lamps, moon, the ring of a bell)
  const INKS = {
    briarwatch: { sky: '#2f5a55', haze: '#7fa391', far: '#4c7a6c', mid: '#234a43', near: '#11292a', light: '#f0b757' },
    ashford:    { sky: '#c98b52', haze: '#eac58d', far: '#a9713f', mid: '#4f5b57', near: '#22302f', light: '#fff0c9' },
    highpass:   { sky: '#3c5573', haze: '#9db3c4', far: '#6f8aa3', mid: '#2f4660', near: '#16253a', light: '#ffc66b' },
    merrowgate: { sky: '#17424f', haze: '#3f8388', far: '#2b6169', mid: '#123440', near: '#0a2029', light: '#ffce6e' },
    cinderfold: { sky: '#5b3436', haze: '#c66b43', far: '#8a4a3d', mid: '#40292d', near: '#20161a', light: '#ffb347' },
    saltwick:   { sky: '#5f7f8c', haze: '#dfe4dc', far: '#a5b8b9', mid: '#3f5a66', near: '#1c313b', light: '#ffd98a' },
    vell:       { sky: '#6b6f74', haze: '#b9b4ab', far: '#8d8c8b', mid: '#474a50', near: '#23262b', light: '#ff9a4d' },
    wold:       { sky: '#8fa6b8', haze: '#e9eef0', far: '#c3d0d8', mid: '#5b7387', near: '#24374a', light: '#ffd27a' },
    deep:       { sky: '#1d2a33', haze: '#3d5a5f', far: '#2c434a', mid: '#152027', near: '#0a1115', light: '#7fe0c3' },
    marsh:      { sky: '#6d7a58', haze: '#b9bd8b', far: '#8a946a', mid: '#3e4b38', near: '#1c2620', light: '#f3e2a0' },
    storm:      { sky: '#2b3350', haze: '#6f7a9c', far: '#4b5678', mid: '#20283f', near: '#10152a', light: '#cfe2ff' }
  };

  function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
  const n = v => Math.round(v * 10) / 10;
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const poly = (pts, fill) => `<path fill="${fill}" d="M${pts.map(p => n(p[0]) + ' ' + n(p[1])).join('L')}Z"/>`;
  // A gouge: the lens-shaped mark a cutting tool leaves. The whole style is flat shapes plus these.
  const gouge = (x, y, len, w, ang = 0) => { const c = Math.cos(ang), s = Math.sin(ang), hx = len / 2 * c, hy = len / 2 * s, px = -s * w, py = c * w;
    return `M${n(x - hx)} ${n(y - hy)}Q${n(x + px)} ${n(y + py)} ${n(x + hx)} ${n(y + hy)}Q${n(x - px)} ${n(y - py)} ${n(x - hx)} ${n(y - hy)}Z`; };

  function canvas(W, H, k, ink, r) {
    const out = [], add = s => { out.push(s); };
    const marks = (d, fill, op = 1, cls = '') => add(`<path${cls ? ` class="${cls}"` : ''} fill="${fill}"${op < 1 ? ` opacity="${Math.round(op * 100) / 100}"` : ''} d="${d.join('')}"/>`);
    const g = {
      W, H, k, ink, r, add, out, marks,
      sky(horizon = .62) {
        add(`<rect width="${W}" height="${H}" fill="${ink.sky}"/>`);
        // Haze rises from the horizon in torn bands.
        for (const [t, y] of [[.28, .30], [.58, .16], [1, .05]]) {
          const top = (horizon - y) * H, pts = [[0, H], [0, top]]; let last = top;
          for (let x = 0; x <= W + 40; x += 40 * k + r() * 60 * k) { last = top + (r() - .5) * 22 * k; pts.push([x, last]); }
          pts.push([W + 60, last], [W + 60, H]); add(poly(pts, mix(ink.sky, ink.haze, t)));
        }
      },
      // The ring of a ward-bell: broken arcs spreading from it across the sky.
      rings(cx, cy, r0, r1, step, color, op = 1) {
        for (let rad = r0; rad < r1; rad += step) {
          const d = [], arc = (26 + r() * 60) * k; let a = r() * 6.28; const end = a + 6.28;
          while (a < end) { const len = arc * (.35 + r() * 1.1), da = len / rad, w = (1.1 + r() * 2.2) * k; const m = a + da / 2, x = cx + Math.cos(m) * rad, y = cy + Math.sin(m) * rad;
            if (x > -50 && x < W + 50 && y > -50 && y < H) { const bow = rad * (1 - Math.cos(da / 2)); const x1 = cx + Math.cos(a) * rad, y1 = cy + Math.sin(a) * rad, x2 = cx + Math.cos(a + da) * rad, y2 = cy + Math.sin(a + da) * rad, ox = Math.cos(m), oy = Math.sin(m);
              d.push(`M${n(x1)} ${n(y1)}Q${n(x + ox * (bow + w))} ${n(y + oy * (bow + w))} ${n(x2)} ${n(y2)}Q${n(x + ox * (bow - w))} ${n(y + oy * (bow - w))} ${n(x1)} ${n(y1)}Z`); }
            a += da + (10 + r() * 22) * k / rad; }
          marks(d, color, op * (1 - (rad - r0) / (r1 - r0) * .75), 'art-ring'); // the title page sets these moving
        }
      },
      // Still air: level cuts across the sky.
      drift(y0, y1, color, op = .5, gap = 17) {
        const d = []; for (let y = y0; y < y1; y += gap * k) for (let x = -r() * 90 * k; x < W; x += (60 + r() * 190) * k) if (r() < .62) d.push(gouge(x + 40 * k, y + (r() - .5) * 8 * k, (40 + r() * 120) * k, (1 + r() * 2) * k, (r() - .5) * .05));
        marks(d, color, op);
      },
      disc(x, y, rad, color, op = 1) { add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(rad)}" fill="${color}"${op < 1 ? ` opacity="${op}"` : ''}/>`); },
      // Mountains with one lit face each, cut in strokes.
      peaks(y, amp, count, color, lit, seed = 0) {
        const pts = [[-20, H]], tops = []; const step = W / count;
        for (let i = -1; i <= count; i++) { const x = i * step + (r() * .5 + .25) * step, h = amp * (.45 + r() * .55); pts.push([x - step * (.42 + r() * .1), y - h * (.18 + r() * .2)], [x, y - h]); tops.push([x, y - h, step, h]); }
        pts.push([W + 40, y], [W + 40, H]); add(poly(pts, color));
        const d = []; for (const [x, top, s, h] of tops) for (let i = 0; i < 7; i++) { const t = i / 7, yy = top + h * (.06 + t * .62); d.push(gouge(x + s * (.05 + t * .26) + r() * 6 * k, yy, (h * .2 + r() * h * .14), (2.2 + r() * 2.6) * k * (1.2 - t * .5), .95 + r() * .18)); }
        marks(d, lit);
      },
      hills(y, amp, color, waves = 2.2) {
        const p = r() * 6, pts = [[-20, H]]; for (let x = -20; x <= W + 20; x += 18) pts.push([x, y - Math.sin(x / W * waves * 3.14 + p) * amp - Math.sin(x / W * waves * 7.1 + p * 2) * amp * .28]); pts.push([W + 20, H]); add(poly(pts, color));
        return x => y - Math.sin(x / W * waves * 3.14 + p) * amp - Math.sin(x / W * waves * 7.1 + p * 2) * amp * .28;
      },
      pine(x, y, h, color, cut) {
        const w = h * .36, tiers = Math.max(4, Math.round(h / (20 * k))), pts = [[x, y - h]]; const L = [], R = [];
        for (let i = 1; i <= tiers; i++) { const t = i / tiers, yy = y - h + h * .94 * t, ww = w * (.14 + .86 * t) * .5 * (.88 + r() * .24); R.push([x + ww, yy], [x + ww * .5, yy - h * .02]); L.push([x - ww, yy], [x - ww * .5, yy - h * .02]); }
        add(poly([...pts, ...R, [x + w * .06, y], [x - w * .06, y], ...L.reverse()], color));
        if (cut) { const d = []; for (let i = 1; i < tiers; i++) { const t = i / tiers; d.push(gouge(x - w * .15 * t, y - h + h * .94 * t - h * .03, w * .3 * t + 3 * k, 1.3 * k, -.55)); } marks(d, cut); }
      },
      forest(yAt, count, h0, h1, color, cut) { const xs = []; for (let i = 0; i < count; i++) xs.push((i + r() * .9) / count * (W + 60) - 30); for (const x of xs) g.pine(x, (typeof yAt === 'function' ? yAt(x) : yAt) + 6 * k, (h0 + r() * (h1 - h0)) * k, color, cut); },
      // A gabled house with a lit window or two.
      house(x, y, w, h, color, o = {}) {
        const roof = o.roof || h * .62, over = w * .1, lit = o.lit ?? 1;
        add(poly([[x, y], [x, y - h], [x + w * .5, y - h - roof], [x + w, y - h], [x + w, y]], color));
        add(poly([[x - over, y - h + roof * .16], [x + w * .5, y - h - roof - 5 * k], [x + w + over, y - h + roof * .16], [x + w + over, y - h + roof * .16 + 7 * k], [x + w * .5, y - h - roof + 9 * k], [x - over, y - h + roof * .16 + 7 * k]], o.roofInk || mix(color, ink.near, .5)));
        if (o.chimney) { add(`<rect x="${n(x + w * .7)}" y="${n(y - h - roof * .9)}" width="${n(w * .12)}" height="${n(roof * .7)}" fill="${o.roofInk || mix(color, ink.near, .5)}"/>`); if (o.smoke) g.smoke(x + w * .76, y - h - roof * .92, 130 * k, o.smoke); }
        const ww = w * .15, wh = h * .3; if (lit > 0) g.window(x + w * (lit > 1 ? .22 : .42), y - h * .68, ww, wh); if (lit > 1) g.window(x + w * .62, y - h * .68, ww, wh);
      },
      window(x, y, w, h, color = ink.light) { add(`<path fill="${color}" d="M${n(x)} ${n(y + h)}V${n(y + w * .5)}Q${n(x + w / 2)} ${n(y - w * .35)} ${n(x + w)} ${n(y + w * .5)}V${n(y + h)}Z"/>`); },
      // Chimney smoke: one soft cut-paper shape that widens as it climbs and leans away with the wind.
      smoke(x, y, len, color) {
        const at = t => [x - len * (.46 * t * t + .05 * Math.sin(t * 7) * t), y - len * .92 * t], L = [], R = [], c = 9;
        for (let i = 0; i <= c; i++) { const t = i / c, [cx, cy] = at(t), a = at(t - .02), b = at(t + .02), d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d, w = len * (.028 + .13 * t ** .8) * (i === c ? .5 : 1); L.push([cx + nx * w * (1 + .2 * Math.sin(i * 2.2)), cy + ny * w * (1 + .2 * Math.sin(i * 2.2))]); R.push([cx - nx * w * (1 + .2 * Math.cos(i * 1.9)), cy - ny * w * (1 + .2 * Math.cos(i * 1.9))]); }
        const p = [...L, ...R.reverse()], mid = (a, b) => `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`;
        add(`<path fill="${color}" opacity=".8" d="M${mid(p[p.length - 1], p[0])}${p.map((q, i) => `Q${n(q[0])} ${n(q[1])} ${mid(q, p[(i + 1) % p.length])}`).join('')}Z"/>`);
      },
      bell(cx, y, s, color) { add(`<path fill="${color}" d="M${n(cx - s * .1)} ${n(y)}h${n(s * .2)}q${n(s * .32)} ${n(s * .14)} ${n(s * .34)} ${n(s * .6)}q${n(s * .02)} ${n(s * .2)} ${n(s * .16)} ${n(s * .3)}h${n(-s * 1.2)}q${n(s * .14)} ${n(-s * .1)} ${n(s * .16)} ${n(-s * .3)}q${n(s * .02)} ${n(-s * .46)} ${n(s * .34)} ${n(-s * .6)}Z"/><circle cx="${n(cx)}" cy="${n(y + s * .98)}" r="${n(s * .1)}" fill="${color}"/>`); },
      // A bell tower with an open belfry; the bell hangs against the light.
      tower(x, y, w, h, color, o = {}) {
        const top = y - h, bh = w * 1.15, open = o.open || mix(ink.haze, ink.light, .35), roof = w * 1.25;
        add(poly([[x - w * .5, y], [x - w * .42, top + bh], [x + w * .42, top + bh], [x + w * .5, y]], color));
        add(`<rect x="${n(x - w * .56)}" y="${n(top + bh - 5 * k)}" width="${n(w * 1.12)}" height="${n(9 * k)}" fill="${o.trim || color}"/><rect x="${n(x - w * .46)}" y="${n(top)}" width="${n(w * .92)}" height="${n(bh)}" fill="${color}"/>`);
        add(`<path fill="${open}" d="M${n(x - w * .32)} ${n(top + bh - 5 * k)}V${n(top + w * .42)}A${n(w * .32)} ${n(w * .32)} 0 0 1 ${n(x + w * .32)} ${n(top + w * .42)}V${n(top + bh - 5 * k)}Z"/>`);
        if (o.bell !== false) g.bell(x, top + w * .2, w * .46, o.bellInk || color);
        add(poly([[x - w * .66, top + 3 * k], [x, top - roof], [x + w * .66, top + 3 * k]], o.roofInk || color));
        add(`<path stroke="${o.roofInk || color}" stroke-width="${n(3 * k)}" d="M${n(x)} ${n(top - roof)}v${n(-22 * k)}m${n(-8 * k)} ${n(7 * k)}h${n(16 * k)}"/>`);
        const d = []; for (let i = 0; i < 7; i++) d.push(gouge(x + (r() - .5) * w * .5, top + bh + 26 * k + i * (h - bh) / 7.6, w * (.2 + r() * .2), 1.5 * k)); marks(d, o.cut || mix(color, ink.far, .55));
        if (o.lit) g.window(x - w * .09, y - h * .38, w * .18, w * .34);
        return { x, y: top + w * .55 };
      },
      water(y, color, glint, op = .8) { add(`<rect y="${n(y)}" width="${W}" height="${n(H - y)}" fill="${color}"/>`); const d = []; for (let yy = y + 9 * k; yy < H; yy += (9 + (yy - y) * .05) * 1) for (let x = r() * 60; x < W; x += (50 + r() * 200) * k) if (r() < .5) d.push(gouge(x, yy, (22 + r() * 70) * k * (1 + (yy - y) / H), (1.1 + r() * 1.6) * k)); marks(d, glint, op); },
      column(x, y, w, len, color, op = .85) { const d = []; for (let i = 0; i < len / (9 * k); i++) d.push(gouge(x + (r() - .5) * w * .7, y + i * 9 * k, w * (.5 + r() * .8), 2 * k)); marks(d, color, op); },
      // Foreground briars framing the picture: arching stems with thorns.
      briar(x0, y0, x1, y1, bend, w, color, leaf) {
        const mx = (x0 + x1) / 2 + bend[0], my = (y0 + y1) / 2 + bend[1]; const at = t => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1]; const tan = t => Math.atan2(2 * (1 - t) * (my - y0) + 2 * t * (y1 - my), 2 * (1 - t) * (mx - x0) + 2 * t * (x1 - mx));
        const A = [], B = []; for (let i = 0; i <= 24; i++) { const t = i / 24, [x, y] = at(t), a = tan(t), ww = w * (1 - t * .82) / 2; A.push([x - Math.sin(a) * ww, y + Math.cos(a) * ww]); B.push([x + Math.sin(a) * ww, y - Math.cos(a) * ww]); } add(poly([...A, ...B.reverse()], color));
        const len = Math.hypot(x1 - x0, y1 - y0), c = Math.round(len / (34 * k)); let d = ''; for (let i = 1; i < c; i++) { const t = i / c, [x, y] = at(t), a = tan(t) + (i % 2 ? 1 : -1) * 1.15, s = w * (.95 - t * .45) + 5 * k, ta = tan(t); d += `M${n(x - Math.cos(ta) * s * .35)} ${n(y - Math.sin(ta) * s * .35)}L${n(x + Math.cos(a) * s)} ${n(y + Math.sin(a) * s)}L${n(x + Math.cos(ta) * s * .35)} ${n(y + Math.sin(ta) * s * .35)}Z`; } add(`<path fill="${color}" d="${d}"/>`);
        if (leaf) { const l = []; for (let i = 2; i < c; i += 2) { const t = i / c, [x, y] = at(t), a = tan(t) + (i % 4 ? 1 : -1) * .85, s = (26 + r() * 16) * k; const ex = x + Math.cos(a) * s, ey = y + Math.sin(a) * s, px = -Math.sin(a) * s * .36, py = Math.cos(a) * s * .36, cx = (x + ex) / 2, cy = (y + ey) / 2; l.push(`M${n(x)} ${n(y)}Q${n(cx + px)} ${n(cy + py)} ${n(ex)} ${n(ey)}Q${n(cx - px)} ${n(cy - py)} ${n(x)} ${n(y)}Z`); } add(`<path fill="${leaf}" d="${l.join('')}"/>`); }
      },
      rain(color, op = .35) { const d = []; for (let i = 0; i < W * H / (5200 * k * k); i++) d.push(gouge(r() * W, r() * H * .8, (26 + r() * 34) * k, .9 * k, 1.35)); marks(d, color, op); },
      snow(color, count = 90) { let s = ''; for (let i = 0; i < count; i++) { const x = r() * W, y = r() * H; s += `<circle cx="${n(x)}" cy="${n(y)}" r="${n((1 + r() * 2.4) * k)}"/>`; } add(`<g fill="${color}" opacity=".85">${s}</g>`); },
      mist(y, h, color, op = .8) { const pts = [[-20, y + h]]; for (let x = -20; x <= W + 60; x += 46 * k) pts.push([x, y + (r() - .5) * h * .5]); pts.push([W + 60, y + h]); let d = `M${n(pts[0][0])} ${n(pts[0][1])}L${n(pts[1][0])} ${n(pts[1][1])}`; for (let i = 2; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i]; d += `Q${n(a[0] + 12 * k)} ${n(a[1] - 14 * k)} ${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}T${n(b[0])} ${n(b[1])}`; } d += `L${n(W + 60)} ${n(y + h)}Z`; add(`<path fill="${color}" opacity="${op}" d="${d}"/>`); },
      lamp(x, y, h, color, s = 1) { add(`<path stroke="${color}" stroke-width="${n(4 * k * s)}" d="M${n(x)} ${n(y)}V${n(y - h)}"/><path fill="${color}" d="M${n(x - 9 * k * s)} ${n(y - h - 20 * k * s)}L${n(x)} ${n(y - h - 32 * k * s)}L${n(x + 9 * k * s)} ${n(y - h - 20 * k * s)}Z"/><rect x="${n(x - 6 * k * s)}" y="${n(y - h - 20 * k * s)}" width="${n(12 * k * s)}" height="${n(18 * k * s)}" fill="${ink.light}"/>`); g.rings(x, y - h - 11 * k * s, 20 * k * s, 46 * k * s, 11 * k * s, ink.light, .75); }
    };
    return g;
  }

  // ---- The pictures. Each is written once for any shape of frame; W and H are the frame, k the scale of its details.
  // art-towns.js and art-wilds.js add the rest with add(name, inks, draw). ----
  const SCENES = {
    briarwatch(g, o) {
      const { W, H, k, ink, r } = g, tall = H > W, tx = W * (tall ? .64 : .7), ground = H * (tall ? .7 : .8);
      g.sky(tall ? .66 : .74);
      const top = ground - (tall ? 420 : 330) * k;
      if (o.silent) g.drift(0, H * .5, mix(ink.sky, ink.haze, .55), .7); else g.rings(tx, top + 40 * k, 70 * k, Math.max(W, H) * .95, (W > H * 2 ? 32 : 25) * k, mix(ink.haze, ink.light, .55), .85);
      const far = g.hills(H * (tall ? .62 : .7), 26 * k, ink.far); g.forest(far, 26, 60, 120, ink.far); g.forest(x => far(x) + 34 * k, 18, 80, 150, mix(ink.far, ink.mid, .55), mix(ink.far, ink.haze, .3));
      const hill = g.hills(ground - 10 * k, 16 * k, ink.mid, 1.4);
      g.tower(tx, ground + 10 * k, 86 * k, (tall ? 400 : 310) * k, ink.mid, { cut: mix(ink.mid, ink.far, .7), lit: 1, open: o.silent ? mix(ink.sky, ink.haze, .7) : ink.light, trim: ink.near, roofInk: ink.near, bellInk: ink.near });
      for (const [dx, w, h, l, c] of [[-.52, 118, 78, 2, 1], [-.33, 92, 96, 1, 0], [-.17, 104, 70, 2, 1], [.14, 110, 84, 2, 1], [.3, 96, 66, 1, 0]]) g.house(tx + dx * (tall ? W : W * .62), hill(tx) + 24 * k, w * k, h * k, mix(ink.mid, ink.near, .35), { lit: l, chimney: c, smoke: c && dx < 0 && (W < H * 2 || dx > -.4) ? mix(ink.haze, ink.sky, .3) : null, roofInk: ink.near });
      const g2 = g.hills(ground + 44 * k, 12 * k, ink.near, 1.2); void g2;
      const d = []; for (let i = 0; i < 40; i++) { const t = r(); d.push(gouge(W * .16 + t * (tx - W * .16) + (r() - .5) * 60 * k * (1 - t), H - (H - ground - 40 * k) * t, (30 + r() * 40) * k * (1.3 - t), 2.4 * k * (1.2 - t), -.35)); } g.marks(d, mix(ink.near, ink.mid, .8));
      g.briar(-20, H * .98, W * .5, H * (tall ? .83 : .9), [-W * .1, -H * .16], 17 * k, ink.near, mix(ink.near, ink.mid, .9)); g.briar(W + 20, H * 1.02, W * .56, H * (tall ? .87 : .93), [W * .06, -H * .13], 15 * k, ink.near, mix(ink.near, ink.mid, .9)); g.briar(-30, H * .7, W * .13, H * (tall ? .4 : .3), [-W * .08, -H * .1], 13 * k, ink.near, mix(ink.near, ink.mid, .9));
      if (o.rain) g.rain(ink.haze);
    }
  };
  // Add a picture. inks: six colours of its own, or the name of a set above.
  function add(name, inks, draw) { INKS[name] = typeof inks === 'string' ? INKS[inks] : inks; SCENES[name] = draw; }
  // Words and cards lie over the foot of every picture: the poster's caption, and the fighters in a fight. raised() lifts
  // a whole drawing by so many units (tall, band, wide), so that what matters in it stands clear of them. The purse and the
  // save button cover the top right corner of a phone's band: a picture with its tower there is turned round (turn).
  const raised = (draw, up, { foot = g => g.ink.near, turn = false } = {}) => (g, o) => {
    const shape = g.H > g.W ? 0 : g.W > g.H * 2.3 ? 2 : 1, y = up[shape], back = shape === 1 && (typeof turn === 'function' ? turn(o || {}) : turn);
    g.add(`<g transform="translate(${back ? g.W : 0} ${-y})${back ? ' scale(-1 1)' : ''}">`); draw(g, o); g.add(`</g><rect y="${g.H - y - 2}" width="${g.W}" height="${y + 2}" fill="${foot(g, o || {})}"/>`);
  };
  const FORMATS = { tall: [640, 1040, 1], band: [900, 470, .72], wide: [1680, 620, .82] };
  function svg(scene, format = 'tall', o = {}) {
    const [W, H, k] = FORMATS[format] || FORMATS.tall, name = Object.hasOwn(SCENES, scene) ? scene : 'briarwatch', g = canvas(W, H, k, INKS[o.ink || name] || INKS.briarwatch, rng(name + format));
    SCENES[name](g, o);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${g.out.join('')}</svg>`;
  }
  return { INKS, SCENES, FORMATS, add, raised, svg, mix, rng };
});
