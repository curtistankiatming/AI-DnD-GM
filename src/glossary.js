'use strict';
// Short answers to "what is …?" for play without an AI game master. General rules only: nothing here knows the save.
const TERMS = [
  [/\barmou?r( class)?\b|\bac\b/, 'Armour is how hard someone is to hit. An attack rolls a twenty-sided die and adds the attacker’s bonus; it hits when the sum reaches the target’s armour. Better armour, a shield and some moves raise yours.'],
  [/\bbonus actions?\b/, 'Each turn in a fight you have one action and one bonus action. The action is your main move, such as an attack. The bonus action is a small extra, such as drinking a potion. Moves say which of the two they use, and unused ones do not carry over.'],
  [/\badvantage\b|\bdisadvantage\b|\btwo dice\b/, 'With advantage you roll two twenty-sided dice and the better one counts. With disadvantage the worse one counts. If both apply, they cancel out and you roll one die.'],
  [/\bhit (?:die|dice)\b/, 'Hit dice are your own healing for a short rest: each short rest spends one to restore some of your health. A night in town gives them all back.'],
  [/\btemporary (?:hp|hit points|health)\b/, 'Temporary health is a cushion on top of your own. Damage uses it up first, and healing does not refill it.'],
  [/\bshort rests?\b/, 'A short rest is possible once at each safe place on the road. It restores some health and the skills that say “between rests”. Sleeping in town restores everything.'],
  [/\blong rests?\b|\bsleep(?:ing)?\b|\binn\b/, 'A night at the lodgings in town is free. It restores everyone’s health and every skill. The paid room at the inn adds a little temporary health and one Inspiration.'],
  [/\binspiration\b/, 'Inspiration is saved luck: you can hold three. Save one before a story check you roll yourself, on the Party page, and that check rolls two dice and keeps the better. You gain one with every level.'],
  [/\bsav(?:e|ing throw)s?\b(?=.*\b(?:throw|dc|against|resist|roll)\b)|\bsaving throws?\b/, 'A saving throw is a roll to resist something, such as a spell or poison. The one being attacked rolls, adds a bonus, and must reach the number the attack sets.'],
  [/\bcritical\b|\bcrits?\b|\bnatural 20\b/, 'A 20 on the die is a critical hit: it always hits, and its damage dice are rolled twice.'],
  [/\bdeath sav\w*|\bunconscious\b|\bknocked out\b|\bdown(?:ed)?\b|\b(?:0|zero) (?:hp|health)\b/, 'At 0 health you are down. Each turn you roll a die: 10 or more is a success, and three successes keep you safe while three failures lose the fight. Any healing brings you back at once. Losing a fight costs some gold, never your gear or experience.'],
  [/\bdc\b|\bdifficulty class\b|\bneeds? \d+|\bchecks?\b/, 'A check rolls a twenty-sided die and adds a skill bonus. It works when the sum reaches the number shown as “needs”. The ring beside a choice already shows the chance as a percentage.'],
  [/\bbonds?\b|\bapproval\b/, 'Bond is what a companion thinks of you. Your choices raise or lower it, talking in town helps, and it opens their own story. A companion who is unhappy for too long can leave.'],
  [/\breputation\b|\bstanding\b/, 'Standing is what a town or a group thinks of you after what you did there. It changes some prices, answers and choices.'],
  [/\brenown\b|\bboons?\b/, 'Renown is what you earn with experience after the highest level. Each rank lets you choose a small lasting improvement, called a boon.'],
  [/\bjobs?\b/, 'Every class chooses a path at level 20, called the second job, and earns two more by passing a trial at levels 40 and 70. Each one brings new skills.'],
  [/\blevels?\b|\bxp\b|\bexperience\b/, 'Experience comes from chapters, fights, side jobs and bounties. When you have enough, your hero gains a level on the spot, and your companions with you. New choices wait on the Party page.'],
  [/\bbount(?:y|ies)\b/, 'A bounty is a single fight from the board in town. It pays gold and experience, and helps when the next chapter is above your level.'],
  [/\bgold\b|\bmoney\b/, 'Gold comes from chapters, bounties and selling things in town. It buys potions, gear, upgrades at the smith and a better bed.']
];
const ASKS = /^\s*(?:what(?:’s|'s| is| are| does| do)?|how (?:do|does|is|are|can)|explain|tell me about|define)\b/i;
// Only a question about the rule itself: "what is armour?", not "what armour does Orin wear?".
function answer(question) {
  const text = String(question || '').toLowerCase().trim();
  if (!ASKS.test(text) || text.split(/\s+/).length > 12 || /\b(?:orin|maren|nessa|who|where|why|happened|sable|bell)\b/.test(text)) return null;
  const hits = TERMS.map(([re, words]) => ({ at: text.search(re), words })).filter((x) => x.at >= 0);
  return hits.length ? hits[0].words : null;
}
module.exports = { answer, TERMS };
