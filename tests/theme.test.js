'use strict';
// Every place's colours stay readable: the interface takes its tint from the picture on screen.
const test = require('node:test');
const assert = require('node:assert/strict');
const Theme = require('../public/theme');
const Art = require('../public/art-kit');
require('../public/art-towns')(Art);
require('../public/art-wilds')(Art);

const SURFACES = ['page', 'raised', 'sunk'];
for (const mode of ['day', 'night']) test(`${mode} colours pass AA on every surface in every place`, () => {
  for (const [place, ink] of Object.entries(Art.INKS)) {
    const c = Theme[mode](ink);
    for (const s of SURFACES) {
      for (const [name, least] of [['text', 7], ['soft', 4.5], ['place', 4.5], ['good', 4.5], ['bad', 4.5], ['warn', 4.5], ['edge', 3], ['focus', 3]]) {
        const ratio = Theme.contrast(c[name], c[s]);
        assert.ok(ratio >= least, `${place} ${mode}: ${name} on ${s} is ${ratio.toFixed(2)}, needs ${least}`);
      }
    }
    for (const wash of ['good-wash', 'bad-wash', 'warn-wash']) assert.ok(Theme.contrast(c.text, c[wash]) >= 7, `${place} ${mode}: text on ${wash}`);
    for (const bg of ['act', 'act-hover']) assert.ok(Theme.contrast(c['act-text'], c[bg]) >= 4.5, `${place} ${mode}: button text on ${bg} is ${Theme.contrast(c['act-text'], c[bg]).toFixed(2)}`);
  }
});

test('an unknown page setting falls back to following the device', () => {
  assert.equal(Theme.mode('night'), 'night'); assert.equal(Theme.mode('__proto__'), 'auto'); assert.equal(Theme.mode(null), 'auto');
});
