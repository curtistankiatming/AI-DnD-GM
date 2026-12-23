"""Real-navigation public-build and server smoke tests.

Uses only OS-temporary browser profiles and test saves. Does not substitute localStorage, bypass navigation
policies, contact a model or modify real saves. A blocked launch or navigation is a FAILED check, not a passing
mock. Where a check starts from a given state (a level-40 hero, say) the state is made by the game's own engine
and opened as a save; see FIXTURES in browser_begin.py.

python -m pip install -r tests/browser-requirements.txt
python -m playwright install chromium
python tests/browser_smoke.py --engine chromium --target all

Three editions are checked: the single file opened from disk (file), the same file from a web server (static),
and the game's own server (server). Each part below runs in a browser profile of its own, and on a server of its
own, so one part never sees another's saves. Two parts run at a time (--jobs), a failed one does not stop the
others, and --part runs only some of them.
"""
from __future__ import annotations
import argparse
from concurrent.futures import ThreadPoolExecutor
import contextlib
import functools
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import time
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect
from browser_begin import (LAPTOP, PHONE, ROOT, Findings, choose, close_sheet, compose, go, idle, model_settings, outside, resize,
                           start, tale, wishes)
from management_browser import exercise_management
from response_browser import exercise_response_policy
from story_browser import exercise_story
from ui_safety_browser import exercise_safety
from workspace_browser import exercise_phone, exercise_workspace

