"use strict";

const { CAMPAIGN, STORY_NODES, CLUES, ITEMS } = require("./content");
const Journal = require("./journal");
const { VOICE_RULE } = require("./companion-voice");
const { dialogueText, liveLines, nodeLocation } = require("./expansion");

// The scene's written opening, with only the lines that apply to this save.
function liveOpening(state) {
  const node = STORY_NODES[state.story.nodeId];
  return node.dialogue ? dialogueText(liveLines(state, node.dialogue)) : node.opening;
}

// A combat turn has its own facts; lastOutcome may still describe an earlier
// story choice. Never turn that earlier reward into a fresh combat result.
function resolvedOutcome(state, action, events = []) {
  const warning = events.find((event) => event.type === "warning");
  const substantive = events.some((event) => ["roll", "damage", "heal", "story", "item", "world", "rest", "reward", "objective", "combat", "party", "level"].includes(event.type));
  if (warning && !substantive) return warning.text;
  if (action?.type === "combat") {
    const current = events.find((event) => event.text && event.type !== "warning");
    return current?.text || "No new mechanical event was recorded for this combat action.";
  }
  return state.story.lastOutcome?.text || liveOpening(state);
}

function compactFlags(flags = {}) {
  return Object.entries(flags)
    .filter(([, value]) => Boolean(value))
    .slice(-30)
    .map(([key]) => key)
    .join(", ") || "none";
}

function inventoryFacts(state) {
  return state.player.inventory
    .map((entry) => `${ITEMS[entry.itemId]?.name || entry.itemId} ×${entry.quantity}${entry.charges !== undefined ? ` (${entry.charges} uses)` : ""}`)
    .join(", ") || "none";
}

function companionFacts(state) {
  return state.party
    .map((member) => {
      const currentLine = member.personality || member.summary || "";
      return `${member.name} (${member.role}; bond ${member.bond}; tactic ${member.tactic}; HP ${member.hp}/${member.maxHp}). Current perspective: ${currentLine}`;
    })
    .join("\n") || "No companions.";
}

function recentHistory(state) {
  return state.story.history
    .slice(-10)
    .map((entry) => `- ${entry.summary}`)
    .join("\n") || "- The campaign has just begun.";
}

function eventFacts(events = []) {
  return events
    .slice(-16)
    .map((event) => `- [${event.type}] ${event.text}`)
    .join("\n") || "- No mechanical event beyond the scene opening.";
}

function combatFacts(view) {
  if (!view.combat?.active) return "No active combat.";
  const actors = view.combat.actors
    .map((actor) => `${actor.name} (${actor.team}) HP ${actor.hp}/${actor.maxHp}, AC ${actor.ac}${actor.conditions.length ? `, conditions: ${actor.conditions.map((condition) => condition.name || condition.id).join(", ")}` : ""}`)
    .join("; ");
  return `Round ${view.combat.round}; current turn: ${view.combat.currentActorName}. ${actors}`;
}

function buildNarratorPrompt(state, view, action, events) {
  const node = STORY_NODES[state.story.nodeId];
  const clues = state.story.clues.map((id) => `${CLUES[id].name}: ${CLUES[id].text}`).join("\n") || "none";
  const playerAction = action?.type === "freeform"
    ? action.text
    : action?.choiceId || action?.actionId || action?.itemId || action?.type || "scene opening";
  return [
    "CAMPAIGN FRAME — public setting facts",
    `Title: ${CAMPAIGN.title}`,
    `Premise: ${CAMPAIGN.premise}`,
    `Themes: ${CAMPAIGN.themes.join(", ")}`,
    "",
    "INFORMATION BOUNDARY: Hidden campaign facts and unrevealed routes are deliberately omitted. Never infer them.",
    "",
    "CURRENT SCENE — authoritative",
    `Act: ${node.act}`,
    `Location: ${nodeLocation(state, node)}`,
    `Scene: ${node.title}`,
    `Objective: ${node.objective}`,
    `Baseline scene description: ${view?.scene?.opening || node.opening}`,
    `Latest resolved outcome: ${resolvedOutcome(state, action, events)}`,
    ...events.filter((e) => e.type === "roll" && e.roll?.actorId && e.roll.actorId !== "player").map((e) => `Check rolled by: ${e.roll.actor} (companion). Credit ${e.roll.actor}, not the player, with this check's success or failure.`),
    `Campaign style preferences (not rules or new facts): ${state.chat?.instructions || "none"}`,
    "",
    "PLAYER AND PARTY — authoritative",
    `Player: ${state.player.name}, level ${state.player.level} ${state.player.className}, ${state.player.backgroundName}; HP ${state.player.hp}/${state.player.maxHp}; AC ${state.player.ac}.`,
    `Inventory: ${inventoryFacts(state)}`,
    companionFacts(state),
    "",
    "DISCOVERED CLUES — player knows only these",
    clues,
    `Available public approaches: ${view.scene.choices.filter(c=>!c.completed&&!c.locked).map(c=>c.label).join("; ")}`,
    `Adventure record: ${(view.world?.completed||[]).map(q=>`${q.name}: ${q.quality}`).join("; ")||"No contracts reported yet."}`,
    "",
    "DURABLE PLAYER KNOWLEDGE — confirmed records; rumors stay labelled",
    JSON.stringify(Journal.forPrompt(state,1200)),
    "",
    "RECENT CANONICAL HISTORY",
    recentHistory(state),
    "",
    "LATEST PLAYER INPUT AND RULES RESULT",
    `Input: ${playerAction}`,
    eventFacts(events),
    `Combat state: ${combatFacts(view)}`
  ].join("\n");
}

