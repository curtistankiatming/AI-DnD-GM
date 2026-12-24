# Current development and release status

## Snapshot: 24 December 2026

| Item | State |
| --- | --- |
| Game version | 4.1.0-alpha.3 (releases are told apart by commit) |
| Default branch | `master` |
| Latest reviewed milestone | #128, the redesign, merged 24 December 2026 after an independent review, merge commit `4e0e6f0` |
| Written story | Books One and Two are open. Books Three and Four are written and tested, and not switched on yet |
| Interface | Redesigned from the ground up; see [the report](reviews/claude-ui-ux-redesign-2026-12-23.md). The five pages are Story, Party, Journal, Town and Settings. A phone held sideways has a fight page of its own |
| AI game master | Claude, OpenAI or a model on the player's computer. Full runs with real Claude and OpenAI keys are recorded in [reviews](reviews/); they were played before the redesign |
| Not tested yet | The redesigned pages with a real AI key, on a real phone, in Safari, and with a screen reader |
| Still to come | Voice narration; the account page of the hosted version |

The records below are kept as history. They describe the screens of their time.

## Snapshot: 11 November 2026

Checked against GitHub on 11 November 2026.

| Item | State |
| --- | --- |
| Game version | 4.1.0-alpha.3 (releases are told apart by commit) |
| Default branch | `master` (`main` is an old September snapshot and is not used) |
| Latest merged pull request | #33, balance follow-up, merge commit `fd46629` |
| Merged since the September baseline | #8 to #33; see the [changelog](../CHANGELOG.md) |
| Open pull requests | None, apart from this documentation update |
| Tests on `master` | Unit, campaign, state and Windows browser checks passed on `fd46629`; the two Linux browser jobs stopped while installing the browser and were re-run |

What the game has now: the Claude AI game master (narration, improvised actions,
new adventures), a title page and in-game key setup, the redesigned play screens,
job advancement to level 100 with renown after it, and two balance passes. The
[README](../README.md) and [game guide](../GAME-GUIDE.md) describe them.

Still not done: a full play session with a real Claude API key; voice narration
(a future goal); the Act, Say and Ask buttons, the "Prepare" tab name and the
phone combat board's height were left as they are after the redesign.

The September record below is kept as history.

Earlier snapshot: **13 September 2026**, checked against GitHub. This page records
the post-PR #5 baseline below; dated validation reports remain historical evidence.
Curtis approved the housekeeping validations and requested a further check on
13 September. [PR #6](https://github.com/curtistankiatming/AI-DnD-GM/pull/6) records
the final recheck, merge outcome and any subsequent publication. Consult that PR
and [Releases](https://github.com/curtistankiatming/AI-DnD-GM/releases) for later
housekeeping snapshots. Documentation edits do not rewrite older release assets.

## Verified post-PR #5 baseline (before housekeeping integration)

| Item | Verified state |
| --- | --- |
| Game version | 4.1.0-alpha.3 |
| Evaluation suite | 1.0.0; 13 synthetic cases |
| Default development branch | `master` |
| Post-PR #5 baseline commit | `6978757638845b807000fad205b1eea74797b286` |
| Source tree at that commit | `c0863f81814312ea5e0a82a28384577177968fb5` |
| PR #4 | Merged 11 September; chat foundation, Lantern Road, journal and fixes |
| PR #5 | Merged 12 September; shared local-model evaluator, no runtime gameplay change |
| Post-PR #5 public release | Published 12 September, `playtest-6978757638845b807000fad205b1eea74797b286` |
| Issue #2 | Companion-rest fix merged through PR #4; closed with evidence 13 September |

The same game version occurs in more than one release because evaluation tooling
has its own version and documentation-only snapshots do not change gameplay.
Use the commit suffix and build metadata as well as the name. Repository edits
never update a user's local installation automatically.

## Direct evidence

- [Merged PR #4](https://github.com/curtistankiatming/AI-DnD-GM/pull/4): merge
  `9a9122fefd77f862340b05321ec8dc4c7fa54127`; final journal validation
  [34609171882](https://github.com/curtistankiatming/AI-DnD-GM/actions/runs/34609171882).
- [Merged PR #5](https://github.com/curtistankiatming/AI-DnD-GM/pull/5): merge
  `6978757638845b807000fad205b1eea74797b286`; evaluation validation
  [34622959879](https://github.com/curtistankiatming/AI-DnD-GM/actions/runs/34622959879).
- [Post-PR #5 validation and packaging](https://github.com/curtistankiatming/AI-DnD-GM/actions/runs/34702058328):
  completed successfully, including the packaged-browser check.
- [Published post-PR #5 browser/source downloads](https://github.com/curtistankiatming/AI-DnD-GM/releases/tag/playtest-6978757638845b807000fad205b1eea74797b286).
- [Companion recovery issue and closure evidence](https://github.com/curtistankiatming/AI-DnD-GM/issues/2).

PR #5's recorded suite contains 297 passing tests. Its eight hosted jobs cover
Windows/Linux with Node 22/24, simulated evaluation, campaign/state checks, and
Windows Chromium plus Ubuntu Chromium/Firefox. Nine browser/format combinations
and six actual disk-profile restarts were verified. Restarts cover standalone and
static browser targets; local-server UI was tested in-session, not after a full
server restart. These counts belong to the identified revisions/runs, not every
future commit. Simulated responses do not certify any actual model.

## What remains

Live Qwen/Gemma/smaller-model quality, latency, sustained sessions and the user's
Windows launchers still need testing. Broader improvised actions/adaptive story
creation, final balance and content variety, local-server restart coverage, and
click-to-play hosting remain work. The written campaign runs to level 20 (Book One to
level 10, Book Two to 20, ending with the 2nd job); past that, adventures are
AI-written.
Public browser play is model-free. Local AI is optional, loopback-only and has no
automatic paid fallback. This is not an unrestricted AI world or full official D&D.

## Reading older documents

`TEST_REPORT.md`, `BALANCE_REPORT.md`, `FEASIBILITY.md`, `UPGRADE_NOTES.md`,
`CANDIDATE-BASELINE.json`, `reports/`, and dated review/validation documents retain
their original scope. Pending/unmerged statements in old reports describe that
historical revision, not today's repository. `docs/CHAT-FOUNDATION.md` describes
the alpha.2 implementation and its then-pending browser checks; final acceptance
is recorded above. Stage 2/3 notes remain design/implementation detail.

Do not overwrite historical measurements, relabel mocked output as live results,
or rewrite old release assets. Use this page for status and the linked runs for
source-specific acceptance. Update it when a new reviewed milestone is promoted.
