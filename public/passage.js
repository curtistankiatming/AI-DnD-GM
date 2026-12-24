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
    const attack = typeof r.hit === 'boolean', foe = foes.some(n => text.startsWith(n + ' '));
    const actor = r.actor || (/^(.{1,40}?) (?:rolled|uses|attacks|(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) save)\b/.exec(text) || [])[1] || '';
    const passed = attack ? r.hit : needs !== null ? r.total >= needs : event.tone === 'good';
    const ok = attack ? r.hit : foe ? passed : event.tone === 'good' ? true : event.tone === 'bad' ? false : passed;
    // Outside a story check the engine names a roll only in its sentence: "Orin uses War Mace: …", "Goblin Dexterity save: …".
    const save = /^(.{1,40}?) ((?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) save|death save)\b/i.exec(text);
    const what = r.checkName || (/ uses ([^:]+):/.exec(text) || [])[1] || (save ? save[2] : attack ? 'an attack' : 'the dice');
    // With advantage or disadvantage two dice were thrown and one was kept.
    const rolls = Array.isArray(r.rolls) && r.rolls.length > 1 ? r.rolls.slice() : [r.natural];
    const spare = rolls.length > 1 ? rolls.filter((_, i) => i !== rolls.indexOf(r.natural)) : [];
    return { actor, who: r.actorId === 'player' ? 'You' : short(actor), hero: r.actorId === 'player', what, natural: r.natural, spare, mode: r.mode || 'normal', bonus: Number(r.bonus || 0), total: r.total, needs, attack,
      ok, critical: Boolean(r.critical), word: attack ? (r.critical && r.hit ? 'Critical hit' : r.hit ? 'Hit' : 'Miss') : ok ? 'Success' : 'Failure', tone: foe ? (ok ? 'bad' : 'good') : ok ? 'good' : 'bad', text };
  }

  // Plain wording for the engine's one-line results.
  const plain = t => flat(t).replace(/\bd20 /g, '').replace(/ vs DC /g, ' against ').replace(/ vs AC /g, ' against armour ').replace(/ vs /g, ' against ').replace(/\.$/, '');
  // The rules' own words, in the player's. Everything the engine says about an item, a skill or a result goes through this.
  const PLAIN = [[/\+(\d+) spell save DC\b/g, 'spells $1 harder to resist'], [/\bArmor Class\b/g, 'armour'], [/\barmor\b/g, 'armour'], [/\bAC\b/g, 'armour'], [/\+?(\d+) maximum HP\b/g, '$1 more health'], [/\bmaximum HP\b/g, 'health'], [/\btemporary HP\b/g, 'temporary health'], [/\bhit points\b/g, 'health'], [/\bHit points\b/g, 'Health'], [/\bHP\b/g, 'health'],
    [/ spell attack bonus\b/g, ' to hit with spells'], [/\bspell save DC\b/g, 'to how hard your spells are to resist'], [/\bsave DCs\b/g, 'how hard spells are to resist'], [/\bhas advantage\b/g, 'rolls two dice and keeps the better'], [/\bhave advantage\b/g, 'roll two dice and keep the better'], [/\bgains advantage\b/g, 'rolls two dice and keeps the better'], [/\bhas disadvantage\b/g, 'rolls two dice and keeps the worse'], [/\bwith advantage\b/g, 'rolling two dice and keeping the better'], [/\bimposing disadvantage on\b/g, 'leaving it the worse of two dice on'], [/\bdisadvantage on\b/g, 'the worse of two dice on'], [/\badvantage on\b/g, 'the better of two dice on'],
    [/\bcombat-objective checks\b|\bobjective checks\b/g, 'rolls for the task of a fight'], [/\bset skill ([^:]+): /g, 'the skill $1: '], [/ \u2192 /g, ' to '], [/ · /g, ', ']];
  const words = t => PLAIN.reduce((s, [from, to]) => s.replace(from, to), String(t || '').trim());

  const LOOT = /^(?:You receive|Gained|In .+? you find) (?:(\d+) × )?(.+?)(?: \((Common|Uncommon|Rare|Epic|Legendary)\))?\.(?:\s|$)/i;
  // A reward's rules are read where it is worn. The page says what was won.
  const brief = e => { const won = e.type === 'item' && /^(?:You receive|In .+? you find) .+? \((?:Common|Uncommon|Rare|Epic|Legendary)\)\./.exec(e.text); return won ? `${won[0]} It is in your pack` : e.text; };
  const TITLES = { objective: 'You did it', setback: 'The fight is over', defeat: 'The fight is lost', retreat: 'You got away' };
  // The end of a fight, in one strip. `fight` is the engine's own word on it (result.fight). The page counts `gained`
  // from the hero before and after, so the sums are the real ones whatever they were called on the way.
  function ending(events, fight, gained) {
    const loot = [];
    for (const e of events) {
      const m = e.type === 'item' && LOOT.exec(e.text); if (!m) continue;
      const had = loot.find(x => x.name === m[2]), count = Number(m[1] || 1);
      if (had) had.count += count; else loot.push({ name: m[2], rarity: (m[3] || '').toLowerCase(), count });
    }
    return { name: fight.name || '', kind: fight.kind, hurt: fight.result === 'defeat' ? [] : gained.hurt || [], won: !['defeat', 'retreat', 'practice'].includes(fight.result), title: fight.result === 'practice' ? 'Practice is over' : fight.kind === 'bounty' && !['defeat', 'retreat'].includes(fight.result) ? 'Bounty claimed' : TITLES[fight.result] || 'Victory',
      xp: Math.max(0, gained.xp || 0), gold: gained.gold || 0, loot };
  }
  // The party returns to a town it knows: one sentence says so, and the town is not described all over again.
  function homecoming(events, fight, { gold = 0, place = 'town', at = 'in' }) {
    const lost = gold < 0 ? `${(-gold).toLocaleString('en-US')} gold` : '';
    if (fight.result === 'practice') return "Everyone's health, skills and supplies are as they were before.";
    if (fight.kind === 'bounty') {
      if (['defeat', 'retreat'].includes(fight.result)) return `You limp home to ${place} without the bounty.${lost ? ` Patching everyone up costs ${lost}.` : ''} You keep everything else.`;
      const cap = events.map(e => /No more XP for now: (.+)$/.exec(e.text || '')).find(Boolean)?.[1];
      return `You are back in ${place}, and the board pays what it promised.${cap ? ` ${cap[0].toUpperCase()}${cap.slice(1)}` : ''}`;
    }
    return `You are back ${at} ${place}.${lost ? ` Getting away cost you ${lost}.` : ''} You keep everything else. The fight is still there: rest first, then go back to it.`;
  }
  function afterFight({ text, events, lastOutcome, heading, fight, gained }) {
    const since = events.slice(fight.from || 0), end = ending(since, fight, gained);
    const back = ['practice', 'bounty'].includes(fight.kind) || (fight.result === 'retreat' && fight.kind !== 'special');
    const kept = since.filter(e => !['xp', 'heal', 'rest', 'practice', 'warning'].includes(e.type) && !(e.type === 'item' && LOOT.test(e.text)) && !(e.type === 'reward' && fight.kind === 'bounty'));
    // The game's own words for the scene, or the game master's telling of all of it.
    const own = lastOutcome && flat(text).includes(flat(lastOutcome.text));
    const page = compose({ text: back ? '' : own ? lastOutcome.text : text, events: kept, lastOutcome: back ? null : lastOutcome, heading });
    const told = n => ['objective', 'combat'].includes(n.type);
    return { rolls: [], notes: page.notes.filter(n => !told(n)), fight: end,
      lines: back ? [{ narration: homecoming(since, fight, gained) }] : [...(own ? page.notes.filter(told).map(n => ({ narration: `${n.text}.` })) : []), ...page.lines] };
  }

  function compose({ text = '', events = [], lastOutcome = null, heading = '', foes = [], fight = null, gained = {} } = {}) {
    if (fight) return afterFight({ text, events, lastOutcome, heading, fight, gained });
    const rolls = [], notes = [], seen = events.filter(e => e && e.text && e.type !== 'story');
    // What the game has to say about itself (the written story is over, and how to go on) comes last, and small.
    const aside = events.filter(e => e && e.aside && e.text).map(e => e.text);
    for (const a of aside) text = String(text).split(a).join(' ');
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
      if (r) rolls.push(r); else if (!(lastOutcome && flat(lastOutcome.text) === flat(e.text))) notes.push({ type: e.type, tone: e.tone || 'neutral', text: words(plain(brief(e))) });
    }
    return { rolls, notes, ...(aside.length ? { aside } : {}), lines: [...(lead ? [line(lead)] : []), ...told, ...(tail ? [line(tail)] : [])] };
  }
  return { compose, roll, plain, words, flat, short, line };
});