// Moves that answer where they are made (a purchase, a change of gear, a rest) and are not a page of the story.
// Their result is returned as a receipt, and the page the player was reading stays the saved one.
const RECEIPT_ACTIONS = new Set(["buy", "sell", "store", "retrieve", "upgrade", "craft", "equip", "unequip", "use-item", "set-tactic", "talk", "check-roller", "prepare-inspiration",
  "choose-reward", "choose-boon", "specialize", "town-service", "short-rest", "barter", "bargain", "merchant-favor", "adventure-tier", "rumor", "director-dismiss", "chat-instructions", "cancel-intent"]);
function isReceipt(action) { return RECEIPT_ACTIONS.has(action?.type); }
// The text saved with the game: what is on the story page after this move.
function pageText(state, action, text) { return isReceipt(action) && state.lastNarration ? state.lastNarration : text; }

function deterministicFallback(state, view, action, events, result = null) {
  // Changing who rolls is a setting: the scene being read stays on screen (pageText), and this only says what changed.
  if (action?.type === "check-roller") return state.story.heroRolls ? "You roll every story check yourself." : "Whoever is best at a story check rolls it.";
  let outcome = resolvedOutcome(state, action, events);
  // Arriving in a town shows the town, not only that you travelled.
  if (action?.type === "travel-town" && events.every((event) => event.type !== "warning")) outcome = `${outcome} ${liveOpening(state)}`;
  // A fight that ends in a new scene goes on into that scene.
  if (action?.type === "combat" && !state.combat?.active && state.story.lastOutcome?.kind === "node") {
    // The blows were read as they fell; what is worth keeping is what came of the fight.
    const fought = events.slice(result?.fight?.from || 0).filter((event) => event.text && ["objective", "xp", "item", "reward", "level", "party", "rest", "practice"].includes(event.type)).map((event) => String(event.text).trim());
    return [...new Set(fought), String(state.story.lastOutcome.text || "").trim()].filter((text, index, all) => text && all.indexOf(text) === index).join(" ").replace(/\s+/g, " ").trim();
  }
  // An event already told inside the outcome (a failed parley before a fight) is not repeated.
  const told = String(outcome || "").replace(/\s+/g, " ");
  // The "Act: Title" marker of the scene just entered is already the page heading.
  const heading = view?.scene?.act && view?.scene?.title ? `${view.scene.act}: ${view.scene.title}` : null;
  const seen = new Set([outcome, heading]);
  const mechanics = events
    .filter((event) => ["story", "roll", "damage", "heal", "combat", "condition", "clue", "item", "party", "level", "world", "rest", "reward", "objective", "feature", "practice", "warning"].includes(event.type))
    .map((event) => String(event.text || "").trim())
    .filter((text) => text && !seen.has(text) && !told.includes(text.replace(/\s+/g, " ")) && (seen.add(text) || true))
    .slice(-4)
    .join(" ");
  const companionBeat = '';
  const actionLead = action?.type === "freeform" && action.text ? `You attempt: ${action.text}. ` : "";
  // A story choice that moves to a new scene is told in the order it happened:
  // the roll and what it did, then the place it leads to. A choice that stays
  // (a clue, a fight starting) keeps its own text ahead of its effects.
  const moved = action?.type === "story-choice" && state.story.lastOutcome?.kind === "node";
  const ordered = moved ? `${mechanics} ${outcome}` : `${outcome}${mechanics ? ` ${mechanics}` : ""}`;
  const body = `${actionLead}${ordered}${companionBeat}`.replace(/\s+/g, " ").trim();
  return body || "The party pauses as the consequences of the last decision settle into place.";
}

