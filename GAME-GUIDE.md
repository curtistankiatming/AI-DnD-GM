# Briarwatch — Game guide for 4.1.0-alpha.3

A local, single-player, story-led d20 adventure with an optional Claude AI game master. See the [changelog](CHANGELOG.md) for recent changes and [Current status](docs/CURRENT-STATUS.md) for the dated state of the repository. This is the V4 continuation of Story Engine V3 / The Bell Beneath Briarwatch, not the separate Bellfire Echoes build.

**Playable scope: a written story for levels 1–20 in two books, a class mastery trial at level 10, AI-directed adventures up to level 100, the 2nd job at level 20, the 3rd job at level 40, the 4th job at level 70 with an ultimate at level 100, and endless renown ranks once the 4th job is learnt at level 100.** This is a custom D&D-style RPG, not a complete official Dungeons & Dragons rules implementation.

## Earlier reliability fixes (V4.0.1)

That earlier focused maintenance update did not expand the level cap. It fixed
the level-7 Technique capacity, stale combat narration and model calls for rejected
actions. Save names are checked for Windows portability; HTTP tests use isolated
save folders. The health endpoint reads the package version rather than a second
hard-coded version string.

Use Node.js 22 or newer; the repository tests Node 22 and 24. No third-party
runtime packages or model account are required. The old review below records
V4.0.1 measurements, not current live-model acceptance.

`npm run validate` runs syntax, unit/integration, campaign and state checks. The
GitHub workflow runs on pull requests and main/master pushes, using Windows/Linux
and Node 22/24 for tests. Validation uses no real-model credentials. A separate
public-playtest workflow validates and publishes browser/source downloads. See
[the repository review](docs/REVIEW-2026-09-08.md) for measured results and limits;
root-level V4.0.0 reports remain historical evidence, not this patch's results.

## Repo quickstart

This repository contains a ready-to-run local game. It has no external runtime dependencies.

### Prerequisites

- Node.js 22 or newer
- Git only when cloning (not required for an extracted ZIP)

### One-time setup

```bash
git clone https://github.com/curtistankiatming/AI-DnD-GM.git
cd AI-DnD-GM
```

### Run locally (Windows)

