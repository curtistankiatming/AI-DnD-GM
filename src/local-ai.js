'use strict';
// Server-side only. Never included in the browser download.
// One AI service for every caller (chat proposals, chat replies and narration).
// It owns the saved settings, a single in-flight request and cancellation, and
// dispatches to a loopback OpenAI-compatible server, the Claude API or the OpenAI API.
const fs = require('node:fs/promises');
const path = require('node:path');
const Profiles = require('./model-profiles');
const { localResponse } = require('./local-http');
const { createClaudeProvider } = require('./claude-ai');
const { createOpenAIProvider } = require('./openai-ai');
const MAX_REPLY_CHARS = 131072;

// owner/concurrency: the open-source game has one player and runs one request
// at a time. A hosted game (src/hosted.js) gives each account its own slot and
// allows up to `concurrency` accounts at once, so one player never blocks the rest.
const SOLO = 'local';
function createLocalAI({ configPath = path.join(__dirname, '../.local-ai.json'), fetchImpl = localResponse, claude = null, openai = null, concurrency = 1 } = {}) {
  const claudeProvider = claude || createClaudeProvider();
  const openaiProvider = openai || createOpenAIProvider();
  // The cloud provider a setting points to, or null for a local model.
  const cloud = c => c.provider === 'claude' ? claudeProvider : c.provider === 'openai' ? openaiProvider : null;
  const active = new Map();

  async function config() {
    try { return Profiles.normalize(JSON.parse(await fs.readFile(configPath, 'utf8'))); }
    catch (e) {
      // A fresh install suggests Claude; nothing runs until the player enables it.
      if (e.code === 'ENOENT') return Profiles.normalize({ provider: 'claude' });
      throw new Error('AI settings could not be read. Save new settings or restore the settings file.');
    }
  }

  async function save(raw) {
    if (active.size) throw new Error('Wait for or cancel the active AI request before changing models.');
    const c = Profiles.normalize(raw);
    await fs.mkdir(path.dirname(configPath), { recursive: true });
    const temp = configPath + '.tmp';
    try { await fs.writeFile(temp, JSON.stringify(c, null, 2) + '\n'); await fs.rename(temp, configPath); }
    finally { await fs.unlink(temp).catch(() => {}); }
    return c;
  }

  // Without an owner, cancels every request (the single local player's).
  function cancel(owner = null) {
    const tickets = owner === null ? [...active.values()] : [active.get(owner)].filter(Boolean);
    for (const t of tickets) { t.cancelled = true; t.controller.abort(); }
    return tickets.length > 0;
  }

  // Runs one request at a time per owner; a slow model never stacks work.
  async function exclusive(timeout, run, owner = SOLO) {
    if (active.has(owner) || active.size >= concurrency) throw new Error(active.has(owner) ? 'The AI is busy. Wait for its current reply instead of starting another request.' : 'The AI game master is busy with other players. Try again in a moment.');
    const ticket = { controller: new AbortController(), cancelled: false };
    active.set(owner, ticket);
    const timer = setTimeout(() => ticket.controller.abort(), timeout);
    try { return await run(ticket.controller.signal); }
    catch (e) {
      if (ticket.controller.signal.aborted) throw new Error(ticket.cancelled ? 'AI request cancelled. Nothing was applied.' : 'The AI reached its configured wait limit. Nothing was applied.');
      throw e;
    } finally { clearTimeout(timer); if (active.get(owner) === ticket) active.delete(owner); }
  }

  async function localJson(c, suffix, body, signal) {
    let res;
    try {
      res = await fetchImpl(c.baseUrl + suffix, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal,
        headers: { 'Content-Type': 'application/json', ...(process.env.LOCAL_AI_TOKEN ? { Authorization: `Bearer ${process.env.LOCAL_AI_TOKEN}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
    } catch (e) {
      if (signal.aborted) throw e;
      if (String(e.message).startsWith('Local ')) throw e;
      throw new Error('Could not complete the local model connection. Check that your compatible local server is running.');
    }
    if (!res.ok) throw new Error(`Local model returned HTTP ${res.status}. Check the selected model and output format; no retry was made.`);
    const raw = await res.text();
    if (signal.aborted) throw new Error('aborted');
    if (raw.length > MAX_REPLY_CHARS) throw new Error('Local model reply exceeded the size limit.');
    try { return JSON.parse(raw); } catch { throw new Error('Local server returned invalid JSON. No game action was applied.'); }
  }

  async function models(raw) {
    const c = Profiles.normalize(raw || await config());
    if (c.provider === 'claude') return [...Profiles.CLAUDE_MODELS];
    if (c.provider === 'openai') {
      if (!openaiProvider.configured()) return [...Profiles.OPENAI_MODELS];
      return exclusive(10000, signal => openaiProvider.models(signal));
    }
    const out = await exclusive(10000, signal => localJson(c, '/models', null, signal));
    if (!Array.isArray(out.data)) throw new Error('Local model list was not in the expected format.');
    return out.data.filter(x => typeof x?.id === 'string').slice(0, 100).map(x => x.id.slice(0, 240));
  }

  async function completeLocal(c, { system, prompt, schema, purpose }, signal) {
    const body = {
      model: c.model, stream: false, temperature: purpose === 'plan' ? 0.1 : 0.5, max_tokens: c.replyTokens,
      messages: c.roles === 'single-user' ? [{ role: 'user', content: system + '\n\n' + prompt }] : [{ role: 'system', content: system }, { role: 'user', content: prompt }]
    };
    if (schema && c.format === 'json-schema') body.response_format = { type: 'json_schema', json_schema: { name: 'game_proposal', strict: true, schema } };
    const started = Date.now();
    const out = await localJson(c, '/chat/completions', body, signal);
    const choice = out.choices?.[0], text = choice?.message?.content;
    if (choice?.finish_reason === 'length') throw new Error('The model reached its output limit before finishing. Increase the reply limit or choose a different profile; no automatic retry was made.');
    if (typeof text !== 'string' || !text.trim()) throw new Error('The model did not return a finished text answer. Reasoning-only output is not treated as a reply.');
    return { text: text.trim(), model: c.model, elapsedMs: Date.now() - started };
  }

  // maxReplyTokens / maxContextChars only ever lower the saved settings (hosted ceilings).
  async function complete(request) {
    const saved = await config();
    if (!saved.enabled) throw new Error('The AI game master is off. Turn it on in Settings, under Game master.');
    const lower = (value, cap) => Number.isInteger(cap) && cap > 0 && (value === -1 || value > cap) ? cap : value;
    const c = { ...saved, replyTokens: lower(saved.replyTokens, request.maxReplyTokens), contextChars: lower(saved.contextChars, request.maxContextChars) };
    const { system, prompt } = request;
    if (typeof system !== 'string' || typeof prompt !== 'string' || system.length + prompt.length > c.contextChars) throw new Error('The turn exceeds the selected context budget. No facts were silently truncated; choose a larger budget or shorten the instructions.');
    return exclusive(c.timeoutMs, signal => cloud(c)
      ? cloud(c).complete(c, request, signal)
      : completeLocal(c, request, signal), typeof request.owner === 'string' && request.owner ? request.owner : SOLO);
  }

  // A tiny request that proves the provider answers. It never touches a game.
  async function test(raw) {
    const c = Profiles.normalize({ ...(raw || await config()), enabled: true });
    const request = { system: 'You are a connection check for a tabletop game. Answer with one short word.', prompt: 'Reply with the word READY.', schema: null, purpose: 'test' };
    const out = await exclusive(Math.min(c.timeoutMs, 45000), signal => cloud(c)
      ? cloud(c).complete({ ...c, effort: 'low', replyTokens: 1024 }, request, signal)
      : completeLocal(c, request, signal));
    return { ok: true, model: out.model, elapsedMs: out.elapsedMs };
  }

  // Narration is optional presentation; it runs only when the player enabled it.
  async function narrationEnabled() {
    try { const c = await config(); return c.enabled && c.narration && (!cloud(c) || cloud(c).configured()); }
    catch { return false; }
  }

  function status(owner = null) { return { busy: owner === null ? active.size > 0 : active.has(owner), claudeKeyConfigured: claudeProvider.configured(), openaiKeyConfigured: openaiProvider.configured() }; }

  return { config, save, models, complete, test, cancel, narrationEnabled, status, manifest: Profiles.manifest };
}
module.exports = { createLocalAI };
