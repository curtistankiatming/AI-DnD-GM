"""Nothing a player did is lost without being asked. Real controls and temporary profiles; no real model calls."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import expect
from browser_begin import (LAPTOP, PHONE, begin, choose, close_sheet, compose, go, idle, model_settings, new_hero, outside, resize,
                           snapshot, start, wishes)


def hero(page, name):
    page.wait_for_function('(name)=>Boolean(state)&&state.player.name===name&&!busy', arg=name)


def save_as(page, slot):
    go(page, 'settings')
    page.locator('#saveSlotInput').fill(slot)
    page.locator('#saveBtn').click()
    expect(page.locator('#toastRegion')).to_contain_text(f'Saved as “{slot}”')
    expect(page.locator('#saveStatus')).to_have_text('Saved')
    idle(page)


def saved(page, slot):
    go(page, 'settings')
    row = page.locator(f'#saveList [data-save-slot="{slot}"]')
    expect(row).to_have_count(1)
    return row


def exercise_safety(page, output, found, offline):
    # The first story, under a name of its own; then a change that only the autosave has.
    start(page, 'Safety Hero A')
    expect(page.locator('#saveStatus')).to_have_text('Autosaved')
    save_as(page, 'ui-safety-a')
    wishes(page, 'Keep the weather calm.')
    expect(page.locator('#saveStatus')).not_to_have_text('Saved')
    # A new story asks what to do with this one. Cancel has the focus, and Escape loses nothing.
    new_hero(page, 'Safety Hero B')
    expect(page.locator('#returnToGameBtn')).to_contain_text('Safety Hero A')
    before = snapshot(page)
    page.locator('#startCampaignBtn').click()
    dialog = page.locator('#sessionDecision')
    expect(dialog).to_contain_text('Safety Hero A')
    expect(dialog.locator('button[value=cancel]')).to_be_focused()
    page.screenshot(path=str(output / 'unsaved-warning.png'))
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    idle(page)
    assert snapshot(page) == before
    expect(page.locator('#setupName')).to_have_value('Safety Hero B')
    begin(page, 'Safety Hero B', 'save')
    # The new hero never saves over the first one by default.
    go(page, 'settings')
    second = page.locator('#saveSlotInput').input_value()
    assert second.lower() != 'ui-safety-a', second
    page.locator('#saveQuickBtn').click()
    expect(page.locator('#saveStatus')).to_have_text('Saved')
    idle(page)
    second = page.evaluate('Game.saves.activeSlot')
    assert second.lower() != 'ui-safety-a', second
    # Writing over it by hand, deleting it: both name whose game it is, and Cancel leaves it be.
    page.locator('#saveSlotInput').fill('ui-safety-a')
    page.locator('#saveBtn').click()
    expect(dialog).to_contain_text('Safety Hero A')
    choose(page, 'cancel')
    saved(page, 'ui-safety-a').get_by_role('button', name='Delete').click()
    expect(dialog).to_contain_text('Safety Hero A')
    expect(dialog.locator('button[value=cancel]')).to_be_focused()
    choose(page, 'cancel')
    # "Keep a copy and go on" did keep what had only been in the autosave.
    saved(page, 'ui-safety-a').get_by_role('button', name='Load').click()
    hero(page, 'Safety Hero A')
    assert page.evaluate('state.chat.instructions') == 'Keep the weather calm.'
    # A message that was typed and not sent counts as something to lose.
    compose(page)
    page.locator('#actionInput').fill('An unsent draft to keep.')
    saved(page, second).get_by_role('button', name='Load').click()
    choose(page, 'cancel')
    assert page.evaluate('state.player.name') == 'Safety Hero A'
    go(page, 'adventure')
    expect(page.locator('#actionInput')).to_have_value('An unsent draft to keep.')
    page.locator('#actionInput').fill('')
    # The title page leads back to the running game, and after a reload offers the last one.
    go(page, 'settings')
    page.locator('#titlePageBtn').click()
    page.locator('#returnToGameBtn').click()
    expect(page.locator('#setupOverlay')).to_be_hidden()
    assert page.evaluate('state.player.name') == 'Safety Hero A'
    page.reload(wait_until='load')
    expect(page.locator('#continueBtn')).to_contain_text('Safety Hero A')
    idle(page)
    page.locator('#continueBtn').click()
    hero(page, 'Safety Hero A')
    saved(page, second).get_by_role('button', name='Delete').click()
    choose(page, 'delete')
    expect(page.locator(f'[data-save-slot="{second}"]')).to_have_count(0)
    # From an empty table the autosave of another hero is not written over in silence either.
    exercise_autosave_question(page)
    if not offline:
        exercise_failed_save(page)
        exercise_wait(page, output)
    resize(page, *PHONE)
    go(page, 'settings')
    assert not outside(page), outside(page)
    page.screenshot(path=str(output / 'safety-mobile.png'), full_page=True)
    resize(page, *LAPTOP)


def exercise_autosave_question(page):
    page.reload(wait_until='load')
    idle(page)
    page.locator('#titleNewBtn').click()
    page.locator('#setupName').fill('Safety Hero C')
    page.locator('#startCampaignBtn').click()
    dialog = page.locator('#sessionDecision')
    expect(dialog).to_be_visible()
    kept = page.evaluate("Game.saves.saves.find(s=>s.slot==='autosave').playerName")
    expect(dialog).to_contain_text(kept)
    expect(dialog.locator('button[value=cancel]')).to_be_focused()
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    assert page.evaluate("state===null&&Game.saves.saves.find(s=>s.slot==='autosave').playerName") == kept
    begin(page, 'Safety Hero C', 'keep')
    # The copy is on the list, under the first hero's name.
    go(page, 'settings')
    page.wait_for_function("(name)=>Game.saves.saves.some(s=>s.slot!=='autosave'&&s.playerName===name)", arg=kept)


def exercise_failed_save(page):
    """The disk refuses: the running game stays open, and says why."""
    before = snapshot(page)
    page.route('**/api/session/save', lambda route: route.fulfill(status=503, content_type='application/json', body='{"error":"Synthetic save failure"}'))
    try:
        new_hero(page, 'Must Not Replace')
        page.locator('#startCampaignBtn').click()
        choose(page, 'save')
        expect(page.locator('#toastRegion')).to_contain_text('Synthetic save failure')
        assert snapshot(page) == before
    finally:
        page.unroute('**/api/session/save')
    page.locator('#returnToGameBtn').click()
    expect(page.locator('#setupOverlay')).to_be_hidden()


def exercise_wait(page, output):
    """While a slow model writes, the player can read on and type, and nothing is sent twice."""
    arrived, release, requests = threading.Event(), threading.Event(), []

    class Model(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def do_POST(self):
            requests.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
            arrived.set()
            if not release.wait(30):
                self.send_error(504)
                return
            reply = {'kind': 'question', 'optionId': '', 'reply': 'Synthetic description after a deliberate wait.'}
            data = json.dumps({'choices': [{'finish_reason': 'stop', 'message': {'content': json.dumps(reply)}}]}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    model = ThreadingHTTPServer(('127.0.0.1', 0), Model)
    threading.Thread(target=model.serve_forever, daemon=True).start()
    try:
        model_settings(page)
        page.locator('#localAIBase').fill(f'http://127.0.0.1:{model.server_port}/v1')
        page.locator('#localAIModel').fill('ui-wait-synthetic')
        page.locator('#localAIEnabled').check()
        page.locator('#aiSettingsSave').click()
        expect(page.locator('#aiSettingsStatus')).to_contain_text('Settings saved')
        close_sheet(page)
        compose(page, 'question')
        # Does not match the words the journal answers by itself.
        page.locator('#actionInput').fill('Describe the surrounding atmosphere.')
        page.locator('#actionSubmitBtn').click()
        assert arrived.wait(10), 'Synthetic model request did not arrive'
        wait = page.locator('#waitNotice')
        expect(wait).to_contain_text('The game master is writing')
        assert page.evaluate('busy')
        for tab in ('journal', 'party', 'prepare', 'adventure'):
            go(page, tab)
        before = snapshot(page)
        page.locator('#actionInput').fill('Draft preserved during the wait.')
        page.keyboard.press('Enter')  # not sent: one at a time
        page.keyboard.press('Control+s')
        page.locator('#storyChoices button.choice:not([disabled])').first.click()
        expect(page.locator('#actionInput')).to_have_value('Draft preserved during the wait.')
        assert snapshot(page) == before
        page.screenshot(path=str(output / 'model-wait.png'))
        release.set()
        expect(wait).to_be_hidden(timeout=10000)
        idle(page)
        expect(page.locator('#storyProse')).to_contain_text('Synthetic description after a deliberate wait.')
        expect(page.locator('#actionInput')).to_have_value('Draft preserved during the wait.')
        assert len(requests) == 1, len(requests)
        page.locator('#actionInput').fill('')
    finally:
        release.set()
        model.shutdown()
        model.server_close()
    # Turning it off is one press, and the page that is open stays.
    go(page, 'settings')
    page.locator('#gmOffBtn').click()
    expect(page.locator('#gmSetupBtn')).to_contain_text('Set up')
    expect(page.locator('#workspace-settings')).to_be_visible()
