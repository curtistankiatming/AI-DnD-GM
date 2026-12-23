"""The frame around the game: five tabs, keyboard, sheets, reading settings, and every page at every size.

No model inference. Looking around never changes the game, and nothing a player typed is lost on the way.
"""
import re
from playwright.sync_api import expect
from browser_begin import (LAPTOP, PHONE, SMALL, SCREENS, close_sheet, code_words, compose, go, go_to, idle, in_view, open_fixture,
                           outside, outside_everywhere, parts, resize, settle, small_targets, snapshot, start, still, tale, wishes)

# Where a page can be too wide or a row too long: a journey played for two books, a full market, a level-40 fight.
SWEEP = ['market', 'played', 'late-fight']


def exercise_workspace(page, output, found, offline):
    start(page, 'Workspace Hero')
    exercise_tabs(page)
    exercise_composer(page)
    exercise_wishes(page)
    exercise_tip(page, found)
    exercise_sheets(page, found, offline)
    exercise_question(page, output, found)
    exercise_reading(page, output, found)
    exercise_sweep(page, output, found, offline)


def sweep(page, offline):
    """The single file from a web server is, byte for byte, the one opened from disk: there a short sweep is enough."""
    return SWEEP[:1] if offline and page.url.startswith('http') else SWEEP


# ---------------------------------------------------------------- tabs, the message box, the wishes
def exercise_tabs(page):
    expect(page.locator('#nav-adventure')).to_have_attribute('aria-selected', 'true')
    expect(page.locator('#workspaceNav [role=tab]')).to_have_count(5)
    before = snapshot(page)
    for tab in SCREENS:
        go(page, tab)
        expect(page.locator('#workspaceNav [aria-selected=true]')).to_have_count(1)
        expect(page.locator('#screens > .screen:visible')).to_have_count(1)
        twice = page.evaluate('(()=>{const all=[...document.querySelectorAll("[id]")].map(n=>n.id);return all.filter((id,i)=>all.indexOf(id)!==i)})()')
        assert not twice, (tab, twice)
    # All five by keyboard: arrows go round, Home and End jump, and the focus stays on the tabs.
    go(page, 'adventure')
    page.locator('#nav-adventure').focus()
    for tab in SCREENS[1:] + SCREENS[:1]:
        page.keyboard.press('ArrowRight')
        expect(page.locator('#nav-' + tab)).to_be_focused()
        expect(page.locator('#nav-' + tab)).to_have_attribute('aria-selected', 'true')
        expect(page.locator('#workspace-' + tab)).to_be_visible()
    page.keyboard.press('ArrowLeft')
    expect(page.locator('#nav-settings')).to_be_focused()
    page.keyboard.press('Home')
    expect(page.locator('#nav-adventure')).to_be_focused()
    page.keyboard.press('End')
    expect(page.locator('#nav-settings')).to_be_focused()
    expect(page.locator('#workspace-adventure')).to_be_hidden()
    assert snapshot(page) == before, 'looking around changes nothing'


def exercise_composer(page):
    """One message box with three modes. What is typed in it survives a walk through the other pages."""
    before = snapshot(page)
    compose(page)
    expect(page.locator('#actionForm')).to_have_count(1)
    expect(page.locator('#messageModes [role=radio]')).to_have_count(3)
    page.locator('#actionInput').fill('My next unsent action.')
    for tab in ('party', 'journal', 'prepare', 'adventure'):
        go(page, tab)
    expect(page.locator('#actionInput')).to_have_value('My next unsent action.')
    page.locator('#mode-action').focus()
    page.keyboard.press('ArrowRight')
    expect(page.locator('#mode-dialogue')).to_have_attribute('aria-checked', 'true')
    expect(page.locator('#mode-dialogue')).to_be_focused()
    page.keyboard.press('End')
    expect(page.locator('#mode-question')).to_have_attribute('aria-checked', 'true')
    expect(page.locator('#messageModes [aria-checked=true]')).to_have_count(1)
    assert snapshot(page) == before
    # The notice board's "adventure of your own" goes through this.
    assert page.evaluate("typeof window.BriarwatchChat.adventure==='function'")


