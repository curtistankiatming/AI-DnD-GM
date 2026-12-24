/* Colours for the whole interface, worked out from the six inks of the place on screen (art-kit.js).
 * Pure: inks in, colours out. Text and controls are pushed lighter or darker until they pass
 * WCAG AA on every surface they are used on, so a new place can never make the game unreadable
 * (tests/theme.test.js checks every place in both modes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BriarwatchTheme = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const channel = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const parts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const luminance = hex => { const [r, g, b] = parts(hex).map(channel); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mix = (a, b, t) => { const x = parts(a), y = parts(b); return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join(''); };
  // Moves a colour towards black or white, as little as needed, until it reaches the ratio on every surface.
  function fit(color, surfaces, ratio, towards) {
    for (let t = 0; t <= 1; t += .02) { const c = mix(color, towards, t); if (surfaces.every(s => contrast(c, s) >= ratio)) return c; }
    return towards;
  }
  // OKLCH, where a colour keeps its lightness while it gains strength. Paper takes its hue from the strongest of the
  // place's own inks and is never weaker than `least`, so a grey sky does not make every place the same grey page.
  const lab = hex => {
    const [r, g, b] = parts(hex).map(channel);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  };
  const hex = ([L, a, b]) => {
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    const out = v => Math.round(255 * Math.max(0, Math.min(1, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)));
    return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => out(v).toString(16).padStart(2, '0')).join('');
  };
  const chroma = ([, a, b]) => Math.hypot(a, b);
  function tinted(color, inks, least) {
    const c = lab(color); if (chroma(c) >= least) return color;
    const from = inks.map(lab).sort((x, y) => chroma(y) - chroma(x))[0], k = least / (chroma(from) || 1);
    return hex([c[0], from[1] * k, from[2] * k]);
  }
  const GOOD = '#2f8f76', BAD = '#c4473a', WARN = '#b9791f';

  function day(ink) {
    // Paper takes the colour of the place's air; it is never the same white twice.
    const air = mix(ink.haze, ink.sky, .42), hues = [ink.sky, ink.far, ink.mid];
    const page = tinted(mix(air, '#ffffff', .80), hues, .014), raised = tinted(mix(air, '#ffffff', .93), hues, .007), sunk = tinted(mix(air, '#ffffff', .64), hues, .024), all = [page, raised, sunk], B = '#000000';
    return {
      page, raised, sunk,
      text: fit(mix(ink.near, '#000000', .15), all, 11, B), soft: fit(mix(ink.near, ink.mid, .55), all, 5.2, B),
      line: mix(air, ink.mid, .28), edge: fit(mix(air, ink.mid, .6), all, 3.2, B),
      place: fit(ink.mid, all, 5.2, B),
      act: ink.near, 'act-text': ink.light, 'act-hover': mix(ink.near, ink.mid, .38),
      good: fit(GOOD, all, 4.8, B), bad: fit(BAD, all, 4.8, B), warn: fit(WARN, all, 4.8, B),
      'good-wash': mix(page, GOOD, .16), 'bad-wash': mix(page, BAD, .14), 'warn-wash': mix(page, WARN, .18),
      focus: fit(mix(ink.near, ink.mid, .3), all, 6, B)
    };
  }
  function night(ink) {
    const page = mix(ink.near, ink.mid, .10), raised = mix(ink.near, ink.mid, .42), sunk = mix(ink.near, '#000000', .28), all = [page, raised, sunk], W = '#ffffff';
    return {
      page, raised, sunk,
      text: fit(mix(ink.haze, '#ffffff', .82), all, 10, W), soft: fit(mix(mix(ink.haze, ink.far, .25), W, .45), all, 5.4, W),
      line: mix(raised, ink.haze, .22), edge: fit(mix(ink.mid, ink.haze, .45), all, 3.2, W),
      place: fit(ink.haze, all, 5.4, W),
      act: ink.light, 'act-text': ink.near, 'act-hover': mix(ink.light, '#ffffff', .35),
      good: fit(mix(GOOD, '#ffffff', .35), all, 5, W), bad: fit(mix(BAD, '#ffffff', .3), all, 5, W), warn: fit(mix(WARN, '#ffffff', .3), all, 5, W),
      'good-wash': mix(page, GOOD, .24), 'bad-wash': mix(page, BAD, .26), 'warn-wash': mix(page, WARN, .22),
      focus: ink.light
    };
  }
  // CSS custom properties for both sets: --day-page, --night-page and so on. styles.css picks one.
  function properties(ink) {
    const out = {};
    for (const [mode, set] of [['day', day(ink)], ['night', night(ink)]]) for (const [k, v] of Object.entries(set)) out[`--${mode}-${k}`] = v;
    for (const k of ['sky', 'haze', 'far', 'mid', 'near', 'light']) out[`--ink-${k}`] = ink[k];
    return out;
  }
  const MODES = ['auto', 'day', 'night'];
  const mode = x => MODES.includes(x) ? x : 'auto';
  return { day, night, properties, contrast, mix, fit, mode, MODES };
});