1. Double-click `run-local.bat`
2. Open [http://localhost:4173](http://localhost:4173)

Optional alternative:

```bat
set PORT=4175
start-host.bat
```

`run-local.bat` uses localhost (single-player local hosting).  
`start-host.bat` exposes trusted-LAN hosting and prints a security warning.

### Validation and scripts

```bash
npm test       # Optional, runs bundled test suite
npm run playtest
npm run fuzz
```

Offline play needs no `npm install`. Claude AI play needs `npm install` once; `run-local.bat` does this for you on first run.

## Start on Windows (ZIP installation)

1. Stop the old game server. Keep the existing folder and export/back up saves.
2. Extract the new source ZIP into a separate folder; do not overlay an old build.
3. Open the folder containing `server.js` and `package.json`, regardless of its name.
4. Double-click `run-local.bat` and keep its console open while playing.
5. Open `http://localhost:4173`; use Ctrl+C in the console to stop the server.

`run-local.bat` installs the Claude library on first run; offline play works without it. Verify `/api/health` reports `4.1.0-alpha.3` and check
the release commit; the version number alone does not identify a patch. If a port is occupied, stop the other server or set a different
`PORT` before launching. The actual user's interactive Windows launcher remains
untested; hosted Windows browser/Node tests are documented separately.

The browser-only ZIP instead opens `briarwatch-playtest.html` directly without
Node or a model. Source downloads do not promise a `browser-preview` directory;
`npm run build:public` produces generated HTML under `dist-public`.

## What is actually implemented

### Campaign, towns, and preparation

The written story has two books. In Book One, The Bell Beneath Briarwatch (levels 1 to 10), the opening mystery leads into ten expeditions, including the Oath of the Road trial and what comes after it. Book Two, The Council of Small Voices (levels 10 to 20), has ten more chapters and ends with the 2nd job. Books Three and Four are written but not switched on yet.

The earlier V4.0.1 catalog contained **57 scene definitions and 134 choice definitions**; those historical counts exclude the later chat side-adventure modules. These include towns, transitional scenes and endings; they are not 57 separate towns or 134 mutually exclusive campaign branches. The regional adventures have a deliberately structured investigation → approach → crisis → consequence rhythm. The written world is finite; once the books are done, an AI game master can go on with adventures of its own.

Books One and Two open five towns:

- **Briarwatch:** the home town, opening investigation, ordinary supplies and recovery.
- **Ashford Crossing:** trade, better equipment, the bridge and archive contracts.
- **Highpass Watch:** later expeditions, the regional crisis, the Oath of the Road and its aftermath.
- **Merrowgate:** the harbour town of Book Two, from level 13.
- **Cinder Fold:** the town of the first forge, from level 16.

Services are functional: free civic recovery; paid inn benefits; condition treatment; a one-use saving-throw blessing; a practice arena; shop purchases and sales; equipment upgrades; two crafting recipes; shared storage; briefings; companion conversations and personal rewards; faction reputation and price effects; and a notice board. Basic recovery remains free so an empty purse cannot trap a campaign. Supplies and equipment are shared across the party.

Read a briefing before departing. The notice board speaks only of **threats you have discovered**, not hidden encounter answers. Rope, a climbing kit, a shuttered lantern, tools, holy water, antitoxin and a storm grounder can support explicitly named approaches. A tool is passive unless its card provides a Use button; it does not need to be consumed to supply a listed check bonus.

### Wandering merchants

Pella's Road Caravan, Fen the Weather Reader, and Edda's relic cabinet have distinct stock and offers. The first road encounter includes the caravan; subsequent merchant opportunities vary. Merchants are found at an expedition's opening, not during combat. Basic necessities remain available in town regardless of this luck.

Stock and appearances persist across menu changes, travel and saves. Town stock refreshes after **new unique expedition progress**, not after sleeping or reopening a shop. Bargaining is one attempt per meeting. A caravan favor has a disclosed time/HP cost and a continuing discount; relic barter exchanges actual materials and gold. Discounts are bounded. Selling returns a fraction of purchase value, so buying and immediately reselling is not a profit loop.

### Character development

| Level | Implemented development |
|---|---|
| 1 | Class identity, signature actions, trained skills, starter equipment |
| 2 | A class-specific Technique and a short-rest resource |
| 3 | A talent choice affecting accuracy, defense, saves, healing or field skills |
| 4 | +2 to an ability, capped at 20, with before/after modifier and HP preview |
| 5 | A refinement choice plus scaled class attacks/spells and more Technique uses |
| 6 | Skill proficiency or expertise and a +2 Fieldcraft bonus when relevant tools apply |
| 7 | Companion combinations after personal quests; more Technique uses |
| 8 | A second talent or ability improvement |
| 9 | +2 to objective checks and another Technique use |
| 10 | The Oath of the Road trial, which teaches your class mastery skill, and a subsequent expedition |

Talent choices appear under **Party → Growth**. They cannot be silently selected twice. XP, the next unlock, and outstanding rewards remain visible. Companions share the earned level.

The trial can be retried without losing anything to one unlucky check. Heroes who chose a specialization at level 10 in an earlier version keep it as their 2nd job branch.

### Jobs: class mastery and the 2nd job

Your class is your 1st job. Each later job adds new skills; you keep every skill
you already have. Skills that are always on (passives) add small bonuses, and
attack, Armor Class and saving throw bonuses from all sources together stop at +4.

| Level | What you learn |
| --- | --- |
| 10 | Class mastery skill, from the Oath of the Road trial |
| 13 | A passive 1st-job skill |
| 16 | An active 1st-job skill |
| 20 | **2nd job**: choose one of three branches for your class (permanent) and learn its first skill. Fighters also gain a third strike with each Attack |
| 25, 30, 35 | The branch's next three skills |
| 40 | **3rd job**: pass your branch's trial to take its 3rd job and learn its first skill |
| 48, 56, 64 | The 3rd job's next three skills |
| 70 | **4th job**: pass your branch's legendary trial to take its 4th job and learn its first skill |
| 80, 90 | The 4th job's next two skills |
| 100 | The 4th job's **ultimate**: one use per long rest |

| Class | Mastery (10) | 1st-job skills (13, 16) | 2nd job branches (20) |
| --- | --- | --- | --- |
| Fighter | Battle Surge | Hardened, Crushing Blow | Guardian / Duelist / Warlord |
| Rogue | Vanishing Step | Evasion, Twin Daggers | Shadow Agent / Saboteur / Grifter |
| Wizard | Arcane Barrier | Spell Focus, Lightning Lance | Evoker / Chronist / Binder |
| Cleric | Divine Aegis | Blessed Vigor, Radiant Burst | Lifewarden / Exorcist / Battle Priest |
| Ranger | Volley | Trailwise, Hunter's Snare | Wild Warden / Deadeye / Pathfinder |
| Bard | Song of Rest | Jack of All Trades, Cutting Words | Lorekeeper / Battle Cantor / Envoy |

Branch skills use the Advancement resource (2 uses per long rest, 3 from level
30, 4 with the 3rd job, 5 with the 4th). The **job tree** under **Party → Growth** shows your 1st job,
all three 2nd-job branches with their skills and the 3rd and 4th jobs each one
leads to, which skills you have learnt, and your next skill. Once you choose a
branch, the other two are greyed out. In a fight, your moves are grouped by what they do:
attack, guard and heal, items, and orders.

A weapon skill never makes fewer strikes than the Attack action: a fighter's
one-strike skill adds two plain follow-up strikes. Outside the hero's final
ultimate, no skill moves a battle objective more than two steps. The original
specialization skills (first written for level 10) multiply their dice and
amounts with level: twice from level 20 and three times from level 80.

**The 3rd job trial.** At level 40, with a 2nd job branch, any town's notice
board offers your branch's trial (for example, a Guardian's trial makes them a
Bulwark Knight). With the Claude AI game master on, Claude writes the trial
around your branch and your story; with the AI off, or if its draft can't be
used, a written trial is used instead. A trial is always Hard, pays half a
level of XP plus its battle, and does not take up the slot for an AI adventure.
Passing it gives the new job title, its first skill and one more Advancement
use per long rest; its other skills arrive at 48, 56 and 64.

