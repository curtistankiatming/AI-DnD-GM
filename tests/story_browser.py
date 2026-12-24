"""The story page and the fight, as they are played: on a laptop, on a phone and on a small phone.

Real browser interaction on fresh campaigns with real dice; no model is called. What a player relies on:
two presses to the first page, an answer that is in view, every page still readable, a fight that fits the screen.
"""
import re
from playwright.sync_api import expect
from browser_begin import (LAPTOP, PHONE, SIDEWAYS, SMALL, SCREENS, centre, choose, close_sheet, fighting, go, idle, in_view,
                           open_fixture, outside, resize, settle, snapshot, start, still, words)

OPEN_CHOICE = '#storyChoices button.choice:not([disabled])'


def exercise_story(page, output, found, offline):
    exercise_opening(page, output, found)
    for size in (LAPTOP, PHONE, SMALL):
        exercise_page(page, output, found, size)
    exercise_reload(page, found)
    exercise_dice(page, found)
    exercise_bars(page, found)
    exercise_first_fight(page, output, found)
    exercise_late_fight(page, output, found, offline)


# ---------------------------------------------------------------- the first page
def exercise_opening(page, output, found):
    """From an empty browser to the first page in two presses, with nothing to fill in and nothing to look for."""
    for size in (SMALL, PHONE, LAPTOP):
        resize(page, *size)
        found.check(not in_view(page, '#titleNewBtn'), 'title page: ' + in_view(page, '#titleNewBtn'))
    expect(page.locator('#continueBtn')).to_have_count(0)
    page.locator('#titleNewBtn').click()
    for size in (SMALL, PHONE, LAPTOP):
        resize(page, *size)
        found.check(not in_view(page, '#startCampaignBtn'), 'hero page: ' + in_view(page, '#startCampaignBtn'))
    page.locator('#startCampaignBtn').click()
    page.wait_for_function('()=>Boolean(state)&&!busy')
    expect(page.locator('#sessionDecision')).to_have_count(0)
    assert page.evaluate('state.player.name'), 'a hero who was never named still has a name'
    expect(page.locator('#workspace-adventure')).to_be_visible()
    expect(page.locator('#nav-adventure')).to_have_attribute('aria-selected', 'true')
    found.check(not in_view(page, '#storyProse .story-line', False), 'first page: ' + in_view(page, '#storyProse .story-line', False))
    # The page shows what the game saved, and nothing it did not: a speaker stands apart, but every word is there.
    expect(page.locator('#storyChips')).to_have_count(0)
    expect(page.locator('#storyProse .story-speaker').first).to_be_visible()
    told, shown = words(page.evaluate('state.lastNarration')), words(' '.join(page.locator('#narrationCard p').all_text_contents()))
    assert told == shown, (told, shown)
    page.screenshot(path=str(output / 'first-page.png'))


def answer_in_view(page, found, where):
    """After a press: the words of the answer are on the screen, and so is the roll that decided it."""
    still(page)
    if page.locator('#storyChips').count():
        found.check(not in_view(page, '#storyChips .roll-chip'), f'{where}, the roll: ' + in_view(page, '#storyChips .roll-chip'))
    found.check(not in_view(page, '#storyProse .story-line', False), f'{where}, the first words: ' + in_view(page, '#storyProse .story-line', False))


