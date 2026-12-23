"use strict";
/* The party screen, and the words for things.
 *
 * window.BriarwatchItems describes any item, from the pack or from a shop, in plain words. The town screen uses it too.
 *   row(item, { key, count, name, note, does, doing, open, data })
 *                        -> <article class="thing" data-row=key>: icon, name, one line of effects, a note, and at the right `doing`.
 *                           key    names the row; the answer to a press inside it appears in it. Default "thing-<id>".
 *                           count  how many ("×3" after the name). name: other words for the name. does: other words for the effects line.
 *                           note   a line under the effects. Default: who it suits best (suits(item)). false for none.
 *                           doing  what stands at the right: a price, a button, or a list of both.
 *                           open   a function; the name becomes a button that covers the whole row.
 *   detail(item, { act, have })
 *                        -> list of nodes for a sheet body: everything about the thing, and what it changes for each person.
 *                           act(entry)  returns the button for one person (entry as in who()), or null.
 *                           have        a line such as "You have 3" or "Worn by Orin".
 *   effects(item)        -> ["About 12.5 damage a hit (1d10+7), plus Strength", "+3 to hit", …]
 *   comparison(item, member) -> [{ text: "+2 armour", tone: "good"|"bad"|"warn", was: "17 instead of 15" }], what wearing it changes for
 *                           that person, most important first. [] when nothing changes, null when it is not something to wear.
 *   changes(lines)       -> a <span> with those lines, coloured.
 *   who(item)            -> [{ member, can, why, worn, lines, gain }] best first. gain > 0: better than what they wear now.
 *                           can false: `why` says what is missing. [] for things nobody wears.
 *   suits(item)          -> one <p> such as "Best for Orin: +2 armour", or "Nobody can use this yet: …". null for other things.
 *   rarity(item)         -> a small mark ("Epic"), or null for common things.
 *   picture(item)        -> the name of its icon.   words(text) -> the engine's rules wording in plain words.
 *   hasNow(item, name)   -> "Maren wears this now"; without a name "Wears this now".
 *   average("1d10+7")    -> 12.5.   parse(item) -> the numbers behind effects(), for comparing. */
