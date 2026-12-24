"""Party, pack, town and shop: what a player looks after between chapters, through the real controls.

Looking, filtering and comparing change nothing. Buying, selling, wearing and resting answer where they were pressed.
The permanent choices ask first. No live model.
"""
import re
from playwright.sync_api import expect
from browser_begin import (LAPTOP, PHONE, SMALL, centre, choose, close_sheet, fighting, go, idle, in_view, open_fixture, outside, resize,
                           settle, snapshot, start, still, words)

SLOTS = ['mainHand', 'offHand', 'armor', 'accessory']


def exercise_management(page, output, found, offline):
    start(page, 'Management Hero')
    exercise_equipment(page, output)
    exercise_practice(page, output)
    exercise_short_purse(page)
    exercise_shop(page, output, found, offline)
    exercise_empty_slot(page, found)
    exercise_selling(page)
    exercise_town(page, found)
    exercise_pack(page, offline)
    exercise_branch(page, output, offline)
    exercise_trial(page, output, offline)


# ---------------------------------------------------------------- gear
def exercise_equipment(page, output):
    """Everyone's four places, what a change would do before it is made, and one real change there and back."""
    before = snapshot(page)
    for who in ('player', 'orin', 'maren'):
        go(page, 'party', who)
        assert page.evaluate("[...document.querySelectorAll('#equipmentSlots [data-slot]')].map(n=>n.dataset.slot)") == SLOTS
        for slot in SLOTS:
            place = page.locator(f'#equipmentSlots [data-slot={slot}]')
            expect(place).to_have_attribute('data-owner', who)
            worn = page.evaluate("([who,slot])=>{const a=Game.partyMembers().find(a=>a.id===who),id=who==='player'?state.player.equipment[slot]:a.equipment[slot];return id?view.inventory.find(i=>i.id===id).name:''}", [who, slot])
            if worn:
                expect(place).to_contain_text(worn)
            else:
                expect(place).to_have_class(re.compile('is-empty'))
    # One thing, and what it would mean for each of them.
    go(page, 'party', 'pack')
    page.locator('#workspace-party button[aria-expanded=false]:visible').first.click()  # what is being worn is folded away
    page.locator('[data-inventory-id=chain-shirt] .thing-open').click()
    sheet = page.locator('#itemSheet')
    expect(sheet.locator('.wearer')).to_have_count(3)
    expect(sheet.locator('.wearer').filter(has_text='Maren')).to_contain_text(re.compile(r'Instead of Leather Armor: \+\d armou?r'))
    close_sheet(page)
    assert snapshot(page) == before, 'looking at gear changes nothing'
    # Orin puts his mace away and takes it up again: nothing is lost, made or paid.
    facts = '[state.player,state.party]'
    before = page.evaluate(facts)
    go(page, 'party', 'orin')
    main = page.locator('#equipmentSlots [data-slot=mainHand]')
    main.click()
    page.locator('#gearSheet [data-equip-item=war-mace][data-target-id=orin]').click()
    idle(page)
    expect(page.locator('#gearSheet .receipt')).to_be_visible()
    expect(main).to_have_class(re.compile('is-empty'))
    page.locator('#gearSheet [data-equip-item=war-mace][data-target-id=orin]').click()
    idle(page)
    close_sheet(page)
    expect(main).to_contain_text('War Mace')
    assert page.evaluate(facts) == before
    page.screenshot(path=str(output / 'gear.png'))


