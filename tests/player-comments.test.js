'use strict';
// What a new player asked for (24 December 2026): the first adventure ends in a scene of its own, every chapter won by
// fighting has its own last line, a roll that starts a fight is shown, and every class can pass its trials without one.
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../src/engine'), P = require('../src/progression'), D = require('../src/director'), X = require('../src/expansion');
const { CLASSES, SKILLS, CLUES, STORY_NODES, ENCOUNTERS } = require('../src/content');
const { openPage, inTown, clone } = require('./helpers-page');
const { QUESTS } = X, JOBS = require('../src/data/jobs.json').classes;

const move = (state, action, rng = () => 0.5) => E.resolveAction(state, action, rng);
const choose = (state, choiceId, rng) => move(state, { type: 'story-choice', choiceId }, rng);

// ---------------------------------------------------------------- the end of the first adventure
function vault({ flags = {}, clues = [], items = [], nessa = false } = {}) {
  const s = inTown({ level: 3, done: [] });
  s.story.nodeId = 'bell-vault'; s.world.activeQuest = 'bell'; s.world.onExpedition = true;
  Object.assign(s.story.flags, flags); s.story.clues.push(...clues);
  for (const itemId of items) s.player.inventory.push({ itemId, quantity: 1 });
  if (nessa) assert.ok(require('../src/world').recruit(s, 'nessa', [], E.extensionApi()) !== false);
  return E.normalizeIncomingState(s);
}
// Take one way in the vault and win what is left of it.
function ended(state, choiceId) {
  let out = choose(state, choiceId, () => 0.99);
  assert.equal(out.result.ok, true, out.result.error);
  for (let i = 0; out.state.combat?.active && i < 60; i++) {
    for (const a of out.state.combat.actors) if (a.team === 'enemy') a.hp = Math.min(a.hp, 1);
    const { combat } = E.buildView(out.state), foe = combat.actors.find((a) => a.team === 'enemy' && a.hp > 0);
    const blow = combat.actions.find((a) => !a.disabled && /^attack|weapon/i.test(a.id));
    out = move(out.state, blow ? { type: 'combat', actionId: blow.id, targetId: foe.id } : { type: 'combat', actionId: 'end-turn' }, () => 0.99);
  }
  assert.equal(out.state.story.nodeId, 'ending');
  return out.state;
}
const WAYS = {
  named: [{ clues: ['bell-true-name'], items: ['silver-chime'] }, 'name-the-spirit'],
  ledger: [{ clues: ['sable-payments'], items: ['warden-ledger'] }, 'expose-sable'],
  key: [{ flags: { bindingKey: true } }, 'turn-binding-key'],
  force: [{}, 'attack-final']
};
const scene = (state) => E.buildView(state).scene;