(function () {
  const G = window.Game, M = window.BriarwatchManagementView, I = window.BriarwatchIcons;
  const members = () => M.members(G.view).map((a, i) => (i ? a : { ...a, hero: true }));
  const nameOf = (a) => (a.hero ? a.name : firstName(a.name));
  const list = (xs, last = "and") => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${last} ${xs[xs.length - 1]}` : xs[0] || "");
  const half = (n) => String(Math.round(n * 10) / 10);
  const lower = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

  // What a throw such as "1d10+7" gives on average.
  function average(formula) {
    let sum = 0;
    for (const [, sign, dice, sides, flat] of String(formula).replace(/\s/g, "").matchAll(/([+\-−]?)(?:(\d*)d(\d+)|(\d+))/g)) sum += (sign && sign !== "+" ? -1 : 1) * (sides ? (Number(dice || 1) * (Number(sides) + 1)) / 2 : Number(flat));
    return sum;
  }
  // The engine's rules wording, for somebody who does not know the rules.
  const PLAIN = [[/\+(\d+) spell save DC\b/g, "spells $1 harder to resist"], [/\bArmor Class\b/g, "armour"], [/\barmor\b/g, "armour"], [/\bAC\b/g, "armour"], [/\+?(\d+) maximum HP\b/g, "$1 more health"], [/\bmaximum HP\b/g, "health"], [/\btemporary HP\b/g, "temporary health"], [/\bhit points\b/g, "health"], [/\bHit points\b/g, "Health"], [/\bHP\b/g, "health"],
    [/\bspell save DC\b/g, "to how hard your spells are to resist"], [/\bsave DCs\b/g, "how hard spells are to resist"], [/\bhas advantage\b/g, "rolls two dice and keeps the better"], [/\bhave advantage\b/g, "roll two dice and keep the better"], [/\bgains advantage\b/g, "rolls two dice and keeps the better"], [/\bhas disadvantage\b/g, "rolls two dice and keeps the worse"], [/\bwith advantage\b/g, "rolling two dice and keeping the better"], [/\bimposing disadvantage on\b/g, "leaving it the worse of two dice on"], [/\bdisadvantage on\b/g, "the worse of two dice on"], [/\badvantage on\b/g, "the better of two dice on"],
    [/\bcombat-objective checks\b|\bobjective checks\b/g, "rolls for the task of a fight"], [/\bset skill ([^:]+): /g, "the skill $1: "], [/ \u2192 /g, " to "], [/ · /g, ", "]];
  const words = (text) => PLAIN.reduce((t, [from, to]) => t.replace(from, to), String(text || "").trim());

  // ---------------------------------------------------------------- reading an item
  // The engine gives an item's rules as one English text. These are its parts, so they can be shown and compared.
  const SKILLS = ["Athletics", "Acrobatics", "Sleight of Hand", "Stealth", "Arcana", "History", "Investigation", "Nature", "Religion", "Animal Handling", "Insight", "Medicine", "Perception", "Survival", "Deception", "Intimidation", "Performance", "Persuasion"];
  const ABILITIES = ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"];
  // Things that are used, not worn. Their texts are rules; these say what they are for.
  const USES = {
    "healing-potion": ["Heals about 7 (2d4+2)"], "greater-healing": ["Heals about 14 (4d4+4)"], "healers-kit": ["Heals about 5.5 (1d6+2) out of a fight", "In a fight it only steadies someone who is down"],
    antitoxin: ["Cures poison", "Or two dice on the next save against poison"], "holy-water": ["Thrown in a fight: about 7 damage (2d6) to the undead", "Also cleanses a few cursed places"], "smoke-bomb": ["In a fight: hides you until your next turn", "Attacks against you are more likely to miss"],
    "ward-coating": ["Your next 3 weapon hits do about 2.5 more damage (1d4)", "Put it on before a fight"], "thieves-tools": ["Opens ways past locks and traps", "Usually better odds at them"], "silk-rope": ["Opens safer ways up, down and across", "Can save you from a fall"], "climbing-kit": ["Two dice, the better counts, on climbs that name it"],
    "disguise-kit": ["Opens ways in under another name", "Can help you deceive"], "scholars-journal": ["Can help with History and Arcana when there is time to read"], "storm-grounder": ["Opens ways past charged ward machinery", "Two dice, the better counts, in storms that name it"], lantern: ["Helps you search mines and drowned ruins"],
    "herb-bundle": ["Two of these and 8 gold make a Greater Healing Draught at a workshop"], "ward-fragment": ["One of these and 30 gold make a Sentinel Charm at a workshop", "Safe to sell: no story needs it"]
  };
  const read = new Map();
  function parse(item) {
    const text = String(item.purpose || ""), key = item.id + text; if (read.has(key)) return read.get(key);
    const p = { weapon: null, base: null, dex: "", hit: 0, damage: 0, ac: 0, spellHit: 0, spellDc: 0, skills: {}, saves: {}, dealt: 0, taken: 0, twoHanded: false, warm: false, topic: "", skill: null, story: "", ready: null, source: "", finished: false, notes: [] };
    let t = text.replace(item.set?.text || "\u0000", " ").replace(item.requires ? `Requires: ${item.requires}.` : "\u0000", " ");
    const take = (re, fn) => { t = t.replace(re, (...m) => { fn(...m); return " "; }); };
    take(/Story ability (ready|used)[^.]*\./, (_, s) => { p.ready = s === "ready"; });
    take(/\b(Only sold in|Reward for|Dropped by) .*$/, (s) => { p.source = s.trim().replace(/\.$/, ""); });
    take(/(\d+)% (more|less) damage (dealt|taken) \([^)]*\)\.?|(\d+)% (more) damage taken\./g, (_, n, sign, which, m) => { p[which || "taken"] = (sign === "less" ? -1 : 1) * Number(n || m); });
    take(/Skill, ([^:]+): (.*?)\s*Bonus action, once per fight\./, (_, name, about) => { p.skill = { name, about }; });
    take(/Story: advantage on the first (.+?) check after each long rest\./, (_, s) => { p.story = s; });
    take(/Warm: [^.]*\./, () => { p.warm = true; });
    for (const s of t.split(/(?<=\.)\s+/)) sentence(p, s.trim());
    read.set(key, p); return p;
  }
  function sentence(p, s) {
    if (!s) return;
    const w = /^(?:(Finesse|Strength|Dexterity), |Uses )[^\d]*(\d+d\d+) (\w+)(?: damage)?/.exec(s);
    if (w) { p.weapon = { dice: w[2], type: w[3], ability: /better of|^Finesse/.test(s) ? "Strength or Dexterity" : /Strength/.test(s) ? "Strength" : "Dexterity" }; s = s.slice(w[0].length); }
    if (/two-handed|at range/i.test(s) && !/cannot be used/i.test(s)) p.twoHanded = true;
    const a = /^(?:Sets base Armor Class to|Base AC) (\d+)/.exec(s);
    if (a) { p.base = Number(a[1]); const cap = /\+(\d+) from Dexterity/.exec(s); p.dex = cap ? ` plus up to ${cap[1]} from Dexterity` : /full Dexterity/.test(s) ? " plus Dexterity" : ""; return; }
    let found = false;
    for (const [, sign, digits, rest] of s.matchAll(/([+\-−])(\d+)(?!%|d\d)((?:[^+\-−;(]|-(?!\d))*)/g)) {
      const n = (sign === "+" ? 1 : -1) * Number(digits); found = true;
      // "+1 to every saving throw (+2 Constitution)": the larger number is the whole of it, not one on top of the other.
      if (/saving throw|saves\b/.test(rest) || /^ (?:to )?(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b/.test(rest)) { for (const x of /every|all/.test(rest) ? ABILITIES : ABILITIES.filter((a) => rest.includes(a))) p.saves[x] = Math.max(p.saves[x] || 0, n); continue; }
      if (/spell (save )?DC|spell save/.test(rest)) p.spellDc += n;
      else if (/spell attack/.test(rest)) p.spellHit += n;
      else if (/base AC/.test(rest)) p.base += n;
      else if (/\bAC\b|Armor Class/.test(rest)) p.ac += n;
      else { if (/to hit|weapon attack/.test(rest)) p.hit += n; if (/damage/.test(rest)) p.damage += n; }
      for (const x of SKILLS) if (rest.includes(x)) p.skills[x] = (p.skills[x] || 0) + n;
    }
    const topic = /certain checks involving (.+?)\.?$/.exec(s); if (topic) p.topic = topic[1];
    if (/smith cannot improve|maximum forge tier/.test(s)) p.finished = true;
    else if (!found && /\w{3}/.test(s) && !/^(Equip\b|Warm\.|Cannot be used|Two-handed|Occupies|Replaces|Masterwork|Heavy|Stealth story|Skill:|\w+ only\.|A precision)|at range|worn gear|damage (dealt|taken)/.test(s)) p.notes.push(s);
  }
  // "+3 Stealth and Acrobatics", "+1 to every saving throw": equal numbers said once.
  function grouped(map, say) {
    const by = new Map(); for (const [k, n] of Object.entries(map)) if (n) by.set(n, [...(by.get(n) || []), k]);
    return [...by].map(([n, names]) => ({ n, text: say(n, names) }));
  }
  const skillLines = (map) => grouped(map, (n, names) => `${signed(n)} ${list(names)}`);
  const saveLines = (map) => grouped(map, (n, names) => (names.length === 6 ? `${signed(n)} to every saving throw` : `${signed(n)} to ${list(names)} saving throws`));
  const share = (n, which) => `${Math.abs(n)}% ${n > 0 ? "more" : "less"} damage ${which}`;

  function effects(item) {
    if (USES[item.id]) return USES[item.id];
    const p = parse(item), out = [];
    if (p.weapon) { const all = p.weapon.dice + (p.damage ? `${p.damage > 0 ? "+" : "−"}${Math.abs(p.damage)}` : ""); out.push(`About ${half(average(all))} damage a hit (${all}), plus ${p.weapon.ability}`); }
    if (p.base) out.push(`Armour ${p.base}${p.dex}`);
    if (p.ac) out.push(`${signed(p.ac)} armour`);
    if (p.hit) out.push(`${signed(p.hit)} to hit`);
    if (p.damage && !p.weapon) out.push(`${signed(p.damage)} damage with weapons`);
    if (p.spellHit) out.push(`${signed(p.spellHit)} to hit with spells`);
    if (p.spellDc) out.push(`Spells ${Math.abs(p.spellDc)} ${p.spellDc > 0 ? "harder" : "easier"} to resist`);
    if (p.dealt) out.push(share(p.dealt, "dealt"));
    if (p.taken) out.push(share(p.taken, "taken"));
    out.push(...skillLines(p.skills).map((l) => l.text), ...saveLines(p.saves).map((l) => l.text));
    if (p.topic) out.push(`Helps with some checks about ${p.topic}`);
    if (p.twoHanded) out.push("Needs both hands, so no shield");
    if (p.warm) out.push("Warm: the Wold’s white does not slow you as a deciding fight begins");
    return out.length ? out : p.notes.length ? p.notes.map((n) => words(n).replace(/\.$/, "")) : [words(item.purpose || item.description || "").replace(/\.$/, "")];
  }

  // ---------------------------------------------------------------- comparing
  const MOST_DEALT = 50, MOST_TAKEN = -30; // worn gear in all, the same limits as src/equipment.js
  const packItem = (id) => (G.view.inventory || []).find((i) => i.id === id) || null;
  // What the things somebody wears add up to, sets included.
  function worn(items) {
    const sum = { skills: {}, saves: {}, dealt: 0, taken: 0, sets: new Map(), learnt: [], warm: false };
    const add = (p) => { for (const k of ["skills", "saves"]) for (const [x, n] of Object.entries(p[k])) sum[k][x] = (sum[k][x] || 0) + n; sum.dealt += p.dealt; sum.taken += p.taken; };
    for (const item of items) { const p = parse(item); add(p); if (p.skill) sum.learnt.push(p.skill.name); if (p.warm) sum.warm = true; if (item.set) sum.sets.set(item.set.id, { set: item.set, n: (sum.sets.get(item.set.id)?.n || 0) + 1 }); }
    for (const { set, n } of sum.sets.values()) for (const b of set.bonuses) if (n >= b.pieces) {
      const p = { skills: {}, saves: {}, dealt: 0, taken: 0, hit: 0, damage: 0, ac: 0, spellHit: 0, spellDc: 0, notes: [] };
      const m = /(\d+)% more damage dealt/.exec(b.text), l = /(\d+)% less damage taken/.exec(b.text), k = /set skill ([^:]+):/.exec(b.text);
      sentence(p, b.text.replace(/set skill .*/, "").replace(/\d+% (more|less) damage (dealt|taken)/g, "")); if (m) p.dealt = Number(m[1]); if (l) p.taken = -Number(l[1]); if (k) sum.learnt.push(k[1]); add(p);
    }
    sum.dealt = Math.min(MOST_DEALT, sum.dealt); sum.taken = Math.max(MOST_TAKEN, sum.taken); return sum;
  }
  const caster = (a) => (a.hero ? { Wizard: 1, Cleric: 1, Bard: .6 }[a.className] || 0 : packItem(a.equipment?.mainHand)?.category === "focus" || a.role === "Healer" ? 1 : 0);
  function compared(item, member) {
    const c = (item.comparisons || []).find((x) => x.actorId === member.id); if (!c) return null;
    const slot = item.slot || { weapon: "mainHand", focus: "mainHand", shield: "offHand", armor: "armor" }[item.category] || "accessory";
    const lines = [], magic = caster(member); let gain = 0;
    const say = (n, text, weight, was = "", good = n > 0) => { if (!n) return; gain += Math.abs(n) * weight * (good ? 1 : -1); lines.push({ text, tone: good ? "good" : "bad", was, weight: Math.abs(n) * weight }); };
    const put = (key) => [c[key + "Before"], c[key + "After"]], from = (a, b) => `${b} instead of ${a}`;
    const [ac0, ac1] = put("ac"), [hit0, hit1] = put("attack"), [sh0, sh1] = put("spellAttack"), [dc0, dc1] = put("spellDc"), [d0, d1] = put("damage").map(average);
    say(ac1 - ac0, `${signed(ac1 - ac0)} armour`, 2, from(ac0, ac1));
    say(hit1 - hit0, `${signed(hit1 - hit0)} to hit${magic ? " with weapons" : ""}`, 2 * (1 - magic * .9), `${signed(hit1)} instead of ${signed(hit0)}`);
    say(d1 - d0, `${signed(Math.round((d1 - d0) * 10) / 10)} damage a hit`, 1 - magic * .9, `about ${from(half(d0), half(d1))}`);
    say(sh1 - sh0, `${signed(sh1 - sh0)} to hit with spells`, magic ? 2 : .1);
    say(dc1 - dc0, `spells ${Math.abs(dc1 - dc0)} ${dc1 > dc0 ? "harder" : "easier"} to resist`, magic ? 2 : .1);
    // The rest is not in the engine's comparison, so it is added up here from the texts.
    const now = Object.entries(member.equipment || {}).filter(([, id]) => id).map(([s, id]) => [s, packItem(id)]).filter(([, i]) => i);
    const next = now.filter(([s]) => s !== slot && !(c.clearsOffHand && s === "offHand")), before = worn(now.map(([, i]) => i)), after = worn([...next.map(([, i]) => i), item]);
    say(after.dealt - before.dealt, share(after.dealt - before.dealt, "dealt"), .35);
    say(after.taken - before.taken, share(after.taken - before.taken, "taken"), .35, "", after.taken < before.taken);
    const diff = (k) => Object.fromEntries([...new Set([...Object.keys(before[k]), ...Object.keys(after[k])])].map((x) => [x, (after[k][x] || 0) - (before[k][x] || 0)]));
    for (const l of skillLines(diff("skills"))) say(l.n, l.text, .4);
    for (const l of saveLines(diff("saves"))) say(l.n, l.text, .6);
    for (const s of after.learnt) if (!before.learnt.includes(s)) say(1, `new skill: ${s}`, 1.5);
    for (const s of before.learnt) if (!after.learnt.includes(s)) say(-1, `no more ${s}`, 1.5);
    // One piece of a set is nothing yet. A piece that switches a bonus on counts for much more than one that only gets closer.
    for (const [id, { set, n }] of after.sets) if (n > 1 && n > (before.sets.get(id)?.n || 0)) say(1, `${n} of ${set.pieces} of the ${set.name} set`, set.bonuses.some((b) => b.pieces === n) ? 4 : .8);
    for (const [id, { set, n }] of before.sets) if (n > (after.sets.get(id)?.n || 0) && n > 1) say(-1, `breaks the ${set.name} set`, .8);
    if (before.warm && !after.warm) say(-1, "not warm any more", .8); else if (after.warm && !before.warm) say(1, "warm", .5);
    lines.sort((a, b) => b.weight - a.weight);
    if (c.blocked && !c.unmet) { gain -= 6; lines.push({ text: `the ${packItem(member.equipment?.mainHand)?.name || "weapon"} needs both hands, so it goes back in the pack`, tone: "warn", was: "", weight: 0 }); }
    if (c.clearsOffHand) lines.push({ text: `needs both hands, so the ${packItem(member.equipment?.offHand)?.name || "shield"} goes back in the pack`, tone: "warn", was: "", weight: 0 });
    return { c, lines, gain: Math.round(gain * 100) / 100 };
  }
  const comparison = (item, member) => compared(item, member)?.lines ?? null;
  function who(item) {
    return members().map((member) => { const r = compared(item, member); return r && { member, can: !r.c.unmet, why: r.c.unmet || "", worn: Object.values(member.equipment || {}).includes(item.id), bothHands: Boolean(r.c.blocked && !r.c.unmet), lines: r.lines, gain: r.gain, replaces: r.c.replaces === "Empty slot" ? "" : r.c.replaces }; })
      .filter(Boolean).sort((a, b) => b.can - a.can || (a.can ? b.gain - a.gain : 0));
  }

  // ---------------------------------------------------------------- showing
  // A set's name ("Bellwarden Plate") says nothing about the shape of the thing, so it does not choose the picture.
  const picture = (item) => I.item(item.set ? { ...item, name: item.name.replace(/^(Fine |Masterwork )?\S+ /, "") } : item);
  function changes(lines, most = 9) {
    if (!lines.length) return h("span.soft", "No difference");
    return h("span.thing-changes", lines.slice(0, most).map((l, i) => [i ? ", " : "", h("span", { class: l.tone }, l.text)]), lines.length > most ? h("span.soft", ` and ${lines.length - most} more`) : null);
  }
  // "Holds this now", "You wear this now", "Maren holds this now".
  const hasNow = (item, name = "") => [name, (name ? (s) => s : (s) => s[0].toUpperCase() + s.slice(1))((["mainHand", "offHand"].includes(item.slot) ? "hold" : "wear") + (name === "You" ? "" : "s")), "this now"].filter(Boolean).join(" ");
  const rarity = (item) => (item.rarity && item.rarity !== "Common" ? h("span.rarity", { data: { rarity: item.rarity.toLowerCase() } }, item.rarity) : null);
  // "Level 55 · Fighter · Strength 13" as a sentence would say it.
  function needs(item) {
    const parts = item.requires.split(" · "), level = parts.filter((x) => /^Level /.test(x)).map((x) => x.toLowerCase()), rest = parts.filter((x) => !/^Level /.test(x)), scores = rest.filter((x) => /\d/.test(x)), people = rest.filter((x) => !/\d/.test(x));
    const kind = people.map((x) => (/ only$/.test(x) ? x.replace(/ only$/, "") : `${/^[AEIOU]/.test(x) ? "an" : "a"} ${x}`));
    return [kind.length ? list(kind) : "anyone", level.length ? `from ${level[0]}` : "", scores.length ? `with ${list(scores)}` : ""].filter(Boolean).join(" ");
  }
  const reason = (why) => { const level = /^Needs level (\d+) \((?:you are|.+ is) \d+\)\.$/.exec(why); return level ? `from level ${level[1]}` : lower(why).replace(/\.$/, ""); };
  function suits(item) {
    const all = who(item); if (!all.length) return null;
    const able = all.filter((w) => w.can), wearers = able.filter((w) => w.worn), best = able.find((w) => !w.worn);
    if (!able.length) return h("p.thing-note.warn", item.requires ? `Nobody can use this yet. It is for ${needs(item)}` : `Nobody can use this yet: ${reason(all[0].why)}`);
    if (best && best.gain > 0) return h("p.thing-note", `${able.length > 1 ? "Best for" : "For"} ${nameOf(best.member)}: `, changes(best.lines, 3));
    if (wearers.length) return h("p.thing-note.soft", `Worn by ${list(wearers.map((w) => nameOf(w.member)))}`);
    return h("p.thing-note.soft", `No better than what ${able.length === 1 ? `${nameOf(able[0].member)} wears` : "you wear"} now`);
  }
  function row(item, { key = "thing-" + item.id, count = 0, name = item.name, note, does, doing = null, open = null, data = {} } = {}) {
    const lines = effects(item), about = does ?? [lines[0], ...lines.slice(1, 4).map(lower)].join(", ") + (lines.length > 4 ? ", and more" : "");
    const title = [name, count > 1 ? h("span.soft", ` ×${count}`) : null];
    return h("article.thing", { key, data: { row: key, ...data } }, icon(picture(item)),
      h("div.thing-words", h("h3", open ? h("button.thing-open", { key: "open-" + key, onclick: open }, title) : title, rarity(item)), about ? h("p", about) : null, note === undefined ? suits(item) : note || null),
      doing ? h("div.thing-do", doing) : null);
  }
  const KIND = { weapon: "Weapon", focus: "Magic focus, held in the main hand", shield: "Shield", armor: "Armour", accessory: "Charm", consumable: "Used up when you use it", tool: "Tool", material: "Material", quest: "Part of the story" };
  function setBlock(item, n) {
    const names = (/pieces: ([^)]*)\)/.exec(item.set.text) || [])[1] || "";
    return h("section.thing-set", h("h3", `The ${item.set.name} set`), h("p.soft", `${names}.`),
      h("ul", item.set.bonuses.map((b) => h("li", { class: n >= b.pieces ? "is-on" : "" }, n >= b.pieces ? icon("check-mark") : h("span"), h("span", srOnly(n >= b.pieces ? "On: " : ""), `${b.pieces} pieces: ${words(b.text)}`)))));
  }
  function personRow(item, w, act) {
    const button = act?.(w), c = item.comparisons?.length;
    return h("li.wearer", { key: "wearer-" + w.member.id, class: w.can ? "" : "is-out", data: { row: `wear-${item.id}-${w.member.id}` } }, medallion(w.member),
      h("div", h("strong", nameOf(w.member)), h("p", w.worn ? h("span.soft", hasNow(item)) : w.can ? [w.replaces ? h("span.soft", `Instead of ${w.replaces}: `) : null, changes(w.lines)] : c ? h("span.soft", w.why) : null)), button ? h("div.thing-do", button) : null);
  }
  function detail(item, { act = null, have = "" } = {}) {
    const p = parse(item), all = who(item), n = Math.max(0, ...members().map((a) => (a.sets || []).find((s) => s.id === item.set?.id)?.worn || 0));
    return [
      h("p.line-up", { key: "kind" }, h("span.soft", KIND[item.category] || "Thing"), rarity(item), have ? h("span", have) : null),
      h("ul.thing-effects", { key: "effects" }, effects(item).map((e) => h("li", e[0].toUpperCase() + e.slice(1)))),
      p.skill ? h("p", { key: "skill" }, h("strong", `${p.skill.name}. `), words(p.skill.about), " Once in a fight, as a bonus action.") : null,
      p.story ? h("p", { key: "story" }, `The first ${p.story} check after each long rest rolls two dice and keeps the better.`, p.ready === false ? " Used up until the next long rest." : "") : null,
      item.set ? setBlock(item, n) : null,
      all.length ? h("section", { key: "who" }, h("h3", "Who can use it"), item.requires ? h("p.soft", `It is for ${needs(item)}.`) : null, h("ul.wearers", all.map((w) => personRow(item, w, act)))) : null,
      h("p.thing-tale", { key: "tale" }, item.description || ""),
      p.source || p.finished || (p.notes.length && p.weapon) ? h("p.soft.small", { key: "source" }, [p.source, ...(p.weapon ? p.notes : []).map((x) => x.replace(/\.$/, "")), p.finished ? "The smith cannot improve it further" : ""].filter(Boolean).join(". ") + ".") : null
    ];
  }
  window.BriarwatchItems = { row, detail, effects, comparison, changes, who, suits, rarity, words, parse, average, picture, hasNow };
})();

/* ==== the screen ====
 * One row of tabs: each person, then the shared pack, then growth. One page under it at a time, so nobody has to
 * hunt: every page is one press from every other. Nothing here is kept in a save. */
(function () {
  const G = window.Game, B = window.BriarwatchItems, M = window.BriarwatchManagementView, I = window.BriarwatchIcons;
  const SLOTS = [["mainHand", "Main hand", "broadsword"], ["offHand", "Off hand", "round-shield"], ["armor", "Armour", "chain-mail"], ["accessory", "Charm", "gem-necklace"]];
  let at = "player";            // a person's id, "pack" or "growth"
  let allChecks = false;        // every check of the hero, or only the best
  let kind = "all", query = ""; // what the pack shows
  const opened = new Map();     // folds the player opened or closed; anything else keeps its default
  let aided = "";               // who was given something from the pack just now
  const kept = new Map();       // where in the pack the things stand that were given away just now, so the row with the answer stays
  const latest = {};            // what each companion last did in a fight

  const people = () => M.members(G.view).map((a, i) => (i ? a : { ...a, hero: true }));
  const nameOf = (a) => (a.hero ? a.name : firstName(a.name));
  const fighting = () => Boolean(G.view.combat?.active);
  const inTown = () => Boolean(G.view.world?.town);
  const pack = () => G.view.inventory || [];
  const packItem = (id) => pack().find((i) => i.id === id) || null;
  const names = (xs, last = "and") => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${last} ${xs[xs.length - 1]}` : xs[0] || "");
  const upper = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
  const isOpen = (id, usual = false) => (opened.has(id) ? opened.get(id) : usual);

  // What a skill does for this hero, in real numbers: the fight page works them out (src/power.js), so its cards and these agree.
  // A skill still ahead is shown as strong as on the day it is learnt. "" when only the description knows more.
  const OPENS = { intercept: "Whoever is struck back is easier to hit for one attack.", weaponControl: "A hit also makes the enemy easier to hit for one attack.", snare: "A hit also makes the enemy easier to hit for one attack." };
  function strength(skill) {
    const you = G.state.player, text = window.BriarwatchCombat.power(skill, { ...you, level: Math.max(you.level, skill.level || 0) });
    return B.words(text && OPENS[skill.kind] && you.progression?.choices?.["5"] === "control" && !/easier to hit/.test(text) ? `${text} ${OPENS[skill.kind]}` : text);
  }

  // Sends a move. Some of the engine's answers are rules wording, so a move can bring its own words for success.
  async function move(action, said = "", options = {}) {
    const row = document.activeElement?.closest?.("[data-row]")?.dataset.row, answer = await G.send(action, options), done = Boolean(answer && answer.result?.ok !== false);
    const words = done && (typeof said === "function" ? said() : said);
    if (words) { G.receipt(words); G.render(); }
    if (done) settle(row);
    return done;
  }
  // The pressed button may be gone. The keyboard then carries on in the same row, and the answer is never off the screen.
  function settle(row) {
    const scope = [...document.querySelectorAll("dialog[open]")].pop() || byId("partyPage"); if (!scope) return;
    const answer = scope.querySelector(".receipt"), there = document.activeElement, box = answer?.getBoundingClientRect();
    if (!there || there === document.body) (([...scope.querySelectorAll("[data-row]")].find((n) => n.dataset.row === row)?.querySelector("button:not(:disabled)")) || (scope.id === "partyPage" ? scope : scope.querySelector("h2")))?.focus({ preventScroll: true });
    if (box && (box.top < 0 || box.bottom > innerHeight - 70)) answer.scrollIntoView({ block: "center" });
  }
  const doing = (label, action, { said = "", before = null, options, ...props } = {}) => button(label, () => { before?.(); void move(action, said, options); }, { ...props, data: { action: JSON.stringify(action), ...(props.data || {}) } });
  function show(id) { at = id; kept.clear(); aided = ""; G.receipt(""); G.render(); }
  // A heading that opens and closes what is under it.
  function fold(id, title, body, { usual = false, note = null, cls = "", level = 3 } = {}) {
    const open = isOpen(id, usual);
    return h("section.flap", { key: "fold-" + id, class: cls, data: { fold: id } },
      h("h" + level, h("button.flap-head", { key: "head-" + id, aria: { expanded: open }, onclick: () => { opened.set(id, !open); G.render(); } }, h("span.flap-mark", { aria: { hidden: true } }), h("span", title, note ? h("small", note) : null))),
      open ? h("div.flap-body", body()) : null);
  }

  // ---------------------------------------------------------------- the row of tabs
  const waitsFor = (a) => (a.hero ? "" : a.uneasy ? "may leave" : (() => { const q = questOf(a); return inTown() && q && (q.canResolve || !q.started) ? "wants to talk" : ""; })());
  function tabs() {
    // A tab's name is what stands on it. What is only a mark, or has no room on a phone, is there for the ear as well.
    const waiting = G.waitingChoices(), p = G.view.progression, tab = (id, cls, body) => h("button.who", { key: "who-" + id, id: "party-" + id, class: cls, role: "tab", tabindex: at === id ? "0" : "-1", data: { who: id }, aria: { selected: at === id, controls: "partyPage" }, onclick: () => show(id) }, body);
    const all = [...people().map((a) => { const wait = waitsFor(a), role = a.hero ? p?.job?.title || a.className : a.role;
      return tab(a.id, "", [medallion(a), h("strong", nameOf(a)), h("small", { data: { health: healthTone(a) } }, a.hp <= 0 ? "Down" : [srOnly("health "), `${a.hp}/${a.maxHp}`]), h("small.who-role", { aria: { hidden: true } }, wait ? upper(wait) : role), srOnly(`${wait ? `${wait}, ` : ""}level ${a.level} ${role}`), wait ? h("span.tab-dot") : null]); }),
      ...(G.view.world?.away || []).map((a) => tab(a.id, "is-away", [h("span.medallion", icon(I.person(a))), h("strong", firstName(a.name)), h("small", "Away")])),
      tab("pack", "is-shared", [h("span.who-mark", icon("light-backpack")), h("strong", "Pack")]),
      tab("growth", "is-shared", [h("span.who-mark", icon("upgrade")), h("strong", "Growth"), waiting ? h("span.tab-note", String(waiting), srOnly(` ${waiting === 1 ? "choice" : "choices"} waiting`)) : null])];
    return h("div.whos#partyJump", { role: "tablist", aria: { label: "The party" }, onkeydown: tabKeys, style: { "--people": String(all.length - 2), "--halves": String(2 * (all.length - 2)) } }, all);
  }
  function tabKeys(event) {
    const all = [...event.currentTarget.children], i = all.indexOf(document.activeElement), n = window.BriarwatchView.nextIndex(event.key, i, all.length);
    if (i < 0 || n === null) return;
    event.preventDefault(); show(all[n].dataset.who); byId("party-" + at)?.focus();
  }

  // ---------------------------------------------------------------- one person
  const questOf = (a) => (G.view.world?.personal || []).find((q) => q.companionId === a.id) || null;
  // To hit and damage as they come out in a fight. The formula the engine shows ("1d10+7") leaves out what grows with the level,
  // so the hero's damage comes from the fight page, and a companion's is added up here in the same way.
  function strikes(a, fact) {
    const c = pack().flatMap((i) => i.comparisons || []).find((x) => x.actorId === a.id), held = packItem(a.equipment?.mainHand), armed = held?.category === "weapon", magic = a.hero && a.abilities[{ Wizard: "int", Cleric: "wis", Bard: "cha" }[a.className]], out = [];
    if (magic && c) out.push(fact("to hit with spells", signed(a.proficiency + magic.modifier + c.spellAttackBefore)), fact("to resist your spells", String(8 + a.proficiency + magic.modifier + c.spellDcBefore)));
    if (!(armed || (!held && !magic)) || !(a.hero || c)) return out; // somebody who fights with spells sees a weapon only with one in hand
    const [, times, much] = a.hero ? /^(\w+) strikes? for (.+?) \w+ damage/.exec(window.BriarwatchCombat.power({ effects: [{ do: "weapon" }], target: "enemy" })) || [] : ["", "One", blow(a, c.damageBefore, held)];
    out.push(fact(magic ? "to hit with a weapon" : "to hit", signed(a.hero ? a.attack.bonus : c.attackBefore)));
    if (much) out.push(fact(times === "One" ? "damage a hit" : `damage a hit, ${times.toLowerCase()} strikes a turn`, much));
    return out;
  }
  function blow(a, formula, held) {
    const who = G.state.party.find((x) => x.id === a.id), mods = (held ? B.parse(held).weapon?.ability || "" : "Strength").split(" or ").map((n) => Math.floor(((who?.abilities?.[n.slice(0, 3).toLowerCase()] ?? 10) - 10) / 2));
    const high = a.level <= 20 ? a.level : 20 + Math.floor((a.level - 20) / 4), more = Math.max(0, ...mods) * Math.floor((high + 1) / 6) + (a.tactic === "aggressive" ? 1 : 0); // as src/power.js
    const end = (top) => [...String(formula).matchAll(/([+-]?)(\d+)(?:d(\d+))?/g)].reduce((sum, [, sign, n, sides]) => sum + (sign === "-" ? -1 : 1) * n * (top && sides ? sides : 1), more);
    const [low, best] = [end(false), end(true)].map((n) => Math.max(0, Math.floor(n * (1 + (who?.gearDealt || 0)))));
    return low === best ? String(low) : `${low} to ${best}`;
  }
  function header(a) {
    const job = G.view.progression?.job, fact = (label, value, extra = null) => h("div", h("dd", value, extra), h("dt", label));
    const line = a.hero ? [`Level ${a.level} ${job?.title || a.className}`, job?.branch ? a.className : "", a.backgroundName] : [`Level ${a.level} ${a.role.toLowerCase()}`, a.hired ? "hired at the tavern" : "your companion"];
    return h("header.person-head", { key: "head" },
      h("div", h("h2#personName", a.name), h("p.person-line", line.filter(Boolean).join(", ")), h("p.soft", a.hero ? a.classDescription : a.summary)),
      h("dl.tally",
        fact(a.temporaryHp ? `health, ${a.temporaryHp} extra` : "health", String(a.hp), h("small", ` of ${a.maxHp}`)), fact("armour", String(a.ac)), strikes(a, fact)));
  }
  // Hurt, or down: what in the pack helps, right here.
  const HEALS = ["healing-potion", "greater-healing", "healers-kit"];
  function aid(a) {
    // After a potion the card stays for as long as the page does, because the answer stands in it.
    if (a.hp >= a.maxHp * .9 && aided !== a.id) return null;
    const well = a.hp >= a.maxHp, who = a.hero ? "You are" : `${nameOf(a)} is`, low = a.hp <= a.maxHp * .6, things = HEALS.map(packItem).filter(Boolean);
    const rest = inTown() ? h("button.link", { onclick: () => G.go("prepare", { part: "inn", top: true }) }, "Rest at the inn") : G.view.scene.canShortRest ? h("button.link", { onclick: () => G.go("adventure") }, "Take a short rest from the story page") : null;
    return h("section.aid", { key: "aid", class: low ? "is-low" : "", data: { row: "aid-" + a.id } }, icon("healing"),
      h("div", h("p", h("strong", a.hp <= 0 ? `${who} down. ` : low ? `${who} badly hurt. ` : well ? `${who} in full health. ` : `${who} hurt. `), well ? null : fighting() ? "Healing is done from the fight itself." : things.length ? "The pack can help:" : "There is nothing to heal with in the pack."),
        fighting() || well ? null : h("div.line-up", things.map((i) => doing([i.name, h("small", `${B.effects(i)[0].replace(/ \(.*/, "").toLowerCase()}, ${i.charges ? plural((i.quantity - 1) * 3 + i.charges, "use") : i.quantity} left`)], { type: "use-item", itemId: i.id, targetId: a.id }, { cls: "btn-small aid-do", key: "aid-" + i.id, said: helped(a.id), before: () => { aided = a.id; }, data: { useItem: i.id } })), rest)));
  }
  const HARM = ["weakened", "vulnerable", "slowed", "burning", "guiding", "mocked", "stunned", "surprised", "poisoned", "frightened", "bleeding", "sleeping", "deafened"];
  // What a potion did, in one sentence. The engine says it twice.
  function helped(id) {
    const before = people().find((a) => a.id === id);
    return () => { const a = people().find((x) => x.id === id), n = a.hp - before.hp, who = a.hero ? "You get" : `${nameOf(a)} gets`, cured = (before.conditions?.length || 0) - (a.conditions?.length || 0);
      return n > 0 ? `${who} ${n} health back, ${a.hp} of ${a.maxHp} now.` : cured > 0 ? `${a.hero ? "You are" : nameOf(a) + " is"} no longer ${names(before.conditions.filter((c) => !a.conditions.some((y) => y.id === c.id)).map((c) => B.words(c.name).toLowerCase()))}.` : ""; };
  }
  const conditionName = (c) => upper(B.words(c.name || titleCase(c.id)).replace(/^Objective help from (.+)$/, (_, who) => `${firstName(who)} is helping: two dice on your next roll for the task`).replace(/^Tactical encouragement from (.+)$/, (_, who) => `Encouraged by ${firstName(who)}: 1 to 6 more on the next roll that would fail`)) + (c.effect ? `: ${B.words(c.effect)}` : "");
  const conditions = (a) => (a.conditions?.length ? h("div.chips#playerConditions", { key: "conditions", aria: { label: "Conditions" } }, a.conditions.map((c) => h("span.chip", { data: { tone: HARM.includes(c.id) ? "bad" : "good" } }, icon("magic-swirl"), conditionName(c)))) : null);

  // ---- what they wear
  const fits = (slot) => pack().filter((i) => i.slot === slot);
  const better = (a, slot) => fits(slot).filter((i) => i.available > 0).map((i) => B.who(i).find((w) => w.member.id === a.id)).filter((w) => w?.can && !w.worn && w.gain > .3).length;
  function slotButton(a, [slot, label, empty]) {
    const item = packItem(a.equipment?.[slot]), more = fighting() ? 0 : better(a, slot), lines = item ? B.effects(item) : [];
    const twoHands = slot === "offHand" && !item && packItem(a.equipment?.mainHand) && B.parse(packItem(a.equipment.mainHand)).twoHanded;
    return h("button.slot", { key: "slot-" + slot, class: item ? "" : "is-empty", data: { owner: a.id, slot }, aria: { haspopup: "dialog" }, onclick: () => gearSheet(a.id, slot) },
      icon(item ? B.picture(item) : empty), h("span.slot-words", h("small", label), h("strong", item ? item.name : twoHands ? "Both hands are full" : "Empty"), item ? h("span", [lines[0], ...lines.slice(1, 3).map((l) => (/^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l))].join(", ")) : null,
        more ? h("span.slot-more", icon("upgrade"), more === 1 ? "Something better in the pack" : `${more} better things in the pack`) : null));
  }
  function gear(a) {
    const t = a.gearTotals, pct = (n) => Math.round(Math.abs(n) * 100), totals = t ? [t.dealt ? `${pct(t.dealt)}% ${t.dealt > 0 ? "more" : "less"} damage dealt${t.dealt >= .5 ? " (the most gear can give)" : ""}` : "", t.taken ? `${pct(t.taken)}% ${t.taken < 0 ? "less" : "more"} damage taken${t.taken <= -.3 ? " (the most gear can take off)" : ""}` : ""].filter(Boolean) : [];
    return h("section.gear#equipmentSlots", { key: "gear", aria: { labelledby: "gearTitle" } }, h("h3#gearTitle", `What ${a.hero ? "you wear" : nameOf(a) + " wears"}`),
      h("div.doll", h("div.doll-face", { aria: { hidden: true } }, medallion(a, { size: 132 })), SLOTS.map((s) => slotButton(a, s))),
      (a.sets || []).map((s) => h("p.set-line", { key: "set-" + s.id }, pips(s.worn, s.pieces), h("span", h("strong", `${s.name}, ${s.worn} of ${s.pieces}. `), s.active.map((b) => B.words(b.text)).join(", "), s.active.length ? ". " : "", s.next ? h("span.soft", `With ${s.next.pieces}: ${B.words(s.next.text)}.`) : null))),
      totals.length ? h("p.soft", { key: "totals" }, `All of it together: ${totals.join(", ")}.`) : null);
  }
  const pips = (n, max) => h("span.pips", { aria: { hidden: true } }, Array.from({ length: max }, (_, i) => h("i", { class: i < n ? "is-on" : "" })));

  // ---- what they are good at, and what they have left
  function checks(a) {
    if (!a.hero) return h("section", { key: "checks" }, h("h3", "Best at"), h("ul.numbers", (a.strengths || []).map((s) => h("li", h("span", s.name), h("b", signed(s.bonus))))));
    const all = Object.values(a.skills).sort((x, y) => y.bonus - x.bonus || x.name.localeCompare(y.name));
    return h("section", { key: "checks" }, h("h3", allChecks ? "Every check" : "Best at"),
      h("ul.numbers#skillSummary", { class: allChecks ? "is-all" : "" }, (allChecks ? all : all.slice(0, 5)).map((s) => h("li", { key: "check-" + s.id }, h("span", s.name, s.expertise || s.proficient ? h("small", s.expertise ? " expert" : " trained") : null), h("b", signed(s.bonus))))),
      h("button.link#toggleSkillsBtn", { key: "toggleSkillsBtn", aria: { expanded: allChecks }, onclick: () => { allChecks = !allChecks; G.render(); } }, allChecks ? "Only the best" : `All ${all.length} checks`));
  }
  function abilities(a) {
    const all = Object.values(a.abilities);
    return h("section", { key: "abilities" }, h("h3", "Abilities"), h("p.soft", `The bonus is added to every roll that uses the ability. Being trained in something adds ${signed(a.proficiency)} more.`),
      h("ul.scores#abilitySummary", all.map((x) => h("li", { key: x.id }, h("b", signed(x.modifier)), h("span", x.name), h("small", String(x.score))))),
      fold("abilities", "What each one is for", () => h("dl.meanings", all.map((x) => h("div", h("dt", x.name), h("dd", B.words(x.summary)))))));
  }
  // The engine's names for what is spent, and what a player would call them.
  const SPENT = { spellSlots1: "Spell slots", technique: "Technique", advancement: "Job skills", ultimate: "Ultimate" };
  const skillsOn = (id) => (G.view.progression?.techniques || []).filter((t) => t.resource === id).map(skillName);
  function uses(a) {
    const rows = Object.entries(a.resources || {}).map(([id, r]) => ({ id, name: SPENT[id] || r.name, r, on: skillsOn(id), back: r.refresh === "short" ? "back after a short rest" : "back after a night's sleep" }));
    rows.push({ id: "hitDice", name: "Hit dice", r: a.hitDice, on: [], back: `each heals 1d${a.hitDice.die} at a short rest` });
    return h("section", { key: "uses" }, h("h3", "Left to use"),
      h("ul.uses#resourceList", rows.map(({ id, name, r, on, back }) => h("li", { key: "use-" + id }, h("div", h("strong", name), h("p.soft", on.length && !(on.length === 1 && on[0] === name) ? `For ${names(on)}. ` : "", upper(back) + ".")), r.max <= 6 ? pips(r.current, r.max) : null, h("b", `${r.current} of ${r.max}`)))),
      inspiration(a));
  }
  function inspiration(a) {
    const n = a.inspiration, on = a.inspirationPrepared;
    return h("div.inspired", { key: "inspired", data: { row: "inspired" } }, h("div", h("strong", `Inspiration, ${n} left`), h("p.soft", fighting() ? "It waits until the fight is over." : on ? "Your next check rolls two dice and keeps the better one. It is only spent when it helps." : n ? "Spend one to roll two dice on your next check and keep the better one." : "Earned in the story and by a good night at the inn.")),
      n || on ? doing(on ? "Save it" : "Use on the next check", { type: "prepare-inspiration" }, { id: "inspirationBtn", key: "inspirationBtn", cls: "btn-small", disabled: fighting(), aria: { pressed: on }, said: on ? "Saved for later." : "Ready. Your next check rolls two dice." }) : null);
  }

  // ---- what is between you and a companion
  const FEELS = [[4, "Devoted", "would follow you anywhere"], [2, "Trusting", "trusts your judgement"], [0, "Steady", "is willing, and watching what you do"], [-2, "Guarded", "keeps a little distance"], [-99, "Hostile", "has had about enough of you"]];
  const ORDERS = {
    balanced: () => "Fights, and helps whoever gets into trouble.",
    aggressive: () => "Goes for the weakest enemy and hits a little harder. Helps others only when they are nearly down.",
    protective: (a) => `Goes for the most dangerous enemy and ${a.role === "Guardian" ? "stands in front of whoever is worst hurt" : "helps others early"}.`,
    support: () => "Helps others early, and spends turns on making your next rolls better instead of attacking."
  };
  function between(a) {
    const [, word, feels] = FEELS.find(([n]) => a.bond >= n), said = latest[a.id];
    return h("section.between", { key: "between", data: { row: "talk-" + a.id } }, h("h3", `How ${nameOf(a)} feels about you`),
      h("p", pips(Math.max(0, a.bond), 5), " ", h("strong", `${word}. `), `${nameOf(a)} ${feels}.`),
      h("p.soft.small", "Your choices in the story change this."),
      (a.standing || []).map((t, i) => h("p", { key: "standing-" + i }, t)), said ? h("p.soft", { key: "latest" }, `${fighting() ? "Last turn" : "In the last fight"}: ${said}.`) : null,
      doing([icon("talk"), `Ask ${nameOf(a)} for advice`], { type: "talk", companionId: a.id }, { key: "talk-" + a.id, disabled: fighting() }), fighting() ? h("span.soft.small", " After the fight.") : null);
  }
  function orders(a) {
    const set = (t) => () => { if (t !== a.tactic) void move({ type: "set-tactic", companionId: a.id, tactic: t }, `${nameOf(a)} will do that from now on.`, { quiet: true }); };
    return h("section", { key: "orders", data: { row: "orders-" + a.id } }, h("h3", "In a fight"),
      h("div.switch.orders", { role: "radiogroup", aria: { label: `What ${nameOf(a)} does in a fight` }, onkeydown: pickKeys }, a.tactics.map((t) => h("button", { key: `order-${t}`, role: "radio", tabindex: t === a.tactic ? "0" : "-1", data: { tactic: t }, aria: { checked: t === a.tactic }, onclick: set(t) }, titleCase(t)))),
      h("p", (ORDERS[a.tactic] || (() => ""))(a)));
  }
  // Arrow keys in a row of answers of which one counts.
  function pickKeys(event) {
    const all = [...event.currentTarget.querySelectorAll("[role=radio]:not(:disabled)")], i = all.indexOf(document.activeElement), key = { ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft" }[event.key] || event.key, n = window.BriarwatchView.nextIndex(key, i, all.length);
    if (i < 0 || n === null) return; event.preventDefault(); all[n].focus(); all[n].click();
  }
  const STYLES = { watchful: ["Watchful", "+1 armour"], decisive: ["Decisive", "+1 to hit, and spells 1 harder to resist"] };
  function personal(a) {
    const q = questOf(a); if (!q) return null;
    const who = nameOf(a), start = { type: "personal", companionId: a.id };
    const settle = async (choice) => {
      const [name, gives] = STYLES[choice], answer = await G.ask({ title: `${name}?`, message: `${a.name} gets ${gives}. This is for good.`, choices: [["cancel", "Keep deciding"], ["confirm", `Choose ${name.toLowerCase()}`]] });
      if (answer === "confirm") await G.send({ type: "resolve-personal", companionId: a.id, choice }, { did: `Settle “${q.name}” with ${who}` });
    };
    const now = q.rewarded ? h("p.soft", `Settled. ${who} is ${STYLES[q.style]?.[0].toLowerCase() || "at peace"}: ${STYLES[q.style]?.[1] || ""}.`)
      : q.canResolve ? [h("p", h("strong", `It is done. How should ${who} carry it from here?`)), inTown() ? h("div.line-up", Object.entries(STYLES).map(([id, [name, gives]]) => button([name, h("small", gives)], () => void settle(id), { key: "settle-" + id, cls: "aid-do", data: { settle: id } }))) : h("p.soft", `${who} will talk about it in town.`)]
      : q.started ? h("p", h("strong", "You promised. "), q.goal)
      : inTown() ? [h("p.soft", q.goalMet ? "You have already done what this takes." : q.goal), doing(`Tell ${who} you will help`, start, { key: "personal-" + a.id, said: `${who} will remember that.${q.goalMet ? "" : " Now see it through."}`, options: { quiet: true, did: `Promise to help ${who}` } })] : h("p.soft", `${who} will talk about it in town.`);
    const [, level, skill, does] = /^At level (\d+), (.+?) becomes available: (.*)$/.exec(q.reward) || [], reward = skill ? `${q.rewarded ? "Unlocked" : "Unlocks"} ${skill}${G.view.player.level < level ? ` from level ${level}` : ""}: ${does}` : q.reward;
    return h("article.quest", { key: "personal", data: { row: "personal-" + a.id } }, icon("conversation"), h("div", h("h3", q.name), q.rewarded ? null : h("p.thing-tale", q.prompt), now, h("p.soft", B.words(reward))));
  }
  function person(a) {
    const leaving = a.uneasy ? h("p.leaving", { key: "leaving" }, h("strong", `${nameOf(a)} may leave. `), "They are unhappy with how this chapter is going, and may go away for a while if it ends like this. Choices they agree with can still change that.") : null;
    return [header(a), leaving, conditions(a), aid(a), gear(a), a.hero ? null : personal(a),
      a.hero ? h("div.columns", { key: "columns" }, h("div", checks(a), abilities(a)), h("div", uses(a)))
        : h("div.columns", { key: "columns" }, h("div", between(a)), h("div", orders(a), checks(a)))];
  }
  const away = (a) => [h("header.person-head", { key: "head" }, h("div", h("h2#personName", a.name), h("p.person-line", `${a.role}, away for now`), h("p", `${firstName(a.name)} has left the party for a while, wearing what they had on, and will be back once “${a.untilName}” is done.`)))];

  // ---------------------------------------------------------------- a slot, and everything that could go in it
  const slotLabel = (slot) => SLOTS.find(([s]) => s === slot)[1];
  // The whole party can be dressed from one sheet: the people and the four places stand at its top, and it ends with what is next.
  function gearSheet(personId, slot) {
    let order = [];
    const person = () => people().find((a) => a.id === personId);
    // The order is decided when a place is opened, so a row never jumps away from the finger that pressed it.
    const arrange = () => { order = fits(slot).map((i) => ({ i, w: B.who(i).find((w) => w.member.id === personId) })).sort((x, y) => (y.w?.worn || 0) - (x.w?.worn || 0) || (y.w?.gain || 0) - (x.w?.gain || 0)).map((x) => x.i.id); };
    const turn = (sheet, id, to) => { personId = id; slot = to; arrange(); G.receipt(""); sheet.draw(); };
    const places = (sheet) => h("div.fit", { key: "places" },
      h("div.fit-row", { role: "group", aria: { label: "Who" }, style: { "--n": String(people().length) } }, people().map((a) => h("button.fit-one", { key: "fit-" + a.id, data: { fitWho: a.id }, aria: { pressed: a.id === personId }, onclick: () => turn(sheet, a.id, slot) }, medallion(a), h("span", nameOf(a))))),
      h("div.fit-row", { role: "group", aria: { label: "Where" }, style: { "--n": "4" } }, SLOTS.map(([id, label, empty]) => { const item = packItem(person().equipment?.[id]); return h("button.fit-one", { key: "fit-" + id, data: { fitSlot: id }, aria: { pressed: id === slot }, onclick: () => turn(sheet, personId, id) }, icon(item ? B.picture(item) : empty), h("span", label), !fighting() && better(person(), id) ? [h("span.tab-dot"), srOnly(", something better in the pack")] : null); })));
    const next = (sheet) => {
      const s = SLOTS[SLOTS.findIndex(([id]) => id === slot) + 1], a = people()[people().findIndex((x) => x.id === personId) + 1], go = (id, to) => () => { turn(sheet, id, to); sheet.dialog.scrollTop = 0; sheet.dialog.querySelector("h2").focus({ preventScroll: true }); };
      return h("div.line-up", { key: "next" }, s ? button(`Next: ${s[1].toLowerCase()}`, go(personId, s[0]), { key: "next-slot" }) : null, a ? button(`Next: ${nameOf(a)}`, go(a.id, SLOTS[0][0]), { key: "next-person" }) : null, !s && !a ? button("Done", () => sheet.close(), { key: "next-done" }) : null);
    };
    arrange();
    G.sheet({ id: "gearSheet", onclose: () => G.receipt(""), title: () => `${nameOf(person() || { name: "" })}: ${slotLabel(slot).toLowerCase()}`, body: (sheet) => {
      const a = person(); if (!a) return null;
      const all = fits(slot).sort((x, y) => (order.indexOf(x.id) + 1 || 999) - (order.indexOf(y.id) + 1 || 999)).map((i) => ({ i, w: B.who(i).find((w) => w.member.id === a.id) })).filter((x) => x.w), able = all.filter((x) => x.w.can || x.w.worn), rest = all.filter((x) => !x.w.can && !x.w.worn);
      const shop = inTown() && G.view.world.town.emptied !== true ? button("See what the shop has", () => { sheet.close(); G.go("prepare", { part: "outfitter", top: true }); }) : null;
      return [
        places(sheet),
        fighting() ? h("p.warn", { key: "locked" }, "Gear stays as it is until the fight is over.") : null,
        able.length ? h("ul.choices-gear", { key: "able" }, able.map(({ i, w }) => h("li", { key: "wear-" + i.id }, B.row(i, { key: "wear-" + i.id, note: w.worn ? h("p.thing-note", h("strong", B.hasNow(i, a.hero ? "You" : ""))) : h("p.thing-note", B.changes(w.lines), i.available < 1 ? h("span.soft", `. ${names(M.owners(G.view, i.id).map((o) => firstName(o.name)))} ${M.owners(G.view, i.id).length > 1 ? "have" : "has"} the only ${i.quantity > 1 ? "ones" : "one"}`) : null), doing: wearButton(i, w) })))) : h("p.empty", { key: "none" }, `Nothing in the pack goes here for ${a.hero ? "you" : nameOf(a)} yet.`),
        shop && !able.some((x) => !x.w.worn && x.i.available > 0) ? h("div", { key: "shop" }, shop) : null,
        next(sheet),
        rest.length ? fold("not-" + slot, `${plural(rest.length, "thing")} ${a.hero ? "you" : nameOf(a)} can't use`, () => h("ul.choices-gear", rest.map(({ i, w }) => h("li", { key: "no-" + i.id }, B.row(i, { key: "no-" + i.id, note: h("p.thing-note.warn", w.why) }))))) : null
      ];
    } });
  }
  const putAway = (slot) => (["mainHand", "offHand"].includes(slot) ? "Put away" : "Take off");
  // The button that puts something on one person, or takes it off again. null when they cannot use it.
  function wearButton(item, w, { cls = "btn-small", label = "Equip", before = null } = {}) {
    const a = w.member, who = nameOf(a), props = { cls, key: `wear-${item.id}-${a.id}`, data: { equipItem: item.id, targetId: a.id } };
    if (fighting()) return null;
    if (w.worn) return doing(putAway(item.slot), { type: "unequip", actorId: a.id, slot: item.slot }, { ...props, aria: { label: `${putAway(item.slot)} ${item.name}` }, said: `${item.name} is back in the pack.` });
    if (!w.can) return null;
    const holder = item.available > 0 ? null : M.owners(G.view, item.id).find((o) => o.actorId !== a.id);
    const wear = async () => {
      before?.();
      // A shield needs a free hand, and the only copy has to come off somebody else first.
      if (w.bothHands && !(await move({ type: "unequip", actorId: a.id, slot: "mainHand" }))) return;
      if (holder && !(await move({ type: "unequip", actorId: holder.actorId, slot: holder.slot }))) return;
      const gains = w.lines.filter((l) => l.tone !== "warn").slice(0, 3).map((l) => l.text).join(", ");
      await move({ type: "equip", itemId: item.id, actorId: a.id }, `${a.hero ? "You have" : who + " has"} the ${item.name}${holder ? ` from ${firstName(holder.name)}` : ""}${w.bothHands ? `, and the ${packItem(a.equipment?.mainHand)?.name || "weapon"} is in the pack` : ""}${gains ? `: ${gains}` : ""}.`);
    };
    const says = holder ? `Take from ${holder.actorId === "player" ? G.view.player.name : firstName(holder.name)}` : label, whom = a.hero || says.includes(who) ? "" : ` for ${who}`;
    return button(says, () => void wear(), { ...props, aria: { label: says === "Equip" ? `Equip ${item.name}${whom}` : `${says}: ${item.name}${whom}` } }); // the name begins with the words on the button
  }

  // ---------------------------------------------------------------- the pack
  const KINDS = [["all", "All"], ["gear", "Gear"], ["use", "To use"], ["tools", "Tools"], ["materials", "Materials"], ["story", "Story"]];
  const usable = (i) => i.category === "consumable" || i.canUseStory;
  const kindOf = (i) => (i.slot ? "gear" : usable(i) ? "use" : i.category === "tool" ? "tools" : i.category === "material" ? "materials" : "story");
  function sorted() {
    const groups = { better: [], use: [], tools: [], spare: [], materials: [], story: [], worn: [], later: [] };
    const offers = [], taken = new Set(), put = (group, item, best = null) => groups[group].push({ item, best });
    for (const item of pack()) {
      const type = kindOf(item), able = type === "gear" ? B.who(item).filter((w) => w.can) : [];
      if (type !== "gear") put(type, item); else if (item.available < 1) put("worn", item); else if (!able.length) put("later", item);
      else offers.push({ item, able: able.filter((w) => !w.worn && w.gain > .3) });
    }
    // The best thing for each place on each person comes first; a second best for the same place is spare.
    offers.sort((x, y) => (y.able[0]?.gain || 0) - (x.able[0]?.gain || 0));
    for (const { item, able } of offers) { const best = able.find((w) => !taken.has(w.member.id + item.slot)); if (best) taken.add(best.member.id + item.slot); put(best ? "better" : "spare", item, best); }
    for (const g of ["spare", "worn", "later"]) groups[g].sort((x, y) => (y.item.value || 0) - (x.item.value || 0));
    for (const [id, place] of kept) for (const g of Object.keys(groups)) {
      const i = groups[g].findIndex((x) => x.item.id === id); if (i < 0) continue;
      const [entry] = groups[g].splice(i, 1); groups.better.splice(place, 0, { ...entry, best: entry.best || B.who(entry.item).find((w) => w.worn) }); break;
    }
    return groups;
  }
  const GROUPS = [["better", "Better than what you wear"], ["use", "To use"], ["tools", "Tools"], ["spare", "Spare gear"], ["materials", "Materials"], ["story", "Part of the story"], ["worn", "Being worn", true], ["later", "Nobody can use these yet", true]];
  const matches = (i, q) => !q || [i.name, i.purpose, i.description, ...M.owners(G.view, i.id).map((o) => o.name)].join(" ").toLowerCase().includes(q);
  function packRow({ item, best }, place) {
    const act = fighting() ? null : best ? wearButton(item, best, { label: best.member.hero ? "Equip" : `Give to ${nameOf(best.member)}`, before: () => { if (!kept.has(item.id)) kept.set(item.id, place); } }) : usable(item) && item.canUseStory ? button("Use", () => itemSheet(item.id), { cls: "btn-small", key: "use-" + item.id, data: { useItem: item.id }, aria: { label: `Use ${item.name}`, haspopup: "dialog" } }) : null;
    return B.row(item, { key: "pack-" + item.id, count: item.quantity, open: () => itemSheet(item.id), doing: act, data: { inventoryId: item.id }, note: best?.worn ? h("p.thing-note", h("strong", B.hasNow(item, best.member.hero ? "You" : nameOf(best.member)))) : best ? h("p.thing-note", `For ${best.member.hero ? "you" : nameOf(best.member)}: `, B.changes(best.lines, 3)) : item.charges ? h("p.thing-note.soft", `${plural(item.charges, "use")} left in the open one`) : undefined });
  }
  function packPage() {
    const all = pack(), groups = sorted(), q = query.trim().toLowerCase(), has = new Set(all.map(kindOf)), show_ = kind === "all" || has.has(kind) ? kind : "all";
    const list = GROUPS.map(([id, title, folded]) => ({ id, title, folded, items: groups[id].filter(({ item }) => (show_ === "all" || kindOf(item) === show_) && matches(item, q)) })).filter((g) => g.items.length), found = list.reduce((n, g) => n + g.items.length, 0);
    return [
      h("header.person-head", { key: "head" }, h("div", h("h2", "The pack"), h("p", `Shared by everyone. ${plural(all.length, "kind")} of things, ${number(G.view.player.gold)} gold. `, inTown() && G.view.world.sellable?.length ? h("button.link", { onclick: () => G.go("prepare", { part: "storage", top: true }) }, "Sell what you don't need") : null))),
      all.length > 6 ? h("div.pack-tools#inventoryFilters", { key: "tools" },
        h("div.switch#inventoryCategory", { role: "radiogroup", aria: { label: "What to show" }, onkeydown: pickKeys }, KINDS.filter(([id]) => id === "all" || has.has(id)).map(([id, label]) => h("button", { key: "kind-" + id, role: "radio", tabindex: id === show_ ? "0" : "-1", data: { kind: id }, aria: { checked: id === show_ }, onclick: () => { kind = id; G.render(); } }, label))),
        all.length > 12 ? h("label.pack-find", srOnly("Find something in the pack"), h("input#inventorySearch", { type: "search", maxlength: "80", placeholder: "Find something", value: query, oninput: (e) => { query = e.target.value; G.render(); } })) : null) : null,
      h("p.sr-only#inventoryFilterCount", { role: "status" }, q || show_ !== "all" ? `${found} of ${all.length} shown` : ""),
      h("div.pack#inventoryCards", { key: "pack" }, list.map(({ id, title, folded, items }) => {
        const rows = () => h("div.things", items.map((x) => packRow(x, groups[id].indexOf(x))));
        return folded && !q ? fold("pack-" + id, title, rows, { note: `${items.length}`, usual: false }) : h("section", { key: "pack-" + id }, h("h3", title), rows());
      }), found ? null : h("p.empty", { key: "nothing" }, all.length ? ["Nothing here is called that. ", h("button.link#inventoryFilterReset", { onclick: () => { query = ""; kind = "all"; byId("inventorySearch") && (byId("inventorySearch").value = ""); G.render(); (byId("inventorySearch") || byId("partyPage")).focus(); } }, "Show the whole pack")] : "The pack is empty."))
    ];
  }
  function itemSheet(id) {
    G.sheet({ id: "itemSheet", onclose: () => G.receipt(""), title: packItem(id).name, body: () => {
      const item = packItem(id); if (!item) return null;
      const sale = (G.view.world?.sellable || []).find((s) => s.itemId === id), wearers = M.owners(G.view, id).map((o) => firstName(o.name)), have = [`You have ${item.quantity}`, wearers.length ? `worn by ${names(wearers)}` : "", item.charges ? `${plural(item.charges, "use")} left in the open one` : ""].filter(Boolean).join(", ");
      const worth = item.category === "quest" ? "This belongs to the story and can't be sold." : sale?.sellPrice ? `A shop pays ${plural(sale.sellPrice, "gold", "gold")} for one.${sale.partial ? " Only unopened ones sell." : ""}` : item.value ? `Worth ${number(item.value)} gold${wearers.length ? "; take it off before you sell it" : ""}.` : "";
      return [useList(item), B.detail(item, { have, act: item.canEquip ? (w) => wearButton(item, w) : null }), worth ? h("p.soft", { key: "worth" }, worth) : null];
    } });
  }
  // Who gets the potion. Somebody it would not help says so instead of taking it.
  function useList(item) {
    if (!usable(item)) return null;
    if (!item.canUseStory) return h("p", { key: "use" }, h("strong", "This is for a fight. "), "It stands among your actions there.");
    if (fighting()) return h("p", { key: "use" }, "Use it from the fight itself.");
    const send = (targetId, label, name) => doing(label, { type: "use-item", itemId: item.id, targetId }, { key: `use-${item.id}-${targetId}`, cls: "btn-small", said: helped(targetId), data: { targetId }, aria: { label: name ? `Use ${item.name} on ${name}` : `${label}: ${item.name}` } });
    if (item.targetKind !== "ally") return h("div.line-up", { key: "use", data: { row: "use-here" } }, send("player", "Use it here"), h("span.soft", "It only does something in a few places."));
    const heals = HEALS.includes(item.id);
    return h("section", { key: "use" }, h("h3", heals ? "Who needs it?" : "Who is it for?"), h("ul.wearers", [...people()].sort((x, y) => (heals ? share(x) - share(y) : (y.conditions?.length || 0) - (x.conditions?.length || 0))).map((a) => h("li.wearer", { key: "on-" + a.id, data: { row: `use-${item.id}-${a.id}` } }, medallion(a), h("div", h("strong", nameOf(a)), h("p.soft", a.hp <= 0 ? "Down" : `Health ${a.hp} of ${a.maxHp}`, a.conditions?.length ? `, ${a.conditions.map((c) => B.words(c.name).toLowerCase()).join(", ")}` : "")),
      h("div.thing-do", heals && a.hp >= a.maxHp ? h("span.soft", "Not hurt") : send(a.id, "Use", nameOf(a)))))));
  }

  // ---------------------------------------------------------------- growth
  const ABILITY = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  const KEY = { Fighter: "str", Rogue: "dex", Wizard: "int", Cleric: "wis", Ranger: "dex", Bard: "cha" }; // what the class's own skills are rolled with
  const REFINED = { force: ["Force", "+2 damage on attacks and damage spells that hit."], control: ["Control", "Your class technique also leaves the enemy easier to hit for one attack."], economy: ["Endurance", "One more Technique between rests, and +1 to rolls for the task of a fight."] };
  const refined = (id) => (id === "control" && { Cleric: ["Control", "Whoever you heal with Sanctuary also rolls two dice on their next attack and keeps the better one."], Bard: ["Control", "Rallying Verse helps everyone's next attack, not only the next one in the party."] }[G.view.player.className]) || REFINED[id];
  let picked = ""; // the option that is chosen but not yet learnt

  // What each level brings. The engine's own texts for these are notes ("3 Technique uses"), so here are sentences:
  // [its name in the path, how "Level 5 …" goes on, what that means].
  const TECHNIQUE = {
    Fighter: { name: "Interception Stance", kind: "intercept", target: "ally" }, Rogue: { name: "Dirty Trick", kind: "weaponControl", target: "enemy" }, Wizard: { name: "Arcane Snare", kind: "snare", target: "enemy", ability: "int" },
    Cleric: { name: "Sanctuary", kind: "sanctuary", target: "ally" }, Ranger: { name: "Pinning Shot", kind: "weaponControl", target: "enemy" }, Bard: { name: "Rallying Verse", kind: "rally", target: "none" }
  };
  function brings(n) {
    const t = TECHNIQUE[G.view.player.className], { job, specialization } = G.view.progression, skill = job?.skills.find((s) => s.level === n && !s.learnt), does = skill ? strength(skill) || plainSkill(skill.description) : "";
    if (n < 10) return {
      2: [t.name, `teaches you ${t.name}`, `${strength({ ...t, level: 2 })} You can use it twice between rests.`],
      3: ["Choose a talent", "lets you choose a talent", "It can be better aim, tougher armour, steadier nerves, sharper eyes or stronger healing."],
      4: ["Raise an ability", "lets you raise an ability", "The one you choose goes up by two points, to 20 at most."],
      5: ["Sharpen what you do", "lets you sharpen what you do", `You choose more damage, a better ${t.name} or more uses of it. Your attacks get stronger as well.`],
      6: ["Train in something", "lets you train in something", "You choose what. The tools in the pack help you more from then on, too."],
      7: ["Fighting together", "lets you fight together with your companions", `Once you have helped a companion with their own trouble, you can strike as one. You also get one more use of ${t.name} between rests.`],
      8: ["Choose a talent, or raise an ability", "lets you choose a second talent or raise an ability", "You keep it for good."],
      9: ["Mastery", `makes you a master of ${t.name}`, `You get one more use of ${t.name} between rests, and +2 to rolls for the task of a fight.`]
    }[n];
    if (n === 10) return ["The Oath of the Road", "opens the trial of the Oath of the Road", skill ? `It teaches you ${skill.name}. ${does}` : ""];
    if (n === 20 && !specialization) return ["Your 2nd job", "lets you choose your 2nd job, one of three", "You learn its first skill at once."];
    if ((n === 40 || n === 70) && job?.branch) return [n === 40 ? job.branch.third : job.branch.fourth, `opens the trial that makes you ${window.BriarwatchBoard.an(n === 40 ? job.branch.third : job.branch.fourth)}`, "It starts from the notice board in town."];
    return skill ? [skill.name, `teaches you ${skill.name}`, does] : ["", "brings more health, and a little more damage and healing", "The enemies you meet get stronger as well."];
  }
  function experience() {
    const p = G.view.progression, x = G.view.player, r = p.renown, early = r && p.job.tier < 4, ahead = p.nextXp && brings(x.level + 1); // renown waits for the 4th job
    const [from, of, to] = p.nextXp ? [x.xp - p.previousXp, p.nextXp - p.previousXp, `to level ${x.level + 1}`] : r && !early ? [r.xpIntoRank, r.rankXp, `to renown rank ${r.rank + 1}`] : [1, 1, ""];
    return h("section.xp#xpSummary", { key: "xp" }, h("p", h("strong", to ? `${number(from)} of ${number(of)} XP` : "The highest level"), to ? ` ${to}` : ""),
      h("span.bar.is-xp", h("span", { style: { width: `${Math.max(0, Math.min(100, (100 * from) / Math.max(1, of)))}%` } })),
      h("p.soft", early ? "Take your 4th job, and every bit of XP after it counts towards renown." : p.nextXp ? `Level ${x.level + 1} ${ahead[1]}. ${ahead[2]}` : `Each rank gives you one more boon, and takes ${number(of)} XP.`, p.nextXp && G.view.party.length ? " Your companions level up with you." : ""));
  }
  // An option in a player's words: what it is, and what changes.
  function optionWords(o) {
    const x = G.view.player, [type, id] = o.id.split(":");
    if (type === "ability") { const a = x.abilities[id], to = Math.min(20, a.score + 2), up = Math.floor((to - 10) / 2) - a.modifier, uses = upper(B.words(a.summary.replace(/\.$/, ""))); return { name: `${ABILITY[id]}, ${a.score} to ${to}`, about: `${up ? `The bonus goes from ${signed(a.modifier)} to ${signed(a.modifier + up)}` : "No change to the bonus yet"}. ${uses}.${id === "con" && up ? ` You get ${up * x.level} more health at once.` : ""}`, note: KEY[x.className] === id ? `What a ${x.className.toLowerCase()} relies on` : "" }; }
    if (type === "skill") { const s = x.skills[id], to = s.bonus + x.proficiency; return { name: s.name, about: `${signed(s.bonus)} becomes ${signed(to)}${s.proficient ? ", an expert's bonus" : ""}` }; }
    if (REFINED[id || type]) { const [name, about] = refined(id || type); return { name, about }; }
    return { name: o.name, about: B.words(o.description).replace("Does not increase how hard spells are to resist.", "Spells do not get harder to resist.") };
  }
  // One card. Pressing it chooses; the button that learns it for good then stands inside.
  function option(group, o, { learn, note = "", lead = null, more = null, disabled = false }) {
    const id = `${group}/${o.id}`, on = picked === id;
    return h("div.option", { key: "option-" + id, class: on ? "is-on" : "", data: { option: o.id } },
      h("button.option-pick", { key: "pick-" + id, role: "radio", disabled, tabindex: "0", aria: { checked: on }, onclick: () => { picked = on ? "" : id; G.render(); } }, h("span.option-mark", { aria: { hidden: true } }), h("span", h("strong", o.name), o.note ? h("small", ` ${o.note}`) : null, h("span", o.about))),
      on ? h("div.option-do", lead, fighting() ? h("p.soft", "Finish the fight first.") : h("div.line-up", learn, note ? h("span.soft", note) : null), more) : null);
  }
  function picks() {
    const p = G.view.progression, x = G.view.player, groups = [];
    for (const r of p.pending) groups.push({ id: "level-" + r.level, title: brings(r.level)[0], note: `from level ${r.level}`, small: r.level === 6, options: r.options.map((o) => { const w = { id: o.id, ...optionWords(o) }, name = w.name.replace(/, .*/, ""); return [w, { note: "You keep it for good.", learn: doing(o.id.startsWith("ability") ? `Raise ${name}` : o.id.startsWith("skill") ? `Train ${name}` : `Learn ${name}`, { type: "choose-reward", level: r.level, optionId: o.id }, { cls: "is-lit", key: "learn", said: o.id.startsWith("ability") ? `${name} is now ${x.abilities[o.id.slice(8)].score + 2 > 20 ? 20 : x.abilities[o.id.slice(8)].score + 2}.` : o.id.startsWith("skill") ? `You are now ${x.skills[o.id.slice(6)].proficient ? "an expert" : "trained"} in ${name}.` : `You have learnt ${name}.` }) }]; }) });
    if (p.specializationOptions?.length) groups.push({ id: "branch", title: "Choose your 2nd job", note: "one of three, for good", about: "It gives you new skills now, and decides what you can become at level 40 and 70. You keep every skill you already have.", options: p.specializationOptions.map((s) => ({ ...s, skills: s.skills.map((k, i) => (i ? k : { ...s, ...k, tag: costOf(s) })) })).map((s) => [{ id: s.id, name: s.name, about: picked === "branch/" + s.id ? s.style : [s.style, h("span.option-now", h("strong", `${s.skills[0].name}. `), strength(s.skills[0]))] }, { learn: doing(`Become ${window.BriarwatchBoard.an(s.name)}`, { type: "specialize", specializationId: s.id }, { cls: "is-lit", key: "learn", said: `You are ${window.BriarwatchBoard.an(s.name)} now, and you have learnt ${s.skills[0].name}.` }), note: "You will be asked once more.", lead: h("p", `Later ${s.third} at level 40, and ${s.fourth} at level 70.`), more: skillRows(s.skills.map((k) => ({ ...k, learnt: k.level <= x.level })), true) }]) });
    if (p.renown?.pending) groups.push({ id: "boon", title: `Choose ${p.renown.pending === 1 ? "a boon" : plural(p.renown.pending, "boon")}`, note: `renown rank ${p.renown.rank}`, about: "Each can be taken again until it is full. Adventures written for you get tougher as your renown rises.", options: p.renown.boons.map((b) => [{ id: b.id, name: b.name, note: `${b.stacks} of ${b.cap} taken`, about: b.available ? B.words(b.description) : `${B.words(b.description)} You have all there is of this one.` }, { disabled: !b.available, learn: doing(`Take ${b.name}`, { type: "choose-boon", boonId: b.id }, { cls: "is-lit", key: "learn", said: `${b.name} is yours. ${B.words(b.description)}` }) }]) });
    if (!groups.length) return null;
    const open = groups.find((g) => opened.get("pick") === g.id) || groups[0];
    return groups.map((g) => h("section.pick", { key: "pick-" + g.id, class: g === open ? "is-open" : "", data: { pick: g.id } },
      h("h3", groups.length > 1 ? h("button.flap-head", { key: "open-" + g.id, aria: { expanded: g === open }, onclick: () => { opened.set("pick", g.id); picked = ""; G.render(); } }, h("span.flap-mark", { aria: { hidden: true } }), h("span", g.title, h("small", g.note))) : [g.title, h("small", g.note)]),
      g === open ? [g.about ? h("p.soft", g.about) : null, h("div.options", { role: "radiogroup", class: g.small ? "is-small" : g.id === "branch" ? "is-wide" : "", aria: { label: g.title }, onkeydown: optionKeys }, g.options.map(([o, more]) => option(g.id, o, more)))] : null));
  }
  // Arrows walk the options without choosing: a choice here changes the page under the reader.
  function optionKeys(event) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const all = [...event.currentTarget.querySelectorAll(".option-pick:not(:disabled)")], i = all.indexOf(document.activeElement); if (i < 0) return;
    event.preventDefault(); all[window.BriarwatchView.nextIndex({ ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft" }[event.key] || event.key, i, all.length)].focus();
  }

  // ---- the path: every skill, at the level it belongs to
  const skillName = (t) => (t.id.startsWith("spec:") ? t.description.split(":")[0] : t.name);
  const COST = { spellSlots1: "a spell slot", technique: "a Technique", advancement: "a job skill use", ultimate: "once between nights", huntersMark: "a mark", bardicInspiration: "an inspiration", secondWind: "once between rests" };
  function costOf(t) {
    if (t.ultimate) return "Ultimate, once between nights";
    return [t.cost === "bonus" ? "Bonus action" : t.cost === "action" ? "Action" : "", t.resource ? COST[t.resource] || "a use" : "", t.limit === "oncePerCombat" ? "once a fight" : ""].filter(Boolean).join(", ");
  }
  const plainSkill = (text) => B.words(String(text || "").replace(/^(Bonus action|Action): /, "").replace(/ ?(Costs )?one spell slot\.?$/i, "").replace(/^Ultimate\. /, "").replace(/ At your level its dice and amounts are multiplied by (\d)\./, (_, n) => ` ${{ 2: "Twice", 3: "Three times" }[n] || n + " times"} as strong at your level.`).replace(/Its objective push works once per fight/, "The task moves on only once per fight").replace(/the combat objective advances/g, "the task of the fight moves on").replace(/advances the combat objective/g, "moves the task of the fight on").replace(/advance an objective twice/, "move the task of the fight on two steps").replace(/make two points of objective progress/, "move the task of the fight on two steps").replace(/an interception ward/g, "a ward that weakens the next hit").replace(/ Free cantrip;? ?(improved at level 5)?/, " Costs nothing").replace(/;$/, "")).replace(/^([a-z])/, (c) => c.toUpperCase()).replace(/([^.!?])$/, "$1.");
  function skillRows(skills, all = false) {
    return h("ul.skills", skills.map((k) => h("li", { key: "skill-" + (k.key || k.id || k.name), class: k.learnt ? "" : "is-ahead", data: { state: k.learnt ? "learnt" : "ahead" } },
      h("span.skill-level", k.learnt && !all ? icon("check-mark") : null, srOnly(k.learnt ? "Learnt, level " : "At level "), String(k.level)), h("div", h("strong", k.name), k.tag || k.passive || k.ultimate ? h("small", k.tag || (k.ultimate ? "Ultimate, once between nights" : "Always on")) : null, h("p", strength(k) || plainSkill(k.description))))));
  }
  // The first job: what the class can do, the choices made on the way, and the small gains between them.
  function firstJob() {
    const p = G.view.progression, x = G.view.player, chosen = (r) => { const [type, id] = String(r.choice).split(":"), talent = p.talents.find((t) => t.id === r.choice); return type === "ability" ? { name: `${ABILITY[id]} raised`, description: `+2 ${ABILITY[id]}.` } : type === "skill" ? { name: `Training in ${x.skills[id]?.name || titleCase(id)}`, description: "A better bonus on every such check." } : talent ? { name: talent.name, description: talent.description } : { name: refined(r.choice)?.[0] || titleCase(r.choice), description: refined(r.choice)?.[1] || "" }; };
    const own = p.techniques.filter((t) => !/^(spec|job):/.test(t.id)).map((t) => ({ ...t, key: t.id, level: t.minLevel || 1, tag: costOf(t), learnt: true }));
    const steps = p.rewards.filter((r) => !r.through && [2, 3, 4, 5, 6, 7, 8, 9].includes(r.level)).map((r) => (r.choice ? { key: "step-" + r.level, level: r.level, tag: "Your choice", learnt: true, ...chosen(r) }
      : r.level === 2 && r.reached ? null : { key: "step-" + r.level, level: r.level, name: brings(r.level)[0], learnt: r.reached && [2, 7, 9].includes(r.level), tag: r.reached && ![7, 9].includes(r.level) ? "waiting for you, above" : "", description: brings(r.level)[2] })).filter(Boolean);
    return [...own, ...steps, ...jobSkills(p.job.skills.filter((s) => s.source === "1st job"))].sort((a, b) => a.level - b.level);
  }
  // A learnt skill is described as it works now, at this level.
  function jobSkills(skills) {
    const now = G.view.progression.techniques;
    return skills.map((s) => { const t = now.find((x) => x.id === `job:${s.id}` || x.id === `spec:${s.id}`); return { ...s, ...(t && { kind: t.kind, effects: t.effects, ability: t.ability, target: t.target }), description: (t?.description || s.description).replace(`${s.name}: `, ""), tag: t ? costOf(t) : s.cost ? costOf(s) : "" }; });
  }
  const lineOf = (skills) => names(skills.map((s) => s.name));
  function step(id, from, state, title, note, skills, { usual = false } = {}) {
    const learnt = skills.filter((s) => s.learnt), open = isOpen("step-" + id, usual);
    return h("li.stage", { key: "step-" + id, data: { state, tier: id } }, h("span.stage-mark", { aria: { hidden: true } }, state === "done" ? icon("check-mark") : String(from)),
      h("div", h("h4", h("button.flap-head", { key: "head-step-" + id, aria: { expanded: open }, onclick: () => { opened.set("step-" + id, !open); G.render(); } }, h("span", title, h("small", note)), h("span.flap-mark", { aria: { hidden: true } }))),
        open ? skillRows(skills) : h("p.soft", learnt.length === skills.length ? lineOf(skills) : learnt.length ? `${learnt.length} of ${skills.length} learnt. Next ${skills.find((s) => !s.learnt).name} at level ${skills.find((s) => !s.learnt).level}` : lineOf(skills), "."))) ;
  }
  function branchFold(b, taken) {
    return fold("branch-" + b.id, b.name, () => [h("p", `${b.style} Later ${b.third}, then ${b.fourth}.`), skillRows([...b.skills, ...b.thirdSkills, ...b.fourthSkills], true)], { note: taken ? "not taken" : b.style, level: 5 });
  }
  function path() {
    const p = G.view.progression, job = p.job, level = G.view.player.level; if (!job) return null;
    const b = job.branch, second = b ? jobSkills(job.skills.filter((s) => s.source === b.name && !s.third && !s.fourth)) : [], third = jobSkills(job.skills.filter((s) => s.third)), fourth = jobSkills(job.skills.filter((s) => s.fourth)), others = job.branches.filter((x) => !x.chosen);
    const state = (tier, skills) => (skills.length && skills.every((s) => s.learnt) ? "done" : job.tier === tier ? "now" : job.tier < tier ? (job.tier === tier - 1 ? "next" : "later") : "now");
    const first = firstJob();
    return h("section.path#jobTree", { key: "path", aria: { labelledby: "pathTitle" } }, h("h3#pathTitle", "Your path"),
      h("p.soft", job.nextSkill ? `Next: ${job.nextSkill.name.replace(/^Choose /, "choose ").replace(/^Pass /, "pass ")}${job.nextSkill.level > level ? ` at level ${job.nextSkill.level}` : ""}.` : "You have learnt every skill on this path."),
      h("ol.stages", step("first", 1, state(1, first), job.className, "level 1 to 19", first, { usual: job.tier === 1 && level < 20 }),
        b ? step("second", 20, state(2, second), b.name, "2nd job, level 20 to 39", second, { usual: job.tier === 2 })
          : h("li.stage", { key: "step-open", data: { state: level >= 20 ? "now" : "next", tier: "second" } }, h("span.stage-mark", { aria: { hidden: true } }, "20"), h("div", h("h4", "Your 2nd job", h("small", "one of three, at level 20")), h("div", others.map((x) => branchFold(x, false))))),
        b ? step("third", 40, job.trial === "third" && job.trialReady ? "now" : state(3, third), b.third, `3rd job, level 40 to 69${job.tier < 3 ? ", after a trial" : ""}`, third, { usual: job.tier === 3 }) : h("li.stage", { key: "step-40", data: { state: "later" } }, h("span.stage-mark", { aria: { hidden: true } }, "40"), h("div", h("h4", "Your 3rd job", h("small", "follows from the 2nd, after a trial")))),
        b ? step("fourth", 70, job.trial === "fourth" && job.trialReady ? "now" : state(4, fourth), b.fourth, `4th job, level 70 to 100${job.tier < 4 ? ", after a trial" : ""}`, fourth, { usual: job.tier === 4 }) : h("li.stage", { key: "step-70", data: { state: "later" } }, h("span.stage-mark", { aria: { hidden: true } }, "70"), h("div", h("h4", "Your 4th job", h("small", "after a last trial")))),
        h("li.stage", { key: "step-renown", data: { state: p.renown ? "now" : "later" } }, h("span.stage-mark", { aria: { hidden: true } }, "100"), h("div", h("h4", "Renown", h("small", p.renown ? `rank ${p.renown.rank}` : "after level 100")), h("p.soft", p.renown ? names(p.renown.boons.filter((x) => x.stacks).map((x) => `${x.name} ${x.stacks} of ${x.cap}`)) || "No boons yet." : "Every rank after the last level gives you a boon.")))),
      b ? fold("not-taken", "Paths not taken", () => others.map((x) => branchFold(x, true)), { note: names(others.map((x) => x.name)), cls: "is-not", level: 4 }) : null);
  }
  function growth() {
    const x = G.view.player, waiting = picks(), job = G.view.progression.job;
    const trial = job?.trialReady ? window.BriarwatchBoard.trial() || h("p", { key: "trial-later" }, `Your ${job.trialTitle} trial is ready. It starts from the notice board in town.`) : null;
    return [h("header.person-head", { key: "head" }, h("div", h("h2", "Growth"), h("p.person-line", `${x.name}, level ${x.level} ${job?.title || x.className}`))),
      experience(),
      // The answer to a choice stands here even when the last choice is gone.
      h("div.picks#progressionPanel", { key: "picks", data: { row: "picks" } }, waiting), trial, path()];
  }

  // ---------------------------------------------------------------- drawing
  function draw(root) {
    const everyone = people(), gone = (G.view.world?.away || []).find((a) => a.id === at), here = everyone.find((a) => a.id === at);
    if (!here && !gone && !["pack", "growth"].includes(at)) at = "player";
    patch(root, h("h1.sr-only.page-name", { key: "page-name" }, "The party"), tabs(), h("section.party-page#partyPage", { role: "tabpanel", tabindex: "-1", aria: { labelledby: "party-" + at }, data: { at } },
      h("div", { key: "page-" + at }, at === "pack" ? packPage() : at === "growth" ? growth() : gone ? away(gone) : person(here || everyone[0]))));
  }
  function enter(part) {
    if (!part) return;
    if (part === "growth") picked = "";
    kept.clear(); aided = "";
    at = part === "gear" || part === "hero" ? "player" : part;
  }
  // Only what happens in a fight counts, the blow that ends it included.
  let fought = false;
  document.addEventListener("briarwatch:payload", (event) => {
    const now = Boolean(G.view?.combat?.active), events = (event.detail.events || []).filter((e) => !/combat tactic/.test(e.text));
    if (now || fought) for (const a of G.view.party) { const t = M.contribution(a, events); if (t) latest[a.id] = B.words(window.BriarwatchPassage.plain(t)).replace(/ \u2014 /g, ", "); }
    fought = now;
  });
  document.addEventListener("briarwatch:opened", () => { at = "player"; kind = "all"; query = picked = ""; allChecks = false; opened.clear(); for (const k of Object.keys(latest)) delete latest[k]; fought = false; });
  G.screen("party", { draw, enter });
})();
