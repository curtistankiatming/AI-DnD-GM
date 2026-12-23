# UI and UX review and full redesign, 23 December 2026

Curtis asked: "review the UI UX of the game, do a full redesign. use as many
helpers as needed". This page says what was wrong, what the new design is, and how
it was tested. The rules, the written story's events, the numbers and the save
format did not change. Some wording did: sentences written in the rules engine's
language were rewritten in the player's.

![The story page after a choice](../images/story.jpg)

## What was wrong

The old game was played from a new hero to level 70 on a laptop (1440 x 900) and a
phone (390 x 844), without AI. The review ended with 49 findings. They came from
five causes.

1. **The answer was somewhere else.** Whatever you pressed, on any page, the result
   was written on the Adventure page. Buying a sword or drinking a potion in Town
   showed nothing where your finger was.
2. **Long pages of folded panels, with scroll boxes inside them.** Everything was
   there, and little of it could be found. On a phone:

   | Page | Height in pixels (a phone shows 844) |
   | --- | --- |
   | Town | 2,736 early, 13,083 late |
   | Party | 4,706 early, 10,913 late |
   | Job tree | 5,000 to 8,800 |
   | New hero | 2,985 |
   | A fight | 1,240 to 1,998 |

   The shop was a 500 pixel scroll box holding 4,214 pixels. A first purchase took
   8 taps and 6 swipes.
3. **The engine did the talking.** "Investigation 14+0=14 vs DC 11", "Stock and
   progress are preserved", "Verified: the axle failed", "Use combat buttons and
   explicit targets during initiative".
4. **Nothing to look at, and nothing first.** Every page was the same dark panel
   with gold outlines. There were no pictures, no icons, and the main thing to do
   looked like everything else.
5. **A message box that promised too much.** Without AI it took any sentence and
   answered most of them with a refusal that replaced the page being read.

## The design

**Cut paper.** The game is about places on a road, so every place is a travel poster
cut from paper: 46 drawn scenes, made in code, no image files. Each has six inks, and
the page around it is made from the same inks, by day or by night. Paper you can
press has a slightly crooked edge; nothing else is boxed in. The one repeated mark is
the bell's ring: it shows chances, health and progress, and it sounds when a story
begins and when a fight is won.

**Type.** Grenze Gotisch for the names of places and pages, Alegreya for the story,
Alegreya Sans for everything you use. All three are free fonts inside the game.

**Rules every page follows**

- The answer appears where you pressed.
- One main thing to do in each area, and it looks like it.
- What matters now comes first; the rest is folded away or one press further.
- Words a new player understands. If something cannot be done, the page says why.
- The page is the only thing that scrolls.

| Page | What changed |
| --- | --- |
| Title and new hero | A poster with "Continue" and "New story". A hero is filled in, so a story starts in two presses. |
| Story | One page at a time: what you chose, the roll, what came of it, what you can do now. Earlier pages fold away. Choices show the chance as a ring, who rolls and what they need. |
| Fight | One screen, also on a phone. Enemies stand in the place itself. Pick an enemy, then a move; one button says what will happen. Real numbers for damage and healing. |
| After a fight | One strip: what you won, what you found, who is hurt. A new level says what it brought. |
| Town | A street of doors. The outfitter starts with what is better than what you wear, and for whom. A first purchase takes 3 taps. |
| Party | A page for each person, the pack, and Growth with the path of jobs. |
| Journal | Story, choices and what came of them, clues, people, quests, notes. |
| Settings | Saves, three text sizes, day or night, the game master, the table's rules. |

![The page after a won fight: what was won, what was found, and who is hurt](../images/end-of-fight.jpg)

![Five pages on a phone](../images/phone.jpg)

## Faults found on the way, and fixed

- A lost fight on the first road was told as if it had happened beneath the bell.
- The storyteller and the song about the hero picked a decision by a mark that
  several answers can share, so they could name the wrong one. The journal, the song
  and the storyteller now read it in one place (`src/decisions.js`).
