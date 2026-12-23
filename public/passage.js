/* Turns one resolved turn into something to read: the dice, the small results, and the prose.
 * Pure text work on what the engine returned. Nothing here changes a fact. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BriarwatchPassage = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const short = name => String(name || '').replace(/^Sister /, '').split(' ')[0];
  // "Orin Stoneward: “We hold here.”" said on its own is a line of speech.
  const SPEECH = /^((?:[A-Z][\w'’.-]*)(?: (?:[A-Z][\w'’.-]*|of|the|van|de)){0,4}): [“"]([\s\S]+)[”"]$/;
  function line(text) { const m = SPEECH.exec(text.trim()); return m ? { speaker: m[1], text: `“${m[2]}”` } : { narration: text.trim() }; }

  // One d20 roll, ready to show. `foes` are the names of the enemies in the fight: their hit is bad news.
  function roll(event, foes = []) {
    const r = event.roll || {}, text = String(event.text || '');
    if (!Number.isFinite(r.natural) || !Number.isFinite(r.total)) return null;
    const needs = Number.isFinite(r.dc) ? r.dc : Number.isFinite(r.ac) ? r.ac : null;
    const attack = typeof r.hit === 'boolean', foe = attack && foes.some(n => text.startsWith(n + ' '));
    const actor = r.actor || (/^(.{1,40}?) (?:rolled|uses|attacks)\b/.exec(text) || [])[1] || '';
    const passed = attack ? r.hit : needs !== null ? r.total >= needs : event.tone === 'good';
    const ok = attack ? r.hit : event.tone === 'good' ? true : event.tone === 'bad' ? false : passed;
    const what = r.checkName || (/ uses ([^:]+):/.exec(text) || [])[1] || (attack ? 'Attack' : 'Roll');
    // With advantage or disadvantage two dice were thrown and one was kept.
    const rolls = Array.isArray(r.rolls) && r.rolls.length > 1 ? r.rolls.slice() : [r.natural];
    const spare = rolls.length > 1 ? rolls.filter((_, i) => i !== rolls.indexOf(r.natural)) : [];
    return { actor, who: r.actorId === 'player' ? 'You' : short(actor), hero: r.actorId === 'player', what, natural: r.natural, spare, mode: r.mode || 'normal', bonus: Number(r.bonus || 0), total: r.total, needs, attack,
      ok, critical: Boolean(r.critical), word: attack ? (r.critical && r.hit ? 'Critical hit' : r.hit ? 'Hit' : 'Miss') : ok ? 'Success' : 'Failure', tone: foe ? (r.hit ? 'bad' : 'good') : ok ? 'good' : 'bad', text };
  }

  // Plain wording for the engine's one-line results.
  const plain = t => flat(t).replace(/\bd20 /g, '').replace(/ vs DC /g, ' against ').replace(/ vs AC /g, ' against armour ').replace(/ vs /g, ' against ').replace(/\.$/, '');

  function compose({ text = '', events = [], lastOutcome = null, heading = '', foes = [] } = {}) {
    const rolls = [], notes = [], seen = events.filter(e => e && e.text && e.type !== 'story');
    let rest = flat(text);
    const drop = part => { const p = flat(part); if (p && rest.includes(p)) { rest = flat(rest.replace(p, ' ')); return true; } return false; };
    // The scene's own words keep their shape: paragraphs, and who says what.
    const scene = lastOutcome && flat(lastOutcome.text), at = scene ? rest.indexOf(scene) : -1;
    let before = rest, after = '', told = [];
    if (at >= 0) {
      before = rest.slice(0, at); after = rest.slice(at + scene.length);
      told = Array.isArray(lastOutcome.dialogue) && lastOutcome.dialogue.length
        ? lastOutcome.dialogue.map(l => l.narration ? { narration: l.narration } : { speaker: l.speaker, speakerId: l.speakerId || '', text: String(l.text || '') })
        : String(lastOutcome.text).split(/\n+/).filter(p => p.trim()).map(line);
    }
    const trim = chunk => { rest = flat(chunk); for (const e of seen) drop(e.text); if (heading) drop(heading); return rest.replace(/^[\s.]+(?=[A-Z“])/, ''); };
    let lead, tail;
    if (at >= 0) { lead = trim(before); tail = trim(after); }
    else {
      // The game master's own prose: keep its paragraphs, and leave out only lines the chips repeat word for word.
      lead = ''; tail = '';
      told = String(text).split(/\n+/).map(p => { let q = p.trim(); for (const e of seen) q = q.split(String(e.text)).join(' '); if (heading) q = q.split(heading).join(' '); return flat(q); }).filter(Boolean).map(line);
    }
    for (const e of seen) {
      const r = e.type === 'roll' ? roll(e, foes) : null;
      if (r) rolls.push(r); else if (!(lastOutcome && flat(lastOutcome.text) === flat(e.text))) notes.push({ type: e.type, tone: e.tone || 'neutral', text: plain(e.text) });
    }
    return { rolls, notes, lines: [...(lead ? [line(lead)] : []), ...told, ...(tail ? [line(tail)] : [])] };
  }
  return { compose, roll, plain, flat, short, line };
});