def exercise_practice(page, output):
    """A practice fight is free: health, pack, gold and experience are what they were. What companions did is told from the real events."""
    go(page, 'prepare', 'board')
    page.evaluate("()=>{window.told=[];document.addEventListener('briarwatch:payload',e=>told.push(...(e.detail.events||[]).map(x=>x.text)))}")
    facts = 'JSON.stringify([state.player.gold,state.player.xp,state.player.hp,state.player.inventory,state.player.resources])'
    before = page.evaluate(facts)
    page.get_by_role('button', name='Start a practice fight', exact=True).click()
    idle(page)
    assert fighting(page)
    expect(page.locator('#combatPanel')).to_be_visible()
    page.locator('#fightEndTurn').click()
    idle(page)
    page.screenshot(path=str(output / 'practice.png'))
    during = fighting(page)
    for who in ('orin', 'maren'):
        go(page, 'party', who)
        deed = page.locator('#partyPage p').filter(has_text=re.compile('^(Last turn|In the last fight):'))
        if deed.count():
            said = set(words(deed.inner_text().split(':', 1)[1]).split())
            events = [set(words(e).split()) for e in page.evaluate('told') if who in e.lower()]
            assert any(len(said & e) >= 0.6 * len(said) for e in events), (deed.inner_text(), page.evaluate('told'))
        # Gear stays as it is until the fight is over, and the page says so.
        if during:
            page.locator('#equipmentSlots [data-slot=mainHand]').click()
            expect(page.locator('#gearSheet')).to_contain_text('until the fight is over')
            expect(page.locator('#gearSheet [data-equip-item]')).to_have_count(0)
            close_sheet(page)
    go(page, 'adventure')
    if during:
        leave = page.locator('.fight-end [data-action-id=retreat]')
        if leave.count():
            leave.click()
            expect(page.locator('#sessionDecisionTitle')).to_have_text('Retreat from this fight?')
            choose(page, 'cancel')
            assert fighting(page)
            leave.click()
            choose(page, 'confirm')
        for _ in range(30):  # a hero who is down cannot retreat: let the others finish it
            if not fighting(page):
                break
            page.locator('#deathSave, #fightEndTurn').first.click()
            idle(page)
    assert not fighting(page)
    assert page.evaluate(facts) == before


# ---------------------------------------------------------------- the shop
def exercise_short_purse(page):
    """What costs more than the purse holds cannot be bought, and says how much is missing."""
    go(page, 'prepare', 'outfitter')
    gold, price = page.evaluate('state.player.gold'), page.evaluate("view.world.shop.find(i=>i.id==='healing-potion').price")
    assert price > gold, 'a new hero cannot afford a potion yet'
    row = page.locator('[data-shop-item=healing-potion]')
    expect(row).to_contain_text(f'{price - gold} gold short')
    expect(row.locator('[data-key=buy-healing-potion]')).to_be_disabled()


def exercise_shop(page, output, found, offline):
    """Three presses from the story to the first purchase. The answer appears in the row that was pressed; the page and the focus stay."""
    for size in (LAPTOP, PHONE, SMALL):
        resize(page, *LAPTOP)
        open_fixture(page, 'market', offline)
        resize(page, *size)
        page.locator('.asides').get_by_role('button', name=re.compile('^See ')).click()
        still(page)
        page.locator('.door[data-part=outfitter]').click()
        still(page)
        row = page.locator('[data-shop-item=healing-potion]')
        buy = row.locator('[data-key=buy-healing-potion]')
        gold = page.evaluate('state.player.gold')
        potions = "state.player.inventory.find(i=>i.itemId==='healing-potion').quantity"
        had = page.evaluate(potions)
        expect(page.locator('.receipt')).to_have_count(0)
        place = centre(page, buy)
        buy.click()
        idle(page)
        where = f'buying at {size[0]}'
        expect(row.locator('.receipt')).to_be_visible()
        expect(page.locator('.receipt')).to_have_count(1)
        found.check(still(page) == place, f'{where} scrolls the page from {place} to {page.evaluate("scrollY")}')
        found.check(not in_view(page, '[data-shop-item=healing-potion] .receipt'), f'{where}, the receipt: ' + in_view(page, '[data-shop-item=healing-potion] .receipt'))
        expect(buy).to_be_focused()
        left = page.evaluate('state.player.gold')
        assert left < gold and page.evaluate(potions) == had + 1
        expect(page.locator('#worldPanel .place-purse')).to_contain_text(f'{left:,}')
        expect(page.locator('#topbarActions .purse')).to_contain_text(f'{left:,}')
        assert not outside(page), (size, outside(page))
        page.screenshot(path=str(output / f'bought-{size[0]}.png'))
        # Pressed at the very edge of the screen, the answer still comes into view, with the button beside it.
        lowest = "n=>{const nav=document.getElementById('workspaceNav').getBoundingClientRect(),floor=nav.top>innerHeight/2?nav.top:innerHeight;scrollBy({top:n.getBoundingClientRect().bottom-floor+4,behavior:'instant'})}"
        buy.evaluate(lowest)
        still(page)
        buy.click()
        idle(page)
        still(page)
        for part in ('.receipt', '[data-key=buy-healing-potion]'):
            selector = f'[data-shop-item=healing-potion] {part}'
            found.check(not in_view(page, selector), f'{where} at the edge of the screen: ' + in_view(page, selector))
        expect(buy).to_be_focused()
    resize(page, *LAPTOP)