**The legendary trial.** At level 70, with the 3rd job, the board offers your
branch's legendary trial (a Bulwark Knight's makes them an Aegis Paragon). It
works like the 3rd job trial, but it is always Heroic. Passing it gives the 4th
job title, its first skill and one more Advancement use; its next skills arrive
at 80 and 90, and its ultimate at 100. An ultimate is the branch's strongest
skill and can be used once per long rest. A hero who skipped the 3rd job trial
takes it first.

### Companions and equipment

Orin and Maren start with the hero; Nessa can join through the original story or be recruited in town once eligible. A party with an empty place can hire someone at a tavern night, which opens only at turns in the story (from the Oath of the Road at level 10) and lasts until the party next sets out. Each night 2 or 3 people from a roster of 100 are there, picked at random; whoever you meet and do not hire moves on for good. Hires cost a one-off fee that grows with the square of the hero's level (about a tenth to a third of the gold a typical hero carries at that level, and never more than half of what you carry), have no personal quest, have their own say after each chapter, and have a part in the endings of Books Two, Three and Four. Companions have independent initiative, growing HP/resources, equipment, and distinct Aggressive, Balanced, Protective and Support policies. One free order per round can direct focus, protection or objective help. Support sometimes helps instead of attacking; what each of them did is told on the fight page.

Each companion has a personal request tied to a regional expedition. Resolve the follow-up conversation in town for a mechanical choice: Watchful defense or Decisive attack/casting support. At level 7, completed personal quests unlock a once-per-encounter party combination that consumes the hero's bonus action and a Technique use. Bonds also affect relevant exploration assistance.