test('the first adventure closes with Sable, the spirit and the bell, and tells each of its four ends in its own way', () => {
  const told = Object.fromEntries(Object.entries(WAYS).map(([way, [setup, choice]]) => [way, scene(ended(vault(setup), choice)).opening]));
  for (const [way, text] of Object.entries(told)) {
    assert.match(text, /^Sable: /m, `${way}: Sable has last words`);
    assert.match(text, /ward-bell rings/, `${way}: the bell rings`);
    assert.match(text, /in chains, for Highpass/, `${way}: where Sable goes`);
    assert.match(text, /Reeve Aveline/, `${way}: somebody is there to meet you`);
    assert.doesNotMatch(text, /thank you/i, 'she says so much later that nobody ever heard her thank them');
  }
  assert.equal(new Set(Object.values(told)).size, 4, 'no two ends read the same');
  assert.match(told.named, /^Aster Vey: .*I know that name/m);
  for (const way of ['ledger', 'key', 'force']) assert.doesNotMatch(told[way], /^Aster Vey: /m, `${way}: nobody has found out her name`);
  for (const way of ['named', 'ledger', 'key']) assert.match(told[way], /Is it still my watch\?/, `${way}: she is free, and asks`);
  assert.match(told.force, /That's lost/); assert.doesNotMatch(told.force, /still my watch|somebody answering/);
  assert.match(told.ledger, /ledger in your hand/); assert.doesNotMatch(told.ledger, /one knee/, 'nobody fought him');
  assert.match(told.key, /bronze key/);
});

test('the closing scene agrees with the Journal', () => {
  for (const [way, [setup, choice]] of Object.entries(WAYS)) {
    const s = ended(vault(setup), choice), journal = scene(s).endingSummary.join(' ');
    assert.equal(/still my watch/.test(scene(s).opening), way !== 'force', way);
    assert.equal(/was freed|is free/.test(journal), way !== 'force', `${way}: ${journal}`);
  }
});

test('only who is there speaks, and a boy who was frightened does not ask you anything', () => {
  const without = ended(vault(WAYS.key[0]), 'turn-binding-key'); without.party = without.party.filter((m) => m.id !== 'maren');
  assert.doesNotMatch(scene(without).opening, /^Maren:/m); assert.match(scene(without).opening, /You tell her it is, if she wants it/);
  const scared = ended(vault({ flags: { tovinFrightened: true } }), 'attack-final');
  assert.match(scene(scared).opening, /steps back from the glass/); assert.doesNotMatch(scene(scared).opening, /^Tovin:/m);
});

test('a save from before this scene still opens on it, and the reward is the same', () => {
  const s = vault(); s.story.flags.spiritFreed = true; s.story.nodeId = 'ending'; // freed, by a way old saves did not write down
  assert.match(scene(E.normalizeIncomingState(s)).opening, /last chain slides off/);
  const before = { gold: s.player.gold, xp: s.player.xp }, out = choose(s, 'report-bell');
  assert.notEqual(out.state.story.nodeId, 'ending'); assert.ok(out.state.world.completed.bell);
  assert.equal(out.state.player.gold - before.gold, 60); assert.ok(out.state.player.xp - before.xp >= 300);
  assert.match(out.state.story.lastOutcome.text + JSON.stringify(out.events), /Nobody promised you this/);
  assert.doesNotMatch(JSON.stringify(out.events), /what was agreed/);
});

// ---------------------------------------------------------------- the end of every other fight
test('every written chapter has its own last line for a fight won', () => {
  const lines = Object.values(QUESTS).map((q) => [q.id, q.fought]);
  assert.ok(lines.length >= 70);
  for (const [id, line] of lines) { assert.ok(line && line.length > 40, id); assert.equal(ENCOUNTERS[`quest:${id}`].fought, line, id); }
  assert.equal(new Set(lines.map(([, l]) => l)).size, lines.length, 'no line is used twice');
  for (const q of Object.values(QUESTS)) assert.notEqual(q.fought, q.objective.successText, q.id);
});

function onlyOneLeft(state) {
  for (const a of state.combat.actors) if (a.team === 'enemy') { a.hp = 0; if (!a.conditions.includes('unconscious')) a.conditions.push('unconscious'); }
  const foe = state.combat.actors.find((a) => a.team === 'enemy'); foe.hp = 1; foe.ac = 1; foe.conditions = [];
  state.combat.currentIndex = state.combat.actors.findIndex((a) => a.id === 'player');
  return foe.id;
}
test('the line is told when the last enemy falls, in a fight already under way in an old save too', () => {
  const s = inTown({ level: 3, done: ['bell'] });
  s.story.nodeId = 'q-road-crisis'; s.world.activeQuest = 'road'; s.world.onExpedition = true;
  const started = choose(E.normalizeIncomingState(s), 'confront').state;
  const old = E.normalizeIncomingState(JSON.parse(JSON.stringify(started))), targetId = onlyOneLeft(old);
  const out = move(old, { type: 'combat', actionId: 'weapon-attack', targetId }, () => 0.99);
  assert.equal(out.result.ok, true, out.result.error);
  assert.ok(out.events.some((e) => e.text === QUESTS.road.fought));
  assert.doesNotMatch(JSON.stringify(out.events), /nobody left to stop you/);
});

// ---------------------------------------------------------------- a roll that starts a fight
function atCrisis(id, classId = 'fighter') {
  const s = inTown({ level: QUESTS[id].level, classId, done: ['bell'], town: QUESTS[id].town });
  s.player.progression.mastery = true; s.story.nodeId = `q-${id}-crisis`; s.world.activeQuest = id; s.world.onExpedition = true;
  return E.normalizeIncomingState(s);
}
// Whatever the dice say, look for a throw that fails.
async function failed(id, options) {
  for (let seed = 1; seed < 60; seed++) {
    const page = await openPage({ ...options, seed }); await page.open(atCrisis(id));
    await page.press(page.$$('[data-choice="resolve"], [data-choice-id="resolve"]')[0]);
    if (page.view.combat?.active) return page;
  }
  throw new Error('nothing failed in sixty tries');
}
for (const phone of [false, true]) test(`a roll that starts a fight is shown on the fight's first page, ${phone ? 'on a phone' : 'on a wide screen'}`, async () => {
  const page = await failed('road', { phone }), log = () => page.text('#combatLog');
  assert.match(log(), /rolled \w+/); assert.match(log(), /needed \d+/); assert.match(log(), /Failure/);
  assert.match(log(), new RegExp(QUESTS.road.peaceful.failure.slice(0, 40)));
  assert.ok(log().indexOf('needed') < log().indexOf(QUESTS.road.peaceful.failure.slice(0, 40)), 'the roll first, then what came of it');
  assert.deepEqual(page.problems, []);
});
test('what somebody says after the failed roll is told as speech, and the crisis is not read out again', async () => {
  const page = await failed('oath', {});
  assert.match(page.text('#combatLog'), /Elske You can't promise it won't happen again/);
  assert.doesNotMatch(page.text('#combatLog'), /You answer her\. It does not take long/);
});
test('a fight you chose starts with its own opening, and no roll', async () => {
  const page = await openPage(); await page.open(atCrisis('road'));
  await page.press(page.$$('[data-choice="confront"], [data-choice-id="confront"]')[0]);
  assert.ok(page.view.combat?.active); assert.equal(page.$$('#combatLog .roll').length, 0);
});

// ---------------------------------------------------------------- trials
function candidate(level, classId, branch, thirdJob) {
  const s = inTown({ level, classId, done: ['bell', 'trial'] });
  Object.assign(s.player.progression, { specialization: branch, thirdJob, mastery: true });
  return E.normalizeIncomingState(s);
}
// The chance of the peaceful way: knowing nothing, and after finding the lead and taking the careful way.
function chances(state, id) {
  const at = (ready) => {
    const s = clone(state); s.story.nodeId = `q-${id}-crisis`; s.world.activeQuest = id; s.world.onExpedition = true;
    if (ready) { s.story.flags[`prepared:${id}`] = s.story.flags[`approach:${id}`] = true; s.story.clues.push(`${id}-evidence`); }
    return E.buildView(s).scene.choices.find((c) => c.id === 'resolve').check;
  };
  return { cold: at(false), ready: at(true) };
}
const fair = ({ cold, ready }, what) => {
  assert.ok(cold.probability >= 10, `${what}: ${cold.probability}% knowing nothing`);
  assert.ok(ready.probability >= 25, `${what}: ${ready.probability}% prepared`);
  assert.ok(ready.probability > cold.probability, `${what}: getting ready helps`);
};
test('every class and branch can pass its job trials without a fight, by something it is trained in', () => {
  for (const classId of Object.keys(CLASSES)) for (const branch of JOBS[classId].branches) for (const [level, third] of [[40, false], [70, true]]) {
    const s = candidate(level, classId, branch.id, third), made = D.commissionTrial(s, null, []), what = `${branch.id} at ${level}`;
    assert.equal(made.ok, true, made.error); assert.equal(made.written, true);
    const c = chances(s, made.questId); fair(c, what);
    const skill = Object.keys(SKILLS).find((k) => SKILLS[k].name === c.cold.skill);
    assert.ok(s.player.skills.includes(skill), `${what}: tested on ${c.cold.skill}, which this class is not trained in`);
  }
});
test('a trial the game master writes is fair too, whatever it asks for', () => {
  for (const classId of Object.keys(CLASSES)) {
    const s = candidate(40, classId, JOBS[classId].branches[0].id, false);
    const check = (skill) => ({ label: 'Do it', skill, alt: '', success: 'It works.', failure: 'It does not.' });
    for (const skill of ['animalHandling', 'history', 'performance'].filter((k) => SKILLS[k])) {
      const t = clone(s), draft = { name: 'A Hard Question', region: 'A hall', brief: 'Answer.', threat: 'A judge.', opening: 'A hall.', clue: 'A lead.', investigate: check('insight'), route: { ...check('athletics'), tools: [] }, crisis: 'Well?', peaceful: check(skill),
        objective: { name: 'The mark', label: 'Take the mark', description: 'Take it.', skill: 'athletics', alt: '', failText: 'Late.', successText: 'Done.' }, foeName: 'The Judge', enemyTheme: 'soldier', after: 'It is over.', decisions: [{ label: 'One', text: 'One.', favors: 'wardens', also: 'trade' }, { label: 'Two', text: 'Two.', favors: 'trade', also: 'wardens' }] };
      const made = D.commissionTrial(t, draft, []); assert.equal(made.ok, true, made.error); assert.equal(made.written, false);
      fair(chances(t, made.questId), `${classId}, ${skill}`);
    }
  }
});
test('the written chapters that only the hero may settle are fair to every class', () => {
  for (const id of ['trial', 'aftermath', 'oath']) for (const classId of Object.keys(CLASSES)) {
    assert.equal(QUESTS[id].peaceful.hero, true, id);
    const s = inTown({ level: QUESTS[id].level, classId, done: ['bell'] }); fair(chances(s, id), `${classId} in ${id}`);
  }
});
test('nothing else got easier: only a peaceful way that is the hero\'s own is fair', () => {
  for (const node of Object.values(STORY_NODES)) for (const c of node.choices || []) if (c.check?.fair) { assert.equal(c.id, 'resolve', node.id); assert.equal(c.check.hero, true, node.id); }
  for (const [id, line] of Object.entries(QUESTS)) if (!line.peaceful.hero) assert.equal(STORY_NODES[`q-${id}-crisis`].choices[0].check.fair, undefined, id);
  assert.ok(CLUES['trial-evidence']);
});

// ---------------------------------------------------------------- what is there when you come back, and when people speak
const order = ['bell', ...Object.values(QUESTS).sort((a, b) => a.level - b.level).map((q) => q.id)];
const arrive = (town, done, flags = {}) => {
  const s = E.createNewGame({ name: 'Rowan', classId: 'fighter' });
  for (const id of done) s.world.completed[id] = { day: 1, quality: 'force' };
  Object.assign(s.story.flags, flags);
  return X.liveLines(s, STORY_NODES['town-' + town].dialogue).map((l) => l.narration || l.text).join('\n');
};

test('a town looks different when you come back to it, the latest thing first', () => {
  const towns = require('../src/data/towns.json'), list = Object.values(towns).filter((t) => t.arrivals);
  assert.deepEqual(list.map((t) => t.id).sort(), ['ashford', 'briarwatch', 'highpass']);
  for (const t of list) {
    const first = arrive(t.id, []);
    assert.ok(first.includes(t.description), `${t.id}: nothing has happened yet`);
    const when = t.arrivals.map((a) => order.indexOf(a.when.done));
    assert.ok(when.every((n) => n >= 0), `${t.id}: every line waits for a real chapter`);
    for (const a of t.arrivals) {
      const { done, flag, notFlag } = a.when, before = order.slice(0, order.indexOf(done) + 1).filter((id) => id === done || !t.arrivals.some((b) => t.arrivals.indexOf(b) < t.arrivals.indexOf(a) && b.when.done === id));
      const seen = arrive(t.id, before, flag ? { [flag]: true } : {});
      assert.ok(seen.includes(a.narrate), `${t.id} after ${done}`);
      assert.ok(!seen.includes(t.description), `${t.id} after ${done}: the first arrival is not told again`);
      if (notFlag) assert.ok(!arrive(t.id, before, { [notFlag]: true }).includes(a.narrate));
    }
  }
});

test('Fenmere remembers who killed Old Snapjaw', () => {
  const s = inTown({ level: 5, done: ['bell', 'road'], town: 'ashford' });
  const told = (flags) => { const g = clone(s); Object.assign(g.story.flags, flags); g.story.nodeId = 'q-marsh-start'; g.world.activeQuest = 'marsh'; return E.buildView(g).scene.opening; };
  assert.notEqual(told({}), told({ special_snapjaw: true }));
  assert.match(told({}), /holding pitchforks/); assert.match(told({ special_snapjaw: true }), /pitchforks are standing in a row/);
  assert.match(told({ special_snapjaw: true }), /since you came back up/);
});

test('a companion talks of their own trouble once its chapter is within reach, and not before', () => {
  const PERSONAL = require('../src/data/personal.json'), talks = (s) => E.buildView(s).world.personal.map((p) => p.companionId);
  const early = inTown({ level: 3, done: ['bell'] });
  assert.deepEqual(talks(early), []);
  assert.equal(move(early, { type: 'personal', companionId: 'orin' }).result.ok, false);
  assert.deepEqual(talks(inTown({ level: 4, done: ['bell', 'road', 'marsh'] })), ['orin']);
  // An older game in which somebody was promised help early keeps the promise.
  const old = clone(early); old.world.personal.maren = { started: true };
  assert.deepEqual(talks(E.normalizeIncomingState(old)), ['maren']);
  // Nothing is lost by waiting: both can be asked and settled long after, so the moves made together are never out of reach.
  let s = inTown({ level: 8, done: ['bell', 'road', 'marsh', 'bridge', 'archive', 'signal'] });
  for (const id of ['orin', 'maren']) {
    const said = move(s, { type: 'personal', companionId: id });
    assert.equal(said.result.ok, true); assert.ok(said.result.outcomeText.includes(PERSONAL[id].promptAfter)); assert.ok(!said.result.outcomeText.includes(PERSONAL[id].prompt), 'it does not ask for what is already done');
    s = move(said.state, { type: 'resolve-personal', companionId: id, choice: 'watchful' }).state;
    assert.equal(s.world.personal[id].rewarded, true);
  }
  assert.deepEqual(E.buildView(s).world.personal.map((p) => p.rewarded), [true, true]);
});

test('what a companion asked is not told again once you have promised, or once it is settled', async () => {
  const PERSONAL = require('../src/data/personal.json');
  let s = inTown({ level: 8, done: ['bell', 'road', 'marsh', 'bridge'] });
  const words = async (state) => { const page = await openPage({ game: clone(state) }); await page.tab('party'); await page.press(page.$('#party-orin')); return page.text('[data-row=personal-orin]'); };
  const told = (text) => text.includes(PERSONAL.orin.prompt) || text.includes(PERSONAL.orin.promptAfter);
  const first = await words(s); assert.ok(told(first)); assert.match(first, /Sit down with Orin/); assert.doesNotMatch(first, /you will help/, 'the bridge is behind you');
  s = move(s, { type: 'personal', companionId: 'orin' }).state;
  assert.ok(!told(await words(s)));
  s = move(s, { type: 'resolve-personal', companionId: 'orin', choice: 'watchful' }).state;
  const after = await words(s); assert.ok(!told(after)); assert.match(after, /Settled/);
});

// ---------------------------------------------------------------- small things on the page
test('the first tip goes away by itself when the first die has been rolled', async () => {
  const game = E.createNewGame({ name: 'Rowan', classId: 'fighter' });
  const first = await openPage({ game });
  assert.ok(first.$('#howToPlay'), 'a new player sees it');
  const check = E.buildView(game).scene.choices.find((c) => c.check && !c.completed);
  await first.press(first.$(`[data-choice-id="${check.id}"]`));
  assert.equal(first.$('#howToPlay'), null);
  assert.equal(first.local.kept.get('briarwatch.howToPlay.v1'), 'seen');
});

test('what a short rest did is said where it was asked for, not over the story', async () => {
  const s = E.createNewGame({ name: 'Rowan', classId: 'fighter' });
  s.story.nodeId = Object.values(STORY_NODES).find((n) => n.safeRest && n.id.startsWith('q-')).id; s.world.activeQuest = 'road'; s.world.onExpedition = true; s.world.completed.bell = { day: 1 }; s.player.hp = 3;
  const page = await openPage({ game: E.normalizeIncomingState(s) });
  await page.press(page.$('#shortRestBtn'));
  assert.match(page.text('[data-row=asides]'), /short rest/);
  assert.doesNotMatch(page.text('#toastRegion'), /short rest/);
});

test("Kell's Bridge is shown and named on the pages that happen there", () => {
  const Places = require('../public/places');
  const shown = (id) => { const n = STORY_NODES[id]; return [Places.place({ scene: { id, title: n.title, location: n.location }, world: { activeQuest: 'southroad', bellComplete: true } }).scene, n.location]; };
  assert.deepEqual(shown('q-southroad-start')[0], 'briarwatch'); assert.match(shown('q-southroad-start')[1], /^Briarwatch/);
  for (const id of ['q-southroad-approach', 'q-southroad-crisis', 'q-southroad-after', 'scene-southroad-camp-fire']) assert.equal(shown(id)[0], 'bridge', id);
  for (const id of ['q-southroad-crisis', 'q-southroad-after']) assert.match(shown(id)[1], /Kell's Bridge/, id);
});