def exercise_empty_slot(page, found):
    """An empty place leads to what fits it: in the pack if there is something, or else in the shop."""
    go(page, 'party', 'player')
    charm = page.locator('#equipmentSlots [data-slot=accessory]')
    expect(charm).to_have_class(re.compile('is-empty'))
    charm.click()
    expect(page.locator('#gearSheet [data-equip-item]')).to_have_count(0)
    page.locator('#gearSheet').get_by_role('button', name='See what the shop has').click()
    expect(page.locator('dialog[open]')).to_have_count(0)
    expect(page.locator('.door[data-part=outfitter]')).to_have_attribute('aria-pressed', 'true')
    cloak = page.locator('[data-shop-item=veilstep-cloak]')
    still(page)
    found.check(cloak.count() and cloak.is_visible(), 'the empty Charm place leads to a page of the shop that does not show the charm it sells')
    if not cloak.is_visible():
        page.locator('[data-shop-kind=all]').click()
    cloak.locator('[data-key=buy-veilstep-cloak]').click()
    idle(page)
    expect(cloak.locator('.receipt')).to_be_visible()
    go(page, 'party', 'player')
    charm.click()
    fits = page.evaluate("[...document.querySelectorAll('#gearSheet [data-equip-item]')].map(n=>view.inventory.find(i=>i.id===n.dataset.equipItem).slot)")
    assert fits and set(fits) == {'accessory'}, fits
    expect(page.locator('#gearSheet .thing-note').first).not_to_be_empty()
    page.locator('#gearSheet [data-equip-item=veilstep-cloak]').click()
    idle(page)
    expect(page.locator('#gearSheet .receipt')).to_be_visible()
    close_sheet(page)
    expect(charm).to_contain_text('Veilstep Cloak')
    assert page.evaluate('state.player.equipment.accessory') == 'veilstep-cloak'
    charm.click()
    page.locator('#gearSheet [data-equip-item=veilstep-cloak]').click()
    idle(page)
    close_sheet(page)
    expect(charm).to_have_class(re.compile('is-empty'))


def exercise_selling(page):
    """Something the party could use is not sold by one hasty press."""
    go(page, 'prepare', 'storage')
    row = page.locator('[data-spare=veilstep-cloak]')
    before = snapshot(page)
    row.get_by_role('button', name=re.compile('^Sell')).click()
    expect(row).to_contain_text('does not sell it back')
    page.locator('[data-spare=veilstep-cloak] :focus').press('Enter')  # the second press of a hasty finger lands on Keep it
    settle(page)
    assert snapshot(page) == before
    expect(row).not_to_contain_text('does not sell it back')
    gold = page.evaluate('state.player.gold')
    row.get_by_role('button', name=re.compile('^Sell')).click()
    row.get_by_role('button', name=re.compile('^Sell')).click()
    idle(page)
    assert page.evaluate('state.player.gold') > gold
    assert not page.evaluate("state.player.inventory.some(i=>i.itemId==='veilstep-cloak'&&i.quantity>0)")