Main-hand, off-hand, armor and accessory slots exist for **every party member**. A copy cannot be equipped by two people at once. Equip opens a party-member comparison, including AC, attacks, damage, casting bonuses and incompatible two-handed/shield combinations. The smith offers one capped quality improvement for appropriate gear; this is not an infinite upgrade staircase. There are **327 base item definitions, plus a Fine version of 274 of them** (the gear of Books Three and Four included). Some items are materials or quest objects rather than combat equipment.

Consumables show their purpose, context and charges. A healer's kit has three actual uses. Invalid uses are rejected without consumption. A partially used kit retains its remaining uses in storage; it cannot be sold as a full kit. Quest objects and assigned equipment are not ordinary spare stock.

### Story-led combat and consequences

Regional crises offer evidence-based noncombat resolutions as well as confrontation. Objective XP is equal for peaceful and combat resolutions. Preparation changes chances and circumstances rather than creating extra farming rewards.

Combat objectives include rescuing people, securing crossings and releasing ward channels. Making objective progress can end a battle while enemies remain. A deadline can cause persistent consequences and reduced payment, **but does not grant automatic victory for doing nothing**. After missing it, finish the objective, defeat the opposition, or withdraw. A hard round limit prevents endless stalled battles.

Retreat and defeat return the party to safety with a disclosed rescue cost, preserving XP, equipment and discoveries. Recovery and a retry route remain available. Finishing a quest, revisiting a scene, reloading, resting, or practicing cannot repeatedly grant the same objective reward. Story, Standard and Gritty difficulties adjust encounter pressure, not item truth or hidden dice manipulation.

## The five pages, and a first session

![Five pages on a phone](docs/images/phone.jpg)

| Page | What it is for |
| --- | --- |
| **Story** | The scene, what your last choice led to, and what you can do now. Fights are here too. |
| **Party** | One page for each of you: health, gear and skills. Then the shared **Pack**, and **Growth** with your path of jobs and anything you still have to choose. |
| **Journal** | Your story so far, the choices you made and what came of them, clues, people, quests and your own notes. |
| **Town** | A street of doors: notice board, inn and shrine, outfitter, smith, companions, storage, the road, and records. |
| **Settings** | Saves, text size, day or night colours, the game master, and the rules of this table. |

A new hero is ready to go; the name, class, difficulty, background and ability
scores (27 points) can all be changed first. Follow the opening story before you
expect the notice board to offer regional work.

**Choices.** The ring beside a choice is the chance that it works. Under it is who
rolls, what they add and what they need. When you choose, the die lands on the same
page and the story goes on from there. A choice that goes wrong still moves the
story on.

**Fights.** Pick an enemy, then a move; the button at the bottom says what is about
to happen and the chance. Each turn you have one action and, if you have a move for
it, one bonus action. You can also give your companions one order a round. Then end
your turn: companions and enemies act by themselves. Press a condition on anyone to
read what it does and how long it lasts. Afterwards one strip says what you won and
who is hurt. On a phone held sideways the fighters stay on the left and the moves
run past them on the right.

**Town.** The notice board says what to do before you set out, for example when
somebody is hurt or a companion wants a word. The outfitter lists what is better
than what you wear first, and says who it is for and what it changes. A bed at the
inn is always free.

**Typing instead.** Open **Type a message** under the choices and pick Do, Say or
Ask. Without an AI game master, the game understands purchases, sales, equipping,
using items, the choices on the page and questions about the rules. Examples: `buy
two healing potions`, `equip dueling blade`, `use healing potion on Maren`, `what is
advantage?`. Before a typed choice rolls anything, you see it with its chance and
can still say no. With an AI game master you can try anything you can describe.

## Saves and upgrading

The game saves itself after every move, and **Settings → This game** keeps extra copies under a name of your own. Saves are JSON files under `saves/` by default. `SAVE_DIR` can point to a different directory. Save/load includes equipment assignments, partial item charges, currency, shop stock, merchant meetings, companion progression, choices and mid-combat objectives.

For a fresh V4 playthrough, start a new campaign. Compatible **Story Engine V3** JSON saves can be copied from the backup into the new `saves/` directory and loaded. The loader adds V4 systems; existing authored discoveries and identity are retained. Test coverage includes representative V3 migration, not every possible old save. V2 identity migration restarts the authored adventure rather than preserving the obsolete random world. Do not import the separate Bellfire Echoes build's saves. Keep original save backups: V4 saves are not intended for older versions.

