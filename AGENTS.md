# AI-DnD-GM working rules

- Read README.md and the latest review under docs/ before changing gameplay.
- Use a dedicated review branch. Do not merge, rewrite shared history, change
  visibility/licensing/protection, or deploy without Curtis's explicit approval.
- Rules and authored content determine game facts. Narration is presentation;
  never delegate dice, inventory, XP, hidden knowledge or scene transitions to it.
- Direction (Nov 2026): Claude API is the primary AI provider; the goal is an
  open-ended AI GM. Offline/browser play must keep working without AI. The only
  runtime dependency is `@anthropic-ai/sdk`, loaded lazily by `src/claude-ai.js`.
  The OpenAI API is a second cloud provider (`src/openai-ai.js`, built-in fetch,
  player's own `OPENAI_API_KEY`); `Profiles.isCloud` gives both the full game
  master. Hosted mode refuses OpenAI (`Hosted.provider`).
- The written story comes first (`src/book.js`, `docs/AI-STORYTELLER.md`).
  While a written chapter is unfinished, the director writes only small side
  quests, chat steers detours back to the book, and AI-given XP (improvised,
  side quest and its battle) is capped at the chapter's level. A save that
  finished the books (flag `books:finished`) stays an AI story for good.
- The chronicle (`src/chronicle.js`, `state.chronicle`) records each finished
  AI adventure as a chapter (choice, cast, places, threads) once its final
  decision flag is set (`applyOutcome` in `src/engine.js`). It is story text
  only, bounded and re-cleaned on load, condensed past 30 chapters, and read by
  the director prompt and the Journal.
- Story arcs (`chronicle.arc` / `arcs`): beyond the books each non-trial AI
  adventure carries a `storyArc` tag from `Chronicle.arcSlot` (chapter, length,
  beat set by the engine; Claude may name an arc only before its first chapter
  is finished). `Chronicle.record` advances and closes arcs. Arcs never change
  rewards.
- Scene choices that later books read (the Second Oath, Nessa's answer) are
  told to the AI and the Journal through `src/data/standing.json` (facts with a
  `when`, read by `standing` in `src/expansion.js`). Add an entry there when a
  written choice should follow the hero past the books.
- Tavern nights (`src/tavern.js`, `src/data/tavern.json`): finishing a listed
  chapter, a job trial or the books opens a night in that town until the party
  next departs; a party with fewer than 3 companions (away ones count) may hire
  one of 2 or 3 people picked at random (`world.tavern.offer`) from the roster
  of 100 (`src/roster.js`, `src/data/tavern-roster.json`; each built from one of
  four kinds: archer, shield, mender, blade). Met and not hired, they move on
  for good (`world.tavernGone`). Hires are companions marked `hired` with a
  `loadout`; they have no personal quest or away scenes. A written line for
  whoever was hired uses `say: "hire"` and `{hire}` for their first name, with
  `when.hire`/`when.hireKind`; the chapter lines are in
  `src/data/tavern-chapters.json` (told after the aftermath's first line).
- A chapter may open on what the party carried from the chapter before
  (`carried` in a quest: one entry per earlier decision, gated by its flag).
  It gives the chapter's lead, tells the approach lines and goes straight to
  the deciding moment, with no check and no approach advantage. Book Four's
  middle (The Captain's Order to The Reckoner's Sum) uses it.
- Claude-authored content (improvised actions in `src/improvise.js`, generated
  adventures in `src/director.js`) supplies story and choices only. Every number
  (DCs, enemy stats, XP, gold, reputation) comes from engine formulas, and saved
  generated content is re-bounded on load.
- Tests and CI never call the paid Claude API or a real model: inject a fake
  client (see `tests/claude-ai.test.js`) or use isolated loopback mocks.
- The interface (`public/`) is presentation: it draws what `src/engine-view.js`
  gives it and sends one action at a time. No rule or price is decided in the
  browser. One sum is made there, for show only: what a move will do, from the
  same dice, level and training as the rules (`strength`, `range`, `FIRST` and
  `power` in `public/combat.js`). `tests/fight-numbers.test.js` plays every move
  of every class and branch and compares, and `tests/fight-sentences.test.js`
  checks that the page can read every sentence a fight produces: change them
  together with `src/combat.js`. `public/app.js` holds the frame (tabs, sheets, toasts, saves) as
  `window.Game`; each page has its own file (`story.js`, `combat.js`, `party.js`,
  `journal.js`, `town.js`, `settings.js`, `title.js`); `dom.js` builds and patches
  elements; `passage.js` turns narration and events into what the page shows;
  `places.js` picks the drawn scene for where the party is (`art-*.js`); `theme.js`
  makes the page colours from the scene's six inks. Read
  `docs/reviews/claude-ui-ux-redesign-2026-12-23.md` before changing how it looks.
- Interface words: plain sentences a new player understands. No DC, HP maths,
  engine ids, "mode", "proposal" or "panel". This holds for sentences written in
  `src/` too, because the pages show them: `tests/player-words.test.js` plays the
  first books, reads every page, and fails on rules language. A result appears next to the button
  that was pressed; an answer that changes nothing never replaces the page.
- What the player decided is read through `src/decisions.js` only (Journal, song
  and storyteller agree). The people in the Journal are in `src/data/people.json`,
  the rules answers without AI in `src/glossary.js`.
- Authored content lives in `src/data/*.json`. Edit the data, not the loaders;
  `tests/content-data.test.js` checks that every reference resolves.
- Hosted mode (`HOSTED=1`, `src/hosted.js`, docs/HOSTED.md) runs the game for
  other people on the owner's key: the server seals every state it sends and
  refuses unsealed or edited ones, book access comes from the account pass,
  saves are kept per account, AI settings are owner-only, and AI calls go
  through the account's allowance (`Hosted.provider`). Anything new that
  continues a state from the browser must check `trusted(...)` in server.js,
  and new AI calls must use the request's provider, not the shared one.
- Keep save schema compatibility explicit. Use an OS temporary SAVE_DIR for all
  HTTP tests; never touch real saves or include them in commits/releases.
- Authored content is levels 1–20 (Books One and Two; Books Three and Four are
  written but hidden); the cap is 100, reached through AI-directed adventures.
  XP rewards are shares of the current level (`src/xp.js`); growth past level
  20 is bounded (proficiency +6, enemy AC/attacks/DCs stop at their level-20 values). After 100, with the 4th job, XP earns renown ranks with capped boons
  (`src/progression.js`). Job skills (class mastery at 10, 1st-job skills at
  13/16, three 2nd-job branches per class with skills at 20/25/30/35, and each
  branch's 3rd job at 40/48/56/64 as `thirdSkills` and 4th job at 70/80/90/100 as
  `fourthSkills`, the last an `ultimate` once per long rest) are data
  in `src/data/jobs.json`, built from effect primitives that
  `resolveJobAction` in `src/combat.js` runs; flat attack/AC/save bonuses are
  capped by `BONUS_CAPS`. The 3rd and 4th jobs are unlocked by trials (`commissionTrial` in
  `src/director.js`): Claude may write it, a written trial is the fallback, and
  the engine sets the level, challenge (Hard, or Heroic for the legendary trial)
  and 50% XP. Do not replace content depth with inflated XP or
  uncapped bonuses.
- Job balance: `npm run balance` (`scripts/balance-sim.js`) simulates the
  standard AI-adventure battle for every class, branch, level milestone and tier
  with seeded dice; it is slow and not part of CI. Re-run it after changing
  job data or combat maths, and record results in a new dated report under docs/.
- Before a fix, reproduce it in a targeted regression test. Run `npm run check`,
  `npm test`, `npm run playtest` and `npm run fuzz` after changes.
- Distinguish actual browser interaction, public-view scripted campaign policies,
  controlled fixtures and simulations. Fixtures must not be called natural play.
- Do not overwrite historical reports with new claims. New reports must identify
  the tested source, runtime, commands, counts and limitations.
- Playing and reviewing the written story (Codex, Claude or a person): follow
  `docs/AGENT-PLAYTEST.md`. Play with `node scripts/play.js` (no AI, no server),
  judge the writing against `docs/STORY-BIBLE.md`, and write the report to
  `docs/reviews/`. A playtest review never needs an API key and never changes
  game code or story data unless asked.