def exercise_page(page, output, found, size):
    width = size[0]
    resize(page, *LAPTOP)
    start(page, f'Story Hero {width}')
    resize(page, *size)
    opening = page.locator('#storyProse').text_content()
    choice = page.locator(OPEN_CHOICE).filter(has=page.locator('.odds-badge')).first
    label = choice.locator('strong').inner_text()
    expect(choice.locator('.odds-badge')).to_have_text(re.compile(r'^\d{1,3}\s*%'))
    choice.click()
    idle(page)
    answer_in_view(page, found, f'a choice at {width}')
    expect(page.locator('#narrationCard')).to_be_focused()
    expect(page.locator('#storyDid')).to_contain_text(label)
    # The roll is a chip of its own and leaves the prose. What is saved is still the whole text.
    expect(page.locator('#storyChips .roll-chip')).to_have_count(1)
    natural = str(page.evaluate('Game.page.rolls[0].natural'))
    expect(page.locator('#storyChips .die:not(.is-spare) .die-number')).to_have_text(natural)
    expect(page.locator('#storyChips .roll-sum')).to_contain_text(natural)
    expect(page.locator('#storyChips .roll-outcome')).to_have_text(re.compile('^(Success|Failure)$'))
    full, shown = page.evaluate('state.lastNarration'), ' '.join(page.locator('#storyProse p').all_text_contents())
    assert ' rolled ' in full and ' rolled ' not in shown, (full, shown)
    assert shown and words(shown) in words(full), (full, shown)
    page.screenshot(path=str(output / f'answer-{width}.png'))
    # The page before is still there to read, and opening it does not move the line being read.
    place = "document.querySelector('#storyProse').getBoundingClientRect().top"
    centre(page, page.locator('#earlierBtn'))
    before = page.evaluate(place)
    page.locator('#earlierBtn').click()
    settle(page)
    found.check(abs(page.evaluate(place) - before) <= 2, f'"Read back" at {width} moves the page by {page.evaluate(place) - before:.0f} pixels')
    expect(page.locator('#chatTranscript .page-old')).to_have_count(1)
    assert words(opening) in words(page.locator('#chatTranscript').text_content())
    assert not outside(page), (width, outside(page))
    # With the earlier pages open, the next answer comes into view all the same, also when it is in another place.
    scene = page.evaluate('view.scene.id')
    for _ in range(4):
        page.locator(OPEN_CHOICE).last.click()
        idle(page)
        if fighting(page):
            break
        moved = page.evaluate('view.scene.id') != scene
        answer_in_view(page, found, f'{"a new place" if moved else "a choice"} with the earlier pages open at {width}')
        expect(page.locator('#storyDid')).to_be_visible()
        if moved:
            break
    resize(page, *LAPTOP)


def exercise_reload(page, found):
    """Closing the page loses nothing: Continue brings back the same page, its roll and the pages before it."""
    start(page, 'Reload Hero')
    page.locator(OPEN_CHOICE).filter(has=page.locator('.odds-badge')).first.click()
    idle(page)
    look = "({prose:document.querySelector('#narrationCard').innerText,turn:state.turnCount,pages:Game.pages.length,rolls:Game.page.rolls.length,state:JSON.stringify([state.player,state.party,state.story,state.world])})"
    landed = "()=>!document.querySelector('#narrationCard').classList.contains('is-rolling')"
    page.wait_for_function(landed)
    before = page.evaluate(look)
    continue_story(page, 'Reload Hero')
    page.wait_for_function(landed)
    after = page.evaluate(look)
    assert before == after, (before, after)
    expect(page.locator('#earlierBtn')).to_be_visible()


def continue_story(page, name):
    page.reload(wait_until='load')
    expect(page.locator('#continueBtn')).to_contain_text(name)
    idle(page)
    page.locator('#continueBtn').click()
    page.wait_for_function('(name)=>Boolean(state)&&state.player.name===name&&!busy', arg=name)
    expect(page.locator('#sessionDecision')).to_have_count(0)


def exercise_dice(page, found):
    """The die tumbles for a moment. A device that asks for less motion gets the answer at once."""
    for motion in ('reduce', 'no-preference'):
        page.emulate_media(reduced_motion=motion)
        start(page, 'Dice Hero')
        # Watch the page itself: a look from outside could come after a short animation.
        page.evaluate("""()=>{window.tumbled=false;const look=()=>{if(document.querySelector('#narrationCard.is-rolling'))tumbled=true};
          new MutationObserver(look).observe(document.getElementById('workspace-adventure'),{subtree:true,childList:true,attributes:true,attributeFilter:['class']})}""")
        page.locator(OPEN_CHOICE).filter(has=page.locator('.odds-badge')).first.click()
        idle(page)
        landed = """()=>{const die=document.querySelector('#storyChips .die-number');return die.textContent===String(Game.page.rolls[0].natural)&&getComputedStyle(document.querySelector('#storyProse')).opacity==='1'&&!document.querySelector('.is-rolling')}"""
        if motion == 'reduce':
            found.check(page.evaluate(landed), 'reduced motion: the roll and its words are not shown at once')
            found.check(not page.evaluate('tumbled'), 'reduced motion: the die tumbles all the same')
        else:
            page.wait_for_function(landed, timeout=3000)
            assert page.evaluate('tumbled'), 'the die rolls when motion is welcome'


