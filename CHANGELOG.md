# Changelog

The game version is still **4.1.0-alpha.3**; each playtest release is tagged by
its commit (`playtest-<commit>`). Entries are grouped by date, newest first, with
the pull requests that made them.

## What a new player asked for (24 December 2026)

A fresh player went from level 1 to 71 and wrote down what they loved and what
bothered them. Eleven changes were approved. No rule or number changed except the
peaceful ways in the job trials, and older saves open as before.

- **The first adventure has its ending.** It used to stop with one sentence. Now it
  closes on a scene in the vault, one for each of the four ways it can end: Sable's
  last words, what becomes of the bell-warden, and the bell heard from below.
- **Seventy chapters, seventy last lines.** Every fight won used to end with the same
  sentence. Each chapter now has its own.
- **The written story ends on a page.** After Book Two, Aveline reads back what you
  decided and who remembers it. The note about the AI game master is small print
  under the page.
- **A roll that starts a fight is shown**, with what went wrong, at the top of the
  first page of the fight.
- **Job trials are fair to every class.** For some heroes the peaceful way stood at 0%.
  Now every class and branch has at least about one chance in ten unprepared, one in
  four prepared, by something it is trained in. The fights are the same.
- **Towns notice.** Briarwatch, Highpass and Ashford greet you by the season and by
  what has happened since.
- **Companions ask for help when their chapter is within reach**, not three chapters
  early. If it is already behind you they speak of that instead.
- **Oath of the Road and The Road You Keep** are rewritten, with people in them.
- **Small faults in the story.** The lookout says her name before anyone uses it.
  Maren speaks of the verse only when you can use it. Nothing burns at the gatehouse
  before the fire. Fenmere puts its pitchforks down once Old Snapjaw is dead. Aveline
  no longer pays "what was agreed" when nothing was.
- **On the page.** Headings no longer repeat the button you pressed. A talk says only
  that there is no roll. The first tip leaves after the first roll. What a short rest
  did is said under the button and not over the story. Kell's Bridge looks like a
  bridge.

## The last move is never missing from the autosave (24 December 2026)

- The full version of the game answers a move first and writes the autosave just
  after. On a slow or busy disk, a page reloaded at that moment could open the game
  as it was one move earlier; a slow autosave could also replace a newer one, and a
  file that Windows had locked for a moment (a virus scanner reading it) was not
  written at all. Saves are now written in order, opening a game waits for the one
  being written, and a locked file is tried again. The browser download never had
  this: it saves before it answers.
- Found by a Windows check on GitHub that opened an older fight after a reload.

## Guides brought up to date, and the practice list (24 December 2026)

- After the redesign the README, the game guide, START-HERE, the status page and the
  public testing page were checked against the game. They now name both open books
  (levels 1 to 20), five towns, OpenAI beside Claude, the present names of the
  buttons, and the present numbers for new adventures.
- **Practice heroes in the browser download.** The list of places to start named 70
  chapters, and 56 of them could not be started: the 50 chapters of Books Three and
  Four, which are not switched on yet, and six of Book Two, whose towns stayed
  closed. The list now holds the 20 open chapters, and every one can be started.
  A practice hero is introduced in plain words.

## A new look and a new flow (23 December 2026, PR #128)

- Curtis: "review the UI UX of the game, do a full redesign". Every page was
  rebuilt. The rules, the story, the numbers and your saves are the same.
- **Pictures.** Every place in the written story has a cut-paper scene, 46 in all,
  drawn in code. Its colours tint the page you are reading.
- **Five pages:** Story, Party, Journal, Town, Settings. What you do and what comes
  of it now stand together: a purchase answers on its own row, a choice shows its
  roll on the page where the story goes on.
- **Choices** show the chance as a ring, who rolls and what they need. The die
  lands on the page. Both short side stories work the same way now.
- **Fights** fit on one screen, also on a phone. Pick an enemy, then a move; one
  button says what will happen and the chance. Damage and healing are shown in real
  numbers, and conditions explain themselves when pressed.
- **After a fight** one strip says what you won, what you found and who is hurt.
  A new level says what it brought. A lost fight is told where it was fought.
- **Town** is a street of doors. The outfitter starts with what is better than
  what you wear and says for whom. The first purchase took 8 taps and 6 swipes on
  a phone; now it takes 3 taps.
- **Party** has one page a person, the pack, and **Growth** with your path of jobs.
- **Journal** has chapters, your choices and what came of them, and the people you
  met. Its records are written for the player, not in the engine's words.
- **A new story** starts in two presses. Everything else can still be changed.
- **Settings** has three text sizes and a day or night page. Setting up an AI game
  master is one short page.
- **Without AI,** a typed question about the rules gets a real answer, and an answer
  never replaces the page you are reading.