## Chat, journal and optional local AI

The message box separates Do, Say and Ask. **Settings → Your wishes for the game
master** replaces earlier wishes and is saved with the story; `/instructions clear`
clears them. Anything a model proposes must be confirmed before a roll, a change to
your items or a new scene. Fights use the moves on the page. Supported commands,
questions about the rules and questions about your journal work without a model.

Start the courier at the ferry or Lantern Road from the notice board in Briarwatch. Lantern Road connects
wagon repairs, a crossing and medicine delivery, with trust, timing, a sealed-letter
promise and one-time follow-up. The journal distinguishes verified facts, rumors,
promises, relationships and leads. `/journal` gives a recap; `/note text` adds an
unverified reminder; `/forget-note note-1` removes it. **Journal → Notes** does the
same. Twelve note slots allow up to 400 characters each; notes grant no rewards
and are excluded from regular model prompts.

AI is optional and off by default. Three providers are available under
**Settings → Game master**:

- **Claude (recommended).** Press **Set up an AI game master** (or **Add an AI game
  master** on the title page), paste your API key (from console.anthropic.com) and
  press **Save the key and connect**. The game writes
  the key to the git-ignored `.env` beside `package.json` (never to a save),
  turns the AI game master on and checks the key with one tiny request. Editing
  `.env` by hand (`ANTHROPIC_API_KEY=`) still works; restart the game afterwards.
  The model (Opus 5.5 by default; Sonnet 5.5 and Haiku 5.5 are faster and
  cheaper), thinking effort and wait limit are under **More settings**. Each
  chat turn is one API request and is billed to your Anthropic account.
  `run-local.bat` installs the Claude library on first run; from a terminal, run
  `npm install` once.
- **OpenAI.** Choose **OpenAI**, paste your key from platform.openai.com and press
  **Save the key and connect**. The model is `gpt-6.2-sol` unless you pick another
  one under **More settings**. The key goes to the same git-ignored `.env` as
  `OPENAI_API_KEY`, never to a save, and the game checks it with one tiny
  request. OpenAI plays the full game master, just like Claude, and each chat
  turn is billed to your OpenAI account. Thinking effort and wait limit are
  under **More settings**. Nothing extra needs installing.
- **A model on this computer.** Start LM Studio, Ollama, Bionic or another
  compatible local server, choose **A model on this computer**, press **Look for my
  models** and pick one. The usual address is `http://127.0.0.1:1234/v1`. Compact/Balanced/Expanded
are request workloads, not certifications of a model size. The chat connection
allows ten minutes per request; a proposal and later narration can be separate
requests. The provider rejects overlapping work instead of retrying or silently
switching models. Cancellation may not immediately stop the model server's GPU
work; inspect it before another request. Actual model quality/speed is unverified.

Settings are stored in `.local-ai.json`; `AI_CONFIG_PATH` can select an isolated
file. A local server's optional token comes from `LOCAL_AI_TOKEN`, never chat,
saves, a public repository or a screenshot. Listing models does not download or
load them; inference may trigger the local server's just-in-time loading.

### Improvised actions (Claude or OpenAI)

With **Do** picked, describe anything sensible your hero tries. If no listed approach
fits, the game master proposes how to resolve it: a skill (or ability), a difficulty, what
happens on success and failure, a reward and a risk. Before anything happens you
see the roll you need and your chance. The engine enforces the limits:

| Difficulty | DC | Can earn |
| --- | --- | --- |
| Trivial | no roll | a recorded discovery only |
| Easy | 10 | discovery, 1d4 gold per level, Inspiration |
| Moderate / Hard / Very hard | 13 / 16 / 19 | also XP: 5% / 8% / 12% of your current level band |

Each scene allows 8 improvised attempts, 3 material rewards and XP once. Failure
risks are a story setback, ⌈level/3⌉d6 damage, or losing up to 3 gold per level.
Repeating the same attempt in a scene is refused. Improvising is paused in combat.
Successful discoveries appear in the journal as *established* facts.

