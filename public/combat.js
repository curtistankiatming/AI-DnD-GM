"use strict";
/* The fight screen: two lines of fighters in front of the place, what just happened, and the moves you have left.
 * story.js calls draw() while a fight is on. The engine decides everything; this file shows `view.combat` and
 * sends { type: 'combat', actionId, targetId }. */
(function () {
  const G = window.Game, I = window.BriarwatchIcons, V = window.BriarwatchView, plain = window.BriarwatchPassage.plain;
  const narrow = window.matchMedia("(max-width: 1099px)"); // no room for a column with the log
  // A phone held sideways has the fighters on its left and the moves on its right, each as small as on an upright one.
  const sideways = window.matchMedia("(min-width: 600px) and (max-width: 1099px) and (max-height: 500px)"), small = () => G.phone.matches || sideways.matches;
  const HERO = "player";

  let foeId = "", friendId = "";   // who the player pointed at
  let tab = "attack", usual = "";  // the open drawer of moves, and the free attack used last
  let weapon = null;               // the weapon attack as the engine last offered it
  let aim = "";                    // the move under the pointer: the enemies show its odds
  let log = [], move = null, last = null, say = "", root = null, tools = null;

  const fight = () => G.view.combat, fighters = () => fight().actors;
  const actor = (id) => fighters().find((a) => a.id === id) || null;
  const place = (a) => Number(a.id.split(":").pop()) || 0; // "enemy:goblin:2": enemies stand in the order of the encounter, numbers from left to right
  const foes = () => fighters().filter((a) => a.team === "enemy").sort((a, b) => place(a) - place(b)), friends = () => fighters().filter((a) => a.team !== "enemy").sort((a, b) => (b.id === HERO) - (a.id === HERO)); // you first, whoever won the initiative
  const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] || "");

  // ---------------------------------------------------------------- who is who
  // Two enemies of the same name get a number, the same one everywhere: "Marsh Bandit 2".
  function label(a) {
    const same = fighters().filter((x) => x.name === a.name).map((x) => x.id).sort();
    return same.length > 1 ? `${a.name} ${same.indexOf(a.id) + 1}` : a.name;
  }
  const called = (a) => (a.id === HERO ? "you" : a.team === "enemy" ? label(a).replace(/^The /, "the ") : firstName(a.name)); // in the middle of a sentence
  function face(a) {
    if (a.id === HERO) return { ...a, className: G.view.player.className };
    const member = (G.view.party || []).find((m) => `companion:${m.id}` === a.id);
    return member ? { ...a, role: member.role } : a;
  }
  const crest = (a) => medallion(face(a), { foe: a.team === "enemy" });
  const mark = (a) => icon(a.team === "enemy" ? I.foe(a) : I.person(face(a)));

  // ---------------------------------------------------------------- conditions, in plain words
  // [short name, good (1) or bad (-1) for whoever has it, what it does]
  const CONDITIONS = {
    covered: ["Helped", 1, "The next roll for the task uses two dice and the better one counts."], inspired: ["Encouraged", 1, "Adds 1 to 6 to the next roll that would fail."],
    dodging: ["Dodging", 1, "Attacks on them roll two dice and the worse one counts."], guarded: ["Guarded", 1, "+2 armour."], disengaged: ["Out of reach", 1, "+2 armour."],
    intercept: ["Warded", 1, "The next hit on them is weaker, and the attacker is struck back."], taunting: ["Drawing attacks", 1, "Enemies go for them first."],
    hidden: ["Hidden", 1, "Their next attack rolls two dice and the better one counts."], packReady: ["Ready", 1, "Their next attack rolls two dice and the better one counts."],
    shadowStrike: ["Shadow strike", 1, "Their next hit deals 2 to 12 more damage."], fortified: ["Fortified", 1], empowered: ["Empowered", 1], blessed: ["Blessed", 1, "Adds 1 to 4 to the next saving throw."],
    coating: ["Ward oil", 1, "Weapon hits deal 1 to 4 more radiant damage."], poisonWard: ["Antitoxin", 1, "Two dice on the next save against poison, and the better one counts."],
    outclassing: ["Outclasses you", 1], weakened: ["Weakened", -1], vulnerable: ["Vulnerable", -1], slowed: ["Slowed", -1], burning: ["Burning", -1],
    guiding: ["Exposed", -1, "The next attack on them rolls two dice and the better one counts."], mocked: ["Off balance", -1, "Their next attack rolls two dice and the worse one counts."],
    stunned: ["Stunned", -1, "Loses the next turn."], surprised: ["Caught off guard", -1, "Loses the first turn."], poisoned: ["Poisoned", -1, "Their rolls use two dice and the worse one counts."],
    frightened: ["Frightened", -1, "Their next attack rolls two dice and the worse one counts."], bleeding: ["Bleeding", -1, "Loses 1 HP at the start of each turn."],
    sleeping: ["Asleep", -1, "Misses every turn until something hurts them."], deafened: ["Deafened", -1, "Ears ringing from the blow."]
  };
  function conditions(a) {
    const side = a.team === "enemy" ? -1 : 1, c = fight(), out = [];
    const add = (id, name, worth, about, left) => out.push({ id, name, about, left, way: worth, tone: worth * side > 0 ? "good" : worth ? "bad" : "neutral" });
    for (const x of a.conditions || []) {
      const [name, worth, about] = CONDITIONS[x.id] || [String(x.name || titleCase(x.id)).split(/:| \(| from /)[0], 0, ""];
      const rounds = x.expiresRound ? Math.max(1, x.expiresRound - c.round) : x.rounds || 0;
      add(x.id, name, worth, x.effect || (x.id === "outclassing" ? `${cap(String(x.name).split(": ")[1] || "")}.` : about) || plain(x.name || ""), rounds);
    }
    if (a.temporaryHp > 0) add("temporary", `+${a.temporaryHp} HP`, 1, "Temporary HP: damage takes this first.");
    if (state.combat?.markedTargetId === a.id && a.hp > 0) add("marked", "Your mark", -1, "Your weapon hits on this enemy deal 1 to 6 more damage.");
    if (c.order?.targetId === a.id && c.order.kind !== "cover" && a.hp > 0) add("ordered", c.order.kind === "focus" ? "Party target" : "Protected", side, c.order.kind === "focus" ? "Your order: every companion attacks this enemy." : "Your order: companions guard and heal them first.");
    return out;
  }
  const lasts = (c) => (c.left ? `, ${plural(c.left, "round")}` : "");

  // ---------------------------------------------------------------- what a move does, in this hero's own numbers
  // The engine works a move out from dice, the hero's level and what they have learnt (src/progression.js, src/power.js,
  // src/combat.js). The same sums turn "2d6 + a quarter of your level temporary HP" into "gains 13 to 23 temporary HP".
  const MAIN = { fighter: "str", rogue: "dex", wizard: "int", cleric: "wis", ranger: "dex", bard: "cha" };
  const ABILITY = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
  function strength(p) {
    const n = p.level || 1, high = n <= 20 ? n : 20 + Math.floor((n - 20) / 4), late = Math.max(0, Math.floor((n - 20) / 10)), tier = Math.max(0, Math.floor((high + 1) / 6)), own = p.progression || {}, choice = own.choices?.["5"];
    const learnt = (G.view.progression?.job?.skills || []).filter((s) => s.passive && s.learnt).map((s) => s.description);
    const gain = (what) => learnt.reduce((sum, text) => sum + Number(new RegExp(`\\+(\\d+) ${what}`).exec(text)?.[1] || 0), late), mod = (id) => Math.floor(((p.abilities[id] ?? 10) - 10) / 2);
    return {
      mod, high, level: Math.min(20, n), half: Math.floor(Math.min(20, n) / 2), scale: Math.max(1, Math.floor((high + 10) / 15)), refined: choice === "control",
      strikes: 1 + (n >= 5 && ["fighter", "ranger"].includes(p.classId) ? 1 : 0) + (n >= 20 && p.classId === "fighter" ? 1 : 0),
      damage: gain("damage") + (choice === "force" ? 2 : 0) + (own.boons?.might || 0), healing: gain("to healing") + (own.talents?.includes("medic") ? 3 : 0) + 2 * (own.boons?.mending || 0),
      stat: (id) => Math.max(0, mod(id)) * tier, burn: 2 + 2 * tier, more: 1 + (p.gearDealt || 0)
    };
  }
  // The least and the most a formula such as "2d6+{p/4}+mod" gives, and how many dice are in it.
  function range(formula, s, ability, extra = 0, more = 1) {
    const text = String(formula).replace(/\{p(?:\/(\d+))?\}/g, (_, n) => (n ? Math.max(1, Math.floor(s.high / n)) : s.high)).replace(/\bmod\b/g, s.mod(ability)).replace(/\blevel\b/g, s.level).replace(/\+-/g, "-").replace(/\s/g, "");
    let low = extra, high = extra, dice = 0;
    for (const [, sign, n, sides] of text.matchAll(/([+-]?)(\d+)(?:d(\d+))?/g)) { const k = sign === "-" ? -1 : 1; low += k * n; high += k * n * (sides || 1); if (sides) dice += Number(n); }
    return { low: Math.max(0, Math.floor(low * more)), high: Math.max(0, Math.floor(high * more)), dice };
  }
  const spread = (r) => (r.low === r.high ? String(r.low) : r.dice < 3 ? `${r.low} to ${r.high}` : `about ${Math.round((r.low + r.high) / 2)}`); // many dice land near the middle
  const both = (a, b) => ({ low: a.low + b.low, high: a.high + b.high, dice: a.dice + b.dice });
  const COUNT = ["no", "one", "two", "three", "four", "five"], many = (n) => COUNT[n] || String(n);

  const DOES = { // what a state means to whoever has it; you() turns the sentence round when that is the player
    stunned: "loses the next turn", mocked: "is likelier to miss with the next attack", frightened: "is frightened and likelier to miss with the next attack", guiding: "is easier to hit for one attack",
    guarded: (e) => `has +2 armour ${e.rounds > 1 ? `for ${many(e.rounds)} rounds` : "until your next turn"}`, packReady: "has advantage on the next attack", hidden: "is hidden (the next attack has advantage)",
    shadowStrike: "deals 2 to 12 more damage with the next hit", inspired: "can add 1 to 6 to the next roll that would fail"
  };
  const means = (e) => (typeof DOES[e.id] === "function" ? DOES[e.id](e) : DOES[e.id]);
  const you = (text) => text.replace(/^(\w+)/, (verb) => ({ has: "have", is: "are", can: "can" }[verb] || verb.replace(/s$/, ""))).replace(/\bthe next (attack|hit|roll)/g, "your next $1");
  // The first skills of each class are written out in the engine. Here they are as the small effects that job skills are made of.
  const FIRST = {
    heal: (t) => [{ do: "heal", amount: t.formula, on: t.target }], autoDamage: (t) => [{ do: "damage", damage: t.damage, type: t.damageType, on: "target" }],
    spellAttack: (t) => [{ do: "spell", damage: t.damage, type: t.damageType, burn: t.damageType === "fire", onHit: t.onHit && { id: t.onHit } }], saveDamage: (t) => [{ do: "save", save: t.saveAbility, damage: t.damage, type: t.damageType, onFail: t.onFail && { id: t.onFail } }],
    intercept: (t, s) => [{ do: "ward", on: "target" }, s.refined && { do: "say", text: "Whoever is struck back is easier to hit for one attack" }], weaponControl: (t, s) => [{ do: "weapon", once: true, onHit: { id: "mocked" } }, s.refined && { do: "say", text: "A hit also makes the enemy easier to hit for one attack" }], precisionBurst: () => [{ do: "weapon", times: 2, advantage: true }],
    snare: (t, s) => [{ do: "spell", damage: s.level >= 5 ? "3d6" : "2d6", type: "force", onHit: { id: "stunned" } }, { do: "say", text: "It works once on each enemy" }, s.refined && { do: "say", text: "A hit also makes the enemy easier to hit for one attack" }],
    sanctuary: (t, s) => [{ do: "heal", amount: `1d6+mod+${s.half}`, on: "target" }, { do: "condition", id: "guarded", on: "target" }, s.refined && { do: "condition", id: "packReady", on: "target" }],
    rally: (t, s) => [{ do: "tempHp", amount: `${3 * s.scale}+mod`, on: "party" }, s.refined ? { do: "condition", id: "packReady", on: "party" } : { do: "say", text: "The party's next attack has advantage" }],
    bastion: (t, s) => [{ do: "tempHp", amount: 8 * s.scale, on: "party" }, { do: "ward", on: "party" }], pack: () => [{ do: "tempHp", amount: 6, on: "party" }, { do: "condition", id: "packReady", on: "party" }],
    shadow: (t, s) => [{ do: "tempHp", amount: 8 * s.scale, on: "self" }, { do: "condition", id: "hidden", on: "self" }, { do: "condition", id: "shadowStrike", on: "self" }],
    sabotage: (t, s) => [{ do: "damage", damage: `${3 * s.scale}d6`, type: t.ability === "cha" ? "psychic" : "force", on: "target" }, { do: "condition", id: "stunned", on: "target" }],
    nova: (t, s) => [{ do: "save", save: "dex", damage: `${4 * s.scale}d6`, type: "fire", half: true, area: true }], timeWard: (t, s) => [{ do: "heal", amount: 10 * s.scale, on: "target" }, { do: "condition", id: "guarded", on: "target" }, { do: "refresh", resource: "technique", amount: 1 }],
    massHeal: (t, s) => [{ do: "heal", amount: `${2 * s.scale}d6+mod`, on: "party", wakes: true }, { do: "say", text: "It cures poison" }],
    banish: (t, s) => [{ do: "damage", damage: `${4 * s.scale}d6`, type: "radiant", on: "target" }, { do: "say", text: "The enemy loses every resistance. The undead take half as much again" }],
    sleep: (t, s) => `Puts the weakest enemies to sleep, up to ${spread(range(t.formula, s))} HP in all. The undead do not sleep.`,
    hide: () => "You try to slip out of sight. If it works, your next attack has advantage.", disengage: () => "You have +2 armour until your next turn.",
    guard: () => [{ do: "condition", id: "guarded", on: "target" }, { do: "say", text: "Most enemies go for you instead" }],
    mark: () => "Your weapon hits on this enemy deal 1 to 6 more damage, until it falls or the fight ends.", inspire: () => [{ do: "condition", id: "inspired", on: "target" }]
  };
  // The sentence for one skill of the hero: who is affected, then how much. "" when the page knows no more than its description.
  function power(given, player = state.player, { task = true, whom = null } = {}) {
    const t = given.effects || FIRST[given.kind] ? given : (G.view.progression?.techniques || []).find((x) => [x.name, x.skillName].includes(given.name) || (given.id && x.id === `spec:${given.id}`)), p = player?.progression ? player : state.player;
    if (!t || !(t.effects || FIRST[t.kind])) return "";
    const s = strength(p), main = t.ability || MAIN[p.classId], steps = t.effects || FIRST[t.kind](t, s); if (typeof steps === "string") return steps;
    const extra = s.damage + s.stat(main), hurts = (e) => `takes ${spread(range(e.damage, s, main, extra, s.more))} ${e.type} damage`;
    const out = [], whole = (text) => out.push({ text }), does = (who, text) => { const same = out.find((x) => x.who === who); if (same) same.does.push(text); else out.push({ who, does: [text] }); };
    const on = (e) => (e.on === "ally" ? "target" : e.on);
    steps.filter(Boolean).forEach((e, i) => {
      if (e.do === "weapon") return whole(strikes(p, s, e));
      if (e.do === "spell") { const r = range(e.damage, s, main, extra, s.more); whole(`A spell for ${spread(r)} ${e.type} damage${e.burn ? `, and ${s.burn} more as the enemy burns` : ""}`); return e.onHit ? whole(`If it hits, the enemy ${means(e.onHit)}`) : null; }
      if (e.do === "save") { const who = e.area ? "Every enemy" : "The enemy", all = [e.damage ? hurts(e) : "", e.onFail ? means(e.onFail) : ""].filter(Boolean), roll = `${e.save === "int" ? "an" : "a"} ${ABILITY[e.save] || "saving"} save`; return whole(e.half ? `${who} ${list(all)}. With ${roll}: ${e.onFail ? "only " : ""}half the damage` : `${who} ${list(all)}, unless it makes ${roll}`); }
      if (e.do === "damage") return does(e.on, `${hurts(e)} without a roll`);
      if (e.do === "heal") { does(on(e), `recovers ${spread(range(e.amount, s, main, s.healing))} HP`); if (e.on === "party") out.push({ text: e.wakes ? "It also wakes the fallen" : "The fallen stay down", last: true }); return null; }
      if (e.do === "tempHp") return does(on(e), `gains ${spread(range(e.amount, s, main))} temporary HP`);
      if (e.do === "ward") return does(on(e), `is warded (the next blow is ${4 + s.half} weaker and struck back)`);
      if (e.do === "refresh") return does("self", `recovers ${many(e.amount || 1)} ${e.resource === "advancement" ? "job skill" : "technique"} use${e.amount > 1 ? "s" : ""}`);
      if (e.do === "objective") return task && out.push({ text: `The task moves on ${plural(e.steps || 1, "step").replace(/^\d+/, many)}, once per fight`, last: true });
      if (e.do === "say") return out.push({ text: e.text, last: true });
      if (e.id === "guiding" && steps[i + 1]?.do === "weapon") return null; // your own strike, which follows at once, uses it up
      return DOES[e.id] ? does(on(e), means(e)) : null;
    });
    const NAMES = { enemies: "Every enemy", party: "Each of you", self: "You", target: t.target === "enemy" ? "The enemy" : whom ? cap(called(whom)) : "Whoever you choose" };
    return [...out.filter((x) => !x.last), ...out.filter((x) => x.last)].map((x) => `${x.text || `${NAMES[x.who]} ${list(x.does.map((d) => (NAMES[x.who] === "You" ? you(d) : d)))}`}.`).join(" ");
  }
  // One or more strokes with the weapon in hand. A skill adds its damage to its own strokes, not to those an experienced fighter makes besides.
  function strikes(p, s, e = {}) {
    const w = G.view.player.attack, n = e.once ? 1 : Math.max(e.times || 1, s.strikes), own = e.times || 1, hit = range(w.damageFormula, s, w.ability, s.damage + s.stat(w.ability), s.more), more = e.extra ? range(e.extra, s, MAIN[p.classId], 0, s.more) : null, all = more && own >= n;
    const sneak = p.classId === "rogue" ? `. Sneak Attack adds ${spread(range(`${1 + Math.floor((s.level - 1) / 2)}d6`, s, w.ability, 0, s.more))} once a turn` : "";
    return `${cap(many(n))} ${n > 1 ? "strikes" : "strike"}${e.advantage ? " with advantage" : ""} for ${spread(all ? both(hit, more) : hit)} ${w.damageType} damage${n > 1 ? " each" : ""}${more && !all ? `, and ${spread(more)} more with the ${own > 1 ? `first ${many(own)}` : "first"}` : ""}${sneak}${e.onHit ? `. If ${n === 1 ? "it" : own >= n ? "one of them" : own > 1 ? `one of the first ${many(own)}` : "the first"} hits, the enemy ${means(e.onHit)}` : ""}`;
  }

  // ---------------------------------------------------------------- the moves
  const skill = (id) => (G.view.progression?.techniques || []).find((t) => t.id === id);
  const spent = { action: () => Boolean(fight().economy?.actionUsed), bonus: () => Boolean(fight().economy?.bonusUsed) };
  function nameOf(a) {
    if (a.id.startsWith("spec:")) return (G.view.progression?.job?.skills || []).find((s) => s.id === a.id.slice(5))?.name || /^([A-Z][\w' ]+): /.exec(a.description)?.[1] || a.name;
    return { "order:focus": "Attack one enemy together", "order:protect": "Look after one of us", "order:cover": "Help with the task", "spec-objective": "Unravel it" }[a.id] || a.name.replace(/^Use /, "").replace(/^Combine: (.+)$/, "Strike together with $1");
  }
  // What a move does, without what the card already says beside it: its name, its cost and the uses left.
  const WORDS = {
    defend: "Attacks on you roll two dice and the worse one counts, until your next turn.",
    "order:focus": "Every companion attacks this enemy, until you give another order.", "order:protect": "Your companions guard and heal this person first, until you give another order.",
    "order:cover": "Your companions help instead of attacking: your next roll for the task uses two dice and the better one counts.",
    "item:antitoxin": "Cures poison. Taken early, it helps against the next poison instead.", "item:healers-kit": "Keeps someone who is down from dying. It does not wake them.",
    "item:smoke-bomb": "Hides you. Your next attack is likelier to hit, and attacks on you are likelier to miss until your next turn."
  };
  function effect(a, to = null) {
    if (WORDS[a.id]) return WORDS[a.id];
    if (a.id === "weapon-attack") return `${strikes(state.player, strength(state.player))}.`;
    const own = skill(a.id) && power(skill(a.id), state.player, { task: Boolean(fight().objective), whom: a.targetKind === "ally" ? to : null }); if (own) return own;
    const s = strength(state.player), heal = (_, formula) => `Restores ${spread(range(formula, s, "", s.healing))} HP.`, ally = a.id.startsWith("combo:") && firstName(actor(`companion:${a.id.slice(6)}`)?.name || "Your companion");
    if (a.id === "combo:maren") return `Restores ${spread(range("2d6+level", s))} HP, cures poison and adds 25% to the damage they deal for two rounds.`;
    if (ally) return `${ally} strikes at once with advantage. ${a.id === "combo:orin" ? "Your party has +2 armour and the enemy deals 25% less damage, until your next turn." : "The enemy is easier to hit for one attack and takes 25% more damage until your next turn."}`;
    return a.description.replace(/ ?Remaining: \d+\.$/, "").replace(/^[^:]+: (?=[A-Z])/, "").replace(/ ?Once per fight\.$/, "").replace(/ Burning for (.+)\.$/, (_, time) => ` on fire for ${time}: ${s.burn} fire damage at the start of each turn.`).replace(/^Use as an action in or out of combat to restore (.+) hit points\.$/, heal).replace(/^(?:Action: )?heal (.+) HP in or out of combat\.$/i, heal)
      .replace(/^Throw in combat to deal (.+) to undead.*$/, (_, dice) => `One undead enemy takes ${spread(range(dice, s, "", 0, s.more))} radiant damage, if you hit.`).replace(/^Moves the task on two steps.*$/, "The task moves on two steps without a roll. Once per fight, for one job skill use.");
  }
  const heals = (a) => skill(a.id)?.kind === "heal" || (/^item:/.test(a.id) && a.id !== "item:healers-kit" && /(restore|heal) .+(HP|hit points)/i.test(a.description));

  // The weapon and the dodge leave the engine's list once the action is spent. They stay on screen, spent.
  function moves() {
    const all = fight().actions.slice(), p = G.view.player, ready = all.find((a) => a.id === "weapon-attack");
    if (ready) weapon = ready;
    else if (p.hp > 0) all.unshift(
      { id: "weapon-attack", name: p.attack.name, cost: "action", targetKind: "enemy", targets: [], description: weapon?.name === p.attack.name ? weapon.description : `Attack ${signed(p.attack.attackBonus)} to hit; ${p.attack.damageFormula} ${p.attack.damageType} damage.`, disabled: true, disabledReason: "Action already used." },
      { id: "defend", name: "Dodge", cost: "action", targetKind: "self", targets: [], description: "", disabled: true, disabledReason: "Action already used." });
    return all;
  }
  const strikesAll = (a) => { const t = skill(a.id), first = t?.effects?.[0]; return a.targetKind === "none" && (["nova", "sleep"].includes(t?.kind) || Boolean(first && (first.on === "enemies" || first.area))); };
  const unarmed = (a) => a.id === "weapon-attack" && a.name === "Unarmed Strike";
  function drawers(all) {
    const kind = (a) => (/^(item|gear):/.test(a.id) ? "items" : /^(order|combo):/.test(a.id) ? "orders" : /objective$|^(retreat|end-turn|death-save)$/.test(a.id) ? "" : strikesAll(a) ? "all" : a.targetKind === "enemy" ? "attack" : a.targetKind === "none" ? "party" : "guard");
    const sets = { attack: [], all: [], guard: [], party: [], items: [], orders: [] };
    for (const a of all) sets[kind(a)]?.push(a);
    sets.attack.sort((a, b) => unarmed(a) - unarmed(b)); // a wizard's fist is never the likeliest attack
    // One drawer for a few moves, two when a late job has learnt so many that they would not fit on the screen.
    if (sets.attack.length + sets.all.length <= 9) { sets.attack.push(...sets.all); sets.all = []; }
    if (sets.guard.length + sets.party.length <= 9) { sets.guard.push(...sets.party); sets.party = []; }
    const NAMES = { attack: "Attack", all: "Attack everyone", guard: "Guard and heal", party: "Help everyone", items: "Items", orders: "Orders" }, SHORT = { all: "Attack all", guard: "Help", party: "Help all" };
    const open = Object.keys(sets).filter((id) => sets[id].length), tight = small() && (open.length > 4 || sideways.matches || window.innerWidth < 380); // one row of tabs on a phone
    return open.map((id) => ({ id, name: (tight && SHORT[id]) || NAMES[id], moves: sets[id] }));
  }
  // The one-tap attack: the free one used last, or else the weapon, or a spell for someone who carries none.
  function mainAttack(all) {
    const free = all.filter((a) => a.id === "weapon-attack" || (a.targetKind === "enemy" && ["spellAttack", "saveDamage"].includes(skill(a.id)?.kind) && !skill(a.id).resource));
    return free.find((a) => a.id === usual) || free.find((a) => !unarmed(a)) || free[0];
  }

  // The chance that a move hits. The engine works it out for the plain attacks; a job skill that is a weapon or
  // spell attack rolls exactly the same dice, so it borrows that number.
  const EASIER = ["hidden", "packReady"], HARDER = ["poisoned", "mocked", "frightened"];
  function chance(a, foe) {
    const own = (x) => x?.targets?.find((t) => t.id === foe.id)?.probability;
    if (Number.isFinite(own(a))) return own(a);
    const first = skill(a.id)?.effects?.[0], like = first && !a.disabled && fight().actions.find((x) => (first.do === "weapon" ? x.id === "weapon-attack" : first.do === "spell" && ["spellAttack", "snare"].includes(skill(x.id)?.kind)));
    const p = own(like); if (!Number.isFinite(p)) return null;
    if (!first.advantage) return p;
    const has = (who, ids) => (who.conditions || []).some((c) => ids.includes(c.id)), hero = actor(HERO);
    return has(hero, [...EASIER, ...HARDER, "inspired"]) || has(foe, ["guiding", "sleeping", "dodging"]) ? null : Math.round(100 - (100 - p) ** 2 / 100);
  }
  const target = () => { const up = foes().filter((a) => a.hp > 0); return up.find((a) => a.id === foeId) || up[0] || null; };
  // The person a heal goes to: whoever the player tapped, or else whoever needs it most.
  function friend(a) {
    const all = friends(), chosen = all.find((x) => x.id === friendId); if (chosen) return chosen;
    const fit = a && !heals(a) && a.id !== "item:healers-kit" ? all.filter((x) => x.hp > 0) : all;
    return [...(fit.length ? fit : all)].sort((x, y) => share(x) - share(y) || (x.id === HERO ? -1 : 1))[0];
  }
  const goesTo = (a) => (a.targetKind === "enemy" ? target() : a.targetKind === "ally" ? friend(a) : a.targetKind === "self" ? actor(HERO) : null);

  // Why a move cannot be used now, or "" when it can. The last lines spare the player a refusal.
  function blocked(a, to = goesTo(a)) {
    if (a.disabled) {
      if (/undead/.test(a.disabledReason)) return "None of these enemies is undead";
      if (/order was already/.test(a.disabledReason)) return "One order a round: you have given it";
      if (/used this (combat|fight)/.test(a.disabledReason)) return "Used, once per fight";
      if (a.id.startsWith("combo:")) { const c = actor(`companion:${a.id.slice(6)}`); return c?.hp <= 0 ? `${firstName(c.name)} is down` : spent.bonus() ? "Bonus action used" : state.combat?.comboUsed ? "Used, once per fight" : "No technique uses left"; }
      if (a.cost === "action" && spent.action()) return "Action used"; if (a.cost === "bonus" && spent.bonus()) return "Bonus action used";
      const pool = G.view.player.resources?.[skill(a.id)?.resource];
      return pool ? `None left until ${pool.refresh === "short" ? "a short rest" : "you sleep at an inn"}` : plain(a.disabledReason || "Not now");
    }
    if (!to) return a.targetKind === "enemy" ? "No enemy left standing" : "";
    const who = to.id === HERO ? "You are" : `${called(to)} is`, has = (id) => (to.conditions || []).some((c) => c.id === id);
    if (heals(a) && to.hp >= to.maxHp) return `${who} at full health`;
    if (a.id === "item:healers-kit" && to.hp > 0) return `${who} not down`;
    if (a.id === "item:antitoxin" && has("poisonWard") && !has("poisoned")) return `${who} protected already`;
    if (skill(a.id)?.kind === "mark" && state.combat?.markedTargetId === to.id) return `${who} marked already`;
    if (skill(a.id)?.kind === "snare" && state.combat?.usedActions?.[`snared:${to.id}`]) return `${who} wise to it: once per enemy`;
    if (skill(a.id)?.kind === "inspire" && has("inspired")) return `${who} inspired already`;
    return "";
  }
  const POOL = { spellSlots1: "spell slot", technique: "technique use", advancement: "job skill use" }; // many moves draw on one of these
  function supply(a) {
    const pool = G.view.player.resources?.[skill(a.id)?.resource], left = /(?:Uses|Remaining): (\d+)\./.exec(a.description)?.[1];
    if (pool) return `${POOL[skill(a.id).resource] ? plural(pool.current, POOL[skill(a.id).resource]) : pool.current} left`;
    return left ? `${left} left` : skill(a.id)?.limit === "oncePerCombat" || a.id.startsWith("gear:") ? "once per fight" : "";
  }
  // On a phone the moves stand below the fight, and held sideways below what happened. After one, the health of the
  // party and what happened come back into view.
  function lookUp() {
    const party = byId("combatParty"), words = byId("combatLog"); if (!narrow.matches || !party || !words || !fight()?.active) return;
    const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0, bar = byId("turnEconomy") || root.querySelector(".fallen-do"), floor = bar ? bar.getBoundingClientRect().top : innerHeight;
    const above = Math.min(party.getBoundingClientRect().top, words.getBoundingClientRect().top) - 16 - top, below = words.getBoundingClientRect().bottom - floor;
    if (above < 0 || below > 0) window.scrollBy({ top: above < 0 ? above : Math.min(above, below), behavior: G.still.matches ? "auto" : "smooth" });
  }
  function use(a, to = goesTo(a)) {
    if (G.busy) return;
    const why = blocked(a, to); if (why) { G.announce(`${why}.`); return; }
    move = { id: a.id, name: nameOf(a), raw: a.name, to: to?.id || "", effect: effect(a) };
    if (a.id === "weapon-attack" || (skill(a.id) && !skill(a.id).resource && a.targetKind === "enemy")) usual = a.id;
    const did = a.id === "end-turn" ? "End your turn" : `${move.name}${to && to.id !== HERO ? `${a.id.startsWith("order:") ? ":" : " on"} ${label(to)}` : ""}`;
    void G.send({ type: "combat", actionId: a.id, targetId: ["enemy", "ally", "self"].includes(a.targetKind) ? to?.id : undefined }, { did }).then(() => { move = null; lookUp(); });
  }
  function endTurn(event) {
    const byKey = event.detail === 0; friendId = "";
    const info = moves().find((a) => a.id === "end-turn"); if (!info || G.busy) return;
    move = { id: "end-turn" };
    // With the keyboard the next thing to press is the attack again.
    void G.send({ type: "combat", actionId: "end-turn" }, { did: "End your turn" }).then(() => { move = null; if (byKey && byId("fightEndTurn") === document.activeElement) byId("quickAttack")?.focus({ preventScroll: true }); lookUp(); });
  }

  // ---------------------------------------------------------------- what just happened
  // The engine reports a move as a list of sentences. tell() turns them into lines that say who did what to whom.
  // Enemies of the same name are told apart by the order of turns and by whose health changed.
  const SKILLS = "Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma";
  const READ = {
    attack: /^(.+?) uses (.+?): d20 /, save: new RegExp(`^(.+?) (${SKILLS}) save: (?:d20 )?(\\d+) ([+-]\\d+) = (-?\\d+) vs DC (\\d+) — (\\w+)`), hide: /^(.+?) Stealth: (\d+) ([+-]\d+) = (-?\d+) vs (\d+) awareness — (\w+)/,
    hurt: /^(.+) dealt (\d+) (\S+) damage to (.+?)(?:, more than the (\d+) health they had left)?\.$/, heal: /^(.+) restored (\d+) HP to (.+)\.$/, fell: /^(.+) fell unconscious\.$/,
    ward: /^Interception prevents (\d+) damage to (.+)\.$/, counter: /^The interception counterstrike deals (\d+) damage to (.+)\.$/, more: /^(Sneak Attack|Hunter's Mark) adds (\d+) damage\.$/, chain: /^.+ chains on .+ \(hit (\d+) this round\): \+(\d+) damage\.$/,
    goal: /— (?:progress made|no progress this turn)\. (\d+)\/(\d+)\.$/, death: /^(?:Natural (\d+) death save|Death save (\d+)): (.+)$/
  };
  // Lines that are news without being a hit. $1 and $2 are names.
  const NEWS = [
    [/^.+ takes the Dodge action/, "You dodge until your next turn"], [/^(.+) gains \+2 AC while .+ holds the line/, "You hold the line: +2 armour for $1, and enemies go for you first"],
    [/^(.+) grants (.+) \+2 AC and draws/, "$1 guards $2: +2 armour, and enemies go for $1 first"], [/^(.+) covers the hero instead/, "$1 helps with the task: two dice on your next roll for it"],
    [/^(.+) calls out to the hero/, "$1 encourages you: 1 to 6 more on your next roll that would fail"], [/^(.+) is stunned and loses (?:the|this) turn/, "$1 is stunned and loses the turn"], [/^(.+) is surprised and loses/, "$1 is caught off guard and loses the turn"],
    [/^(.+) is wounded and furious/, "$1 is wounded and furious: 25% more damage for two rounds"], [/^(.+) is marked as/, "You mark $1: your weapon hits on it deal 1 to 6 more"], [/^(.+) gains a d6 Bardic/, "You inspire $1: 1 to 6 more on the next roll that would fail"],
    [/^(.+) gains advantage on the next poison save/, "The antitoxin will help $1 against the next poison"],
    [/^(.+) already has every (.+)\.$/, "$1 already have every $2"], [/^(.+) is no longer Poisoned/, "$1 is no longer poisoned"], [/^(.+) is asleep and misses/, "$1 sleeps on and misses the turn"], [/^(.+) is stabilized by/, "$1 is safe now, but still out cold"], [/^.+ is stable but remains/, "You are safe, but still out cold"],
    [/^(.+) uses Signal Fire: (.+) is Vulnerable/, "$1 lights up $2: it takes 25% more damage for a round"], [/^.+? uses ([^:]+): (.+?) is ([A-Z]\w+)\. (.+?)\.?$/, "$1: $2 is $3. $4"],
    [/vanishes into smoke/, "You vanish into the smoke: harder to hit until your next turn"], [/has already helped with the task/, "It has moved the task on once already in this fight"],
    [/^Companions focus their attacks on (.+)\.$/, "Your companions go for $1"], [/^Companions guard and heal (.+) first\.$/, "Your companions look after $1 first"], [/^Companions help with the task/, "Your companions help with the task: two dice on your next roll for it"],
    [/unravels two steps of the task: (\d+)\/(\d+)/, "You unravel two steps: $1 of $2 done"], [/^(.+) moves the task on: (\d+)\/(\d+)/, "$1 moves the task on: $2 of $3 done"], [/^Too late to stop it\. (.+) You can still finish the task/, "Too late to stop it. $1 You can still finish the task or win the fight"]
  ];
  // Sentences the engine writes for the player. They are shown as they are, with the names we use everywhere.
  const SAID = /(?:is|are) warded: the next blow|(?:has|have) \d+ temporary HP|^Temporary HP: |(?:has|have) \+\d+ armour|(?:is|are) (?:ready to strike|hidden): | is (?:Empowered|Weakened|Vulnerable|Fortified): 25% |will deal 2d6 more damage|can (?:each )?add a d6 |^The next attack by anyone|^The sleep magic was not|^The white comes down cold|^Gritty: these enemies|^You are \d+ levels? under this/;
  // "Marsh Bandit ×2 and Bog Witch are stunned and lose their next turn": who it is stands in their conditions.
  const STATED = /^(.+?) (?:is|are|fell) (stunned|off balance|frightened|poisoned|deafened|exposed|magically asleep)\b(?! and loses? (?:the|this) turn)/;
  const STATE = { stunned: "stunned", "off balance": "mocked", frightened: "frightened", poisoned: "poisoned", deafened: "deafened", exposed: "guiding", "magically asleep": "sleeping" };
  const HUSH = /^Initiative: |^Combat started|strike as one|Inspiration for|adds \d+ from (Bardic )?Inspiration|^Inspiration adds|shrine blessing adds|^Round \d+: .+ turn\.$|must make a death saving/;
  const dice = (r, needs) => ({ n: r.natural, spare: Array.isArray(r.rolls) && r.rolls.length > 1 ? r.rolls.filter((_, i) => i !== r.rolls.indexOf(r.natural)) : [], mode: r.mode, bonus: Number(r.bonus || 0), extra: r.total - r.natural - Number(r.bonus || 0), total: r.total, needs });

  function tell(events, before, after, did) {
    const crowd = after.actors, was = new Map((before?.actors || []).map((a) => [a.id, a]));
    const mine = Boolean(did) && !["end-turn", "death-save"].includes(did.id), lines = [], ops = [];
    const named = (name) => crowd.filter((a) => a.name === name);
    const aimed = (name) => (mine && did.to && crowd.find((a) => a.id === did.to)?.name === name ? did.to : named(name).length === 1 ? named(name)[0].id : null);
    let cur = null;
    const make = (props) => { const l = { by: null, byName: "", on: null, onName: "", what: "", kind: "news", dice: [], hurt: null, heal: 0, fell: false, rose: false, states: [], notes: [], tone: "neutral", ...props }; lines.push(l); return l; };
    const line = (props) => (cur = make(props));
    const point = (l, name) => { if (!l.onName) { l.onName = name; l.on = aimed(name); } return l; };
    const whose = (source) => { const m = /^(.+?)'s (.+)$/.exec(source); return m && named(m[1]).length ? { byName: m[1], what: m[2] } : null; };
    const hero = crowd.find((a) => a.id === HERO).name, friendly = crowd.filter((a) => a.team !== "enemy");
    const ours = (text) => friendly.reduce((t, a) => t.replaceAll(`${a.name}'s`, a.id === HERO ? "your" : `${firstName(a.name)}'s`).replaceAll(a.name, a.id === HERO ? "you" : firstName(a.name)), text).replace("2d6", "2 to 12").replace(/\ba d6\b/, "1 to 6");
    events.forEach((e) => {
      const text = String(e.text || ""), r = e.roll || {}; let m;
      const op = (type, ref, n) => ops.push({ type, ref, n });
      if (!text || HUSH.test(text) || e.type === "story") return;
      if (typeof r.hit === "boolean" && (m = READ.attack.exec(text))) {
        const again = cur && cur.kind === "attack" && cur.byName === m[1] && cur.weapon === m[2] && named(m[1])[0]?.team !== "enemy";
        const l = again ? cur : line({ kind: "attack", byName: m[1], weapon: m[2], what: mine && m[1] === hero ? did.name : m[2], on: mine && m[1] === hero ? did.to : null });
        l.dice.push({ ...dice(r, r.ac), hit: r.hit, critical: r.critical && r.hit });
        if (l.dice.at(-1).extra > 0) l.notes.push(`The extra die adds ${l.dice.at(-1).extra}`);
      } else if ((m = READ.save.exec(text))) {
        const l = line({ kind: "save", byName: mine ? hero : "", what: mine ? did.name : "", ability: m[2], saved: !/fail/.test(m[7]) });
        point(l, m[1]); l.dice.push(Number.isFinite(r.natural) ? dice(r, r.dc) : { n: +m[3], spare: [], bonus: +m[4], extra: 0, total: +m[5], needs: +m[6] });
      } else if ((m = READ.goal.exec(text)) && r.dc) line({ kind: "goal", byName: hero, ok: Boolean(r.success), done: `${m[1]} of ${m[2]}`, dice: [dice(r, r.dc)] });
      else if ((m = READ.death.exec(text))) line({ kind: "death", byName: hero, ok: e.tone === "good", text: m[3], dice: [{ n: +(m[1] || m[2]), spare: [], bonus: 0, extra: 0, total: +(m[1] || m[2]), needs: 10 }] });
      else if ((m = READ.hide.exec(text))) line({ kind: "hide", byName: hero, ok: m[6] === "hidden", dice: [{ n: +m[2], spare: [], bonus: +m[3], extra: 0, total: +m[4], needs: +m[5] }] });
      else if ((m = READ.ward.exec(text))) { const l = cur || line({ kind: "hurt" }); point(l, m[2]); l.notes.push(`A ward stops ${m[1]}`); }
      else if ((m = READ.counter.exec(text))) { const back = make({ kind: "hurt", what: "The ward strikes back", onName: m[2], on: aimed(m[2]), hurt: +m[1], after: cur }); op("hurt", back, +m[1]); }
      else if ((m = READ.hurt.exec(text))) {
        const n = +(m[5] || m[2]), from = whose(m[1]), burning = m[1] === "Burning" || m[3] === "bleeding";
        const same = cur && !burning && (!cur.onName || cur.onName === m[4]) && (cur.kind === "attack" ? cur.dice.some((d) => d.hit) && (!from || from.byName === cur.byName || !from.byName) : cur.kind === "save" ? cur.hurt === null : false);
        const l = same ? cur : line(burning ? { kind: "burn", what: m[1] === "Burning" ? "Burning" : "Bleeding" } : { kind: "hurt", byName: mine ? hero : "", ...(from || { what: mine ? did.name : m[1] }) });
        if (same && from) { if (cur.kind === "attack") l.notes.push(`${from.what} adds ${n}`); else Object.assign(l, from); } else if (same && !l.what) l.what = m[1];
        point(l, m[4]); l.hurt = (l.hurt || 0) + n; op("hurt", l, n);
      } else if ((m = READ.heal.exec(text))) { const l = line({ kind: "heal", byName: mine ? hero : "", ...(whose(m[1]) || { what: mine ? did.name : m[1] }), heal: +m[2] }); point(l, m[3]); op("heal", l, +m[2]); }
      else if ((m = READ.fell.exec(text))) { const l = [...lines].reverse().find((x) => x.onName === m[1] && x.hurt && !x.fell); if (l) { l.fell = true; op("fell", l, 0); } }
      else if ((m = READ.more.exec(text)) && cur) cur.notes.push(`${m[1]} adds ${m[2]}`);
      else if ((m = READ.chain.exec(text)) && cur) cur.notes.push(`Hit ${m[1]} in a row on this enemy adds ${m[2]}`);
      else if (cur && (m = /^(.+) is (Burning|Bleeding)\.$/.exec(text)) && cur.onName === m[1]) cur.notes.push(m[2]);
      else if (e.type === "feature" && / uses .+\. \d+ uses remain\.$/.test(text)) { if (!lines.length) line({ kind: "use", byName: hero }); }
      else if ((m = STATED.exec(text))) {
        // A state that comes with a blow is told with it: "You hit Marsh Bandit 1, now stunned".
        const id = STATE[m[2]], has = crowd.filter((a) => (a.conditions || []).some((c) => c.id === id) && (/^Every/.test(m[1]) ? a.team === (/enemy$/.test(m[1]) ? "enemy" : "party") : m[1].includes(a.name)));
        const struck = (mine ? lines : [cur]).filter((l) => l && l.onName && m[1].includes(l.onName) && (l.kind === "save" ? !l.saved : l.hurt !== null));
        if (struck.length) for (const l of struck) l.states.push(id);
        else line({ says: id === "sleeping" ? "Your magic puts $1 to sleep" : `$1 ${has.length > 1 && !/^Every/.test(m[1]) ? "are" : "is"} ${m[2]}${/: .+$/.exec(text.replace(/\.$/, ""))?.[0] || (id === "stunned" ? " and will miss the next turn" : "")}`, names: [/^Every/.test(m[1]) || !has.length ? m[1] : has.map((a) => a.id)], tone: e.tone });
      }
      else {
        // News without a rule keeps the engine's words. `raw` marks a sentence nobody has read for the player yet (tests/fight-sentences.test.js).
        const rule = NEWS.find(([re]) => re.test(text)), doer = !rule && crowd.find((a) => text.startsWith(`${a.name} `));
        line({ raw: !rule && !SAID.test(text), says: rule ? rule[1] : doer?.id === HERO ? `You ${you(ours(plain(text.slice(doer.name.length + 1))))}` : doer ? `$1 ${ours(plain(text.slice(doer.name.length + 1)))}` : ours(plain(text)), names: rule ? rule[0].exec(text).slice(1) : doer ? [doer.name] : [], tone: { good: "good", bad: "bad", warning: "bad" }[e.tone] || "neutral" });
      }
    });
    settle(ops, crowd, was, before);
    if (mine && !lines.length) line({ kind: "use", byName: hero });

    // Whose turn it was: walk the order of turns from the hero to the hero.
    const me = crowd.findIndex((a) => a.id === HERO), queue = mine ? [] : before ? [...crowd.slice(me + 1), ...crowd.slice(0, me)] : crowd.slice(0, me);
    let step = 0;
    const next = (test, stay) => { const i = queue.findIndex((a, n) => n >= step && test(a)); if (i < 0) return null; if (!stay) step = i + 1; return queue[i].id; };
    const stands = (a) => (was.get(a.id)?.hp ?? 1) > 0 || a.hp > 0;
    const up = (a, i) => stands(a) && !lines.slice(0, i).some((x) => x.fell && x.on === a.id); // still standing when line i happened
    lines.forEach((l, at) => {
      const twins = l.byName ? named(l.byName) : [], struck = lines.find((x) => x.after === l)?.on;
      if (struck) { l.by = struck; const i = queue.findIndex((a) => a.id === struck); if (i >= 0) step = i + 1; }
      else if (twins.length === 1) { l.by = twins[0].id; const i = queue.indexOf(twins[0]); if (i >= 0) step = i + 1; }
      else if (twins.length) l.by = next((a) => a.name === l.byName && up(a, at));
      else if (["save", "heal", "hurt"].includes(l.kind) && l.onName && !l.after && !mine) {
        // Somebody who has just healed, guarded or roared may strike in the same turn; the engine names only who is struck.
        const side = named(l.onName)[0]?.team, prev = lines[at - 1], busy = l.kind === "save" && ["heal", "news"].includes(prev?.kind) && !/(loses|misses) the turn/.test(prev.says || "") && crowd.find((a) => a.id === (prev.by || [prev.names?.[0]].flat()[0]) && a.team !== side);
        l.by = busy ? busy.id : next((a) => stands(a) && (l.kind === "heal" ? a.team === side : a.team !== side));
      }
      if (l.after) l.on = l.on || l.after.by;
      if (l.onName && !l.on) { const left = named(l.onName).filter((a) => up(a, at)); if (left.length === 1) l.on = left[0].id; }
      if (l.kind === "attack" && !l.on && !l.onName) l.on = missed(l, crowd.filter((a) => a.id === l.by || up(a, at)), was, after.order);
      // The first name is whoever acts. A turn that was lost belongs to somebody who was stunned or asleep.
      const lost = l.names && /(loses|misses) the turn/.test(l.says), kept = (a) => !lost || !was.get(a.id) || was.get(a.id).conditions?.some((c) => /stunned|sleeping|surprised/.test(c.id));
      if (l.names) l.names = l.names.map((n, i) => (Array.isArray(n) ? n : aimed(n) || (i === 0 && named(n).length && next((a) => a.name === n && up(a, at) && kept(a), !lost)) || n));
      l.rose = l.heal > 0 && !lines.slice(0, at).some((x) => x.rose && x.on === l.on) && (was.get(l.on)?.hp === 0 || lines.slice(0, at).some((x) => x.fell && x.on === l.on));
    });
    for (const l of lines) delete l.after;
    return lines;
  }
  // Which of two enemies of one name took each blow: the only way of sharing them out that ends at the health shown now.
  function settle(ops, crowd, was, before) {
    const hp = new Map(crowd.map((a) => [a.id, before ? was.get(a.id)?.hp ?? a.maxHp : a.team === "enemy" ? a.maxHp : a.hp])), end = new Map(crowd.map((a) => [a.id, a.hp]));
    const unsure = new Set(ops.filter((o) => !o.ref.on).map((o) => o.ref)); if (!unsure.size) return;
    const names = new Set([...unsure].map((l) => l.onName)), watched = crowd.filter((a) => names.has(a.name)), mine = ops.filter((o) => names.has(o.ref.onName));
    const given = new Map();
    const go = (i) => {
      if (i === mine.length) return watched.every((a) => hp.get(a.id) === end.get(a.id));
      const { ref, type, n } = mine[i], set = ref.on || given.get(ref), options = set ? [set] : watched.filter((a) => a.name === ref.onName).map((a) => a.id);
      for (const id of options) {
        const now = hp.get(id), then = type === "hurt" ? now - n : type === "heal" ? now + n : now;
        const fits = type === "fell" ? now === 0 : type === "hurt" ? now > 0 && then >= 0 && (then > 0 || mine.slice(i + 1).some((o) => o.ref === ref && o.type === "fell")) : true;
        if (!fits) continue;
        hp.set(id, then); if (!set) given.set(ref, id);
        if (go(i + 1)) return true;
        hp.set(id, now); if (!set) given.delete(ref);
      }
      return false;
    };
    if (go(0)) for (const [ref, id] of given) ref.on = id;
  }
  // The engine does not name who a miss was meant for. The armour it was rolled against does, if only one person wears that.
  function missed(l, crowd, was, order) {
    const by = crowd.find((a) => a.id === l.by); if (!by) return null;
    const could = crowd.filter((a) => a.team !== by.team && [was.get(a.id)?.ac ?? a.ac, a.ac].some((ac) => l.dice[0].needs === ac || l.dice[0].needs === ac + 2));
    const ordered = by.team !== "enemy" && order?.kind === "focus" ? could.find((a) => a.id === order.targetId) : null;
    return ordered ? ordered.id : could.length === 1 ? could[0].id : null;
  }

  const who = (id, name = "") => { if (Array.isArray(id)) return list(id.map((x) => who(x))); const a = actor(id); return a ? called(a) : name; };
  const s = (l, you, others) => (l.by === HERO ? you : others);
  // One line in words, and what it left behind: the figure of the damage stands beside it.
  const left = (l) => (l.states.length ? `, now ${list(l.states.map((id) => CONDITIONS[id][0].toLowerCase()))}` : ""), sentence = (l) => deed(l) + left(l);
  // Who is down now, or up again: the one thing nobody may miss.
  const turned = (l) => (l.fell || l.rose ? `${cap(who(l.on, l.onName))} ${l.on === HERO ? "are" : "is"} ${l.fell ? "down" : "up again"}` : "");
  function deed(l) {
    const by = cap(who(l.by, l.byName) || ""), on = l.on && l.on === l.by ? (l.on === HERO ? "yourself" : "themself") : who(l.on, l.onName);
    if (l.kind === "attack") {
      const hits = l.dice.filter((d) => d.hit).length, crit = l.dice.some((d) => d.critical);
      if (!hits) return `${by} ${s(l, "miss", "misses")}${on ? ` ${on}` : ""}`;
      if (hits > 1) return `${by} ${s(l, "hit", "hits")} ${on} ${["twice", "three times", "four times"][hits - 2] || `${hits} times`}${crit ? ", with a critical" : ""}`;
      return `${by} ${crit ? s(l, "land a critical hit on", "lands a critical hit on") : s(l, "hit", "hits")} ${on}`;
    }
    if (l.kind === "save") return `${cap(on)} ${l.saved ? (l.on === HERO ? "hold out against" : "holds out against") : (l.on === HERO ? "are caught by" : "is caught by")} ${by && l.by !== HERO ? `${by}'s ${l.what || "blow"}` : l.what || "the blow"}`;
    if (l.kind === "hurt") return l.by ? `${by} ${s(l, "strike", "strikes")} ${on}${l.what ? ` with ${l.what}` : ""}` : l.what === "The ward strikes back" ? `The ward strikes ${on} back` : `${l.what || "Something"} hurts ${on}`;
    if (l.kind === "burn") return `${cap(on)} ${l.on === HERO ? "are" : "is"} ${l.what.toLowerCase()}`;
    if (l.kind === "heal") return l.by === l.on ? `${by} ${s(l, "recover", "recovers")}` : `${by || l.what} ${s(l, "heal", "heals")} ${on}`;
    if (l.kind === "goal") return l.ok ? `One step done, ${l.done}` : `No progress this time, ${l.done} done`;
    if (l.kind === "hide") return l.ok ? "You slip out of sight" : "They keep their eyes on you";
    if (l.kind === "death") return l.dice[0].n === 20 ? "A natural 20: you are back on your feet with 1 HP" : l.dice[0].n === 1 ? "A natural 1 counts as two failures" : l.ok ? "A success: you hold on" : "A failure: you are slipping away";
    if (l.kind === "use") return `You use ${l.what}`;
    return cap(l.says.replace(/\$(\d)/g, (_, n) => who(l.names[n - 1], l.names[n - 1]) || "").replace(/^(You (?:.+ for |\w+ )you)(?=[,:]|$)/, "$1rself").replace(/\byou is\b/gi, "you are").replace(/^(you are .+ and )loses /i, "$1lose "));
  }
  const sum = (d) => `${d.n}${d.bonus || d.extra ? ` ${d.bonus < 0 ? "−" : "+"} ${Math.abs(d.bonus)}${d.extra ? ` + ${d.extra}` : ""} = ${d.total}` : ""}`;
  function detail(l) {
    const out = [];
    if (l.kind === "attack") out.push(`${l.what}: ${l.dice.map((d) => sum(d)).join(", then ")}, needed ${l.dice[0].needs}`);
    if (l.kind === "save") out.push(`${l.ability} save: ${sum(l.dice[0])}, needed ${l.dice[0].needs}`);
    if (l.kind === "heal" && l.by) out.push(l.what);
    if (l.kind === "use") out.push(l.effect);
    if (l.hurt === 0) out.push("all of it soaked up");
    for (const id of l.states) out.push(CONDITIONS[id][2]);
    return [...out, ...l.notes].filter(Boolean).map((x) => cap(x.replace(/\.$/, ""))).join(". ");
  }
  function toneOf(l) {
    const party = l.on && actor(l.on)?.team !== "enemy";
    if (l.hurt) return party ? "bad" : "good";
    if (l.heal) return party ? "good" : "bad";
    return l.kind === "goal" || l.kind === "hide" || l.kind === "death" ? (l.ok ? "good" : "bad") : l.kind === "news" ? l.tone : "neutral";
  }
  const figure = (l) => (l.hurt !== null ? (l.hurt ? `−${l.hurt}` : "0") : l.heal ? `+${l.heal}` : l.kind === "attack" ? "miss" : l.kind === "save" && l.saved ? "held" : "");
  const spoken = (l) => `${deed(l)}${l.hurt ? ` for ${l.hurt}` : l.heal ? `${l.by === l.on ? "" : " for"} ${l.heal} HP` : ""}${left(l)}.${turned(l) ? ` ${turned(l)}.` : ""}`;

  // The log outlives a reload, but not the fight.
  const KEPT = "briarwatch-fight";
  const fightKey = () => [state?.createdAt, state?.combat?.encounterId, state?.combat?.startedAt].join("|");
  document.addEventListener("briarwatch:opened", () => {
    foeId = friendId = usual = aim = say = ""; tab = "attack"; log = []; last = null; move = null;
    if (!fight()?.active) return;
    try { const kept = JSON.parse(store.get(KEPT) || "null"); if (kept?.key === fightKey() && kept.turn === state.turnCount) log = kept.log; } catch { /* start with an empty log */ }
  });
  // What led to the fight: the roll that did not come off, and what the story says about it. A chapter's own opening
  // was on the page a moment ago, so it is not told again after them; it stays under "The whole fight so far".
  function leadUp(events) {
    const P = window.BriarwatchPassage, rolls = events.filter((e) => e.type === "roll").map((e) => P.roll(e, [])).filter(Boolean);
    const last = G.view.scene?.lastOutcome, told = last?.text && events.some((e) => e.type === "story" && P.flat(e.text) === P.flat(last.text));
    const lines = !told ? [] : last.dialogue?.length ? last.dialogue.map((l) => (l.narration ? { narration: l.narration } : { speaker: l.speaker, text: String(l.text || "") })) : String(last.text).split(/\n+/).filter((p) => p.trim()).map((p) => ({ narration: p }));
    return rolls.length || lines.length ? { rolls, lines } : null;
  }
  document.addEventListener("briarwatch:payload", ({ detail: payload }) => {
    const c = fight(), before = last?.key === fightKey() ? last : null;
    if (!c?.active) { last = null; log = []; return; }
    const events = payload.events || [];
    if (payload.result?.ok !== false && events.length && (move || !before)) {
      if (!before) { log = []; foeId = friendId = usual = ""; tab = "attack"; }
      const from = events.findIndex((e) => /^Combat started/.test(e.text)), did = move;
      const lines = tell(before ? events : events.slice(from + 1), before, c, did);
      for (const l of lines) if (l.kind === "use" && did) Object.assign(l, { what: did.name, effect: did.effect });
      const lead = before ? null : leadUp(events.slice(0, Math.max(0, from))), told = lead?.lines.length && /^quest:/.test(state.combat.encounterId);
      log.push({ n: (log.at(-1)?.n || 0) + 1, round: before ? before.round : c.round, turn: did?.id === "end-turn" || !before, lead, intro: before || told ? "" : state.combat.intro || "", lines });
      if (log.length > 60) log = log.slice(-60);
      const again = c.round !== before?.round && before;
      say = [...(lead ? [...lead.rolls.map((r) => `${r.hero ? "You" : r.who} rolled ${r.what}: ${r.total}${r.needs !== null ? `, needed ${r.needs}` : ""}. ${r.word}.`), ...lead.lines.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.narration))] : []), ...weightiest(lines, 7).map(spoken), lines.length > 7 ? `And ${lines.length - 7} more.` : "", again ? `Round ${c.round}, ${actor(HERO).hp > 0 ? "your turn" : "you are down"}.` : ""].filter(Boolean).join(" ");
    }
    last = { key: fightKey(), round: c.round, actors: c.actors };
    store.set(KEPT, JSON.stringify({ key: fightKey(), turn: state.turnCount, log: log.slice(-30) }));
  });
  // Words from the game master (its telling of the turn, or the answer to a question) join the line they belong to.
  let told = "";
  function takeProse() {
    const page = G.page; if (!page || page.id === told) return; told = page.id;
    const words = page.lines.filter((l) => l.narration || l.text);
    if (!words.length || /^You pick your story up again/.test(words[0].narration)) return;
    if (["question", "dialogue", "action"].includes(page.mode)) log.push({ n: (log.at(-1)?.n || 0) + 1, round: fight().round, asked: page.did, mode: page.mode, prose: words, lines: [] });
    else if (log.at(-1)?.lead?.lines.length && page.source !== "deterministic") log.at(-1).lead.lines = words; // the same moment, told by the game master
    else if (log.length && !log.at(-1).prose && page.source !== "deterministic" && !log.at(-1).intro) log.at(-1).prose = words;
  }

  // ---------------------------------------------------------------- drawing: the top
  const COST = { action: "Action", bonus: "Bonus action", free: "Free" };
  const coin = (cost, used) => h("i.coin", { class: `is-${cost}${used ? " is-spent" : ""}`, aria: { hidden: true } });
  // What is left of the turn: one action and one bonus action.
  // It opens the sheet that explains the signs.
  const purse = () => h("button.ecos", { onclick: openSigns, aria: { label: `Left this turn: ${["action", "bonus"].filter((id) => !spent[id]()).map((id) => COST[id].toLowerCase()).join(" and ") || "nothing"}. What do the signs mean?` } }, ["action", "bonus"].map((id) => { const used = spent[id](); return h("span.eco", { class: used ? "is-spent" : "" }, coin(id, used), used ? `${COST[id]} used` : COST[id]); }));
  function head() {
    const c = fight(), hero = actor(HERO);
    const turn = hero.hp <= 0 ? "you are down" : !c.awaitingPlayer ? `${called(actor(c.currentActorId))} is acting` : "your turn";
    return h("header.fight-head", { key: "head" }, h("h1#combatTitle", c.name), h("p#combatRound", h("span", h("strong", `Round ${c.round}`), `, ${turn}`), small() && hero.hp > 0 ? purse() : null));
  }
  function goal() {
    const o = fight().objective; if (!o) return null;
    const all = moves(), work = all.find((a) => a.id === "objective"), trick = all.find((a) => a.id === "spec-objective"), left = o.deadline - fight().round + 1;
    const pips = h("span.goal-steps", { aria: { hidden: true } }, Array.from({ length: o.target }, (_, i) => h("i", { class: i < o.progress ? "is-done" : "" })));
    const doIt = (a, text, extra) => { const why = blocked(a); return h("button.btn.btn-small", { key: "do-" + a.id, data: { actionId: a.id }, aria: { disabled: why ? "true" : undefined }, onclick: () => use(a) }, text, extra, why ? srOnly(` (${why})`) : null); };
    return h("section.goal#combatObjective", { key: "goal", aria: { label: "The task in this fight" }, data: { row: "goal" } }, pips,
      h("div.goal-words", h("button.goal-name", { key: "goal-name", onclick: openGoal, aria: { label: `${o.name}. What is this?` } }, o.name),
        h("span.small", { class: o.failed || left <= 2 ? "warn" : "soft" }, `${o.progress} of ${o.target} done, ${o.failed ? "time is up" : left <= 1 ? "last round" : `${left} rounds left`}`)),
      work ? h("div.goal-do", doIt(work, "Work on it", spent.action() ? null : h("b", `${Math.round(o.check.successProbability * 100)}%`)), trick && !spent.action() ? doIt(trick, "Two steps, no roll") : null) : null);
  }

  // ---------------------------------------------------------------- drawing: the fighters
  // What the last move did to each of them, worn as a tag until the next one.
  function tags() {
    const now = log.at(-1), out = {}; let at = now && !now.turn && throws(now) ? 3 : 0; // your own blow is seen when the die has landed
    for (const l of now?.lines || []) {
      if (!l.on) continue;
      const t = (out[l.on] ||= { hurt: 0, heal: 0, miss: false, at: at++ });
      if (l.hurt) t.hurt += l.hurt; if (l.heal) t.heal += l.heal; if (!l.hurt && (l.kind === "attack" || (l.kind === "save" && l.saved))) t.miss = true;
    }
    return out;
  }
  function fighter(a, { tag, aimed }) {
    const foe = a.team === "enemy", down = a.hp <= 0, idle = foe && (down || actor(HERO).hp <= 0), on = foe ? !idle && a === target() : a.id === friendId, notes = conditions(a), name = label(a);
    const odds = foe && !down && aimed ? (aimed.targetKind === "enemy" ? chance(aimed, a) : null) : null, n = log.at(-1)?.n || 0;
    const pick = () => { if (foe) foeId = a.id; else friendId = friendId === a.id ? "" : a.id; if (!foe && friendId && tab === "attack") tab = "guard"; redraw(); };
    const said = [name, a.id === HERO ? "you" : "", down ? "down" : `${a.hp} of ${a.maxHp} HP`, `armour ${a.ac}`, odds !== null ? `${odds}% to hit` : "", ...notes.map((c) => c.name)].filter(Boolean).join(", ");
    const hit = odds !== null ? h("span.fighter-odds", { title: `Chance to hit with ${nameOf(aimed)}` }, `${odds}%`) : null;
    return h("div.fighter", { key: "f-" + a.id, class: `${foe ? "is-foe" : "is-friend"} ${down ? "is-down" : ""} ${on ? "is-target" : ""} ${a.id === HERO ? "is-hero" : ""}`, data: { fighterId: a.id, health: healthTone(a), struck: tag?.hurt ? (n % 2 ? "a" : "b") : undefined }, style: { "--at": `${(tag?.at || 0) * .16}s` } },
      h("button.fighter-pick", { key: "pick", role: foe ? "radio" : undefined, aria: foe ? { checked: on, label: said } : { pressed: on, label: `${said}. ${on ? "Chosen for" : "Choose for"} healing and help` }, tabindex: foe ? (on ? "0" : "-1") : undefined, disabled: idle, onclick: pick },
        crest(a), h("span.fighter-words", h("strong.fighter-name", a.id === HERO ? ["You", small() ? null : h("span.soft", ` ${firstName(a.name)}`)] : foe ? name : firstName(a.name)), h("span.fighter-numbers", h("span.fighter-hp", down ? "Down" : [h("b", String(a.hp)), `/${a.maxHp}`]), h("span.fighter-ac", { title: "Armour" }, icon("shield"), String(a.ac)), small() ? null : hit)), small() ? hit : null,
        on ? h("span.fighter-mark", { aria: { hidden: true } }, foe ? "Target" : "Chosen") : null,
        tag && (tag.hurt || tag.heal || tag.miss) ? h("span.fighter-tag", { key: `tag-${n}-${a.id}`, aria: { hidden: true }, data: { tone: tag.hurt ? (foe ? "good" : "bad") : tag.heal ? (foe ? "bad" : "good") : "" } }, [tag.hurt ? `−${tag.hurt}` : "", tag.heal ? `+${tag.heal}` : ""].filter(Boolean).join(" ") || "miss") : null),
      notes.length ? h("button.fighter-notes", { key: "notes", aria: { label: `${name}: ${notes.map((c) => c.name + lasts(c)).join("; ")}. What do these do?` }, onclick: () => openFighter(a.id) }, chips(notes, foe)) : null);
  }
  const crowded = () => foes().length > 3;
  // Chips by name where there is room. In a phone's party row only how many. The arrow says whether it helps or hinders
  // whoever wears it, the colour whether that is good for you.
  const arrow = (c) => (c.way ? h("i.way", { class: c.way > 0 ? "" : "is-down-way", data: { tone: c.tone }, aria: { hidden: true } }) : null);
  function chips(notes, foe) {
    const chip = (c) => h("span.chip", { key: c.id, data: { tone: c.tone }, title: c.about }, arrow(c), c.name, c.left ? h("span.chip-left", plural(c.left, "round")) : null);
    if (small() && !foe) return ["good", "bad"].map((tone) => { const n = notes.filter((c) => c.tone === tone).length; return n ? h("span.chip.is-count", { data: { tone } }, arrow({ way: tone === "good" ? 1 : -1, tone }), String(n)) : null; });
    const tight = small() || (foe && crowded()), room = tight ? 2 : 3, bad = [...notes].sort((a, b) => (a.tone === "neutral") - (b.tone === "neutral"));
    return [bad.slice(0, notes.length > room ? room - (tight ? 1 : 0) : room).map(chip), notes.length > room ? h("span.chip", `${notes.length - room + (tight ? 1 : 0)} more`) : null];
  }
  function walk(event, selector) { // arrow keys along a line of buttons
    const items = [...event.currentTarget.querySelectorAll(selector)], key = { ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft" }[event.key] || event.key;
    const i = items.indexOf(document.activeElement), n = i < 0 ? null : V.nextIndex(key, i, items.length); if (n === null) return null;
    event.preventDefault(); items[n].focus(); return items[n];
  }
  function field() {
    const seen = tags(), all = moves(), aimed = all.find((a) => a.id === aim) || mainAttack(all), hero = actor(HERO);
    const line = (who) => who.map((a) => fighter(a, { tag: seen[a.id], aimed: hero.hp > 0 && !blocked(aimed) ? aimed : null }));
    return h("div.battlefield", { key: "field" }, h("div.field-art", { key: "art", keep: true, aria: { hidden: true } }),
      h("div.line-of.foes#combatEnemies", { key: "foes", role: "radiogroup", aria: { label: "Enemies. Choose a target" }, data: { crowd: crowded() || undefined }, onkeydown: (e) => { if (walk(e, ".fighter-pick:not(:disabled)")) document.activeElement.click(); } }, line(foes())),
      h("div.line-of.friends#combatParty", { key: "friends", role: "group", aria: { label: "Your party. Choose who to help" }, onkeydown: (e) => walk(e, ".fighter-pick") }, line(friends())));
  }

  // ---------------------------------------------------------------- drawing: the moves
  // An attack shows the weapon in hand. The last word of its name says what it is: a Bellwarden Hammer, a Vault Bell Clapper.
  const signOf = (a) => { const w = G.view.player.attack; return a.id !== "weapon-attack" ? I.action({ ...a, name: nameOf(a) }) : w.itemId === "unarmed" ? "fist" : I.item({ name: w.name.split(" ").at(-1), category: "weapon" }); };
  function card(a) {
    const to = goesTo(a), why = blocked(a, to), gone = why && a.cost !== "free" && spent[a.cost](), brief = why.length < 18, odds = a.targetKind === "enemy" && to && !a.disabled ? chance(a, to) : null, inForce = a.id === `order:${fight().order?.kind}`;
    const whom = to && a.id.startsWith("order:") ? `: ${called(to)}` : to && a.targetKind === "ally" ? ` on ${called(to)}` : "";
    const over = (id) => () => { if (aim === id) return; aim = id; redraw(); };
    return h("li.move", { key: "m-" + a.id, data: { row: "move-" + a.id } },
      h("button.move-do", { key: "do-" + a.id, data: { actionId: a.id, targetId: to?.id }, aria: { disabled: why ? "true" : undefined }, onclick: () => use(a, to), onmouseenter: a.targetKind === "enemy" ? over(a.id) : null, onmouseleave: a.targetKind === "enemy" ? over("") : null, onfocus: a.targetKind === "enemy" ? over(a.id) : null, onblur: a.targetKind === "enemy" ? over("") : null },
        icon(signOf(a)), h("strong.move-name", nameOf(a), whom ? h("span.move-whom", whom) : null),
        h("span.move-side", why && !gone ? (brief ? why : null) : [inForce ? "in force now, " : supply(a).replace(/ .+ left$/, " left"), a.cost === "free" ? "free" : h("span.move-coin", { title: COST[a.cost] }, coin(a.cost, gone), gone ? null : srOnly(`, ${COST[a.cost]}`)), odds !== null ? h("b", `${odds}%`, srOnly(" to hit")) : null]),
        h("span.move-what", effect(a, to)), gone ? srOnly(` (${why})`) : why && !brief ? h("span.move-why", why) : null));
  }
  // Many moves draw on one supply: the totals stand beside the tabs.
  function pools(moves) {
    const held = G.view.player.resources || {}, used = [...new Set(moves.map((a) => skill(a.id)?.resource))].filter((id) => POOL[id] && held[id]);
    return used.length ? h("p.pools", { key: "pools", title: used.map((id) => `${cap(POOL[id])}s: back after ${held[id].refresh === "short" ? "a short rest" : "a night at an inn"}`).join(". ") }, `${list(used.map((id) => plural(held[id].current, POOL[id])))} left`) : null;
  }
  // Said once, above the cards it concerns, instead of on every one of them.
  function gone(moves) {
    const used = ["action", "bonus"].filter((cost) => spent[cost]() && moves.some((a) => a.cost === cost));
    return used.length ? h("p.gone", { key: "gone" }, `${cap(used.map((cost) => COST[cost].toLowerCase()).join(" and "))} used until your next turn`) : null;
  }
  // How each companion fights when no order is given (the engine's tactics, src/combat.js processCompanionTurn).
  const TACTICS = { balanced: ["Balanced", "attacks the most wounded enemy and helps anyone below half health"], aggressive: ["Aggressive", "hunts down the weakest enemy and leaves healing until someone is nearly down"], protective: ["Protective", "guards whoever is most hurt and strikes the most dangerous enemy"], support: ["Support", "helps you instead of attacking: better odds for the task and 1 to 6 more when a roll of yours would fail"] };
  async function setTactic(m, tactic) {
    const answer = await G.send({ type: "set-tactic", companionId: m.id, tactic }, { quiet: true });
    if (answer && answer.result?.ok !== false) { G.receipt(`${firstName(m.name)} will do that from now on.`); G.render(); }
  }
  function tactics() {
    if (!G.view.party?.length) return null;
    return h("section.tactics", { key: "tactics", aria: { label: "How your companions fight" } }, h("h2", "Without an order"), h("ul", G.view.party.map((m) => h("li", { key: "tactic-" + m.id, data: { row: "tactic-" + m.id } },
      h("label", { for: `tactic-${m.id}` }, h("strong", firstName(m.name)), ` ${(TACTICS[m.tactic] || [, "fights as they see fit"])[1]}.`),
      h("select", { id: `tactic-${m.id}`, value: m.tactic, onchange: (e) => setTactic(m, e.target.value) }, m.tactics.map((t) => h("option", { value: t, selected: t === m.tactic }, TACTICS[t]?.[0] || titleCase(t))))))));
  }
  function tray() {
    const all = moves(), sets = drawers(all), open = sets.find((d) => d.id === tab) || sets[0];
    const go = (id) => () => { tab = id; aim = ""; redraw(); };
    return h("section.tray#combatActions", { key: "tray", aria: { label: "Your moves" } },
      h("div.tray-head", h("div.drawers", { role: "tablist", aria: { label: "Kinds of move" }, onkeydown: (e) => { if (walk(e, "[role=tab]")) document.activeElement.click(); } }, sets.map((d) => { const ready = d.moves.filter((a) => !blocked(a)).length; return h(`button.drawer#drawer-${d.id}`, { role: "tab", tabindex: d === open ? "0" : "-1", aria: { selected: d === open, controls: "fightMoves" }, class: ready ? "" : "is-empty", onclick: go(d.id) }, d.name, h("span.drawer-count", { aria: { label: `${ready} ready` } }, String(ready))); })), gone(open.moves), narrow.matches ? null : pools(open.moves)),
      h("div#fightMoves", { role: "tabpanel", aria: { labelledby: `drawer-${open.id}` } },
        h("ul.moves", { onkeydown: (e) => walk(e, ".move-do") }, open.moves.map(card)), narrow.matches ? pools(open.moves) : null, open.id === "orders" ? tactics() : null));
  }
  // A bonus action that would still do some good: healing a scratch does not count.
  const bonusLeft = (all) => (spent.bonus() ? null : all.find((a) => a.cost === "bonus" && !blocked(a) && !(heals(a) && share(goesTo(a)) > .85)) || null);
  function turnBar() {
    const all = moves(), main = mainAttack(all), to = target(), why = blocked(main), odds = !why && to ? chance(main, to) : null, more = why ? bonusLeft(all) : null;
    const show = () => { tab = drawers(all).find((d) => d.moves.includes(more)).id; redraw(); root.querySelector(`[data-row="move-${CSS.escape(more.id)}"] .move-do`)?.focus(); };
    return h("div.turn-bar#turnEconomy", { key: "bar", data: { row: "turn" } },
      small() ? null : purse(),
      more ? h("button.btn.quick#quickAttack", { data: { actionId: null }, onclick: show }, coin("bonus"), h("span.quick-words", h("strong", "Bonus action left"), small() ? null : h("span", `For example ${nameOf(more)}`)))
        : h("button.btn.quick#quickAttack", { class: why ? "" : "is-lit", data: { actionId: main.id, targetId: to?.id }, aria: { disabled: why ? "true" : undefined }, onclick: () => use(main, to) }, icon(signOf(main)),
          why ? h("span.quick-words", h("strong", why)) : h("span.quick-words", h("strong", `Attack ${called(to)}`), small() ? srOnly(` with ${nameOf(main)}`) : h("span", nameOf(main))), odds !== null ? h("b.quick-odds", `${odds}%`, srOnly(" to hit")) : null),
      h("button.btn#fightEndTurn", { class: why && !more ? "is-lit" : "", data: { actionId: "end-turn" }, onclick: endTurn, title: "Your companions and the enemies act, then it is your turn again" }, icon("hourglass"), "End turn"));
  }
  // The hero is down: what that means, and the one thing to do about it.
  function fallen() {
    const saves = state.combat?.actors.find((a) => a.id === HERO)?.deathSaves || { successes: 0, failures: 0 }, roll = fight().actions.find((a) => a.id === "death-save");
    const three = (n, name) => h("p.death-saves", { class: name === "good" ? "good" : "bad" }, h("span.goal-steps", { aria: { hidden: true } }, [0, 1, 2].map((i) => h("i", { class: i < n ? "is-done" : "" }))), `${n} of 3 ${name === "good" ? "successes" : "failures"}`);
    const helper = friends().find((a) => a.id !== HERO && a.hp > 0);
    return h("section.fallen#combatActions", { key: "fallen", data: { row: "fallen" } }, h("h2", saves.stable ? "You are out cold, but safe" : "You are down"),
      h("p", saves.stable ? "You will not die. You stay down until someone heals you or the fight ends." : "Roll a d20 every turn: 10 or more is a success. Three successes and you are safe, three failures and the fight is lost. A natural 20 puts you back on your feet."),
      helper ? h("p.soft", `${list(friends().filter((a) => a.id !== HERO && a.hp > 0).map(called))} ${friends().filter((a) => a.id !== HERO && a.hp > 0).length > 1 ? "fight" : "fights"} on. Any healing brings you back at once.`) : h("p.bad", "Nobody else is standing. This roll is all there is."),
      saves.stable ? null : h("div.line-up", three(saves.successes, "good"), three(saves.failures, "bad")),
      h("div.fallen-do", { key: "do" }, roll ? h("button.btn.is-lit#deathSave", { key: "roll", data: { actionId: "death-save" }, onclick: () => use(roll, actor(HERO)) }, icon("dice-twenty-faces-twenty"), "Roll to stay alive")
        : h("button.btn.is-lit#fightEndTurn", { key: "wait", data: { actionId: "end-turn" }, onclick: endTurn }, icon("hourglass"), "Let the others act")));
  }

  // ---------------------------------------------------------------- drawing: the log
  function lineNode(l, i, { short = false } = {}) {
    const n = figure(l), more = detail(l), by = actor(l.by) || actor(l.on) || (l.kind === "news" && l.says.startsWith("$1") && actor([l.names[0]].flat()[0])) || actor(HERO);
    return h("li.blow", { key: "l" + i, data: { tone: toneOf(l) }, style: { "--at": `${i * .16}s` } }, mark(by),
      h("span.blow-words", sentence(l), turned(l) ? h("strong", `. ${turned(l)}`) : null),
      n ? h("b.blow-figure", { class: l.hurt === null && !l.heal ? "is-miss" : "" }, n) : null, short || !more ? null : h("small", more));
  }
  // The player's own roll, on the same dice as on the story page.
  const throws = (entry) => { const l = entry.lines.find((x) => x.by === HERO && x.dice.length && x.kind !== "save"); return l || entry.lines.find((x) => x.kind === "save" && x.by === HERO) || null; };
  function rollNode(l, short) {
    const tone = l.kind === "save" ? (l.saved ? "" : "good") : l.kind === "attack" ? (l.hurt !== null ? "good" : "") : l.ok ? "good" : "bad", n = figure(l);
    return h("div.strike", { class: l.dice.length > 1 ? "is-many" : "", data: { tone } }, h("span.strike-dice", l.dice.slice(0, 3).map((d) => h("span.strike-die", { class: l.kind === "attack" && !d.hit ? "is-miss" : "" }, window.BriarwatchStory.d20(d.n), d.spare.map((x) => window.BriarwatchStory.d20(x, { spare: true }))))),
      h("span.strike-words", h("strong", sentence(l), turned(l) ? `. ${turned(l)}` : ""), h("small", short && l.dice.length > 1 ? "" : `${l.dice.map(sum).join(". ")}, `, l.dice[0].needs ? `needed ${l.dice[0].needs}` : "", l.kind === "save" ? " to hold out" : ""), short ? null : l.notes.map((x) => h("small", x))),
      n ? h("b.blow-figure", { class: l.hurt === null && !l.heal ? "is-miss" : "" }, n) : null);
  }
  // The few lines a phone has room for, by weight: who fell or got up, what hurt you, what hurt your friends, then what
  // else had an effect, and the misses last. They are told in the order they happened.
  const weight = (l) => { const ours = l.on && actor(l.on)?.team !== "enemy"; return turned(l) || l.kind === "death" ? 0 : l.hurt && l.on === HERO ? 1 : l.hurt && ours ? 2 : l.hurt || l.heal || l.states.length ? 3 : 4; };
  const weightiest = (lines, n) => { const kept = [...lines].sort((a, b) => weight(a) - weight(b)).slice(0, n); return lines.filter((l) => kept.includes(l)); };
  function gist(lines, room) {
    const kept = new Set(); let used = 0;
    for (const l of [...lines].sort((a, b) => weight(a) - weight(b))) { const tall = sentence(l).length + turned(l).length > (figure(l) ? 42 : 52) ? 2 : 1; if (used + tall > room && weight(l) > 0) break; used += tall; kept.add(l); }
    return lines.filter((l) => kept.has(l));
  }
  // The storyteller's own words, one paragraph a line. The page knows who speaks; the opening of a fight is plain text,
  // where "Orin: Hold here." is somebody speaking and "There are shapes in it: frost standing up" is not.
  const voices = (text) => String(text).split(/\n+/).map((p) => { const m = /^([A-Z][^:.!?]{1,40}): (?=[“"'A-Z0-9])(.+)$/.exec(p); return m ? { speaker: m[1], text: m[2] } : { narration: p }; });
  const prose = (lines) => h("div.entry-prose", lines.flatMap((l) => (l.speaker ? l : voices(l.narration))).map((l) => (l.speaker ? h("p", h("strong", l.speaker), ` ${l.text}`) : h("p", l.narration))));
  function entryNode(entry, { now = false, short = 0 } = {}) {
    const big = !entry.turn && throws(entry), rest = entry.lines.filter((l) => l !== big), shown = short ? (big ? [] : gist(rest, short)) : rest;
    return h("article.entry", { key: "e" + entry.n, class: now ? "is-now" : "is-old" },
      entry.lead ? h("div.lead-up", entry.lead.rolls.map(window.BriarwatchStory.rollStrip), entry.lead.lines.length ? prose(entry.lead.lines) : null) : null,
      entry.intro && !short ? prose(voices(entry.intro)) : null, entry.asked ? h("p", h("span.soft", entry.mode === "question" ? "You asked " : entry.mode === "dialogue" ? "You said " : ""), h("strong", entry.asked)) : null,
      big ? rollNode(big, Boolean(short)) : null, shown.length ? h("ul", shown.map((l, i) => lineNode(l, i, { short: Boolean(short) }))) : null,
      entry.prose ? prose(entry.prose) : null);
  }
  function opening(short) { // nothing has happened yet, or the fight was opened from a save
    const c = fight(), intro = state.combat?.intro || "The fight goes on where you left it.";
    return h("article.entry", { key: "opening" }, short ? null : prose(voices(intro)), c.white ? h("p.warn", { class: short ? "is-brief" : "" }, c.white) : short ? h("p.entry-prose.is-brief", intro.split(/\n/)[0]) : null);
  }
  function order() { // who acts after you, in turn
    const all = fighters(), me = all.findIndex((a) => a.id === HERO), next = [...all.slice(me + 1), ...all.slice(0, me)].filter((a) => a.hp > 0);
    return h("p.order#combatOrder", h("span", "After you"), next.map((a) => h("span.order-one", { key: "o-" + a.id, title: label(a), class: a.team === "enemy" ? "is-foe" : "" }, mark(a), srOnly(`${label(a)}, `))));
  }
  function story() {
    const now = log.at(-1);
    if (narrow.matches) {
      if (!now) return h("aside.fight-log#combatLog", { key: "log", aria: { label: "What just happened" } }, opening(true), h("button.link.small.whole", { key: "whole", onclick: openFight }, "How it began, and who acts when"));
      const lines = now.lines.length, shown = small() ? 3 : 5, inSight = now.intro || now.asked ? lines : !now.turn && throws(now) ? 1 : gist(now.lines, shown).length;
      return h("aside.fight-log#combatLog", { key: "log", aria: { label: "What just happened" } }, now.intro && !now.lead && !lines ? opening(true) : entryNode(now, { now: true, short: shown }),
        h("button.link.small.whole", { key: "whole", onclick: openFight }, lines > inSight ? `See all ${lines}` : "The whole fight so far"));
    }
    // Back to the last time the others acted: everything the player needs to choose the next move.
    const from = Math.max(0, log.map((e) => e.turn).lastIndexOf(true)), shown = log.slice(from).slice(-5).reverse();
    return h("aside.fight-log#combatLog", { key: "log", aria: { label: "What just happened" } }, order(), h("h2", "What just happened"), shown.length ? shown.map((e) => entryNode(e, { now: e === now })) : opening(), log.length > shown.length ? h("button.link", { key: "whole", onclick: openFight }, "The whole fight so far") : null);
  }

  // ---------------------------------------------------------------- the first fight
  // Said once, like the first tip on the story page. Settings brings both back.
  const TIP = "briarwatch.firstFight.v1";
  function firstTime() {
    if (store.get(TIP) === "seen") return null;
    return h("div.hint.fight-tip#howToFight", { key: "tip" }, h("p", "Pick an enemy, then a move. Each turn you have one action and, if you have a move for it, one bonus action. Then end your turn: your companions and the enemies act."),
      h("div.line-up", h("button.btn.btn-small", { onclick: () => { store.set(TIP, "seen"); redraw(); byId("combatPanel")?.focus({ preventScroll: true }); } }, "Got it"), h("button.link", { onclick: openSigns }, "What the signs mean")));
  }
  function openSigns() {
    const sign = (mark, name, about) => h("div.sign", h("span.sign-mark", mark), h("div", h("dt", name), h("dd", about)));
    G.sheet({ id: "signsSheet", title: "What the signs mean", body: () => h("dl.signs",
      sign(coin("action"), "Action", "One a turn: an attack, a spell, an item, or work on the task."), sign(coin("bonus"), "Bonus action", "One a turn, beside your action. Only some moves use it."),
      sign(icon("shield"), "Armour", "An attack has to roll this number or more to hit."), sign(h("b", "65%"), "Chance to hit", "How often the move works on the enemy you picked. A 20 on the die always hits and throws the damage dice twice; a 1 always misses."),
      sign(h("b", "1d6+2"), "Dice", "One six-sided die plus 2: 3 to 8. The moves here say what comes out of the dice: \"3 to 8\", or \"about 20\" when many are thrown."), sign(window.BriarwatchStory.d20(20), "Advantage", "Two twenty-sided dice are rolled and the better one counts. Some things do the opposite: then the worse one counts."),
      sign(h("b", "HP"), "Health", "At 0 HP a fighter is down. Temporary HP are lost first and do not add up."), sign(icon("campfire"), "Hit dice", "Rest for a while between fights and you may spend one of these to heal. A night at an inn brings them back."),
      sign(arrow({ way: 1, tone: "good" }), "Arrows", "Up: something helps whoever wears it. Down: something hinders them. Green is good for you, red is bad."), sign(h("b", "+15%"), "Hits in a row", "When your party hits the same enemy again in one round, each hit deals more than the last, up to 60%.")) });
  }

  // ---------------------------------------------------------------- sheets
  function openFight() {
    G.sheet({ id: "fightSheet", title: () => fight()?.name || "", body: () => { if (!fight()?.active) return null;
      const all = fighters(), rounds = [...new Set(log.map((e) => e.round))].reverse();
      return h("div.stack", h("button.link", { onclick: openSigns }, "What the signs mean"), h("h3", "Order of turns"), h("ol.turns", all.map((a) => h("li", { key: "t-" + a.id, class: a.hp <= 0 ? "soft" : "" }, mark(a), h("span", a.id === HERO ? h("strong", `${a.name} (you)`) : label(a)), h("span.soft", a.hp <= 0 ? "down" : `${a.hp}/${a.maxHp}, armour ${a.ac}`)))),
        rounds.map((r) => [h("h3", `Round ${r}`), log.filter((e) => e.round === r).reverse().map((e) => entryNode(e))]), log.length ? null : opening()); } });
  }
  function openFighter(id) {
    G.sheet({ id: "fighterSheet", title: () => (actor(id) ? label(actor(id)) : ""), body: () => { const a = fight()?.active && actor(id); if (!a) return null; const notes = conditions(a);
      return h("div.stack", h("p", `${a.hp} of ${a.maxHp} HP, armour ${a.ac}.`), notes.length ? h("dl.state-list", notes.map((c) => h("div", { key: c.id }, h("dt", h("span.chip", { data: { tone: c.tone } }, arrow(c), c.name), c.left ? h("span.soft", ` ${plural(c.left, "round")} left`) : null), h("dd", c.about)))) : h("p.soft", "Nothing is helping or hindering them now.")); } });
  }
  function openGoal() {
    G.sheet({ id: "goalSheet", title: () => fight()?.objective?.name || "", body: (sheet) => { const o = fight()?.objective; if (!o) return null; const work = moves().find((a) => a.id === "objective"), c = o.check;
      return h("div.stack", h("p", o.description), h("p", `Finish it and the fight is won, whoever is still standing. ${o.progress} of ${o.target} steps are done.`),
        h("p", `Each try takes your action. You roll ${c.skillName} ${signed(c.bonus)} and need ${c.dc}: ${Math.round(c.successProbability * 100)}%.${c.mode === "advantage" ? ` ${c.covered ? "Someone is helping you" : `${list(c.tools)} help${c.tools.length === 1 ? "s" : ""}`}, so two dice are rolled and the better one counts.` : c.mode === "disadvantage" ? " You are poisoned, so two dice are rolled and the worse one counts." : ""}`),
        h("p.warn", o.failed ? `Time ran out. ${o.failText} You can still finish it, or win the fight.` : `Time runs out after round ${o.deadline}. If it does: ${o.failText}`),
        work ? h("div.sheet-actions", h("button.btn.is-lit", { aria: { disabled: blocked(work) ? "true" : undefined }, onclick: () => { if (!blocked(work)) sheet.close(); use(work); } }, blocked(work) || "Work on it")) : null); } });
  }

  // ---------------------------------------------------------------- the whole screen
  const picture = h("div.field-picture");
  function redraw() { if (root && fight()?.active && root.isConnected) draw(root, tools); }
  function draw(where, given) {
    root = where; tools = given; takeProse();
    const c = fight(), up = actor(HERO).hp > 0, crowd = up ? Math.max(...drawers(moves()).map((d) => d.moves.length)) : 0, leave = c.actions.find((a) => a.id === "retreat");
    patch(root, h("section.fight#combatPanel", { tabindex: "-1", aria: { label: `Fight: ${c.name}` }, style: { "--moves": crowd } },
      head(), goal(), field(), story(),
      h("div.fight-do", { key: "do" }, up ? [firstTime(), tray()] : fallen()), up ? turnBar() : null,
      h("div.fight-end", { key: "end" }, leave ? button([icon("run"), leave.name], () => use(leave, null), { cls: "btn-quiet", key: "retreat", data: { actionId: "retreat" }, title: leave.description }) : null, tools.composer())));
    const holder = root.querySelector(".field-art"); if (picture.parentElement !== holder) holder.append(picture);
    G.art(picture, "wide");
    if (say) { G.announce(say); say = ""; }
  }
  narrow.addEventListener?.("change", redraw); sideways.addEventListener?.("change", redraw);

  window.BriarwatchCombat = { draw, power, effect, tell }; // effect and tell are read by tests/fight-numbers.test.js and tests/fight-sentences.test.js
})();