def exercise_bars(page, found):
    """On a phone the tabs stand at the bottom edge and never cover the last thing on a page."""
    for size in (PHONE, SMALL):
        resize(page, *size)
        for tab in SCREENS:
            go(page, tab)
            nav = page.locator('#workspaceNav').bounding_box()
            assert abs(nav['y'] + nav['height'] - size[1]) <= 1, (size, nav)
            page.evaluate('scrollTo(0,document.documentElement.scrollHeight)')
            still(page)
            last = page.evaluate("""(id)=>{const all=[...document.querySelectorAll('#workspace-'+id+' :is(button,a,input,select,textarea,p)')].filter(n=>n.getClientRects().length),nav=document.getElementById('workspaceNav').getBoundingClientRect().top;
              const low=all.map(n=>[n.getBoundingClientRect().bottom,n]).sort((a,b)=>b[0]-a[0])[0];return low[0]<=nav+1?'':`${(low[1].innerText||low[1].id).slice(0,40)} ends at ${Math.round(low[0])}, tabs from ${Math.round(nav)}`}""", tab)
            found.check(not last, f'{tab} at {size[0]}, scrolled to the end: {last}')
    go(page, 'adventure')
    resize(page, *LAPTOP)


# ---------------------------------------------------------------- the fight
def reach_fight(page):
    """Through the story, by its own choices, to the first fight."""
    for _ in range(6):
        if fighting(page):
            break
        page.locator(OPEN_CHOICE).last.click()
        idle(page)
    assert fighting(page), 'story choices reach the first fight'
    expect(page.locator('#combatPanel')).to_be_visible()


def fresh_fight(page, name):
    """A first fight on the hero's own turn. About 1 in 100 opens with the hero already down: that state has a check of its own."""
    for attempt in range(4):
        start(page, f'{name} {attempt + 1}')
        reach_fight(page)
        if page.evaluate("view.combat.actions.some(a=>a.id==='retreat')"):
            return
        assert page.evaluate('view.player.hp') <= 0, 'only a downed hero is without Retreat'
    raise AssertionError('four campaigns in a row opened the first fight with the hero down')


def record_moves(page):
    """Note every move the screens send, on every target alike. The moves still go to the rules."""
    page.evaluate("()=>{if(window.sentMoves){sentMoves.length=0;return}window.sentMoves=[];const send=Game.send;Game.send=(action,options)=>{sentMoves.push(action);return send(action,options)}}")


def offered(page):
    """The ids of every move on the screen, drawer by drawer."""
    out = []
    drawers = page.locator('#combatActions .drawer')
    for i in range(drawers.count()):
        drawers.nth(i).click()
        out += page.evaluate("[...document.querySelectorAll('#fightMoves [data-action-id]')].map(n=>n.dataset.actionId)")
    drawers.first.click()
    return out


def check_board(page, found, where):
    """An enemy, the attack and End turn stand on the screen together, without scrolling."""
    settle(page)
    assert page.evaluate('scrollY') == 0
    for selector in ('#combatEnemies .is-target .fighter-pick', '#quickAttack', '#fightEndTurn'):
        found.check(not in_view(page, selector), f'{where}: ' + in_view(page, selector))
    assert not outside(page), (where, outside(page))
    # Two of a kind have different names, on the board and on the attack button.
    names = page.locator('#combatEnemies .fighter-name').all_inner_texts()
    real = page.evaluate("view.combat.actors.filter(a=>a.team==='enemy').map(a=>a.name)")
    assert len(names) == len(real) and len(set(names)) == len(names) and len(set(real)) < len(real), (names, real)
    assert all(any(name.startswith(r) for r in real) for name in names), (names, real)


def check_sideways(page, output, found, where):
    """A phone held sideways: every fighter stays whole on the screen beside the turn's buttons, however far the moves are read."""
    turn = ['#deathSave'] if page.locator('#deathSave').count() else ['#quickAttack', '#fightEndTurn']
    for size in SIDEWAYS:
        resize(page, *size)
        ids = page.evaluate("[...document.querySelectorAll('#combatPanel .fighter')].map(n=>n.dataset.fighterId)")
        assert len(ids) == page.evaluate('view.combat.actors.length'), ids
        for far in (0, 10000):
            page.evaluate('y=>scrollTo(0,y)', far)
            settle(page)
            at = f'{where}, sideways at {size[0]}x{size[1]}, scrolled to {page.evaluate("Math.round(scrollY)")}'
            for selector in [f'[data-fighter-id="{one}"]' for one in ids] + turn:
                found.check(not in_view(page, '#combatPanel ' + selector), f'{at}: ' + in_view(page, '#combatPanel ' + selector))
            assert not outside(page), (at, outside(page))
            if not far:
                found.check(not in_view(page, '#combatTitle'), f'{at}: ' + in_view(page, '#combatTitle'))
                page.screenshot(path=str(output / f'{where.replace(" ", "-")}-sideways-{size[0]}.png'))
        # The bars take no more than a sixth of the height: this is what the layout is for.
        bars = page.evaluate("(()=>{const nav=document.getElementById('workspaceNav').getBoundingClientRect();return nav.width>innerWidth/2?nav.height/innerHeight:0})()")
        assert bars < 1 / 6, (at, bars)