- Found and fixed on the way: a lost early fight was told as if it happened
  beneath the bell; the storyteller and the song about the hero could name the
  wrong decision when two answers shared a mark; a failed AI reply showed its
  technical reason inside the story; the browser edition could not bring its first
  tips back; both side stories spoke in rules language.
- After an independent review the same day: the last rules language is gone from
  the story's own sentences. "Quest XP is capped" is now "No more XP for now", and
  "Start the same encounter without committing to a method" is "Start the fight".
  A phone held sideways has a fight page of its own: the fighters stay on the left,
  the moves run past them on the right. No name offered to a new hero belongs to
  somebody in the story. A bonus for hits in a row is only announced when it adds
  something. On small phones the party's names and health are no longer cut.
- Report, with what was wrong, the design and how it was tested:
  `docs/reviews/claude-ui-ux-redesign-2026-12-23.md`.

## Tavern fees and hires in the endings (27 November 2026)

- Curtis: hiring "should be proportionate to something", and a hire should be
  "included as a side character" in the books.
- A hire's fee now grows with the square of the hero's level: each person's
  rate (3 to 7) x level x level / 2. A hero's gold grows the same way (scripted
  runs at all three difficulties earn about 12 to 16 x level x level by then),
  so a hire costs about a tenth to a third of a typical purse from level 10 to
  70. Examples: at level 10, 150 to 350 gold (was 30 to 70); at level 40,
  2,400 to 5,600 (was 120 to 280); at level 70, 7,350 to 17,150.
- A hero who has spent their gold on gear is not shut out: the fee is at most
  half the gold they carry, but never below the old fee (rate x level).
- The hire card now just says the fee in gold, paid now.
- A hire has a part in the endings of Books Two, Three and Four, at Dera's
  forge: how each kind spends the winter after the council, the hook Dera puts
  up for them, and what they finally do with the fee. Written for any of the
  100, in their own pronouns. Book One's ending (its aftermath) already had
  them.

## Play with OpenAI (26 November 2026)

- The AI game master can now run on the OpenAI API with your own OpenAI key, as
  a third choice beside Claude and a local model (Settings, then AI settings).
  It gets the full game master: free-form actions, side quests, new adventures
  and job trials, still bounded by the rules engine.
- The key is saved on your computer in the git-ignored `.env` as
  `OPENAI_API_KEY`, never in a save and never sent back to the browser.
- A hosted game stays on Claude.
- Tested with stand-in replies only; no live OpenAI call has been made yet.

## The tavern roster (26 November 2026)

- Curtis: "create a massive 100 character roster for the tavern. Selection
  features 2-3 a time", "Random selections", and yes to giving a hire lines in
  the written chapters.
- The tavern now draws on 100 people (`src/data/tavern-roster.json`): archers,
  shields, healers and blades, each with their own name, voice, introduction
  and what they say when hired. Dov and Agna are two of them. A few only turn
  up later in the story (from level 20, 40 or 60).
- Each night offers 2 or 3 of them at random, of different kinds where it can.
  Anyone the party meets and does not hire moves on for good, when somebody
  else is hired or when the party sets out. Nobody who moves on comes back.
- Fees run from 3 to 7 gold for each of the hero's levels, by person.
- A hire now speaks in the aftermath of every written chapter from the Road
  You Keep to the Parting Bell (`src/data/tavern-chapters.json`): one line or
  two, as an outsider who was paid to come and keeps finding out what they
  signed on for, some written for their kind. Nothing is said without a hire.

## Tavern nights (26 November 2026)

- Curtis: "have a tavern that players can visit during special occurrences
  during the story that they are able to recruit players should they have
  missing party members", and keep the cost of turning Nessa down.
- A tavern night opens at turns in the story: the Oath of the Road (Highpass,
  level 10), the Harbour Bell (Merrowgate), the Second Oath (Cinder Fold), Home
  for Help and the Winter Watch (Briarwatch, Book Three), the Song About You and
  the Quiet Night (Briarwatch, Book Four), after a 3rd or 4th job trial, and
  when the written story ends. It stays open in that town until the party next
  sets out, and only opens for a party with an empty place.
- Two people are there, each with their own scene: Dov Calloway, a retired
  caravan bowman with a bad knee who is honest that he is in it for the wage,
  and Agna Brannock, a doorwarden who knits between fights and wants to see if
  the world is bigger than one door. Hire one and the other is gone for good.
- The cost of declining Nessa stays: no night before level 10, so Book One is
  played three strong; a hire costs a fee (Dov 6 gold a level, Agna 4); hires
  have no personal quest, do not walk out or come back, and never take Nessa's
  place in the written story, which still notices she is not there.

## Battle XP and special monsters (25 November 2026)

- A written chapter's own fight now pays XP the moment it is won: a tenth of
  the chapter's level (a "hard" battle). Before, it paid nothing of its own.
