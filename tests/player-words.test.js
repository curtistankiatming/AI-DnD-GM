'use strict';
// The rules' own words stay behind the page. Curtis's players are told "a good roll" and "the task", never "a
// successful objective check" (separate review of the redesign, 23 December 2026: such sentences were still on the
// story page at the end of every chapter). Two readings: every page along a walk through the first two books, and
// every sentence written for a chapter's choices, hidden books included.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { openPage, inTown } = require('./helpers-page'), { chooseAction } = require('./player-policy');
const E = require('../src/engine'), { STORY_NODES } = require('../src/content'), { QUESTS, PERSONAL, SIDE_JOBS } = require('../src/expansion');

const RULES = new RegExp([
  'DCs?', 'AC', 'encounters?', 'non-?combat', '(?:combat-)?objectives?', 'expeditions?', 'advancement', 'spell attacks?', 'spell save',
  'successful (?:actions?|checks?)', 'approach advantage', 'resolutions?', 'resolve[sd]?', 'committing', 'established', 'mechanics?', 'proficien\\w+',
  'resources?', 'hit points', 'initiative', 'modifiers?', 'preparations?', 'opposition', 'is capped', 'is consumed', 'deterministic', 'authored',
  'undefined', 'null'
].map((w) => `\\b${w}\\b`).join('|') + '|\\bNaN\\b|\\[object');
const RULES_ANY = new RegExp(RULES.source, 'i');
// Story, not rules: said by people, or the name of a skill.
const STORY = [/another failed expedition/g, /Shared Resolve/g, /firms the wearer’s resolve/g];
function rulesWord(text) {
  const t = STORY.reduce((s, re) => s.replace(re, ''), String(text || ''));
  const m = RULES_ANY.exec(t); if (!m) return '';
  return /^(nan|ac|dcs?)$/i.test(m[0]) && !RULES.test(t) ? '' : m[0]; // "Nan" is a person
}

// Every piece of text that stands on the page under `root`, each once.
function sentences(page, selector) {
  const root = page.$(selector); if (!root) return [];
  return [root, ...root.querySelectorAll('*')].filter((n) => !n.hidden && n.childNodes.some((c) => c.nodeType === 3 && c.nodeValue.trim())).map((n) => page.text(n)).filter(Boolean);
}
const PLACES = (view) => [
  ['prepare', ['board', 'inn', 'outfitter', 'smith', 'companions', 'storage', 'road', 'records']],
  ['party', ['', 'growth', 'pack', ...view.party.map((a) => a.id)]],
  ['journal', ['story', 'choices', 'known', 'people', 'quests']]
];
async function walk({ game, style, seed, until = () => false, most }) {
  const page = await openPage({ game, seed }), memory = {}, found = new Map(), seen = new Set();
  const look = (selector, where) => { for (const text of sentences(page, selector)) { if (seen.has(text)) continue; seen.add(text); const word = rulesWord(text); if (word) found.set(text, `${where}, "${word}": ${text.slice(0, 240)}`); } };
  let steps = 0, visited = '';
  for (; steps < most && !until(page.view); steps++) {
    const view = page.view, action = chooseAction(view, memory, style); if (!action || action.error) break;
    look('#workspace-adventure', `story page, ${view.scene.id}`); look('#toastRegion', 'message');
    const town = view.world?.town ? `${view.world.town.id}:${view.player.level}` : '';
    if (town && town !== visited) {
      visited = town;
      for (const [tab, parts] of PLACES(view)) for (const part of parts) { page.run(`Game.go(${JSON.stringify(tab)}, { part: ${JSON.stringify(part)} })`); look(`#workspace-${tab}`, `${tab} page, ${part || 'you'}, ${town}`); }
      page.run("Game.go('adventure')");
    }
    const sent = page.run(`Game.send(${JSON.stringify(action)})`); await page.settle();
    // A step that cannot be taken back is asked about first.
    const dialog = page.dialog(); if (dialog) { look('dialog[open]', 'question'); const yes = dialog.querySelector('button[value=confirm]'); if (yes) await page.press(yes); }
    await sent;
    assert.deepEqual(page.problems, [], `step ${steps}, ${JSON.stringify(action)}`);
  }
  return { found: [...found.values()], steps, read: seen.size, view: page.view };
}
const past = (id) => (view) => view.world.completed.some((q) => q.id === id);

