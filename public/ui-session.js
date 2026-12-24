/* UI-only session safety. No model calls or changes to game/save schemas. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BriarwatchSession = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  function snapshot(value) {
    function stable(x) {
      if (Array.isArray(x)) return x.map(stable);
      if (!x || typeof x !== 'object') return x;
      return Object.fromEntries(Object.keys(x).sort().filter(k => k !== 'updatedAt').map(k => [k, stable(x[k])]));
    }
    return JSON.stringify(stable(value));
  }
  function sameCampaign(a, b) {
    // Older saves lacking creation identity are deliberately not assumed equal.
    return Boolean(a?.createdAt && b?.createdAt && a.createdAt === b.createdAt &&
      a.campaignId === b.campaignId && a.player?.name === b.player?.name &&
      a.player?.classId === b.player?.classId &&
      (a.publicTest?.mode || 'campaign') === (b.publicTest?.mode || 'campaign'));
  }
  function slotName(raw, state) {
    let s = String(raw || '').trim().replace(/\.json$/i, '');
    const sandbox = state?.publicTest?.mode === 'sandbox';
    if (sandbox && !s.toLowerCase().startsWith('sandbox-')) s = 'sandbox-' + s;
    if (!sandbox && s.toLowerCase().startsWith('sandbox-')) throw new Error('Names that begin with “sandbox-” are kept for practice heroes. Choose another one.');
    if (!/^[a-z0-9][a-z0-9 _-]{0,47}$/i.test(s) || s !== s.trim() || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(s))
      throw new Error('A save name can hold letters, numbers, spaces and dashes, up to 48. A few words, such as “con”, are not allowed.');
    if (/^(sandbox-)?autosave$/i.test(s)) throw new Error('The game writes the autosave itself. Give your copy another name.');
    return s;
  }
  // What a typed name becomes as a file: plain letters, numbers, spaces and dashes.
  const fileName = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9_-]+/gi, ' ').replace(/^[\s_-]+/, '').slice(0, 40).trim();
  // "Rowan", then "Rowan 2": a name that is free, and that a player can tell from the others.
  function freeSlot(state, saves = []) {
    const mark = state?.publicTest?.mode === 'sandbox' ? 'sandbox-' : '', taken = new Set((saves || []).map(s => s.slot.toLowerCase()));
    let name = fileName(state?.player?.name) || 'My story';
    try { slotName(name, null); } catch { name = 'My story'; } // a hero called "Con" or "Autosave"
    for (let n = 1; ; n++) { const next = n === 1 ? name : `${name} ${n}`; if (!taken.has((mark + next).toLowerCase())) return next; }
  }
  function continueSave(saves, previous) {
    const available = saves.filter(s => !s.corrupted);
    return available.find(s => s.slot === previous) || available.find(s => !s.slot.startsWith('sandbox-')) || available[0] || null;
  }
  function emptyChoices(view) {
    if (view.combat?.active) return 'Pick an enemy and a move.';
    if (view.chat?.road?.present) return 'Choose what to do about the medicine wagon.';
    if (view.chat?.courier?.active && view.chat?.courierAvailable) return 'Choose what to do about the courier.';
    if (view.scene.defeat) return 'Go back to town to recover, or load a saved game.';
    if (view.scene.ending) return 'The chapter has reached its epilogue.';
    return 'There is nothing to choose on this page just now. The town and your journal are open to you.';
  }
  function describeSave(s) {
    const name = /^(sandbox-)?autosave$/i.test(s.slot) ? 'the autosave' : `“${s.slot}”`;
    return s.corrupted ? `${name}, which can’t be read,` : `${s.playerName}, level ${s.level}, ${s.scene} (${name})`;
  }
  function create(env) {
    let sourceSlot = null, activeSlot = null, savedSnapshot = null, activeDiskSnapshot = null, working = false, saves = [];
    const preferences = {
      get() { try { return env.storage()?.getItem('dnd-ai-gm-v4-last-slot'); } catch { return null; } },
      set(slot) { try { env.storage()?.setItem('dnd-ai-gm-v4-last-slot', slot); } catch { /* Saved file remains successful even if preference storage fails. */ } }
    };
    const current = () => env.state();
    const dirty = () => Boolean(current() && snapshot(current()) !== savedSnapshot);
    const hasDraft = () => Boolean(env.draft().trim());
    const changed = () => env.changed?.({activeSlot, dirty: dirty(), saves, continueSave: continueSave(saves, preferences.get())});
    async function request(route, options) {
      const {response, payload} = await env.api(route, options);
      if (!response.ok) throw new Error(payload.error || 'The operation did not complete.');
      return payload;
    }
    async function list() {
      const out = await request('/api/session/list');
      if (!Array.isArray(out.saves)) throw new Error('The save list could not be read. No save was changed.');
      saves = out.saves; changed(); return saves;
    }
    async function run(fn) {
      if (working || env.busy()) return false;
      working = true; env.setBusy(true);
      try { return await fn(); }
      catch (e) { env.notify(e.message, 'bad'); return false; }
      finally { working = false; env.setBusy(false); changed(); }
    }
    function adopt(payload, options = {}) {
      const {slot = null, loaded = false} = options;
      env.activate(payload);
      const rolling = /^(sandbox-)?autosave$/i.test(slot || '');
      sourceSlot = slot;
      activeSlot = rolling ? null : slot;
      savedSnapshot = loaded ? snapshot(current()) : null;
      activeDiskSnapshot = loaded && !rolling ? snapshot(payload.state) : null;
      env.slot(activeSlot || freeSlot(current(), saves));
      env.clearDraft();
      if (slot) preferences.set(slot);
      else if (options.rollingSlot) preferences.set(options.rollingSlot);
      changed();
    }
    // A move was played and the server (or this browser) wrote the rolling autosave:
    // Continue now means that autosave, not the save that was loaded before the move.
    function played(rollingSlot) {
      if (!rollingSlot || !current() || current().publicTest?.mode === 'sandbox') return;
      preferences.set(rollingSlot); changed();
    }
    async function write(rawSlot) {
      if (!current()) return false;
      let slot = slotName(rawSlot, current());
      const fresh = await list();
      const found = fresh.find(s => s.slot.toLowerCase() === slot.toLowerCase());
      if (found) {
        slot = found.slot; // Honour actual stored spelling on all operating systems.
        let existing = null;
        if (!found.corrupted) existing = await request('/api/session/load?slot=' + encodeURIComponent(slot));
        const same = sameCampaign(existing?.state, current());
        const externalChange = activeDiskSnapshot && existing && snapshot(existing.state) !== activeDiskSnapshot;
        if (slot !== activeSlot || !same || externalChange) {
          const choice = await env.ask({title: 'Replace this saved game?',
            message: `${describeSave(found)} would be replaced by ${current().player.name} as you are now. ${externalChange ? 'That save has changed since you opened it, perhaps in another window. ' : ''}To keep both, cancel and save under another name.`,
            choices: [['cancel', 'Cancel'], ['replace', 'Replace it']]});
          if (choice !== 'replace') return false;
        }
      }
      const receipt = await request('/api/session/save', {method: 'POST', body: JSON.stringify({slot, state: current()})});
      if (receipt.status !== 'saved' || typeof receipt.slot !== 'string') throw new Error('The game was not saved. Keep this page open and try again.');
      activeSlot = receipt.slot; sourceSlot = activeSlot; savedSnapshot = snapshot(current()); activeDiskSnapshot = savedSnapshot;
      env.slot(activeSlot); preferences.set(activeSlot); env.notify(`Saved as “${activeSlot}”.`, 'good'); changed();
      // A list/preference failure after a successful write is not a failed save.
      try { await list(); } catch (e) { env.notify('Saved. The list of saves could not be refreshed just now.', 'warning'); }
      return true;
    }
    async function leave(label) {
      if (!current() || (!dirty() && !hasDraft())) return true;
      const choice = await env.ask({title: `Before ${label}`,
        message: !dirty() ? 'You have typed a message and not sent it. It would be lost.' : env.autosaved?.() ? `${current().player.name}’s latest moves are only in the autosave, and the next game writes over it. Keep a saved copy?` : `${current().player.name}’s latest moves are not saved yet.`,
        choices: [['cancel', 'Cancel'], ['save', 'Keep a copy and go on'], ['discard', 'Go on without a copy']]});
      if (choice === 'save') return await write(activeSlot || env.slot());
      return choice === 'discard';
    }
    return {
      dirty, hasDraft, changed, list, played,
      status: () => ({activeSlot, dirty: dirty(), working, saves: [...saves], continueSave: continueSave(saves, preferences.get())}),
      save: raw => run(() => write(raw === undefined ? env.slot() : raw)),
      quickSave: () => run(() => write(activeSlot || env.slot())),
      replace: (loader, options = {}) => run(async () => {
        if (!await leave(options.label || 'replacing this campaign')) return false;
        // New browser campaigns replace their rolling autosave even from the home screen.
        if (!current() && options.rollingSlot && (await list()).some(s => s.slot === options.rollingSlot)) {
          const answer = await env.ask({title: 'Replace your autosave?', message: 'A new story writes over the autosave. Your named saves are not touched.', choices: [['cancel', 'Cancel'], ['replace', 'Start the new story']]});
          if (answer !== 'replace') return false;
        }
        const payload = await loader();
        if (!payload?.state || !payload?.view || payload.result?.ok === false) throw new Error('The new story could not be opened. Your game is still here.');
        adopt(payload, options); return true;
      }),
      load: slot => run(async () => {
        // Read/validate the target first; a corrupt or missing file never discards current progress.
        let payload = await request('/api/session/load?slot=' + encodeURIComponent(slot));
        if (!payload?.state || !payload?.view) throw new Error('This save could not be loaded.');
        if (!await leave('loading another save')) return false;
        // Save-and-continue may have updated this same target; never adopt the stale preflight copy.
        payload = await request('/api/session/load?slot=' + encodeURIComponent(slot));
        if (!payload?.state || !payload?.view) throw new Error('This save could not be loaded.');
        adopt(payload, {slot, loaded: true}); env.notify(/^(sandbox-)?autosave$/i.test(slot) ? 'Picked up where you left off.' : `Loaded “${slot}”.`, 'good'); return true;
      }),
      delete: slot => run(async () => {
        const found = (await list()).find(s => s.slot === slot);
        if (!found) throw new Error('That save is already gone.');
        const answer = await env.ask({title: 'Delete this saved game?', message: `${describeSave(found)} would be gone for good.${activeSlot === slot ? ' The game you are playing stays open.' : ''}`, choices: [['cancel', 'Keep it'], ['delete', 'Delete it']]});
        if (answer !== 'delete') return false;
        const out = await request('/api/session/delete?slot=' + encodeURIComponent(slot), {method: 'DELETE'});
        if (out.status !== 'deleted') throw new Error('The save could not be deleted.');
        if (activeSlot === slot || sourceSlot === slot) { sourceSlot = null; activeSlot = null; savedSnapshot = null; activeDiskSnapshot = null; env.slot(freeSlot(current(), saves.filter(s => s.slot !== slot))); }
        env.notify('Deleted.', 'neutral'); await list(); return true;
      })
    };
  }
  return {snapshot, sameCampaign, slotName, fileName, freeSlot, continueSave, emptyChoices, create};
});