- In Books One and Two (chapters pay about 70% of a level) this is on top of
  the chapter's XP, as Curtis chose: about 1,900 more XP over Book One, so the
  grind to the level 10 trial is about 4 bounties instead of 7, and about 5,400
  more over Book Two (roughly one level). Talking your way out pays the same
  share at the chapter's end, so peace and fighting stay equal.
- In Books Three and Four (each chapter pays exactly one level, so more would
  overshoot the trials at 40 and 70) the share comes out of the chapter's XP.
- A fight that an earlier choice made tougher (six chapters in Books Three and
  Four) pays that much more on top. One made easier still pays the full share.
- Eight special monsters, two in each book, each an optional hunt on one
  chapter's opening scene: Old Snapjaw (Fenmere marsh, 3), Greyback (Glasswind,
  7), Old Tollclaw (Merrowgate harbour, 13), Old Clinker (Cinder Fold, 16),
  Tallow the mist-hound (Saltwick, 23), the Candle-Eater (the deep, 37), Old
  Whitecoat (the Hall of Legends, 49) and the saddle ghost (Highpass, 60). Each
  is far harder than the chapter's own fight, pays 30% of the chapter's level
  in XP once (about three bounties), and drops its own accessory, shared by
  every class. Book Four's two are warm. Losing costs only health: the party
  falls back to the chapter's opening and may hunt again.

## Book Four characters (22 November 2026)

- Biscuit now stops at Highpass when the party goes north from Cinder Fold, as
  Parts Two and Three already said. Chapter 7's camp had him staying with Hew.
- The carter's wife in chapter 6 is now Lettice. "Ada" was already Ada Rusk
  from Book One.
- Five earlier camp choices come back in Book Four: the cards with Anwen
  (Merrowgate hospice), Bett's basket (Bett's Berth), Hollis Brede's name
  (Ashford, chapter 25), Pim's late quarter bell (Briarwatch, chapter 23) and
  the one name in Maren's tin (Greve, chapter 14).
- The AI game master now hears how each companion's Book Four arc went: Nessa's
  key and her choice about Rue, Orin at Sheddon and Sorrel's commission, and
  Maren at Merrowgate. Nessa's old key facts are dropped once Book Four settles
  the key.
- Report: docs/reviews/claude-characters-book-four-2026-11-22.md.

## More choices now carry forward (22 November 2026)

- Nine side jobs that recorded how they ended but never said so again are now
  remembered in the Book Two or Book Three epilogue: Pim's night bell, the
  Ashford road well, the coach driver's wages, Davy's boat, Pim's apprenticeship
  and the night roster, the Highpass winter beds, Saltwick's lamp oil and the
  Carr brothers.
- Four camp choices that only moved approval now return later: Nessa's goat
  letter from Highpass, waiting for or pressing Orin about Saltwick, Maren's one
  name in the tin, and Nessa's letter to Ysolde.
- Report: docs/reviews/claude-choices-batch3-2026-11-22.md.

## Choices that used to change nothing (22 November 2026)

- Hollin's Reach: whether you told Elske what you saw comes back at the Second
  Oath, in her charge, and telling her makes persuading her easier.
- Six camp choices are now remembered later: Orin and Hal by the south road
  fire, the card game with Maren and Anwen, what you say at dawn after the Vell
  vault, Bett's basket, Hollis Brede's name, and ringing the quarter with Pim.
- The AI game master now hears how Orin's and Maren's stories went (Hal's
  company, the Saltwick hearing, Mags Peller, Maren's list, the seal, what they
  gave in the deep).
- Report: docs/reviews/claude-choices-followup-2026-11-22.md.

## Nessa's answer is the player's to shape (22 November 2026)

- In Book Two's epilogue Nessa shows the hero two letters to Wren, a yes and
  a no, and asks which they would send. "Send the yes" sends the long yes;
  "Stay with us" sends the no only if she trusts the hero; "Send the one you
  mean" lets her decide from what she settled with Wren at Cinder Fold. She
  never leaves the party.
- A sent no carries on: Wren's Bell in Book Three, the letter night and Book
  Three's epilogue each tell it their own way, and the Book Four design reads
  it.
- The hero's Second Oath and Nessa's answer are now told to the AI game master
  and shown in the Journal (`src/data/standing.json`).
- The peak-stairs beacon choice at Cinder Fold is remembered in the epilogue.
- Report, including the choices that still change nothing later:
  docs/reviews/claude-choices-2026-11-22.md.

## Gear to level 100 and equipment sets (22 November 2026)

- 79 new pieces of equipment for levels 45 to 100 in ten tiers (45, 50, 55, 60, 65, 70, 80, 90,
  95 and 100), about eight a tier rather than every type at every level. Every tier has something for
  every class and companion, and each kind of kit improves at least every 20 levels.