def exercise_wishes(page):
    """The standing wishes are kept only when they are saved, and leave the message box alone."""
    before = snapshot(page)
    go(page, 'settings')
    expect(page.locator('#wishesSave')).to_be_disabled()
    page.locator('#campaignInstructions').fill('This draft must not be saved.')
    go(page, 'party')
    go(page, 'settings')
    expect(page.locator('#campaignInstructions')).to_have_value('')
    assert snapshot(page) == before
    wishes(page, 'Keep the tone hopeful and decisions mine.')
    assert page.evaluate('state.chat.instructions') == 'Keep the tone hopeful and decisions mine.'
    go(page, 'adventure')
    expect(page.locator('#actionInput')).to_have_value('My next unsent action.')
    expect(page.locator('#mode-question')).to_have_attribute('aria-checked', 'true')
    page.locator('#actionInput').fill('')


def exercise_tip(page, found):
    """What the ring beside a choice means is said once, and can be asked for again."""
    go(page, 'adventure')
    tip = page.locator('#howToPlay')
    expect(tip).to_be_visible()
    tip.get_by_role('button').click()
    expect(tip).to_have_count(0)
    go(page, 'settings')
    page.locator('#howItWorksBtn').click()
    page.locator('#howItWorks .link').click()
    close_sheet(page)
    expect(page.locator('#howItWorksBtn')).to_be_focused()
    go(page, 'adventure')
    found.check(tip.count() and tip.is_visible(), 'the first tip does not come back after "Show the first tip on the story page again"')


# ---------------------------------------------------------------- a question before the dice
def exercise_question(page, output, found):
    """An idea is shown before anything happens. The question comes into view, and so do its answers where the screen is
    tall enough: when a listed answer was pressed, and when words were typed and the message box is still open."""
    start(page, 'Question Hero')
    tale(page, 'Go to the east gate')
    road, pending = page.locator('#roadScenario'), page.locator('#chatPending')
    expect(road).to_be_visible()
    expect(page.locator('#choicePanel')).to_have_count(0)
    facts = 'JSON.stringify([state.player,state.party,state.story,state.world,state.chat.road])'
    for typed in (False, True):
        for size in (LAPTOP, PHONE, (320, 740), SMALL, (760, 520)):
            resize(page, *size)
            go(page, 'adventure')
            assert not outside(page), (size, outside(page))
            before = page.evaluate(facts)
            if typed:
                compose(page)
                page.locator('#actionInput').fill('I offer to repair the merchant’s wagon instead of paying full price.')
                page.locator('#actionSubmitBtn').click()
            else:
                road.get_by_role('button', name='Repair the wagon').first.click()
            idle(page)
            still(page)
            expect(pending).to_contain_text('Nothing has been rolled or spent yet.')
            assert not outside(page), (size, outside(page))
            where = f'a question at {size[0]}x{size[1]}{", with the message box open" if typed else ""}'
            if size[1] > 700:
                found.check(not in_view(page, '#chatPending h3', False), f'{where}: ' + in_view(page, '#chatPending h3', False))
            if size[1] > 800:
                found.check(not in_view(page, '#chatPending .is-lit'), f'{where}, its answer: ' + in_view(page, '#chatPending .is-lit'))
            page.screenshot(path=str(output / f'question-{"typed-" if typed else ""}{size[0]}x{size[1]}.png'))
            pending.get_by_role('button', name='No, something else', exact=True).click()
            idle(page)
            expect(pending).to_have_count(0)
            assert page.evaluate(facts) == before, 'a question that is answered with no changes nothing'
    resize(page, *LAPTOP)