### Story director: new adventures (Claude or OpenAI)

After the bell chapter, every town's notice board has a place to ask the game master
for a new adventure, with room for a wish. You can also type
`/adventure <wish>` in chat. While the written books last, it writes a small side
quest tied to your chapter, which never takes you past the chapter's level. Once
the books are done, it writes a complete expedition in the same shape as the
authored ones: a briefing, an investigation, an approach, a crisis
with a peaceful resolution and a fight-side objective, an opponent, and two or
three permanent decisions. It also updates a short *story so far* arc, shown on
the board, that the next adventure continues.

The game master writes the story and chooses which skills, tools and factions matter. The
engine sets every number with the authored formulas:

| Part | Set by the engine |
| --- | --- |
| Level | your current level |
| Checks | DC 11/12/14 + ½ level for investigate/approach/resolve, 2 more up to level 10; the level part stops growing at level 20 |
| Opponent | same health, armour and attacks as an authored expedition of that level |
| Reward | 25% of your current level's XP, 20 + 20 × level gold; a side quest 12% and 10 + 10 × level |
| Decisions | +2 to the favoured faction, +1 to an optional second |

One generated adventure can wait on the board at a time; dismiss it if you would
rather have another. It returns you to a town you already know, so it cannot
open a locked region early. Generated adventures are stored in the save,
re-checked against these limits whenever a save loads, and play without AI once
written. An adventure pays 25% of your current level on completion, plus XP for
its battle by how hard it is (see below).

### Levels 11 to 100 and how XP is earned

The level cap is 100. Levels 1 to 10 follow the authored campaign's table; after
that each level needs 250 XP more than the one before (4,250 XP for level 10 to
11, 26,500 XP for level 99 to 100). Every reward is a share of what your current
level needs, so each level takes about the same effort from start to finish.