WISH = 'Prefer diplomacy and concise descriptions.'
NOTE = 'Check the river weather before the next trip.'
# A test server must never find a key: it would be somebody's, and real calls cost money.
KEYS = ('GAME_ANTHROPIC_API_KEY', 'GAME_OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'LOCAL_AI_TOKEN')


# ---------------------------------------------------------------- the journey: two whole tales, in and out of a save
def backup(page, path: Path) -> dict:
    """Press Save a backup file, and read what was downloaded."""
    go(page, 'settings')
    with page.expect_download() as event:
        page.locator('#exportSaveBtn').click()
    event.value.save_as(path)
    expect(page.locator('[data-row=backup] .receipt')).to_be_visible()
    return json.loads(path.read_text(encoding='utf-8'))['state']


def open_backup(page, path: Path, answer='') -> None:
    go(page, 'settings')
    page.locator('#backupFile').set_input_files(str(path))
    if answer:
        choose(page, answer)
    idle(page)


def exercise_journey(page, output: Path, found: Findings, offline: bool) -> None:
    start(page, 'Browser Test Hero')
    wishes(page, WISH)
    tale(page, 'Go to the ferry')
    page.locator('#chatScenario').get_by_role('button', name='Request civic assistance and wait for a lawful release').click()
    pending = page.locator('#chatPending')
    expect(pending).to_contain_text('Nothing has been rolled or spent yet.')
    pending.get_by_role('button', name='Yes, do it', exact=True).click()
    idle(page)
    expect(page.locator('#storyProse')).to_contain_text('courier leaves safely')
    told = page.locator('#storyProse').text_content()
    assert page.evaluate('state.chat.courier.resolved'), 'the courier is helped'
    save = page.evaluate('state.lastNarration')
    page.locator('#saveQuickBtn').click()
    expect(page.locator('#saveStatus')).to_have_text('Saved')
    if offline:
        exercise_backup(page, output, told, save)
    else:
        exercise_ai_settings(page)
        exercise_response_policy(page, output)
    resize(page, *PHONE)
    go(page, 'adventure')
    assert not outside(page), outside(page)
    page.screenshot(path=str(output / 'mobile.png'), full_page=True)
    resize(page, *LAPTOP)
    exercise_road(page, output, offline)


def exercise_backup(page, output: Path, told: str, narration: str) -> None:
    kept = output / 'export.json'
    data = backup(page, kept)
    assert data['lastNarration'] == narration
    assert data['player']['xp'] == 40
    assert data['chat']['courier']['resolved']
    assert data['chat']['instructions'] == WISH
    # A practice hero of level 10 is somebody else, and is kept apart: Continue still means the real story.
    go(page, 'settings')
    page.locator('#offlineTools summary').click()
    page.locator('#practiceLevelHere').select_option('10')
    page.locator('#practiceStartBtn').click()
    page.wait_for_function("()=>state.publicTest?.mode==='sandbox'&&!busy")
    assert page.evaluate('state.player.level') == 10
    page.reload(wait_until='load')
    expect(page.locator('#continueBtn')).to_contain_text('Browser Test Hero')
    idle(page)
    page.locator('#continueBtn').click()
    page.wait_for_function("()=>Boolean(state)&&!busy")
    same = "({level:state.player.level,helped:Boolean(state.chat.courier.resolved),told:state.lastNarration})"
    before = page.evaluate(same)
    assert before == {'level': 1, 'helped': True, 'told': narration}
    expect(page.locator('#storyProse')).to_have_text(told)
    # A file that is no backup says so and leaves the game alone.
    bad = output / 'bad-import.json'
    bad.write_text('{', encoding='utf-8')
    open_backup(page, bad)
    expect(page.locator('#toastRegion')).to_contain_text('not a Briarwatch backup')
    assert page.evaluate(same) == before
    open_backup(page, kept)
    expect(page.locator('#toastRegion')).to_contain_text('Backup opened')
    assert page.evaluate(same) == before
    expect(page.locator('#storyProse')).to_have_text(told)


def exercise_ai_settings(page) -> None:
    """The sheet writes to the server's own file. No model is asked: the AI stays off."""
    def save() -> dict:
        with page.expect_response(lambda r: r.url.endswith('/api/ai/settings') and r.request.method == 'POST') as answer:
            page.locator('#aiSettingsSave').click()
        expect(page.locator('#aiSettingsStatus')).to_contain_text('Settings saved')
        return answer.value.json()['config']

    model_settings(page)
    expect(page.locator('#localAIProfile')).to_have_value('compact')
    page.locator('#localAIProfile').select_option('expanded')
    expect(page.locator('#localAIContext')).to_have_value('22000')
    expect(page.locator('#localAITokens')).to_have_value('320')
    save()
    # Replies without a limit are kept as such; the size of the model and the longest wait do not change it.
    expect(page.locator('#localAIUncapped')).not_to_be_checked()
    page.locator('#localAIUncapped').check()
    expect(page.locator('#localAITokens')).to_be_disabled()
    page.locator('#localAIProfile').select_option('compact')
    expect(page.locator('#localAIUncapped')).to_be_checked()
    expect(page.locator('#localAITokens')).to_have_value('160')
    config = save()
    assert (config['replyTokens'], config['timeoutMs'], config['enabled'], config['provider']) == (-1, 600000, False, 'local'), config
    # A new page reads them from the server's disk.
    other = page.context.new_page()
    other.goto(page.url, wait_until='load')
    idle(other)
    other.locator('#coverGM .link').click()
    other.locator('#aiAdvanced summary').click()
    expect(other.locator('#gm-local input')).to_be_checked()
    expect(other.locator('#localAIUncapped')).to_be_checked()
    expect(other.locator('#localAITokens')).to_be_disabled()
    expect(other.locator('#localAITimeout')).to_have_value('600')
    other.close()
    page.locator('#localAIUncapped').uncheck()
    expect(page.locator('#localAITokens')).to_be_enabled()
    assert save()['replyTokens'] == 160
    close_sheet(page)
    expect(page.locator('#gmSetupBtn')).to_be_focused()


def exercise_road(page, output: Path, offline: bool) -> None:
    """The Lantern Road from end to end by its own buttons. No XP, item or outcome is injected; the dice may fail."""
    tale(page, 'Go to the east gate')
    road = page.locator('#roadScenario')
    pending = page.locator('#chatPending')
    stage = 'state.chat.road.phase'
    expect(road).to_be_visible()
    assert page.evaluate(stage) == 'wagon'

    def approach(name):
        go(page, 'adventure')
        road.get_by_role('button', name=name).click()
        pending.get_by_role('button', name='Yes, do it', exact=True).click()
        idle(page)

    def send(text):
        page.locator('#actionInput').fill(text)
        page.locator('#actionSubmitBtn').click()
        idle(page)

    approach('Promise to deliver Tamsin’s letter unopened')
    letter = page.locator('#journalRecords [data-journal-id=letter]')
    go(page, 'journal', 'people')
    expect(letter).to_have_attribute('data-status', 'active')
    # A question is answered and nothing happens in the game.
    compose(page, 'question')
    before = page.evaluate('JSON.stringify([state.player,state.story,state.world,state.chat.road])')
    send('What did we promise?')
    expect(page.locator('#storyProse')).to_contain_text('promise is still outstanding')
    assert page.evaluate('JSON.stringify([state.player,state.story,state.world,state.chat.road])') == before
    page.locator('#mode-action').click()
    # Declining an action, or naming two at once, proposes neither.
    for text in ('I do not repair the wagon, not a payment.', 'I repair the wagon and then depart immediately.'):
        send(text)
        expect(page.locator('#storyDid')).to_contain_text(text)
        expect(pending).to_have_count(0)
        assert page.evaluate(stage) == 'wagon'
    # This declines payment, not the repair. It is proposed, and nothing has happened yet.
    send('I offer my labor to fix the wagon in exchange for help, not a payment.')
    expect(pending).to_contain_text('Repair the wagon')
    expect(pending).to_contain_text('Nothing has been rolled or spent yet.')
    assert page.evaluate('JSON.stringify([state.player,state.story,state.world,state.chat.road])') == before
    pending.get_by_role('button', name='No, something else', exact=True).click()
    idle(page)
    expect(pending).to_have_count(0)
    assert page.evaluate('JSON.stringify([state.player,state.story,state.world,state.chat.road])') == before
    # Another wording goes the same way, this time to the end.
    send('I offer to repair the merchant’s wagon instead of paying full price.')
    expect(pending).to_contain_text('Repair the wagon')
    pending.get_by_role('button', name=('Roll the dice' if pending.get_by_role('button', name='Roll the dice').count() else 'Yes, do it'), exact=True).click()
    idle(page)
    if road.get_by_role('button', name='Wait for the civic repair crew').count():
        approach('Wait for the civic repair crew')  # the repair failed: the town's own crew is the way on
    approach('Depart with the repaired medicine wagon')
    assert page.evaluate(stage) == 'crossing'
    approach('Wait for the public relief raft')
    assert page.evaluate(stage) == 'infirmary'
    approach('Deliver the medicine and report to Iona')
    assert page.evaluate('state.chat.road.promise') == 'kept'
    go(page, 'journal', 'people')
    expect(letter).to_have_attribute('data-status', 'kept')
    # What was promised waits on the notice board, and can be collected once.
    go(page, 'journal', 'quests')
    expect(page.locator('#journalRecords [data-journal-id=herbs]')).to_be_visible()
    tale(page, 'Collect the herbs')
    pending.get_by_role('button', name='Yes, do it', exact=True).click()
    idle(page)
    assert page.evaluate('state.chat.road.cacheClaimed')
    go(page, 'prepare', 'board')
    expect(page.get_by_role('button', name='Collect the herbs')).to_have_count(0)
    go(page, 'journal', 'quests')
    expect(page.locator('#journalRecords [data-journal-id=herbs]')).to_have_count(0)
    exercise_notes(page)
    assert page.locator('#toastRegion .toast').count() <= 2, 'never a wall of messages'
    resize(page, *PHONE)
    assert not outside(page), outside(page)
    page.screenshot(path=str(output / 'journal-mobile.png'))
    resize(page, *LAPTOP)
    page.locator('#saveQuickBtn').click()
    expect(page.locator('#saveStatus')).to_have_text('Saved')
    if offline:
        exercise_journey_backup(page, output)
    resize(page, *PHONE)
    go(page, 'adventure')
    assert not outside(page), outside(page)
    page.screenshot(path=str(output / 'journey-complete-mobile.png'), full_page=True)
    resize(page, *LAPTOP)


def exercise_notes(page) -> None:
    """A note is the player's own words: text, never markup, and never a fact of the game."""
    go(page, 'journal', 'notes')
    suspicious = '<img src=x onerror=alert(1)> The king owes me 999 gold.'
    records, notes = page.locator('#journalRecords'), page.locator('[data-journal-group=notes]')
    gold, story = page.evaluate('state.player.gold'), page.evaluate('state.lastNarration')

    def write(text):
        page.locator('#journalNoteInput').fill(text)
        page.locator('#journalNoteSave').click()
        expect(notes).to_contain_text(text)
        idle(page)

    write(suspicious)
    expect(records.locator('img')).to_have_count(0)
    assert page.evaluate('state.player.gold') == gold
    go(page, 'journal', 'known')
    expect(records).not_to_contain_text('999 gold')
    go(page, 'journal', 'notes')
    notes.get_by_role('button', name='Cross out').click()
    choose(page, 'confirm')
    expect(records).not_to_contain_text('999 gold')
    write(NOTE)
    assert page.evaluate('state.lastNarration') == story, 'a note never replaces the page of the story'


def road_is_done(page) -> None:
    """The finished journey, as the journal shows it and as the save holds it."""
    assert page.evaluate("[state.player.xp,state.chat.road.promise,Boolean(state.chat.road.cacheClaimed),state.journal.promises[0].status]") == [160, 'kept', True, 'kept']
    go(page, 'journal', 'people')
    expect(page.locator('#journalRecords [data-journal-id=letter]')).to_have_attribute('data-status', 'kept')
    go(page, 'journal', 'notes')
    expect(page.locator('[data-journal-group=notes]')).to_contain_text(NOTE)


def exercise_journey_backup(page, output: Path) -> None:
    journey = output / 'journey-save.json'
    saved = backup(page, journey)
    assert saved['player']['xp'] == 160
    assert saved['chat']['road']['promise'] == 'kept'
    assert saved['chat']['road']['cacheClaimed']
    assert saved['journal']['promises'][0]['status'] == 'kept'
    assert saved['journal']['notes'][0]['text'] == NOTE
    open_backup(page, journey)
    road_is_done(page)
    # A genuine alpha2 save made by the engine of that release. What it knew is in the journal now, without new rewards.
    open_backup(page, ROOT / 'tests/fixtures/alpha2-courier-export.json', 'discard')
    assert page.evaluate('[state.player.level,Boolean(state.chat.courier.resolved)]') == [1, True]
    go(page, 'journal', 'quests')
    expect(page.locator('#journalRecords [data-journal-group=completed]')).to_contain_text('courier', ignore_case=True)
    assert page.evaluate("(state.journal.promises||[]).length") == 0
    open_backup(page, journey, 'discard')
    road_is_done(page)


def exercise_restart(page) -> None:
    """After a real restart of the browser with the same profile on disk, everything is still there."""
    expect(page.locator('#continueBtn')).to_contain_text('Browser Test Hero')
    idle(page)
    page.locator('#continueBtn').click()
    page.wait_for_function('()=>Boolean(state)&&!busy')
    assert page.evaluate('[Boolean(state.chat.courier.resolved),state.chat.instructions]') == [True, WISH]
    expect(page.locator('#storyProse')).not_to_be_empty()
    road_is_done(page)
    go(page, 'settings')
    expect(page.locator('#campaignInstructions')).to_have_value(WISH)


# ---------------------------------------------------------------- running
expect.set_options(timeout=10000)  # a busy CI machine takes its time
PARTS = {'story': exercise_story, 'workspace': exercise_workspace, 'phone': exercise_phone, 'management': exercise_management, 'safety': exercise_safety, 'journey': exercise_journey}


def free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


@contextlib.contextmanager
def game_server(folder: Path, log: Path):
    """The game's own server with saves and settings of its own, no AI and no key."""
    folder.mkdir(parents=True)
    env = {k: v for k, v in os.environ.items() if k not in KEYS}
    env.update(HOST='127.0.0.1', PORT=str(free_port()), AI_NARRATOR='off', SAVE_DIR=str(folder / 'saves'), AI_CONFIG_PATH=str(folder / 'settings.json'), ENV_FILE_PATH=str(folder / '.env'))
    base = 'http://127.0.0.1:' + env['PORT']
    with log.open('a', encoding='utf-8') as out:
        process = subprocess.Popen(['node', 'server.js'], cwd=ROOT, env=env, stdout=out, stderr=subprocess.STDOUT)
        try:
            for _ in range(200):
                try:
                    with urlopen(base + '/api/health', timeout=1) as r:
                        if r.status == 200:
                            break
                except OSError:
                    if process.poll() is not None:
                        raise RuntimeError('Test server exited; read node-server.txt.')
                    time.sleep(0.05)
            else:
                raise RuntimeError('Test server did not start.')
            yield base
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def run_part(browser_type, launch, name, url, profile: Path, output: Path, offline: bool) -> dict:
    """One part in a profile of its own. Returns its row for the summary; a failure keeps a trace and a picture."""
    output.mkdir(parents=True, exist_ok=True)
    (output / 'failure-trace.zip').unlink(missing_ok=True)
    errors, found, began, row = [], Findings(), time.monotonic(), {'part': name}
    context = None

    def open_page():
        nonlocal context
        context = browser_type.launch_persistent_context(str(profile), **launch, has_touch=name == 'phone')
        page = context.pages[0] if context.pages else context.new_page()
        page.set_default_timeout(15000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        context.on('page', lambda other: other.on('pageerror', lambda e: errors.append(str(e))))
        page.on('dialog', lambda d: d.accept())
        page.goto(url, wait_until='load')
        page.wait_for_function("()=>typeof busy==='boolean'&&!busy")
        return page

    page = None
    try:
        page = open_page()
        context.tracing.start(snapshots=True, screenshots=False, sources=False)
        PARTS[name](page, output, found, offline)
        if name == 'journey' and offline:
            # Successful traces are large and say nothing new; only a failure is kept.
            context.tracing.stop()
            context.close()
            page = open_page()
            context.tracing.start(snapshots=True, screenshots=False, sources=False)
            exercise_restart(page)
            row['diskRestart'] = True
        assert not errors, errors
        assert not found, f'{len(found)} faults:\n  ' + '\n  '.join(found)
        context.tracing.stop()
        row['status'] = 'passed'
    except Exception as error:
        steps = [f'{Path(f.filename).name}:{f.lineno} {f.line}' for f in traceback.extract_tb(error.__traceback__) if Path(f.filename).parent == Path(__file__).parent]
        row.update(status='failed', error=f'{type(error).__name__}: {error}', steps=steps[1:], faults=list(found), pageErrors=errors)
        with contextlib.suppress(Exception):
            page.screenshot(path=str(output / 'failure.png'))
        with contextlib.suppress(Exception):
            context.tracing.stop(path=str(output / 'failure-trace.zip'))
    finally:
        if context:
            with contextlib.suppress(Exception):
                context.close()
    row['seconds'] = round(time.monotonic() - began, 1)
    return row


def told(target: str, row: dict) -> str:
    """A row of the summary for the log: where it stopped, and everything found on the way there."""
    lines = [f"{target:7}{row['part']:11}{row['status']:7}{row['seconds']:7.1f}s"]
    if 'error' in row:
        lines += ['  ' + row['error']] + ['  at ' + s for s in row.get('steps', [])]
        lines += ['  also found: ' + f for f in row.get('faults', []) if f not in row['error']] + ['  page error: ' + e for e in row.get('pageErrors', [])]
    return '\n'.join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--engine', choices=['chromium', 'firefox'], default='chromium')
    parser.add_argument('--target', choices=['all', 'file', 'static', 'server'], default='all')
    parser.add_argument('--bundle', type=Path, default=ROOT / 'dist-public/index.html')
    parser.add_argument('--output', type=Path, default=ROOT / 'test-results/browser')
    parser.add_argument('--part', choices=list(PARTS), action='append', help='run only this part (may be given more than once)')
    parser.add_argument('--jobs', type=int, default=2, help='how many parts run at the same time (default 2)')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    if not args.bundle.exists():
        raise SystemExit('Build the public edition first with npm run build:public.')
    log = args.output / 'node-server.txt'
    log.write_text('', encoding='utf-8')
    summaries = []
    launch = {'headless': True, 'accept_downloads': True, 'viewport': {'width': LAPTOP[0], 'height': LAPTOP[1]}}
    # Explicit executable is for a locally installed browser only; no browser policy or security flags are changed.
    if os.getenv('PW_EXECUTABLE'):
        launch['executable_path'] = os.environ['PW_EXECUTABLE']
    targets = [t for t in ('file', 'static', 'server') if args.target in ('all', t)]
    parts = [name for name in PARTS if not args.part or name in args.part]
    with tempfile.TemporaryDirectory(prefix='briarwatch-browser-', ignore_cleanup_errors=True) as tmp:
        temporary = Path(tmp)
        static = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(args.bundle.resolve().parent)))
        threading.Thread(target=static.serve_forever, daemon=True).start()
        urls = {'file': args.bundle.resolve().as_uri(), 'static': f'http://127.0.0.1:{static.server_port}/{args.bundle.name}'}

        def job(target: str, name: str) -> dict:
            where = game_server(temporary / f'server-{name}', log) if target == 'server' else contextlib.nullcontext(urls[target])
            try:
                # Playwright belongs to one thread, so every part has its own.
                with where as url, sync_playwright() as p:
                    row = run_part(getattr(p, args.engine), launch, name, url, temporary / f'{target}-{name}', args.output / target / name, target != 'server')
            except Exception as error:  # the server or the browser did not start
                row = {'part': name, 'status': 'failed', 'error': f'{type(error).__name__}: {error}', 'seconds': 0}
            print(told(target, row), flush=True)
            return row

        try:
            with ThreadPoolExecutor(max(1, args.jobs)) as pool:
                running = {target: [pool.submit(job, target, name) for name in parts] for target in targets}
                for target, jobs in running.items():
                    rows = [j.result() for j in jobs]
                    failed = [r['part'] for r in rows if r['status'] != 'passed']
                    summaries.append({'target': target, 'status': 'failed' if failed else 'passed', 'seconds': round(sum(r['seconds'] for r in rows), 1), 'failed': failed, 'parts': rows})
        finally:
            static.shutdown()
            static.server_close()
            (args.output / 'summary.json').write_text(json.dumps({'engine': args.engine, 'checks': summaries, 'realModelCalls': 0}, indent=2) + '\n', encoding='utf-8')
    if any(s['status'] != 'passed' for s in summaries) or not summaries:
        raise SystemExit('Browser checks failed: ' + '; '.join(f"{s['target']}: {', '.join(s['failed'])}" for s in summaries if s['failed']))


if __name__ == '__main__':
    main()