# ---------------------------------------------------------------- reading
def exercise_reading(page, output, found):
    """Three text sizes and day or night, by keyboard too. Both are kept after a reload."""
    go(page, 'settings')
    size = "parseFloat(getComputedStyle(document.querySelector('#workspace-settings p')).fontSize)"
    sizes = []
    for value in ('normal', 'large', 'larger'):
        page.locator(f'input[name=readingSize][value={value}]').check()
        expect(page.locator('html')).to_have_attribute('data-reading', value)
        settle(page)
        sizes.append(page.evaluate(size))
    assert sizes[0] < sizes[1] < sizes[2], sizes
    # Brightness of the page, and how far its words stand out from it (WCAG asks for 4.5).
    look = """()=>{const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),lum=v=>{c.clearRect(0,0,1,1);c.fillStyle=v;c.fillRect(0,0,1,1);const [r,g,b]=[...c.getImageData(0,0,1,1).data].slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
      const page=lum(getComputedStyle(document.body).backgroundColor),text=lum(getComputedStyle(document.querySelector('.screen:not([hidden]) p')).color);return [page,(Math.max(page,text)+.05)/(Math.min(page,text)+.05)]}"""

    def colours():
        page.wait_for_timeout(900)  # the page turns from day to night in 0.7 seconds
        return page.evaluate(look)

    for value, scheme in (('day', 'dark'), ('night', 'light'), ('auto', 'dark'), ('auto', 'light')):
        page.emulate_media(color_scheme=scheme)
        page.locator(f'input[name=pageColour][value={value}]').check()
        dark = value == 'night' or (value == 'auto' and scheme == 'dark')
        expect(page.locator('html')).to_have_attribute('data-page', 'night' if dark else 'day')
        light, contrast = colours()
        assert (light < 0.1) if dark else (light > 0.6), (value, scheme, light)
        found.check(contrast >= 4.5, f'{value} page on a {scheme} device: text has a contrast of {contrast:.1f}')
    page.locator('input[name=pageColour][value=auto]').focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('ArrowRight')
    expect(page.locator('html')).to_have_attribute('data-page', 'night')
    page.screenshot(path=str(output / 'night-largest.png'))
    page.reload(wait_until='load')
    expect(page.locator('html')).to_have_attribute('data-page', 'night')
    expect(page.locator('html')).to_have_attribute('data-reading', 'larger')
    idle(page)
    page.locator('#continueBtn').click()
    page.wait_for_function('()=>Boolean(state)&&!busy')
    go(page, 'settings')
    expect(page.locator('input[name=readingSize][value=larger]')).to_be_checked()
    page.locator('input[name=readingSize][value=normal]').check()
    page.locator('input[name=pageColour][value=auto]').check()


# ---------------------------------------------------------------- sheets
def check_sheet(page, opener, sheet, found):
    """Opens over the page, takes the focus and keeps it, and Escape leads back to what was pressed."""
    before = snapshot(page)
    opener.click()
    dialog = page.locator(sheet)
    expect(dialog).to_be_visible()
    inside = f"document.querySelector('{sheet}').contains(document.activeElement)"
    assert page.evaluate(inside), f'{sheet} does not take the focus'
    for key in ['Tab'] * 14 + ['Shift+Tab'] * 3:
        page.keyboard.press(key)
        # Between the last control and the first a browser may stand on the page itself for one press.
        assert page.evaluate(f"{inside}||document.activeElement===document.body"), f'{sheet} lets the focus out: ' + page.evaluate('document.activeElement.outerHTML.slice(0,120)')
    found.check(not outside(page), f'{sheet}: {outside(page)}')
    page.evaluate(f"document.querySelector('{sheet} h2').focus()")  # wherever the tabs led: Escape is pressed in the sheet
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(opener).to_be_focused()
    assert snapshot(page) == before, f'opening and closing {sheet} changes nothing'


def exercise_sheets(page, found, offline):
    for size in (LAPTOP, SMALL):
        resize(page, *size)
        go(page, 'party', 'player')
        check_sheet(page, page.locator('#equipmentSlots [data-slot=mainHand]'), '#gearSheet', found)
        go(page, 'party', 'pack')
        # A potion is for one of several people: closing its sheet spends nothing.
        check_sheet(page, page.locator('[data-use-item=healing-potion]'), '#itemSheet', found)
        go(page, 'prepare', 'outfitter')
        check_sheet(page, page.locator('[data-shop-item=healing-potion] .thing-open'), '#goodSheet', found)
        go(page, 'settings')
        check_sheet(page, page.locator('#howItWorksBtn'), '#howItWorks', found)
        if not offline:
            check_sheet(page, page.locator('#gmSetupBtn'), '#gmSetup', found)
        go(page, 'journal', 'notes')
    page.locator('#journalNoteInput').fill('Ask Orin about the bell.')
    page.locator('#journalNoteSave').click()
    idle(page)
    check_sheet(page, page.locator('.note').get_by_role('button', name='Cross out'), '#sessionDecision', found)
    resize(page, *LAPTOP)


# ---------------------------------------------------------------- every page, every size
def unfold(page, tab):
    """Open whatever is folded on this page, a few at a time."""
    for _ in range(40):
        folded = page.locator(f'#workspace-{tab} button[aria-expanded=false]:visible')
        if not folded.count():
            return
        folded.first.click()


