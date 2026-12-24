# Briarwatch — Roads Beyond the Bell (4.1.0-alpha.3)

A local, single-player, story-led d20 adventure with an **AI game master**.
Claude (through the Claude API) narrates the story, lets you try anything you can
describe, and writes new adventures that carry on from your choices. The game's
rules engine still rolls the dice and keeps track of items, gold and experience,
so the AI can never hand out more than the rules allow.

Heroes grow from level 1 to 100 through four jobs, then keep earning renown ranks
without end. Two companions travel with you. Without an API key the game still
works fully offline with its written campaign and choices.

This is an unfinished public alpha, not a stable release or a complete official
Dungeons & Dragons rules implementation. See the [changelog](CHANGELOG.md) for
what changed recently and [Current status](docs/CURRENT-STATUS.md) for the dated
state of the repository.

![The title page: a cut-paper poster of the bell tower of Briarwatch at night](docs/images/title.jpg)

| A choice, its roll and what came of it | A fight |
| --- | --- |
| ![The story page: Maren's failed Investigation roll, the prose, and the next choices with their chances](docs/images/story.jpg) | ![The fight page: three enemies in front of the lamp-room, the party under them, and the moves with their chance to hit](docs/images/fight.jpg) |
| **Town: the notice board and its shops** | **The party and what they wear** |
| ![The notice board of Saltwick with the next chapter, a bounty and a practice yard](docs/images/town.jpg) | ![The hero's page: health, armour, damage, and the four pieces of gear](docs/images/party.jpg) |

![Five pages on a phone: the story, a fight, a victory, the outfitter and the people in the journal](docs/images/phone.jpg)

![A fight on a phone held sideways: the fighters stay on the left, the moves run past them on the right](docs/images/fight-sideways.jpg)

## Choose how to play

| Edition | Start | AI |
| --- | --- | --- |
| Full source (recommended) | Extract `briarwatch-source.zip`, then double-click `run-local.bat` (or run `npm install` once and `npm start`) | Claude API or a local model, set up inside the game |
| Browser download | Extract `briarwatch-browser-playtest.zip`, open `briarwatch-playtest.html` | Offline only; never calls a model |

Downloads: [Public playtest releases](https://github.com/curtistankiatming/AI-DnD-GM/releases).
Every push to `master` that passes the checks publishes a new playtest release
tagged with its commit, so pick the newest one.

Full-source play needs Node.js 22 or newer; CI covers Node 22 and 24. The game
opens in your browser at `http://localhost:4173`. A source checkout does not
contain generated browser HTML: `npm run build:public` creates it in
`dist-public`.

**This is a downloadable game, not a hosted website.** Do not expose the local
Node server, its save API, your API key or your local model to the internet.

## First start

1. The game opens on a **title page**: go on with your latest story, open one of
   your saved games, or start a **New story**.
2. A new hero is ready to go: a name and a class are filled in, and you can
   change them. How hard the fights are, what you did before and your ability
   scores wait behind one line for whoever wants them.
3. The whole written story plays without any AI. To add an AI game master, press
   **Add an AI game master** on the title page, or **Settings → Game master →
   Set up an AI game master**. Pick Claude, paste your API key and press **Save
   the key and connect**. The game saves the key on this computer in a private,
   git-ignored file (never in a save), turns the AI game master on, and checks
   the key with one tiny request. Get a key at
   [console.anthropic.com](https://console.anthropic.com); Claude charges your
   Anthropic account a small amount for each reply.
4. One short tip explains the choices and one explains the first fight.
   **Settings → How the game works** says it all again.

You can change all of this later on the same page. The model (Claude Opus 5.5 by
default; Sonnet 5.5 and Haiku 5.5 are faster and cheaper), the thinking effort
and the wait limit sit under **More settings**. Copying
`.env.example` to `.env` and filling in `ANTHROPIC_API_KEY` still works too.
If your host keeps `ANTHROPIC_*` variables for itself (for example a Claude Code
cloud environment), set the key as `GAME_ANTHROPIC_API_KEY` instead.

## What the game has

**The AI game master (Claude).**
- *Narration:* Claude writes the story scenes and replies in your campaign's voice.
- *Improvised actions:* type anything the buttons don't offer ("climb the bell
  tower to look over the square", or even "spit on the bartender"). Claude
  proposes a skill check, difficulty, stakes and reward; the engine caps them,
  shows you the odds, and rolls only after you confirm. People remember what you
  did to them.
- *The written story comes first:* while a written chapter exists for your hero,
  Claude plays along with detours but gently steers back to the book, and never
  changes its path. See [docs/AI-STORYTELLER.md](docs/AI-STORYTELLER.md).
- *Side quests, then new adventures:* after the bell chapter, the **notice
  board** in town lets you ask the game master for a small side quest tied to your
  chapter (`/adventure` plus a wish works too). Side quests can help you catch up
  to the chapter's level, never past it. Once the written story is finished,
  Claude writes full adventures that continue your own story from your choices,
  reputation and journal. The engine sets the level, enemies, XP and gold.
  Generated adventures are saved and still load without AI.
- *Your story so far:* every AI adventure you finish becomes a chapter in the
  Journal, with your choice and the people and loose ends it left. The game
  master reads it before writing the next one, so the story stays consistent.
- *Story arcs:* after the written story, the game master's adventures come in
  four-chapter arcs (an opening, rising stakes, a turn and a finale), so your
  own story builds like a book rather than a list of errands.
- *Difficulty:* choose Normal, Hard or Heroic before an AI adventure; harder pays
  more XP.

**Progression to level 100.**
- Levels 1 to 20 follow the written Briarwatch campaign: Book One, The Bell
  Beneath Briarwatch (levels 1 to 10), and Book Two, The Council of Small Voices
  (levels 10 to 20). The level 10 Oath of the Road trial teaches your class
  mastery skill. After the books, the AI storyteller continues your story.
- **2nd job at level 20:** pick one of three branches for your class (permanent).
- **3rd job at level 40**, unlocked by a trial written by the game master.
- **4th job at level 70**, unlocked by a legendary trial, with an ultimate skill
  at level 100.
- New skills stack on top of the old ones. **Party → Growth** shows your path,
  every job on it, and what each skill does in real numbers.
- XP comes from battles by difficulty (easy 3% to deadly 15% of the level),
  missions, quests, AI adventures and trials, so each level takes about the same
  effort. Battles far below your level pay little or nothing.
- **Renown after level 100:** once the 4th job is learnt, every 26,750 XP earns a
  renown rank with a capped boon, without end.

**Balance.** Two balance passes (11 November 2026) were tuned from thousands of
simulated battles: fighters strike three times from level 20, enemies gain up to
25% more health from level 70, casters were evened out, the Pathfinder branch
deals damage, and older skills scale with level. Clerics remain the strongest
class. See [the balance report](docs/BALANCE-2026-11-11.md) and
[its follow-up](docs/BALANCE-2026-11-11-FOLLOWUP.md).

**The look (redesigned December 2026).** Every place is a cut-paper travel poster,
and its inks colour the page you are on. The game has five pages: Story, Party,
Journal, Town and Settings. A choice shows its chance before you take it, and the
die lands on the page where the story goes on. A fight fits on one screen, on a
phone too, held upright or sideways. Town is a street of doors, so a purchase
takes three presses. The page can be light or dark, the text comes in three sizes,
and everything can be done by keyboard. What changed and why: [the redesign
report](docs/reviews/claude-ui-ux-redesign-2026-12-23.md).

**The world.** Five towns with shops, services, crafting and storage; travelling
merchants; active companions who level with you and share equipment; Lantern Road,
a connected side journey; a campaign journal of verified facts, rumours, promises
and leads; an autosave after every move, saves under your own names, backup files
and practice heroes in the browser download, and older-save conversion.

Rules and written content decide mechanics. AI narration may still get details
wrong, but it never grants items or changes a result the game has worked out.

## OpenAI instead of Claude

The game can also run on the OpenAI API with your own OpenAI key. Under
**Settings → Game master**, choose *OpenAI*, paste your key from
[platform.openai.com](https://platform.openai.com) and press **Save the key and
connect**. The model is `gpt-6.2-sol` unless you pick another one under **More
settings**, which can also list the models your key can use. The game saves the key
on this computer in the same private, git-ignored `.env` file as `OPENAI_API_KEY`
(never in a save, never sent back to the browser) and checks it with one tiny
request. OpenAI gets the same full game master as Claude: free-form actions,
side quests, new adventures and job trials, all still bounded by the rules
engine. OpenAI bills your OpenAI account for each reply. `GAME_OPENAI_API_KEY`
works as a second name for the key. A hosted game (`HOSTED=1`) stays on Claude.

## Local model instead of Claude

Under **Settings → Game master**, choose *A model on this computer*, press **Look
for my models** and pick one from a loopback OpenAI-compatible server such as
LM Studio, Ollama or Bionic (`http://127.0.0.1:1234/v1`). Tuning options open
under **More settings**.
`npm run eval:plan` and `EVALUATE-MODEL.bat` evaluate local models; see
[Model evaluation](docs/MODEL-EVALUATION.md).

## Saves and updates

Before updating, moving files or changing browsers, keep a copy of your saves. The
full source keeps them as files in `saves/`; the browser download has **Settings →
This game → Save a backup file**. Extract a new source build into a separate
folder; do not overwrite an old installation. Older saves, including heroes from
before the level 100 update, are converted when loaded; keep the original as a
backup. Browser data belongs to its profile, not an online account, so clearing
site data can remove it. Never publish personal saves, `.env` or `.local-ai.json`.

## Development

```sh
npm run check
npm test
npm run playtest
npm run fuzz
npm run balance        # simulated job battles, about seven minutes
npm run build:public
npm run eval:plan
npm run eval:mock
```

GitHub runs Windows/Linux tests on Node 22 and 24, campaign and state checks,
simulated model evaluation and real browser checks (Chromium and Firefox on
Linux, Chromium on Windows). Browser automation needs the test-only Python
packages in `tests/browser-requirements.txt`; players do not. Tests use no real
API key and are not proof of real-model quality or of fun. Full runs with real
Claude and OpenAI keys are recorded in [docs/reviews](docs/reviews/).

The icons are by Lorc, Delapouite and contributors from
[game-icons.net](https://game-icons.net) (CC BY 3.0; see
[the credits](public/ICONS-CREDITS.txt)). The typefaces are Alegreya, Alegreya
Sans and Grenze Gotisch (SIL Open Font License). The scenes are drawn in code for
this game.

[Game guide](GAME-GUIDE.md) · [Changelog](CHANGELOG.md) ·
[Current status](docs/CURRENT-STATUS.md) · [Public testing](docs/PUBLIC-TESTING.md).
Report bugs using the issue template and build ID, without private information.
