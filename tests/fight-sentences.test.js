'use strict';
// The page tells a fight from the engine's sentences (public/combat.js, tell()). A sentence it has no reading for would
// be shown word for word, rules language and all. Here every move of every class is made, by hero, companions and
// enemies, in fights of every kind, and no sentence may go unread.
const test = require('node:test'), assert = require('node:assert/strict');
const { openPage } = require('./helpers-page'), { hero, begin, aim, JOBS } = require('./helpers-fight'), { chooseAction } = require('./player-policy');
const E = require('../src/engine'), { QUESTS } = require('../src/expansion'), { createSeededRng, deepClone } = require('../src/rules');

async function reader() {
  const awake = setInterval(() => {}, 1000), page = await openPage({ game: begin(hero({ classId: 'fighter' })) }), unread = new Map();
  return {
    unread, done: () => clearInterval(awake),
    read(events, before, after, did) { for (const l of JSON.parse(page.run(`JSON.stringify(BriarwatchCombat.tell(...${JSON.stringify([events, before, after, did])}))`))) if (l.raw) unread.set(l.says.replace(/\d+/g, '#'), l.says); }
  };
}
// Sentences are read from the start of the fight, as the page does it.
const start = (events) => events.slice(events.findIndex((e) => /^Combat started/.test(e.text)) + 1);

test('the page has a reading for what every move of every class says', async () => {
  const r = await reader(); let played = 0;
  for (const [classId, job] of Object.entries(JOBS)) for (const [i, branch] of job.branches.entries()) for (const level of [...(i ? [] : [2, 5, 16]), 25, 45, 75, 100]) for (const choice of ['force', 'control']) {
    const state = begin(hero({ classId, branch: branch.id, level, choice }), 'practice', { tough: true }), view = E.buildView(state).combat;
    for (const move of view.actions) for (const down of move.targetKind === 'ally' ? [false, true] : [false]) {
      const s = deepClone(state); if (down) Object.assign(s.combat.actors.find((a) => a.id === 'companion:orin'), { hp: 0 });
      const to = aim(s, move), out = E.resolveAction(s, { type: 'combat', actionId: move.id, targetId: to }, createSeededRng(level + played));
      if (!out.result.ok || !out.view.combat) continue;
      played += 1; r.read(out.events, view, out.view.combat, { id: move.id, name: move.name, to });
    }
  }
  r.done(); assert.deepEqual([...r.unread.values()], []); assert.ok(played > 1500, `${played} moves`);
});

test('and for whole fights: tasks, deadlines, cold, hardened enemies, a hero too young for the chapter, and a fall', async () => {
  const r = await reader(), classes = Object.keys(JOBS); let turns = 0;
  for (const [n, q] of Object.values(QUESTS).entries()) {
    const classId = classes[n % classes.length], young = n % 4 === 1, s = hero({ classId, branch: JOBS[classId].branches[n % 3].id, level: Math.max(1, Math.min(100, q.level - (young ? 12 : 0))), choice: n % 2 ? 'control' : 'force' });
    s.difficulty = n % 3 === 0 ? 'gritty' : 'standard'; s.world.activeQuest = q.id; if (n % 2) s.story.flags[`approach:${q.id}`] = true;
    const rng = createSeededRng(900 + n), events = [], memory = {}, style = n % 5 === 0 ? 'passive' : n % 2 ? 'prepared' : 'direct'; begin(s, `quest:${q.id}`, { rng, events });
    let state = s, view = E.buildView(s).combat; r.read(start(events), null, view, null);
    for (let i = 0; i < 60 && view; i++) {
      const move = chooseAction(E.buildView(state), memory, style), out = E.resolveAction(state, move, rng); if (!out.result.ok) break;
      turns += 1; if (out.view.combat) r.read(out.events, view, out.view.combat, { id: move.actionId, name: move.actionId, to: move.targetId }); state = out.state; view = out.view.combat;
    }
  }
  r.done(); assert.deepEqual([...r.unread.values()], []); assert.ok(turns > 800, `${turns} turns`);
});