def exercise_sweep(page, output, found, offline):
    """Nothing past the right edge on any page: at 320 pixels, there with the wider letters of another browser too, at
    200% zoom of a laptop, and with the largest text. And no page of a long game shows a word of the program."""
    for name in sweep(page, offline):
        resize(page, *LAPTOP)
        open_fixture(page, name, offline)
        pages = parts(page)
        assert len(pages) >= 14 and {t for t, _ in pages} == set(SCREENS), pages  # a fight closes most of the town
        before = snapshot(page)
        for width, height, spacing, reading in ((320, 640, '', 'normal'), (320, 740, '1.2px', 'normal'), (720, 450, '', 'normal'), (390, 844, '', 'larger'), (320, 740, '', 'larger'), (1440, 900, '', 'larger')):
            page.evaluate("([spacing,reading])=>{document.body.style.letterSpacing=spacing;Game.settings.setReading(reading)}", [spacing, reading])
            resize(page, width, height)
            for tab, part, over in outside_everywhere(page, pages):
                found.check(False, f'{name}, {tab} {part} at {width}x{height}{" with wide letters" if spacing else ""}{" largest text" if reading == "larger" else ""}: {over}')
        page.evaluate("()=>{document.body.style.letterSpacing='';Game.settings.setReading('normal')}")
        resize(page, *LAPTOP)
        for tab, part in pages:
            go_to(page, tab, part)
            unfold(page, tab)
            text = page.locator('#workspace-' + tab).inner_text() + '\n' + page.locator('#poster').inner_text()
            code = code_words(page, text)
            found.check(not code, f'{name}, {tab} {part} shows program words: {code}')
            if name == 'played' and tab == 'journal':
                page.screenshot(path=str(output / f'journal-{part}.png'))
        if name == 'played':
            assert {'story', 'choices', 'known', 'people', 'quests', 'notes'} == {p for t, p in pages if t == 'journal'}, pages
            exercise_journal(page)
        assert snapshot(page) == before, 'looking at every page changes nothing'


def exercise_journal(page):
    """What was done is written down: every finished chapter, every decision, and everyone who walks along."""
    records = page.locator('#journalRecords')
    go_to(page, 'journal', 'choices')
    unfold(page, 'journal')
    decisions = page.evaluate("view.journal.facts.filter(f=>f.id.startsWith('decision:')).length")
    assert decisions > 10 and records.locator('[data-journal-id^="decision:"]').count() == decisions, decisions
    go_to(page, 'journal', 'people')
    for name in page.evaluate('view.party.map(a=>a.name)'):
        expect(records).to_contain_text(name.split(' ')[0] if not re.match('Sister', name) else name)


def exercise_phone(page, output, found, offline):
    """With a finger on a phone: every control is at least 44 pixels high, a link in a line of text at least 40."""
    resize(page, *PHONE)
    seen = {}

    def measure(where):
        for text in small_targets(page):
            what = re.sub(r': ".*', '', text)
            seen.setdefault(what, f'{where}: {text}')

    measure('title page')
    page.locator('#titleNewBtn').click()
    page.locator('#detailsBtn').click()
    measure('hero page')
    if offline:
        page.locator('#setupOfflineTools > .link').click()
        measure('hero page, other ways to start')
    start(page, 'Phone Hero')
    compose(page)
    measure('story, message box')
    for name in sweep(page, offline) + ['branch']:
        open_fixture(page, name, offline)
        pages = parts(page)
        for tab, part in pages:
            go_to(page, tab, part)
            measure(f'{name}, {tab} {part}')
            if name == 'market':
                page.screenshot(path=str(output / f'phone-{tab}-{part or "page"}.png'), full_page=True)
        if name == 'late-fight':
            go(page, 'adventure')
            # A move for a friend and an order against an enemy: both have a condition now, which can be pressed.
            for drawer, move in (('guard', '.move-do:not([aria-disabled=true])'), ('orders', '[data-action-id="order:focus"]')):
                page.locator(f'#drawer-{drawer}').click()
                page.locator('#fightMoves').locator(move).first.click()
                idle(page)
            for line in ('#combatParty', '#combatEnemies'):
                expect(page.locator(f'{line} .fighter-notes').first).to_be_visible()
            for i in range(page.locator('#combatActions .drawer').count()):
                page.locator('#combatActions .drawer').nth(i).click()
                measure('fight, after a move')
    for text in seen.values():
        found.check(False, 'too small for a finger: ' + text)