| Source | XP, as a share of your current level |
| --- | --- |
| Easy battle | 3% |
| Normal battle | 6% |
| Hard battle | 10% |
| Deadly battle | 15% |
| Battle far below your level | 0 (10 or more levels below), easy at best (5 or more) |
| Mission (a companion's personal quest) or AI side quest | 12% |
| Quest or AI adventure, on completion | 25%, plus its battle |
| Improvised action | 5 to 12% by difficulty, once per scene |
| 3rd job trial, on completion | 50%, plus its battle (always Hard) |
| Legendary (4th job) trial, on completion | 50%, plus its battle (always Heroic) |

The game rates each AI adventure battle by comparing its enemies with a standard
fight for your level; the AI never sets XP. Resolving the crisis peacefully pays
the same battle XP as winning the fight. The authored Briarwatch campaign (levels
1 to 10) keeps its hand-tuned quest and battle rewards.

Before you depart on an AI adventure you can choose its difficulty on the
notice board:

| Difficulty | Challenge | Rewards |
| --- | --- | --- |
| Normal | The standard challenge for your level | 1x XP and gold |
| Hard | +2 levels of enemy health and damage, +1 to AC, enemy attacks and DCs | 1.5x |
| Heroic | +4 levels of enemy health and damage, +2 to AC, enemy attacks and DCs | 2x |

The choice is fixed once you set out.

Growth past level 20 is deliberately gentle so the d20 still matters: the
proficiency bonus stops at +6, enemy AC, attacks and DCs stop at their level-20
values, and health and damage keep growing slowly on both sides (+2 HP a level
and +1 damage and healing every 10 levels for heroes). New power past 20
comes from job skills: the 2nd, 3rd and 4th jobs. From level 70, AI adventure enemies also gain
extra health, rising to +25% at level 100, so the 4th job and its ultimate
do not make battles trivial.

Saves from when level 10 was the cap keep their XP: XP past level 10 now counts
as levels, and boons picked then return when renown starts after level 100.

### Renown: progression after level 100

After level 100, once the 4th job is learnt, every 26,750 XP earns a **renown rank**, without end. Each rank
gives one boon, chosen under **Party → Growth**. Boons stack up to a
limit, so they never break the d20 maths:

| Boon | Effect per pick | Limit |
| --- | --- | --- |
| Vigor | +6 maximum HP | 5 |
| Precision | +1 to attack rolls | 2 |
| Warding | +1 Armor Class | 1 |
| Resolve | +1 to saving throws | 2 |
| Might | +1 damage on attacks and spells | 3 |
| Mending | +2 to healing you give | 3 |
| Purpose | +1 to combat-objective checks | 2 |

When every boon is full (18 ranks), ranks still record your legend. AI-directed
adventures add half your renown rank, up to 6, to their enemy health and damage.

Story narration uses the same AI settings: under **More settings** you choose whether
the game master also tells what comes of the written choices and the fights.
The older `AI_NARRATOR`/`AI_MODEL`/`LM_STUDIO_BASE_URL` environment variables were
removed; use the settings page instead.

The engine resolves rules first. The model receives bounded public facts, current
combat resources and confirmed events; hidden facts are omitted. Its prose can
still be wrong, but it never changes what the game has worked out.
Loading restores saved narration or a current-state recap without another roll.
Offline browser HTML never calls a model. Generated adventures use the existing
rules, towns, items and enemy formulas; Claude cannot add new mechanics.

For a controlled live check later, use `EVALUATE-MODEL.bat` (explicit START consent)
or follow [Shared model evaluation](docs/MODEL-EVALUATION.md). It uses synthetic
cases and isolated settings, not player saves. `npm run eval:plan` uses no model;
`npm run eval:mock` tests the evaluator, not real intelligence or performance.

## Validation and reproducibility

```text
npm test
npm run playtest
npm run fuzz
```

`npm test` runs rules, economy, progression, item/gear, companion, narration-adapter and HTTP save-lifecycle checks. `npm run playtest` runs deterministic whole-campaign policies across classes, routes and difficulties. `npm run fuzz` performs bounded diagnostic actions on isolated high-level fixtures; those fixture levels are not evidence of natural levelling. See [Current status](docs/CURRENT-STATUS.md) for source-specific hosted results and limits. `TEST_REPORT.md` and `BALANCE_REPORT.md` remain historical V4.0.0 reports.

To change the simulation size, set `PLAYTEST_RUNS` (seeds per class/route/difficulty). `PLAYTEST_OUTPUT` selects a JSON result file; `FUZZ_CASES`, `FUZZ_STEPS` and `FUZZ_OUTPUT` control diagnostic fuzzing. The test policies read public game views. They are not estimates of human enjoyment or human win rates.

## Local-only security and hosting

The default host is `127.0.0.1`. This is a trusted single-player local application: the API accepts client-supplied state and has **no accounts, authentication or anti-cheat**. Do not expose it to the internet. Mutating browser requests must come from the game’s own origin; JSON requests must use `application/json`. These checks do not turn the client-state API into authenticated hosting. The old public-tunnel launcher has been removed. `start-host.bat` is an explicit trusted-LAN option with a warning, not secure public hosting. Never forward its port on your router.

## Project structure

`src/data/*.json`: all authored content (story scenes, classes, items, enemies, towns, merchants, expeditions), checked by `tests/content-data.test.js`; `src/content.js`: loads the base tables; `src/expansion.js`: adds the regional tables and builds expedition scenes from each quest; `src/progression.js`: levels and class development; `src/equipment.js`: shared ownership and derived statistics; `src/world.js`: town/economy/travel state; `src/engine.js`: authoritative action resolution, story scenes, items and saves (public API); `src/combat.js`: tactical combat; `src/engine-view.js`: the view the browser renders; `src/engine-core.js`: shared inventory, log and XP helpers; `src/improvise.js` and `src/director.js`: bounds for Claude-authored actions and adventures; `src/narrator.js`: optional prose; `public/`: browser interface; `server.js`: local HTTP and atomic saves; `tests/`: reproducible validation.

Not included: multiplayer, a tactical movement grid, the complete official spell/ancestry/subclass catalog, routine hunger/durability, or player housing. These limits are intentional rather than hidden behind decorative controls.
