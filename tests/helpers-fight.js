'use strict';
// A fight at any level, for any branch, with every kind of move to hand, and the hero to act on a clean slate.
const E = require('../src/engine'), P = require('../src/progression'), { createSeededRng, deepClone } = require('../src/rules');
const JOBS = require('../src/data/jobs.json').classes;

function hero({ classId, branch = null, level = 1, choice = 'economy', medic = false, boons = {}, worn = null }) {
  const s = E.createNewGame({ name: 'Rhea', classId }), own = s.player.progression;
  Object.assign(own, { mastery: level >= 10, specialization: level >= 20 ? branch : null, thirdJob: level >= 40, fourthJob: level >= 70, boons });
  if (level >= 5) own.choices = { ...own.choices, 5: choice };
  if (medic) own.talents = ['medic'];
  if (level > 1) E.awardXp(s, P.XP_NEXT[level - 1], [], 'test fixture');
  for (const id of ['orin', 'maren']) s.world.personal[id] = { started: true, rewarded: true };
  for (const [id, n] of [['healing-potion', 3], ['antitoxin', 2], ['smoke-bomb', 2], ['healers-kit', 1], ['holy-water', 2]]) E.addItem(s, id, n, []);
  if (!worn) return s;
  E.addItem(s, worn, 1, []);
  const r = E.resolveAction(s, { type: 'equip', itemId: worn }); if (!r.result.ok) throw new Error(r.result.error);
  return r.state;
}
// `tough`: enemies that no blow fells, that everything hits and that resist nothing.
function begin(s, encounter = 'practice', { tough = false, rng = createSeededRng(222), events = [] } = {}) {
  if (!E.startCombat(s, encounter, rng, events)) throw new Error(`No fight ${encounter}`);
  if (!tough) return s;
  const c = s.combat, me = c.actors.find((a) => a.id === 'player');
  c.actors = [me, ...c.actors.filter((a) => a !== me)]; delete c.chain;
  Object.assign(c, { turnIndex: 0, awaitingPlayer: true });
  for (const a of c.actors) {
    a.conditions = []; a.maxHp = 200000; a.hp = a.team === 'enemy' ? 200000 : 1;
    if (a.team === 'enemy') Object.assign(a, { ac: 1, resistances: [], abilities: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 } });
  }
  Object.assign(me, { actionUsed: false, bonusUsed: false, resources: deepClone(s.player.resources), progression: deepClone(s.player.progression) });
  return s;
}
const aim = (state, move) => ({ enemy: state.combat.actors.find((a) => a.team === 'enemy' && a.hp > 0)?.id, ally: 'companion:orin', self: 'player' })[move.targetKind];
module.exports = { hero, begin, aim, JOBS };