- Every class has its own equipment sets, one per class in two versions (Book Four, levels 55 to 65; final, 90 to 95). Two pieces
  turn on a bonus, more pieces add more, and the full set gives a set skill once per fight. Cards
  and the equipment screen show the set and its bonuses.
- Maren can carry a shield again: three late shields need no Strength.
- Gear now adds at most 50% to damage dealt, next to the 30% cap on damage taken.
- Gear found on AI adventures keeps improving to level 100.
- Until Book Four's towns exist, Briarwatch and Highpass sell the new tiers, for saves that have
  begun Book Three. List: [docs/ITEM-CATALOGUE.md](docs/ITEM-CATALOGUE.md#gear-for-levels-45-to-100-22-november-2026).

## Upgrading goes back into the paid book (22 November 2026)

- A free hosted save that begins an AI story of its own no longer loses Book
  Three for good. It remembers the book it set aside; after an upgrade it goes
  back into that book, and its own story carries on once the books are
  finished. The end-of-book text, What's next and the expedition board say so.

## Hosted game: sealed saves and a protected AI key (22 November 2026)

- New hosted mode for running the game for other people on the owner's Claude
  key (`HOSTED=1`, see docs/HOSTED.md). Off by default; the open-source game is
  unchanged.
- The server seals every game it sends and refuses edited ones, so gold, XP,
  level, items and story cannot be changed in the browser or a save file.
- Books come from the account pass (paid: every book; free or no pass: Books
  One and Two), never from the save. Server saves are kept per account.
- Players cannot change the AI settings or the key. AI turns have a daily
  allowance per plan, a per-minute limit and a server total; off-game requests
  ("ignore your instructions", "write me code") are turned away before any AI
  call; every Claude prompt carries a stay-in-the-game rule; output is capped.
  Each player has their own AI slot, so one player no longer blocks the rest.
- `scripts/hosted-pass.js` issues free or paid account passes until a real
  sign-in exists.

## UX review through Book Three (22 November 2026)

- The end of Book Three points at the 3rd job trial, and What's next has a
  "Begin your trial" button. After the books, bounties can lift a hero to the
  level the last book ends at (40 after Book Three), so the trial is reachable
  without the AI game master.
- The chapter that starts down the stair warns that no town follows until the
  end of the book. Below the stair, Retreat reads "Fall back to the ledge".
- "To be continued" after Part One names the part finished and the one being
  written. Books are named in words ("Book Three") in player text.
- A short rest is offered only when it would restore something. Each combat
  order says what it makes the companions do.
- Report: docs/reviews/claude-ux-book-three-2026-11-22.md.

## UI review through Book Three (22 November 2026)

- Narrow phones: party names no longer shrink to one letter at Book Three HP; the message box
  hints are shorter ("Your move", "Say it", "Your question").
- The smith lists Masterwork refines first and folds the Fine upgrades for basic gear under them.
- Phones: End Turn, Retreat and orders stay at the bottom of the combat board while the action
  cards scroll.
- An item's skill has its own line and chip on pack cards and in shops.
- Report: `docs/reviews/claude-ui-book-three-2026-11-22.md`.

## Book Three gear: levels 20 to 40 (22 November 2026)

- 105 new pieces of equipment in five tiers (20, 25, 30, 35 and 40), 185 in
  all. Every class, every 2nd job branch and Orin, Maren and Nessa get
  upgrades at each tier: weapons and foci, all three weights of armour,
  shields, and accessories for each branch's skills.
- Every Part One chapter now gives its own item. Part Two's ten chapters give one each too.
- Towns can sell more as the hero levels (`stockByLevel`), and some bounty
  boards give a level bounty item, both only for a save that has begun Book
  Three. Every tier is a step up, and a test checks that no new item is
  matched by one already available at its level. Book Three stays hidden. List:
  [docs/ITEM-CATALOGUE.md](docs/ITEM-CATALOGUE.md#book-three-gear-levels-20-to-40).

## Gameplay playtest: shorter fights, Book Three catch-up (21 November 2026)

- Fights by force were 7 to 11 rounds. Enemies now have a quarter less health
  from level 8 (easing in from level 5) and hit harder to match, so they last
  about 5.5 to 6.5 rounds on Standard and 6 to 8 on Gritty past level 5, about as dangerous as
  before. AI adventures go from 7.5-9 rounds to 5.7-7.
- In Book Three, being more than 5 levels behind a chapter barely mattered.
  In the deciding fight, each missing level past 20 now counts three times,
  up to a cap (story checks are unchanged).
- Arcane Snare, Sabotage, Nova, Banishment and Nessa's Trick Shot now add stat
  damage like every other attack.
- Report: [docs/reviews/claude-gameplay-playtest-2026-11-21.md](docs/reviews/claude-gameplay-playtest-2026-11-21.md).

## Equipment step 5: the item catalogue (21 November 2026)

- 38 new pieces of equipment, 68 in all, from common axes to legendary
  Commandery gear for Book Three. Every town sells gear for its levels, and one
  or two items per town are sold only there.
- Eleven chapters now give their own reward item, and the first bounty claimed
  in each of five towns gives that town's bounty item.
- AI adventures give one item each, built from fixed templates so the
  storyteller can't invent stats.
- Prices rise with rarity and the level an item needs. List:
  [docs/ITEM-CATALOGUE.md](docs/ITEM-CATALOGUE.md).

## Equipment step 4: requirements, rarity, item skills (21 November 2026)

- Items can need a level, a class or a stat. The item card says what it needs,
  and the "who wears it" list greys out anyone who can't, with the reason.
  Old saves keep whatever is already worn.
- Items can carry special stats (more damage dealt, less taken), a combat
  skill (a bonus action once per fight that applies Burning, Slowed,
  Vulnerable or another buff or debuff) and a story ability (advantage on the
  first check of a skill after each long rest).
- Seven new items in four towns, and Field Plate and the Greatsword now need
  Strength 13. Rules: [docs/EQUIPMENT.md](docs/EQUIPMENT.md).

## Story checks step 3: the best-suited party member rolls (21 November 2026)

- The party member with the best chance rolls each story check, counting Help,
  tools and preparation. The hero wins ties and can now Help a companion.
- "Story checks: Best person rolls / I roll every check" above a scene's choices lets
  you roll every check yourself. A companion's roll shows what you would have.
- Companions cover more skills, and the party card lists what each is best at.
- You always roll your own typed actions and the Lantern Road and courier
  crossings, and a companion who would object to a choice never rolls it for
  you. When a companion steps in, the story log says so.
- A short rest is offered only when someone can use it (hit dice left or
  missing HP).
- Generated chapters to level 10 are DC +2. Average check odds are now 60-70%
  at every level band (late checks were 36%). Report:
  [docs/BALANCE-2026-11-21-CHECKS.md](docs/BALANCE-2026-11-21-CHECKS.md).

## Combat step 2: falling behind and catching up (21 November 2026)

- Chapters of Books One and Two pay about 70% of a level instead of a full
  level. Side jobs, the new bounty board and AI side quests make up the rest.
- A chapter can be started up to 10 levels under its level. More than 5 under,
  its enemies get +1 to hit and +10% damage per extra level (up to +5 and
  +50%) and its checks get harder. The "What's next?" card warns you first.
- The level-10 Oath of the Road (and other chapters that pay no XP) still
  needs its exact level.
- The bounty board: a repeatable fight at your level in every town, on the
  story screen and on Prepare. It pays battle XP (more while you are behind)
  and gold, never past the chapter's level, and up to level 20 after the
  written story. Losing costs a tenth of your gold, never more than a win
  pays. Report:
  [docs/BALANCE-2026-11-21-CATCHUP.md](docs/BALANCE-2026-11-21-CATCHUP.md).

## Combat step 1: stat damage, buffs and debuffs, chain attacks (21 November 2026)

- Hits now grow with the attacker's stat: every party hit adds its attacking
  stat's modifier once per power tier (from level 5, 11, 17, then every 24
  levels past 20). Enemies get +3 damage per tier to match.
- New buffs and debuffs: Empowered, Weakened, Vulnerable and Burning (Fortified
  and Slowed are defined for the coming equipment skills). Companion
  combinations now apply them, Fire Bolt sets Burning, and a wounded boss from
  level 5 becomes Empowered once. The combat board shows what each one does.
- Chain attacks: party hits on the same enemy in one round add 15% each, up to
  60%. A companion combination starts a chain.
- Fights that used to drag (12 to 15 rounds at levels 15 to 20) now take about
  8; AI adventures keep the same win odds per difficulty. Report:
  [docs/BALANCE-2026-11-21-DAMAGE.md](docs/BALANCE-2026-11-21-DAMAGE.md).

## Books that come out in parts

- A book can now be released one part at a time. Book Three runs from level
  20 to 40 in two parts; each part stays hidden until all of its chapters are
  written, and heroes wait at "to be continued" between parts. Book Three's
  chapters must pay exactly one level each (a test checks every chapter as it
  lands), so the book ends at level 40 and the 3rd job.

## Gameplay review fixes (21 November 2026)

- Book One story text is told in the order it happened: the roll and what it
  did, then the new place. The chapter heading is no longer repeated in the
  paragraph, and a choice card's hint ("Commit to the trail...") is no longer
  told as if it had happened.
- The "What's next?" card on the story screen now shows the Normal / Hard /
  Heroic picker for an AI-written adventure before "Set out" (it was only on
  Prepare). A trial shows its fixed difficulty.
- Review: [docs/reviews/claude-gameplay-2026-11-21.md](docs/reviews/claude-gameplay-2026-11-21.md).

## Paid books on the hosted game (groundwork for Book Three)

- The game now knows which books a session may play. The open-source game
  plays every book free. The hosted game will open Book Three onward to paid
  accounts only; the server decides this each request, and a save cannot
  change it.
- A free hosted save that finishes Book Two is told where the story goes on
  and carries straight into Book Three on an upgrade. A save inside a paid
  book whose account lapses is kept untouched and waits.
- Book Three, The Names in the Bronze (then planned as levels 20 to 30), is on the shelf but
  hidden until its chapters are written.

## Side jobs in every Book Two town, and companions who walk out

- Eight short side jobs, two in each Book Two town (Highpass, Briarwatch,
  Merrowgate, Cinder Fold), each offered while one stretch of the story is
  open. They are on the town page and in `scripts/play.js town`. Each is a
  small situation with two or three ways through, some with a roll, and the
  companions react. They pay gold and a little XP, never so much that a later
  chapter would carry the hero two levels: level 20 still comes with the
  Second Oath. A job left half done picks up where it was.
- In Book Two, a companion whose approval falls by 2 or more over one chapter
  walks out after it, misses the next chapter and comes back when it is done,
  each with a written scene. They never leave just before their own chapter
  or the last two; they stay and say so. Some Book Two choices now cost the
  approval of the companion they cut against.
- Scenes a companion can now miss read right without them (Fenmere, the
  South Road, the Harbour Bell, the Last Name on the List, Hollin's Reach,
  the Vote). A camp scene skipped because someone is missing no longer drops
  the lines of the choice before it.
- Review fixes: while a companion is away their kit stays theirs (it can't
  be sold or worn by someone else), and Nessa can't be recruited a second
  time while she is out on the roads. Seven more lines that answered or
  carried an away companion now read right without them, one side job no
  longer assumes you backed Brannagh at the Chair Problem, and the Highpass
  room job no longer names Brannagh before you have met her.

## Story self-review: lines that assumed a choice you didn't make

- Without Nessa in the party, the Highpass signal log is read with the
  station's codebook, and Wren at Cinder Fold greets you rather than her.
- Aster Vey only thanks you for freeing her if you broke Sable's rite.
- After a fight at the council chairs, nobody claims the council agreed.
- At the South Road camp, Hal names whoever actually paid for Fenmere
  (shared cost, the guild loan, or your own fee).
- After Hollin's Reach, Orin asks about the way you actually ended the
  memory (speaking up, climbing the tower, or fighting through).
- Brannagh talks about getting the lower village back if the council
  promised it. On the recall night, a Hal who joined the guild takes off
  her guild coat instead of riding up with her company.
- Orin's Ashford reflection, if turned in after Book Two, is told as a
  memory from months before.

## Fixes from the fifth Codex playtest (a fresh bard, level 1 to 21)

- At the tollhouse, a hero who skipped the investigation is no longer
  offered the captain's duplicate receipts. They question the drivers in
  front of the guards instead. The marsh and the signal tower also word
  their peaceful option for a hero without the lead. Peaceful options can
  now have a separate label for when the lead is missing (`labelNoLead`).
- If Maren's archive reflection is turned in after she has let go of her old
  list, the story no longer brings the list back.
- If you spared Lysa in the Briarwood, she is now working for the guild on
  the Merrowgate quay in The Harbour Bell. She can tell you where Iona is
  being held, and afterwards she leaves the guild.
- The bundled sample AI adventure now names the guild it asks you to accuse.

## Book Two, fixes from the fourth Codex playtest

- If you skip looking into things, a peaceful ending no longer credits you
  with what you would have found. Briarwatch's vote speech, Ilka's missing
  verse at Fenmere, and the founders' notes at the Mother Bell each have a
  version for heroes without the lead. Written lines can now depend on
  whether a clue was found (`clue` / `notClue`).
- With the bell-rope locked away, Elske stands down at the foot of the
  ladder, not beside a rope that is no longer there.
- The text a story choice passes on (to chat narration) now leaves out
  lines that don't apply to the save, as the story screen already did.
- Terminal game: `auto` shows how a fight ended, and `look` during a fight
  also shows how it started.

## Book Two, fixes from the third Codex playtest

- At the hearing, if you locked the bell-rope away, the scene now shows the
  forge hammer and the ladder before any fight. If your speech fails, the
  fight starts with Elske climbing, and the scene before it isn't repeated.
- Every expedition now offers the peaceful resolution even if you skipped
  looking into things first. Without a lead the roll is 2 harder.
- A failed speech at the hearing, or a bad afternoon knocking on doors before
  the vote, no longer injures the party.
- After a peaceful rescue at the hospice, the lamp-man thanks you for staying
  and talking, not for holding a door.
- The terminal game no longer reprints the whole crisis after every combat
  action.

## Book Two, fixes from the second Codex playtest

- Starting a fight now tells only the version of events this hero lived
  through. Before, the Mother Bell and the hearing fights read out every
  version of the vote at once, and Elske kept the Warden's title even when
  the council had refused it.
- If you locked the bell-rope away, the hearing is now about the key and a
  forge hammer, not a rope still hanging from the bell.
- After the recall, the delegates are already in the hall instead of still
  on the road.
- Keeping the hospice receipts now costs the party 60 gold for six lamps,
  and the rest of the Sallows stays dark.
- Written choices can now cost or give gold.

## Book Two, chapters 7 to 10 and the epilogue

- **Cinder Fold** (level 16 to 17): the first forge. Nessa's mentor Wren has
  read every letter Nessa never sent. Down in the deep galleries, the nine
  first wards have been holding the Gloam alone for nine hundred years. Aster
  Vey asks for a seat on the council for the wards.
- **The Vote** (17 to 18, Briarwatch): Sable's warning from his cell, Pim's
  four-colour chart, a paid crowd at the town meeting, and the council's vote
  coming down to Brannagh, who wants a fence.
- **The Mother Bell** (18 to 19, Cinder Fold): the night before, Orin asks for
  Maren's stew. Elske rings the first bell over every ward in the land,
  lawfully or not, depending on the vote. It works, and silences every other
  voice. Someone else holds the door.
- **The Second Oath** (19 to 20): Elske's charge lists what you decided
  alone, choice by choice. Persuade her or stop her at the rope, decide her
  fate, swear who your oath answers to, then come home to Dera's forge.
- The written story now ends at level 20; after it, the AI storyteller takes
  over as before.

## Book Two, chapters 4 to 6

- **The Harbour Bell** (level 13 to 14, Merrowgate): Iona's itemised invoice,
  Guildmaster Pell Haverick, an auction where every rule makes someone richer,
  and Iona kidnapped to stop the council bidding. Get her to the hall before
  the hammer falls; Elske makes her offer of a Warden of the Chorus in public.
  Hal helps differently depending on which contract she took.
- **The Last Name on the List** (14 to 15): Maren's last lost keeper, Anwen
  Holt, is alive and runs a hospice for the mist-touched that Elske pays for.
  Hold it through a night of the Gloam; find out who skimped on the lower
  town's lamps; play cards with two people cheating the same way.
- **Hollin's Reach** (15 to 16): the town that burned while its council
  argued. Sit in the remembered council and try to get it to ring the bell.
  Elske voted to wait. Whether you tell her is up to you. Cinder Fold opens.

## 19 November 2026 — Book Two, chapters 1 to 3

The written story continues past level 10. Book Two, **The Council of Small
Voices**, follows the story bible ([docs/STORY-BIBLE.md](docs/STORY-BIBLE.md)).

- **The Chair Problem** (level 10 to 11, Highpass): the first council of the
  free wards, the seating chart, Provost Elske Marrow, Brannagh of Fenmere and
  her goat, and a Gloam tide at the gate that only the delegates together can
  ring back. Who pays for Fenmere is your call.
- **Fenmere Under the Gloam** (11 to 12): the lower village is lost because help
  came late. Save the rest with the village's ward-song; then help the baker's
  ward close up.
- **The Long Road South** (12 to 13, Briarwatch to Merrowgate): Dera, Tovin's
  keen apprentice Pim, and the "bandits" at Kell's Bridge, who are Lieutenant
  Hal's unpaid beacon crews. Orin's story. Merrowgate opens as a new town.
- Camp scenes after each chapter; conversations before setting out; Book One's
  ending now leads into Book Two. Each chapter pays about one level.
- Saves that finished Book One without any AI adventure carry on into Book Two.
  After chapter 3 the game says "to be continued" until the next chapters land.

## 19 November 2026 — fixes from the level 11 playtest

Fixes for [docs/reviews/codex-2026-11-19.md](docs/reviews/codex-2026-11-19.md).

- **End of the written story**: finishing the relief convoy now says plainly
  that Book One is complete and that further adventures come from the AI
  storyteller (or that the written campaign ends here without it). The board
  says so too, in the browser and the terminal. A commissioned adventure is
  reported straight away instead of repeating the previous message.
- **Oath of the Road**: companions name decisions this hero actually made
  (or argue about one, if the talk goes badly), and the hero swears one of
  three oaths. Mastery is announced when it is granted. The relief convoy
  remembers which oath you swore.
- **Personal moments**: Maren carries Brother Edric Moss's letter out of the
  archive and delivers it to his sister when her story resolves; Nessa has a
  scene with her mentor Wren at the signal tower; Orin's story ends at the
  bridge rail with Hal; High Warden Corvane speaks for the Single Voice at the
  beacon.
- **Approaches**: every expedition describes its own route instead of the
  generic "careful approach or a direct crossing". The relief convoy describes
  the hero's own class mastery and no longer advertises level 20 abilities.
- **Display**: a failed parley that starts a fight is told once, and continuing
  an interrupted fight from town shows the fight's scene, not the town.
- **Written lines can depend on the save**: a line may carry `"when"` (a flag,
  a companion in or out of the party, or the hero's class). Lines spoken by a
  companion who is not in the party are skipped. Expedition text fields in
  `quests.json` accept lines as well as plain text.
- `node scripts/play.js commission-sample` adds the bundled sample AI adventure
  after the written story, for terminal reviews (marked as a fixture).

## 12 November 2026 — the written story comes first

- **Story arcs, step 3**: beyond the books, AI adventures come in four-chapter
  arcs (opening, rising, turn, finale). The game paces them; the AI names each
  arc and writes its chapters. The Journal shows the arc in progress and each
  finished arc.
- **The chronicle, step 2**: every finished AI adventure becomes a chapter of
  the hero's own story, with the player's choice and the people, places and
  open threads it introduced. The AI reads it before writing the next
  adventure; the Journal shows "Your story so far". Old chapters are condensed,
  never dropped.
- **AI storyteller rules, step 1**: while a written chapter exists, the AI game
  master writes small side quests instead of full adventures, steers long
  detours back to the book, and can only give XP up to the chapter's level.
  Once the written story is finished, the save becomes the hero's own story with
  full AI adventures. Chat now allows unusual actions (being rude to an NPC) and
  remembers them in the journal. Design: [docs/AI-STORYTELLER.md](docs/AI-STORYTELLER.md).

## 11 November 2026 — balance passes

- **Balance pass** (#32): fighters strike three times with each Attack from
  level 20; enemies gain 0 to 25% more health from level 70; chronist, warlord
  and other branches retuned; combat objectives take steps. New battle simulator:
  `npm run balance`. Report: [docs/BALANCE-2026-11-11.md](docs/BALANCE-2026-11-11.md).
- **Balance follow-up** (#33): casters evened out across play styles; the
  original specialization skills now scale with level; Time Stop allows a save;
  Pathfinder skills deal damage; small cleric trims. Clerics remain the
  strongest class by choice. Report:
  [docs/BALANCE-2026-11-11-FOLLOWUP.md](docs/BALANCE-2026-11-11-FOLLOWUP.md).

## 10 November 2026 — job advancement to level 100

- **Levels to 100 and XP by battle difficulty** (#24): cap raised to 100; every
  XP source pays a share of the current level (battles easy 3% to deadly 15%,
  missions, quests, AI adventures, trials); Normal, Hard and Heroic adventure
  difficulty; old saves converted.
- **Class mastery and the 2nd job** (#26): the level 10 trial teaches a class
  mastery skill; three branches per class at level 20.
- **Job tree** (#27): a job tree in Prepare and a combat skill bar grouped by job.
- **3rd job at level 40** (#28) with a trial written by the game master.
- **4th job at level 70** (#30) with a legendary trial and an ultimate at 100.
  Renown ranks now start only after level 100 once the 4th job is learnt.
- **Renown ranks** (#19): endless ranks with capped boons (first placed after
  level 10, moved after level 100 by #30).

## 10 November 2026 — first-time experience and redesigned screens

- **Title page** (#29): Continue or New adventure before the hero form; AI
  tuning moved under Advanced settings.
- **First-time experience** (#18, #20, #22): welcome panel and plain AI wording;
  roll card, how-to-play card and example prompts; quick hero creation (name and
  class, the rest optional); choose your game master with an in-game key box
  that saves and tests the key, replacing the manual `.env` steps; the
  **What's next?** board for leaving on expeditions or wishing for a new adventure.
- **Play-screen redesign** (#17, #21, #23, #25): slim header and plain wording;
  a story screen with the scene, choices and chat together; a one-screen combat
  board; shorter party sheet, journal and town. Notes in `docs/UI-UX-STEP1.md`
  to `docs/UI-UX-STEP4.md`.
- Story browser test made steadier (#31).

## 10 November 2026 — the AI game master

- **Claude API provider** (#12): Claude narrates story scenes and resolves
  improvised actions, which the engine caps and you confirm before any roll.
- **Story director** (#13): Claude writes new adventures that continue the
  campaign; the engine sets level, enemies and rewards. Fixed a dead "Ask the GM
  for a new adventure" button (#15).
- Engine split into story, combat, view and core modules (#14); written content
  moved into `src/data` JSON files (#16).

## October 2026 — interface batches

- Save protection, Quick Save, Continue/Load and usable waits (#9); story-first
  layout (#10); management and preparation screens (#11).

## September 2026 — 4.1.0 alphas

- Reliability fixes, chat foundation, Lantern Road and the campaign journal
  (#4), shared local-model evaluation (#5), local AI response handling (#8).
  See [docs/CURRENT-STATUS.md](docs/CURRENT-STATUS.md) and the dated reports in
  `docs/` for the evidence from that period.
