# How to try the public development build

This build has the redesigned game: five pages (Story, Party, Journal, Town and
Settings), the written story for levels 1 to 20, and an optional AI game master in
the full source. See [Current status](https://github.com/curtistankiatming/AI-DnD-GM/blob/master/docs/CURRENT-STATUS.md)
in the repository for the dated state and evidence. This is unfinished
software, not a stable release or a complete official D&D rules implementation.

## Play without a model

From [Releases](https://github.com/curtistankiatming/AI-DnD-GM/releases), download
**briarwatch-browser-playtest.zip**, extract it, and open **briarwatch-playtest.html**
in a modern desktop browser. No Node.js, API key, account or internet is needed
after download. The browser edition runs the local rules/content on your device
and uses deterministic narration. It does not contact your model or a shared AI.
The game has no telemetry; the download/hosting provider can still receive normal
web request information. This download is not a hosted click-to-play website.

## Normal play and practice heroes

Start at level 1 for earned progression. To try a later part of the story, the
browser edition has practice heroes: on the page for a new story, open **Other ways
to start** and look for **Start further in**, or go to **Settings → Testing tools →
Try a later part of the story**. Choose a level and a place. The hero gets the
level, supplies and 400 gold, and a chapter that needs a higher level raises the
hero to it. Choose the waiting class rewards under **Party → Growth**, then use the
notice board. How a practice hero fares says little about the real game.

The written campaign runs to level 20: Book One to level 10 (the Oath of the Road
trial and what comes after it), then Book Two to level 20 and the 2nd job. Courier
at the Ferry and Lantern Road are two short side stories in Briarwatch. Heroes can
go on to level 100, with a 3rd job at 40 and a 4th at 70; past the written story
the full source needs an AI game master for new adventures, and without one there
are bounties and other small work. Books Three and Four are written but not
switched on yet.

## Saves and feedback

The game saves itself after every move. In the browser edition, use **Settings → This
game → Save a backup file** before updating, moving files or changing browsers, and
**Open a backup file** to carry on. It opens compatible V4 saves. Browser storage
depends on profile, origin and file location; private browsing or clearing data can
remove it. If the browser can't keep your game, the game says so and asks you to
save a backup file. Practice heroes are saved apart from your own games.

**Settings → Testing tools → Save a test report** writes a file with the build,
class, level, scene and browser, without a character name, history, credential or
full save. Nothing is submitted automatically. GitHub feedback is public: review
attachments and never post private data or keys. Testing and development do not
depend on receiving public comments.

## Full source and remaining limits

The optional **briarwatch-source.zip** needs Node.js 22 or newer. Use
`run-local.bat` or `npm start` beside `package.json`. Offline play needs no
`npm install`; Claude needs it once, and `run-local.bat` does it for you. An AI game
master (Claude, OpenAI or a model on your computer) is off until you set it up
under **Settings → Game master**. Claude and OpenAI bill your own account.
`EVALUATE-MODEL.bat` offers a confirmed three-prompt test; its results stay local.
The evaluator is not bundled into browser HTML. Real-model quality, speed and
sustained reliability are not certified by the automated simulated tests.

Final balance and encounter variety remain unfinished, and the redesigned pages
have not been tried with a real AI key, on a real phone or with a screen reader.
Do not expose the local unauthenticated game server or your model to the internet.
No paid fallback, automatic model switch, or model download is enabled.

New public releases run validation and a packaged-browser check first. Old releases
and their evidence are retained. Editing repository docs does not rewrite an
already-published ZIP or update a user's installed copy.
