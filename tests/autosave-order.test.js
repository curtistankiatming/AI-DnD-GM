'use strict';
// A move that was answered is a move that is kept, also on a slow or busy disk
// (a Windows check on 24 December 2026 opened an older fight after a reload).
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path'), net = require('node:net');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.on('error', reject);
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close((e) => (e ? reject(e) : resolve(port))); });
});
async function game(t, disk) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'briarwatch-slow-disk-')), saves = path.join(dir, 'saves');
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--require', path.join(__dirname, 'slow-disk.js'), 'server.js'], { cwd: ROOT, stdio: 'ignore',
    env: { ...process.env, SLOW_DISK: JSON.stringify(disk), HOST: '127.0.0.1', PORT: String(port), SAVE_DIR: saves, AI_CONFIG_PATH: path.join(dir, 'ai.json'), ENV_FILE_PATH: path.join(dir, '.env'),
      ANTHROPIC_API_KEY: '', GAME_ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GAME_OPENAI_API_KEY: '', HOSTED: '', AI_NARRATOR: 'off' } });
  const ended = new Promise((r) => child.once('exit', r));
  t.after(async () => { child.kill(); await ended; await fs.rm(dir, { recursive: true, force: true }); });
  const call = async (route, options) => { const r = await fetch(base + route, { signal: AbortSignal.timeout(10000), ...options }); return { status: r.status, body: await r.json() }; };
  for (let i = 0; i < 160; i++) { try { if ((await call('/api/health')).status === 200) break; } catch {} await new Promise((r) => setTimeout(r, 50)); }
  const post = (route, body) => call(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const start = async () => (await post('/api/session/new', { setup: { name: 'Bram', classId: 'cleric' } })).body;
  const move = async (at) => {
    const { body } = await post('/api/action', { state: at.state, action: { type: 'story-choice', choiceId: at.view.scene.choices.find((c) => !c.disabled).id } });
    assert.equal(body.result.ok, true); return body;
  };
  const load = async (slot = 'autosave') => (await call(`/api/session/load?slot=${slot}`)).body;
  return { call, post, start, move, load, saves };
}

test('a page that is reloaded straight after a move opens that move, however slow the disk is', { timeout: 30000 }, async (t) => {
  const g = await game(t, [0, 600]), moved = await g.move(await g.start());
  const { body } = await g.call('/api/session/list');
  assert.equal(body.saves.length, 1);
  assert.equal(body.saves[0].scene, moved.view.scene.title, 'the list names the scene of the last move');
  assert.equal((await g.load()).state.turnCount, moved.state.turnCount);
});

test('an earlier autosave that takes long never replaces a later one', { timeout: 30000 }, async (t) => {
  const g = await game(t, [500, 0]), moved = await g.move(await g.start());
  await new Promise((r) => setTimeout(r, 900));
  assert.equal((await g.load()).state.turnCount, moved.state.turnCount);
});

test('a save file that is locked for a moment is written all the same', { timeout: 30000 }, async (t) => {
  const g = await game(t, [0, 'EPERM', 'EBUSY', 0, 'EACCES', 0]), moved = await g.move(await g.start());
  assert.equal((await g.load()).state.turnCount, moved.state.turnCount, 'the autosave');
  const saved = await g.post('/api/session/save', { slot: 'by hand', state: moved.state });
  assert.equal(saved.status, 200);
  assert.equal((await g.load('by%20hand')).state.turnCount, moved.state.turnCount, 'a save by hand');
  assert.deepEqual((await fs.readdir(g.saves)).sort(), ['autosave.json', 'by hand.json'], 'nothing is left behind');
});