- When an AI reply failed after a confirmed move, the technical reason was put in the
  story and in the save. The result is now told in the game's own words.
- The browser edition could not forget a setting, so its first tips never came back.
- Pinning Shot promised several strikes; it makes one.
- "Courier at the Ferry" and "Lantern Road" showed no chances on their cards and
  asked twice before every step.

## After the independent review

A separate reviewer played the redesign the same day (commit `f83b330`) and approved
its direction and its look. Six things were to be reworked. All six are done.

1. **Rules language on the story pages.** It was still in the sentences the game
   itself writes: "Establish what is happening before committing", "Quest XP is
   capped", "resolves the personal quest". They were rewritten where they are made
   (`src/` and `src/data/`), without touching a rule or a number.
   `tests/player-words.test.js` plays two campaigns and reads every chapter, and
   fails on such a word. On the old code it finds 566 lines.
2. **"Hit 2 in a row adds 0".** The game no longer announces a bonus that rounds
   down to nothing (`src/combat.js`). The damage is the same.
3. **A phone held sideways.** The fight has a layout of its own there. The fighters
   fill the left side and stay in sight, the moves run past them on the right, and
   the five tabs stand along the left edge instead of across the foot of the page.
   Checked in a browser at 844x390, 667x331 and 932x430.
4. **Names offered to a new hero.** Twenty new ones. None belongs to anybody in the
   story, and a test keeps it so.
5. **The numbers in a fight.** The page works out "20 to 27 damage" from the dice.
   `tests/fight-numbers.test.js` plays every move of every class with the lowest and
   the highest dice and compares it with what the rules then do. All agreed.
   `tests/fight-sentences.test.js` checks that no sentence of a fight is left
   untranslated. It found three that were wrong or raw, now fixed.
6. **Smaller things.** Every page has one main heading and leaves out no level, item
   names are at least 24 pixels high to press, and names are not cut on small phones.
   That last fault was larger than reported: with four in the party, names and health
   ran into each other on short phones at the normal text size too, and at the inn.

![A fight on a phone held sideways](../images/fight-sideways.jpg)

## How it was tested

Source: branch `claude/project-thread-0lbyvc`, on top of `f4df910`. Linux, Node
22.24.0, Chromium from Playwright. No paid AI call was made. Except where the table
says otherwise, the results are from after the rework.

| Check | Kind | Result |
| --- | --- | --- |
| `npm run check` | syntax of 201 files | passed |
| `npm test` | unit and integration, with fixtures | 1,474 passed, 0 failed, 1 skipped |
| `npm run playtest` | scripted campaigns, not people | 108 of 108 finished, 63,540 steps, 0 engine errors |
| `npm run fuzz` | random actions on prepared heroes | 14,400 actions, 1,440 reloads, 0 failures |
| `tests/browser_smoke.py` | a real browser, played by script | six parts, each on three editions (file from disk, file from a web server, game server): all 18 passed, also after the rework. One check depended on the dice and failed once; it was corrected and then passed nine times in a row |
| Sweep of every page | a real browser, looked at by script | 6,120 page views: 17 saves, 18 pages, five sizes (1440 to 320 wide), day and night, two text sizes. No page error, nothing past the right edge. Done before the rework |

The sweep and the pictures used prepared saves from level 1 to 70, not one natural
playthrough. Screens were also looked at one by one, on laptop and phone, by the
author and by separate review agents who were not told what to expect.

## What this does not show

- No person other than the author has played it yet. Whether it is more fun is for
  Curtis and other players to say.
- No real screen reader and no real phone was used. Names, roles, focus and target
  sizes were checked in the browser.
- Firefox runs in GitHub's checks, not here. Safari was not tested.
- The AI game master's pages were tested with a stand-in model, not with a real key.
- The hosted version's account page is still not built (see `docs/HOSTED.md`).