def exercise_first_fight(page, output, found):
    resize(page, *PHONE)
    fresh_fight(page, 'Fight Hero')
    record_moves(page)
    for size in (LAPTOP, PHONE, SMALL):
        resize(page, *size)
        page.evaluate('scrollTo(0,0)')
        check_board(page, found, f'first fight at {size[0]}')
        page.screenshot(path=str(output / f'fight-{size[0]}.png'))
    check_sideways(page, output, found, 'first fight')
    resize(page, *LAPTOP)
    actors = page.evaluate('view.combat.actors.length')
    foes = page.evaluate("view.combat.actors.filter(a=>a.team==='enemy').length")
    expect(page.locator('#combatEnemies .fighter-pick')).to_have_count(foes)
    expect(page.locator('#combatParty .fighter-pick')).to_have_count(actors - foes)
    expect(page.locator('#combatRound')).to_contain_text('Round 1')
    # Every move the rules offer is on the board, once in its drawers, and nothing the rules do not offer. Retreat comes last.
    actions = page.evaluate('view.combat.actions.map(a=>a.id)')
    in_drawers = offered(page)
    assert len(set(in_drawers)) == len(in_drawers), in_drawers
    everything = page.evaluate("[...document.querySelectorAll('#combatPanel [data-action-id]')].map(n=>n.dataset.actionId)")
    assert set(in_drawers) | set(everything) == set(actions), (sorted(set(in_drawers) | set(everything)), sorted(actions))
    assert everything[-1] == 'retreat', everything
    # Every living enemy shows the engine's own chance to hit it, and pointing at one sends nothing.
    before = snapshot(page)
    targets = page.evaluate("view.combat.actions.find(a=>a.id==='weapon-attack').targets.map(t=>[t.id,t.probability])")
    assert len(targets) > 1, targets
    for target, chance in targets:
        expect(page.locator(f'#combatEnemies [data-fighter-id="{target}"] .fighter-odds')).to_have_text(f'{chance}%')
        page.locator(f'#combatEnemies [data-fighter-id="{target}"] .fighter-pick').click()
        expect(page.locator(f'#combatEnemies [data-fighter-id="{target}"] .fighter-pick')).to_have_attribute('aria-checked', 'true')
        expect(page.locator('#quickAttack')).to_have_attribute('data-target-id', target)
        expect(page.locator('#quickAttack .quick-odds')).to_contain_text(f'{chance}%')
    # So does pointing at a friend, who is then the one a helping move is for.
    page.locator('#combatParty .fighter-pick').last.click()
    helped = page.locator('#combatParty .is-target').get_attribute('data-fighter-id')
    expect(page.locator('#fightMoves [data-action-id=brace]')).to_have_attribute('data-target-id', helped)
    expect(page.locator('dialog[open]')).to_have_count(0)
    assert snapshot(page) == before and page.evaluate('sentMoves.length') == 0, 'pointing at someone sends nothing'
    # On a phone, scrolled a little: a move leaves the page and the focus where they are, and sends exactly what the button says.
    resize(page, *PHONE)
    page.evaluate('scrollTo(0,60)')
    place = still(page)
    target = page.locator('#quickAttack').get_attribute('data-target-id')
    page.locator('#quickAttack').click()
    idle(page)
    assert page.evaluate('sentMoves') == [{'type': 'combat', 'actionId': 'weapon-attack', 'targetId': target}], page.evaluate('sentMoves')
    assert snapshot(page) != before, 'the attack reached the engine'
    if fighting(page):
        found.check(still(page) == place, f'an attack scrolls the fight from {place} to {page.evaluate("scrollY")}')
        expect(page.locator('#quickAttack')).to_be_focused()
        # The action is spent: no second attack is offered. A hero who was hurt first is reminded of the bonus action instead.
        expect(page.locator('#quickAttack:not([aria-disabled=true])[data-action-id]')).to_have_count(0)
        expect(page.locator('dialog[open]')).to_have_count(0)
        expect(page.locator('#combatLog')).to_contain_text(re.compile('hit|miss|damage', re.I))
    page.screenshot(path=str(output / 'fight-after-attack.png'))
    exercise_retreat(page, found)


