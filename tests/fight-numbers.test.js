'use strict';
// The numbers on a move ("Two strikes for 9 to 16 slashing damage each") are worked out by the page, from the same
// dice, level and training as the rules use (public/combat.js, power()). The rules stay the judge: here every move of
// every class and branch is played for real, once with the lowest dice and once with the highest, and what it did must
// be what the page had said.
const test = require('node:test'), assert = require('node:assert/strict');
const { openPage } = require('./helpers-page'), { hero, begin, aim, JOBS } = require('./helpers-fight');
const E = require('../src/engine'), Power = require('../src/power'), { deepClone } = require('../src/rules');

// Every attack hits and nobody makes a save; every other die shows its lowest or its highest side.
const dice = (side) => () => (/\brollD20\b/.test(new Error().stack) ? .6 : side);
const LOW = 0, HIGH = .9999999;
// What one move did, from the engine's own sentences: the first blow, what a skill added to it, the first heal, shield and ward.
function did(events) {
  const out = { blows: 0 }; let sneak = 0, first = null;
  for (const { text } of events) {
    let m;
    if (/^Rhea uses .+: d20 /.test(text)) { out.blows += 1; if (out.blows === 2 && first) first.closed = true; }
    else if ((m = /^Sneak Attack adds (\d+)/.exec(text))) { sneak = Number(m[1]); out.sneak ??= sneak; }
    else if ((m = / dealt (\d+) \S+ damage to /.exec(text))) { if (!first) { first = { n: Number(m[1]) - sneak }; out.hurt = first.n; } else if (!first.closed && out.blows === 1) out.withSkill ??= out.hurt + Number(m[1]); }
    else if ((m = / restored (\d+) HP to /.exec(text))) out.healed ??= Number(m[1]);
    else if ((m = / (?:has|have) (\d+) temporary HP/.exec(text))) out.shield ??= Number(m[1]);
    else if ((m = / the next blow (?:on each )?is (\d+) weaker/.exec(text))) out.ward ??= Number(m[1]);
  }
  return out;
}
const spoken = (low, high) => [low === high ? `${low}` : null, `${low} to ${high}`, `about ${Math.round((low + high) / 2)}`].filter(Boolean);
const says = (text, low, high) => spoken(low, high).some((words) => new RegExp(`(?<![\\d])${words}(?!\\d)`).test(text));
const MANY = ['no', 'one', 'two', 'three', 'four', 'five'];

const KINDS = [{ choice: 'force', medic: true, boons: { might: 2, mending: 2 } }, { choice: 'control' }, { choice: 'economy' }];
// The baton adds 15% to every blow. The rules name a rogue's Sneak Attack before that share is added, so rogues go without.
function* heroes() {
  for (const [classId, job] of Object.entries(JOBS)) {
    for (const level of [1, 2, 4, 5, 8, 10, 11, 16, 17]) yield { classId, level, ...(level >= 5 ? KINDS[level % 3] : {}) };
    for (const [i, branch] of job.branches.entries()) for (const [n, level] of [20, 28, 39, 40, 52, 70, 80, 100].entries()) yield { classId, branch: branch.id, level, ...KINDS[(i + n) % 3], ...(n % 2 && classId !== 'rogue' ? { worn: 'drillmaster-baton' } : {}) };
  }
}
async function wrongNumbers(page, who, state) {
  const wrong = [], open = page.open(state); await page.settle(); if (page.dialog()) await page.press('Go on without a copy'); await open;
  let checked = 0;
  for (const move of page.view.combat.actions) {
    if (move.disabled || /^(order:|combo:|gear:|item:healers-kit|objective|spec-objective|defend|end-turn|retreat)/.test(move.id)) continue;
    const text = page.run(`BriarwatchCombat.effect(${JSON.stringify(move)})`), at = `${who.classId} ${who.branch || ''} level ${who.level}, ${move.name}`;
    const [low, high] = [LOW, HIGH].map((side) => { const r = E.resolveAction(deepClone(state), { type: 'combat', actionId: move.id, targetId: aim(state, move) }, dice(side)); assert.equal(r.result.ok, true, `${at}: ${r.result.error}`); return did(r.events); });
    for (const key of ['hurt', 'sneak', 'healed', 'shield', 'ward']) if (low[key] !== undefined) {
      checked += 1;
      // A skill's own dice may be told with the blow they come with, or beside it.
      if (!says(text, low[key], high[key]) && !(key === 'hurt' && low.withSkill !== undefined && says(text, low.withSkill, high.withSkill))) wrong.push(`${at}: ${key} is ${low[key]} to ${high[key]}, and the page says "${text}"`);
    }
    const burn = /, and (\d+) more as the enemy burns/.exec(text); if (burn && Number(burn[1]) !== Power.burnDamage(who.level)) wrong.push(`${at}: fire does ${Power.burnDamage(who.level)}, and the page says "${text}"`);
    const strikes = /^(\w+) strikes?\b/i.exec(text); if (strikes && low.blows !== MANY.indexOf(strikes[1].toLowerCase())) wrong.push(`${at}: ${low.blows} blows, and the page says "${text}"`);
  }
  return { wrong, checked };
}

test('what the page says a move does is what the rules do, for every class, branch and level', async () => {
  const awake = setInterval(() => {}, 1000), page = await openPage({ game: begin(hero({ classId: 'fighter' })) }), wrong = []; let checked = 0;
  try { for (const who of heroes()) { const r = await wrongNumbers(page, who, begin(hero(who), 'practice', { tough: true })); wrong.push(...r.wrong); checked += r.checked; } } finally { clearInterval(awake); }
  assert.deepEqual(wrong, []);
  assert.ok(checked > 1500, `only ${checked} numbers were compared`);
});