def exercise_town(page, found):
    """Eight doors. The notice board says what to see to before leaving and leads to who fixes it."""
    before = snapshot(page)
    doors = page.evaluate("(Game.go('prepare',{top:true}),[...document.querySelectorAll('.door[data-part]')].map(n=>n.dataset.part))")
    assert set(doors) >= {'board', 'inn', 'outfitter', 'smith', 'companions', 'storage', 'road', 'records'}, doors
    for size in (LAPTOP, SMALL):
        resize(page, *size)
        for door in doors:
            go(page, 'prepare', door)
            expect(page.locator('#worldPanel')).to_have_attribute('data-place', door)
            expect(page.locator('#placeTitle')).to_be_visible()
            expect(page.locator('.door[aria-pressed=true]')).to_have_count(1)
            found.check(not in_view(page, '#placeTitle'), f'town, {door} at {size[0]}: ' + in_view(page, '#placeTitle'))
    assert snapshot(page) == before
    resize(page, *LAPTOP)
    go(page, 'prepare', 'board')
    assert page.evaluate('view.player.hp<view.player.maxHp'), 'the fixture is hurt'
    expect(page.locator('#readinessPanel')).to_contain_text('You are hurt')
    page.locator('#readinessPanel').get_by_role('button', name='Go to the inn').click()
    still(page)
    expect(page.locator('.door[data-part=inn]')).to_have_attribute('aria-pressed', 'true')
    gold = page.evaluate('state.player.gold')
    page.locator('[data-service=civic-rest]').get_by_role('button').click()
    idle(page)
    expect(page.locator('[data-service=civic-rest] .receipt')).to_be_visible()
    assert page.evaluate('view.player.hp===view.player.maxHp')
    assert page.evaluate('state.player.gold') == gold, 'the free beds are free'


# ---------------------------------------------------------------- a long pack
def exercise_pack(page, offline):
    """Finding something among some forty kinds of things. Reading only."""
    open_fixture(page, 'played', offline)
    before = snapshot(page)
    go(page, 'party', 'pack')
    folded = page.locator('#workspace-party button[aria-expanded=false]')
    while folded.count():
        folded.first.click()
    cards, count = page.locator('#inventoryCards [data-inventory-id]:visible'), page.locator('#inventoryFilterCount')
    kinds = page.evaluate('view.inventory.length')
    assert kinds > 30
    expect(cards).to_have_count(kinds)
    page.locator('#inventorySearch').fill('Maren')  # what somebody wears is found by their name
    worn = page.evaluate("Object.values(view.party.find(a=>a.id==='maren').equipment).filter(Boolean)")
    expect(cards).to_have_count(len(worn))
    expect(count).to_have_text(f'{len(worn)} of {kinds} shown')
    page.locator('#inventorySearch').fill('no such thing')
    expect(cards).to_have_count(0)
    page.locator('#inventoryFilterReset').click()
    expect(cards).to_have_count(kinds)
    expect(page.locator('#inventorySearch')).to_be_focused()
    page.locator('#inventoryCategory [data-kind=tools]').click()
    tools = page.evaluate("view.inventory.filter(i=>i.category==='tool').map(i=>i.id).sort()")
    assert tools and sorted(page.evaluate("[...document.querySelectorAll('#inventoryCards [data-inventory-id]')].map(n=>n.dataset.inventoryId)")) == tools, tools
    page.locator('#inventoryCategory [data-kind=all]').click()
    expect(cards).to_have_count(kinds)
    assert snapshot(page) == before, 'filters change nothing'