// The page's own timers do not keep Node running.
async function awake(play) { const clock = setInterval(() => {}, 1000); try { await play(); } finally { clearInterval(clock); } }

test('no page of the first book says anything in the rules\' own words', () => awake(async () => {
  for (const [classId, style, seed] of [['fighter', 'prepared', 301], ['wizard', 'direct', 303]]) {
    const done = await walk({ game: E.createNewGame({ name: 'Rowan', classId }), style, seed, until: past('trial'), most: 600 });
    assert.ok(done.view.world.completed.some((q) => q.id === 'trial'), `the ${classId} should get to the end of the trial, and stopped after ${done.steps} steps at level ${done.view.player.level}`);
    assert.ok(done.read > 400, `only ${done.read} sentences were read`);
    assert.deepEqual(done.found, []);
  }
}));

test('nor does any page for a hero with a second job, on the way through the second book', () => awake(async () => {
  const first = Object.values(QUESTS).filter((q) => q.level <= 10).map((q) => q.id);
  for (const [classId, seed] of [['rogue', 311], ['cleric', 312]]) {
    const done = await walk({ game: inTown({ classId, level: 20, town: 'highpass', done: ['bell', ...first] }), style: 'prepared', seed, most: 110 });
    assert.ok(done.steps > 60 && done.view.progression.job.branch, `${classId}: ${done.steps} steps`);
    assert.deepEqual(done.found, []);
  }
}));

test('no choice, task or ending written for any chapter uses the rules\' own words', () => {
  const found = [], read = (where, text) => { const word = rulesWord(text); if (word) found.push(`${where}, "${word}": ${text}`); };
  for (const [id, node] of Object.entries(STORY_NODES)) {
    read(`${id} heading`, `${node.title}. ${node.objective}`);
    for (const c of node.choices || []) for (const key of ['label', 'labelNoLead', 'description', 'lockedText']) read(`${id}, ${c.id} ${key}`, c[key]);
  }
  for (const [id, q] of Object.entries(QUESTS)) {
    for (const key of ['name', 'brief', 'threat', 'clue', 'climbText']) read(`${id} ${key}`, q[key]);
    for (const key of ['name', 'label', 'description', 'failText', 'successText']) read(`${id} task ${key}`, q.objective?.[key]);
  }
  for (const [id, p] of Object.entries(PERSONAL)) for (const key of ['name', 'prompt', 'goal', 'reward', 'resolution']) read(`${id} ${key}`, p[key]);
  for (const [id, j] of Object.entries(SIDE_JOBS)) for (const key of ['name', 'brief']) read(`${id} ${key}`, j[key]);
  assert.deepEqual(found, []);
});

// "Sable" was once suggested to new players: the man they are about to fight.
test('no name suggested for a new hero belongs to somebody in the story', async () => {
  const page = await openPage(), offered = new Set(), box = () => page.$('#setupName').value;
  await page.press(page.$('#titleNewBtn')); offered.add(box());
  for (let i = 0; i < 60; i++) { await page.press(page.$('#surpriseNameBtn')); offered.add(box()); }
  assert.ok(offered.size >= 15, `only ${offered.size} names were offered`);
  const folder = path.join(__dirname, '../src'), told = fs.readdirSync(folder, { recursive: true }).map(String).filter((f) => /\.(json|js)$/.test(f)).map((f) => fs.readFileSync(path.join(folder, f), 'utf8'));
  const story = new Set(told.join(' ').match(/\b[A-Z][a-zà-ÿ]+\b/g));
  assert.ok(story.has('Sable') && story.has('Tamsin')); // the test reads the cast
  assert.deepEqual([...offered].filter((name) => story.has(name)), []);
});