def exercise_retreat(page, found):
    """Leaving a fight asks first. Escape is the safe answer; and a fight survives closing the page."""
    if not fighting(page):
        return
    name, before = page.evaluate('state.player.name'), snapshot(page)
    leave = page.locator('.fight-end [data-action-id=retreat]')
    leave.click()
    expect(page.locator('#sessionDecisionTitle')).to_have_text('Retreat from this fight?')
    expect(page.locator('#sessionDecision button[value=cancel]')).to_be_focused()
    page.keyboard.press('Escape')
    expect(page.locator('#sessionDecision')).to_have_count(0)
    expect(leave).to_be_focused()
    assert snapshot(page) == before and fighting(page)
    foes = page.locator('#combatEnemies .fighter-hp').all_inner_texts()
    continue_story(page, name)
    assert fighting(page) and page.locator('#combatEnemies .fighter-hp').all_inner_texts() == foes, 'the same fight after a reload'
    page.locator('.fight-end [data-action-id=retreat]').click()
    choose(page, 'confirm')
    expect(page.locator('#combatPanel')).to_have_count(0)
    expect(page.locator('#storyProse')).to_be_visible()
    assert not fighting(page)
    answer_in_view(page, found, 'after a retreat')
    resize(page, *LAPTOP)


def exercise_late_fight(page, output, found, offline):
    """The hardest board to fit: level 40, some twenty moves, two enemies of the same name, a pack full of things."""
    open_fixture(page, 'late-fight', offline)
    for size in (LAPTOP, PHONE, SMALL):
        resize(page, *size)
        page.evaluate('scrollTo(0,0)')
        check_board(page, found, f'level-40 fight at {size[0]}')
        page.screenshot(path=str(output / f'late-fight-{size[0]}.png'))
    check_sideways(page, output, found, 'level-40 fight')
    in_drawers = offered(page)
    everything = page.evaluate("[...document.querySelectorAll('#combatPanel [data-action-id]')].map(n=>n.dataset.actionId)")
    actions = page.evaluate('view.combat.actions.map(a=>a.id)')
    assert set(in_drawers) | set(everything) == set(actions) and len(in_drawers) > 12, (sorted(in_drawers), sorted(actions))
    # End turn on a phone, scrolled a little: the round is played and the page stays.
    resize(page, *PHONE)
    page.evaluate('scrollTo(0,60)')
    place = still(page)
    before = snapshot(page)
    page.locator('#fightEndTurn').click()
    idle(page)
    assert snapshot(page) != before
    if fighting(page) and page.evaluate('view.player.hp') > 0:
        found.check(still(page) == place, f'End turn scrolls the fight from {place} to {page.evaluate("scrollY")}')
    # Held sideways and scrolled to the last move, End turn brings what happened back into view.
    if fighting(page) and page.evaluate('view.player.hp') > 0:
        resize(page, *SIDEWAYS[0])
        page.evaluate('scrollTo(0,10000)')
        still(page)
        page.locator('#fightEndTurn').click()
        idle(page)
        still(page)
        if fighting(page) and page.evaluate('view.player.hp') > 0:
            found.check(not in_view(page, '#combatLog .entry'), 'the round, sideways: ' + in_view(page, '#combatLog .entry'))
    # What a condition does is one press away, and Escape leads back.
    resize(page, *LAPTOP)
    notes = page.locator('.fighter-notes')
    if notes.count():
        notes.first.click()
        expect(page.locator('#fighterSheet')).to_be_visible()
        close_sheet(page)
        expect(notes.first).to_be_focused()
    # A hero who is down is offered the death save, and nothing the rules do not offer.
    open_fixture(page, 'fallen', offline)
    for size in (LAPTOP, PHONE, SMALL):
        resize(page, *size)
        page.evaluate('scrollTo(0,0)')
        found.check(not in_view(page, '#deathSave'), f'a downed hero at {size[0]}: ' + in_view(page, '#deathSave'))
        assert not outside(page), (size, outside(page))
    check_sideways(page, output, found, 'a downed hero')
    shown = set(page.evaluate("[...document.querySelectorAll('#combatPanel [data-action-id]')].map(n=>n.dataset.actionId)"))
    assert 'death-save' in shown and shown <= set(page.evaluate('view.combat.actions.map(a=>a.id)')), shown
    before = snapshot(page)
    page.locator('#deathSave').click()
    idle(page)
    assert snapshot(page) != before, 'the death save reached the engine'
    resize(page, *LAPTOP)