# ---------------------------------------------------------------- jobs
def exercise_branch(page, output, offline):
    """Level 20, a controlled fixture: the 2nd job is chosen once and for good, so the game asks first."""
    open_fixture(page, 'branch', offline)
    expect(page.locator('#nav-party .tab-note')).to_be_visible()
    go(page, 'adventure')
    page.locator('#levelCallout').get_by_role('button', name='Choose now').click()
    expect(page.locator('#party-growth')).to_have_attribute('aria-selected', 'true')
    ids = page.evaluate('view.progression.specializationOptions.map(x=>x.id)')
    guardian = page.locator('[data-option=guardian]')
    if not guardian.is_visible():
        page.locator('[data-pick=branch] .flap-head').click()
    assert len(ids) == 3 and all(page.locator(f'#progressionPanel [data-option={i}]').count() == 1 for i in ids), ids
    expect(page.locator('#jobTree [data-tier=first]')).to_have_attribute('data-state', 'now')
    before = snapshot(page)
    guardian.locator('.option-pick').click()
    assert snapshot(page) == before, 'looking closer at a job chooses nothing'
    become = guardian.get_by_role('button', name='Become a Guardian')
    become.click()
    expect(page.locator('#sessionDecisionTitle')).to_contain_text('Guardian')
    expect(page.locator('#sessionDecisionMessage')).to_contain_text('You cannot change it later')
    expect(page.locator('#sessionDecision button[value=cancel]')).to_be_focused()
    page.screenshot(path=str(output / 'job-question.png'))
    page.keyboard.press('Escape')
    expect(page.locator('#sessionDecision')).to_have_count(0)
    expect(become).to_be_focused()
    assert snapshot(page) == before
    gold, xp = page.evaluate('state.player.gold'), page.evaluate('state.player.xp')
    become.click()
    choose(page, 'confirm')
    chosen = '[state.player.progression.specialization,state.player.gold,state.player.xp,view.progression.specializationOptions.length]'
    assert page.evaluate(chosen) == ['guardian', gold, xp, 0]
    go(page, 'party', 'growth')
    expect(page.locator('#jobTree [data-tier=second][data-state=now]')).to_contain_text('Guardian')
    expect(page.get_by_role('button', name=re.compile('^Become a'))).to_have_count(0)
    page.screenshot(path=str(output / 'job-tree.png'), full_page=True)
    # Kept by a save made by hand (a practice hero has no autosave on the server).
    page.locator('#saveQuickBtn').click()
    expect(page.locator('#saveStatus')).to_have_text('Saved')
    slot = page.evaluate('Game.saves.activeSlot')
    go(page, 'settings')
    page.locator(f'[data-save-slot="{slot}"]').get_by_role('button', name='Load').click()
    idle(page)
    expect(page.locator('#workspace-adventure')).to_be_visible()
    assert page.evaluate(chosen) == ['guardian', gold, xp, 0]


def exercise_trial(page, output, offline):
    """Level 40, a controlled fixture: the 3rd job has a trial. With no AI it is the written one."""
    open_fixture(page, 'third', offline)
    go(page, 'party', 'growth')
    expect(page.locator('#jobTree [data-tier=third]')).to_contain_text('Bulwark Knight')
    go(page, 'prepare', 'board')
    deed = page.locator('#worldPanel [data-trial=third]')
    expect(deed).to_contain_text('Bulwark Knight')
    expect(deed).to_contain_text('always Hard')
    page.locator('#trialBtn').click()
    idle(page)
    assert page.evaluate("Object.values(state.director.quests).some(q=>q.trial==='third')")
    go(page, 'prepare', 'board')
    expect(page.locator('#trialBtn')).to_have_count(0)
    quest = page.evaluate("Object.values(state.director.quests).find(q=>q.trial==='third').id")
    row = page.locator(f'#worldPanel [data-quest-id="{quest}"]')
    expect(row).to_contain_text('Bulwark Knight Trial')
    row.scroll_into_view_if_needed()
    page.screenshot(path=str(output / 'third-job-trial.png'))