// Loading is presentation restoration, never a new turn or a model request.
function savedNarration(state, view) {
  if (typeof state.lastNarration === 'string' && state.lastNarration.trim()) {
    return { text: state.lastNarration, source: 'save', model: null };
  }
  const parts = [`You pick your story up again ${view.world?.town ? `in ${view.world.town.name}` : `at “${view.scene.title}”`}.`,
    `You are level ${view.player.level}, with ${view.player.hp} of ${view.player.maxHp} HP.`];
  if (view.combat?.active) {
    parts.push(`A fight is on, in round ${view.combat.round}${view.combat.currentActorName ? `, and it is ${view.combat.currentActorName}’s turn` : ''}.`);
    const enemies = view.combat.actors.filter(actor => actor.team === 'enemy');
    parts.push(`Against you: ${enemies.map(actor => `${actor.name} (${actor.hp} of ${actor.maxHp} HP)`).join(', ')}.`);
  } else if (view.chat?.road?.active || view.chat?.road?.phase === 'complete') {
    const road=view.chat.road;parts.push(road.phase==='complete'?'The medicine from Lantern Road is delivered.':'You are taking Tamsin’s medicine down Lantern Road.');
    parts.push(...(road.known||[]));
  } else if (view.chat?.courier?.active || view.chat?.courier?.resolved) {
    const courier = view.chat.courier;
    parts.push(courier.resolved ? 'The courier at the ferry is free.' : 'The courier at the ferry still needs help.');
    if (courier.facts.length) parts.push(courier.facts[courier.facts.length - 1]);
  } else if (!view.world?.town) parts.push(`What you mean to do: ${view.scene.objective}`);
  // Explicitly a recap: never pretend the village opening or an old reward just happened.
  return { text: parts.join(' '), source: 'save-recap', model: null };
}

// The story card shows plain text, so Markdown emphasis would show as stray
// asterisks. Some models add it anyway.
function plainProse(text) {
  return String(text || "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(^|[\s(“"])\*([^*\n]+)\*(?=[\s.,;:!?)”"]|$)/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "");
}

function trimNarration(text) {
  const cleaned = plainProse(text)
    .replace(/^```(?:json|text)?/i, "")
    .replace(/```$/i, "")
    .replace(/^Narration:\s*/i, "")
    .trim();
  return cleaned.length > 1800 ? `${cleaned.slice(0, 1797)}…` : cleaned;
}

const NARRATOR_SYSTEM = [
  "You are the prose voice of a rules-authoritative fantasy campaign engine.",
  "The engine, not you, decides rolls, damage, inventory, clues, NPC knowledge, combat outcomes, and scene transitions.",
  "Narrate only the authoritative result supplied by the engine. Never change a number, revive a defeated actor, grant an item, reveal or foreshadow a GM-only fact, reveal an undiscovered clue, solve a choice, or invent a new route.",
  "Do not speak as a chatbot and do not explain rules. Do not list menu options; the interface already displays valid choices.",
  "Use second person for the player. Give active companions brief reactions consistent with their supplied personality and bond, but do not make strategic decisions for the player.",
  VOICE_RULE,
  "Keep continuity with the current location, objective, discovered clues, and recent history.",
  "The player has already read the scene description and the recent history. Narrate what just happened: open on the latest resolved outcome and do not retell earlier lines or events.",
  "Write plain prose with no Markdown: no asterisks, headings or bullet points. Leave numbers such as bond, XP, gold and hit points to the game's own lines.",
  "Remain grounded high fantasy. Never introduce science fiction, guns, computers, modern slang, or out-of-setting references.",
  "Write 70–150 words in one to three paragraphs. End on a concrete sensory beat or immediate tension, not an invented question."
].join(" ");

// `ai` is the shared AI service (src/local-ai.js). Without it — as in the
// offline browser build — narration is always the deterministic story prose.
async function narrate(state, view, action, events = [], result = null, ai = null) {
  const fallback = deterministicFallback(state, view, action, events, result);
  const narrativeAction = ["opening", "scene-opening", "story-choice", "combat", "confirm-intent"].includes(action?.type);
  if (result?.ok === false || !narrativeAction || !ai || !(await ai.narrationEnabled())) {
    state.lastNarration = pageText(state, action, fallback);
    return { text: fallback, source: "deterministic", model: null, ...(isReceipt(action) ? { receipt: true } : {}) };
  }
  try {
    const prompt = `Narrate this resolved game state exactly as established:\n\n${buildNarratorPrompt(state, view, action, events)}`;
    const out = await ai.complete({ system: NARRATOR_SYSTEM, prompt, purpose: "narrate" });
    const text = trimNarration(out.text);
    if (!text) throw new Error("Narrator returned no text");
    state.lastNarration = text;
    return { text, source: "ai", model: out.model };
  } catch (error) {
    state.lastNarration = fallback;
    return { text: fallback, source: "deterministic-fallback", model: null, error: error.message };
  }
}

module.exports = {
  narrate,
  buildNarratorPrompt,
  deterministicFallback,
  isReceipt,
  pageText,
  savedNarration,
  NARRATOR_SYSTEM,
  plainProse
};
