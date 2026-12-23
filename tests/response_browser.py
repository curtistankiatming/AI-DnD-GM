"""What a game master may do, through the actual browser controls: a synthetic local model, never real inference.

Asking and saying are read-only. When the model answers in another manner the player is told; when it tries to spend
an action the answer is refused, and the typed words come back.
"""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import expect
from browser_begin import close_sheet, compose, go, idle, model_settings, words


def exercise_response_policy(page, output):
    calls, errors = [], []

    class Model(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def do_POST(self):
            try:
                assert self.path == '/v1/chat/completions'
                body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                assert body['model'] == 'synthetic-browser-only'
                assert body['max_tokens'] == -1
                assert body['temperature'] == 0.1
                request = json.loads(body['messages'][-1]['content'])
                calls.append(request['mode'])
                if request['playerInput'] == 'Check the action boundary.':
                    reply = {'kind': 'action', 'optionId': 'courier:aid', 'reply': ''}
                else:
                    reply = {'kind': 'dialogue' if request['mode'] == 'question' else 'question', 'optionId': '', 'reply': 'Synthetic read-only description.'}
                data = json.dumps({'choices': [{'finish_reason': 'stop', 'message': {'content': json.dumps(reply)}}]}).encode()
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as exc:
                errors.append(repr(exc))
                self.send_error(400)

    model = ThreadingHTTPServer(('127.0.0.1', 0), Model)
    threading.Thread(target=model.serve_forever, daemon=True).start()
    try:
        model_settings(page)
        page.locator('#localAIBase').fill(f'http://127.0.0.1:{model.server_port}/v1')
        page.locator('#localAIModel').fill('synthetic-browser-only')
        page.locator('#localAIEnabled').check()
        page.locator('#localAIUncapped').check()
        with page.expect_response(lambda r: r.url.endswith('/api/ai/settings') and r.request.method == 'POST') as saved:
            page.locator('#aiSettingsSave').click()
        assert saved.value.json()['config']['enabled'] is True
        expect(page.locator('#aiSettingsStatus')).to_contain_text('Settings saved')
        close_sheet(page)
        results = []
        for mode, text, good in (('question', 'Describe this place.', True), ('dialogue', 'I greet the people nearby.', True), ('question', 'Check the action boundary.', False)):
            compose(page, mode)
            page.locator('#actionInput').fill(text)
            told, page_before = page.evaluate('state.lastNarration'), page.locator('#storyProse').inner_text()
            with page.expect_response(lambda r: r.url.endswith('/api/chat')) as event:
                page.locator('#actionSubmitBtn').click()
            response = event.value
            payload, before = response.json(), json.loads(response.request.post_data)['state']
            idle(page)
            for key in ('player', 'party', 'story', 'world', 'combat', 'turnCount'):
                assert before.get(key) == payload['state'].get(key), key
            assert not payload['state']['chat']['pending']
            expect(page.locator('#chatPending')).to_have_count(0)
            if good:
                assert response.status == 200
                assert payload['result']['responseType']['adjusted'] is True
                assert payload['result']['kind'] == mode
                expect(page.locator('#toastRegion')).to_contain_text('Nothing in the game changed')
                expect(page.locator('#storyDid')).to_contain_text(text)
                assert words('Synthetic read-only description.') in words(page.locator('#storyProse').inner_text())
                expect(page.locator('#actionInput')).to_have_value('')
                page.screenshot(path=str(output / f'{mode}-routing.png'))
            else:
                assert response.status == 422
                expect(page.locator('#workspace-adventure, #toastRegion').get_by_text('never do anything by themselves').first).to_be_visible()
                expect(page.locator('#storyProse')).to_have_text(page_before, use_inner_text=True)
                expect(page.locator('#actionInput')).to_have_value(text)
                assert page.evaluate('state.lastNarration') == told
                page.locator('#actionInput').fill('')
            results.append({'mode': mode, 'readOnly': True, 'adjustmentShown': good, 'actionRejected': not good})
        assert len(calls) == 3 and not errors, (calls, errors)
        (output / 'response-routing.json').write_text(json.dumps({'checks': results, 'mockModelCalls': len(calls), 'realModelCalls': 0}, indent=2), encoding='utf-8')
    finally:
        model.shutdown()
        model.server_close()
    # The rest of the journey is played without a model.
    go(page, 'settings')
    page.locator('#gmOffBtn').click()
    expect(page.locator('#gmSetupBtn')).to_contain_text('Set up')
