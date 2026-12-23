"""Shared steps, fixtures and measurements for the browser checks.

Every step presses real controls. Fixtures are made by the game's own engine and come in the way a player's
own save would: through the save list on the server, through a backup file in the single-file edition.
"""
import functools
import json
from pathlib import Path
import re
import subprocess
import threading
from urllib.request import Request, urlopen
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
LAPTOP, PHONE, SMALL = (1440, 900), (390, 844), (320, 640)
# Phones held sideways: a common one, a small one with the browser's own bar, and a wide one, which has the tabs above.
SIDEWAYS = [(844, 390), (667, 331), (932, 430)]
SCREENS = ['adventure', 'party', 'journal', 'prepare', 'settings']


class Findings(list):
    """Faults that do not stop the rest of a part from being checked: one run reports them all."""

    def check(self, ok, text):
        if not ok and text not in self:
            self.append(text)
        return bool(ok)


def words(text):
    """The words of a text, ignoring case, punctuation and line breaks."""
    return ' '.join(re.findall(r"[a-z0-9']+", text.lower().replace('\u2019', "'")))


# ---------------------------------------------------------------- waiting
# Conditions are functions: the single-file build's security policy blocks a string as soon as it has to be polled.
def idle(page):
    page.wait_for_function('()=>!busy')


def settle(page):
    """Two frames: the page's own resize and scroll handlers have run, and it is painted."""
    page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')


def still(page):
    """Wait until the page has stopped scrolling by itself. Returns where it stopped."""
    return page.evaluate("""new Promise(done=>{let last=scrollY,same=0,left=120;
      const look=()=>{same=scrollY===last?same+1:0;last=scrollY;same>=8||!left--?done(scrollY):requestAnimationFrame(look)};
      requestAnimationFrame(look)})""")


def centre(page, locator):
    """Bring a control to the middle of the screen, as a player would, so that pressing it needs no scrolling. Returns the place."""
    locator.evaluate("n=>n.scrollIntoView({block:'center',behavior:'instant'})")
    return still(page)


def resize(page, width, height):
    page.set_viewport_size({'width': width, 'height': height})
    settle(page)


def fighting(page):
    return page.evaluate('Boolean(view&&view.combat&&view.combat.active)')


def snapshot(page):
    return page.evaluate('JSON.stringify(state)')


# ---------------------------------------------------------------- beginning, and getting about
def new_hero(page, name=None):
    """From the title page or a running game to the page where a hero is made."""
    if not page.locator('#startCampaignBtn').count():
        if page.locator('#setupOverlay').is_visible():
            page.locator('#titleNewBtn').click()
        else:
            go(page, 'settings')
            page.locator('#newGameBtn').click()
    expect(page.locator('#startCampaignBtn')).to_be_visible()
    if name is not None:
        page.locator('#setupName').fill(name)


def begin(page, name, answer='replace'):
    """Press Begin. A story that is already kept there is asked about first: replace it, as a player starting over would."""
    idle(page)
    page.locator('#startCampaignBtn').click()
    page.wait_for_function("(name)=>(Boolean(state)&&state.player.name===name&&!busy)||Boolean(document.querySelector('#sessionDecision'))", arg=name)
    question = page.locator('#sessionDecision')
    if question.count():
        question.locator(f'button[value={answer}]').click()
    page.wait_for_function('(name)=>Boolean(state)&&state.player.name===name&&!busy', arg=name)
    expect(page.locator('#gameLayout')).to_be_visible()


def start(page, name):
    new_hero(page, name)
    begin(page, name, 'discard' if page.evaluate('Boolean(state)') else 'replace')


def go(page, section, part=''):
    page.locator('#nav-' + section).click()
    expect(page.locator('#workspace-' + section)).to_be_visible()
    if part:
        tab = page.locator({'party': f'#party-{part}', 'journal': f'#journal-{part}', 'prepare': f'.door[data-part={part}]'}[section])
        if tab.get_attribute('aria-selected') != 'true' and tab.get_attribute('aria-pressed') != 'true':
            tab.click()
        expect(tab).to_have_attribute('aria-pressed' if section == 'prepare' else 'aria-selected', 'true')
        still(page)


def choose(page, value):
    """Answer the question the game asks. The buttons carry their value; the words may change."""
    dialog = page.locator('#sessionDecision')
    expect(dialog).to_be_visible()
    dialog.locator(f'button[value={value}]').click()
    expect(dialog).to_have_count(0)
    idle(page)


def compose(page, value='action'):
    """Open the message box on the story page and pick Do, Say or Ask."""
    go(page, 'adventure')
    if page.locator('#openComposerBtn').count():
        page.locator('#openComposerBtn').click()
    page.locator('#mode-' + value).click()
    expect(page.locator('#mode-' + value)).to_have_attribute('aria-checked', 'true')


def wishes(page, text):
    """The standing wishes for the game master, on the settings page."""
    go(page, 'settings')
    page.locator('#campaignInstructions').fill(text)
    page.locator('#wishesSave').click()
    expect(page.locator('[data-row=wishes] .receipt')).to_be_visible()
    idle(page)


def tale(page, title):
    """Set out on one of the two short tales on the notice board in town."""
    go(page, 'prepare', 'board')
    page.locator('#worldPanel').get_by_role('button', name=title, exact=True).click()
    expect(page.locator('#workspace-adventure')).to_be_visible()
    idle(page)


def model_settings(page):
    """The AI sheet with the local model chosen. The checks only ever use a synthetic model on this computer."""
    go(page, 'settings')
    page.locator('#gmSetupBtn').click()
    expect(page.locator('#gmSetup')).to_be_visible()
    page.locator('#gm-local').click()
    more = page.locator('#aiAdvanced')
    if not more.evaluate('(n)=>n.open'):
        more.locator('summary').click()
    expect(page.locator('#localAIModel')).to_be_visible()


def close_sheet(page):
    page.keyboard.press('Escape')
    expect(page.locator('dialog[open]')).to_have_count(0)


# ---------------------------------------------------------------- fixtures
def node(script):
    """Runs a script with the game's own engine. Through standard input: a long -e argument is not portable."""
    done = subprocess.run(['node', '-'], cwd=ROOT, input=script.encode('utf-8'), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if done.returncode:
        raise RuntimeError('Fixture failed: ' + done.stderr.decode('utf-8', 'replace')[-1500:])
    return json.loads(done.stdout.decode('utf-8'))


ENGINE = "const E=require('./src/engine'),S=require('./src/public-preview'),P=require('./src/progression'),W=require('./src/world');const out=x=>process.stdout.write(JSON.stringify(x));"
FIXTURES = {
    # An ordinary hero of level 5 in town, hurt, with money to spend and no charm yet. The shop has one for a rogue.
    'market': ENGINE + """
const s=S.makeSandbox({classId:'rogue',level:5,questId:'town'});delete s.publicTest;
s.player.name='Market Hero';s.player.gold=640;s.player.hp=9;s.story.lastOutcome=null;s.story.history=[];out(E.normalizeIncomingState(s));""",
    # Two whole books played to the end by the seeded player of tests/campaign-playtest.js, through real engine actions.
    'played': """
const {run}=require('./tests/campaign-playtest'),r=run('fighter','standard',301,'prepared',true);
if(r.errors.length)throw Error(r.errors[0]);r.finalState.player.name='Played Hero';process.stdout.write(JSON.stringify(r.finalState));""",
    # A level-40 hero in a fight with many moves, two enemies of the same name and a hurt party. Levels and gold are given.
    'late-fight': ENGINE + """
const {QUESTS}=require('./src/expansion'),act=(s,a)=>{const x=E.resolveAction(s,a,()=>.8);if(x.result&&x.result.ok===false)throw Error(JSON.stringify(a)+x.result.error);return x.state;};
let s=E.createNewGame({name:'Late Hero',classId:'fighter',backgroundId:'outlander',difficulty:'standard'});E.awardXp(s,P.XP_NEXT[39],[],'Test fixture');
Object.assign(s.player.progression,{mastery:true,specialization:'guardian',thirdJob:true});s.player.gold=9000;s.world.completed.bell={xp:0,gold:0};
const towns=new Set(['briarwatch','ashford','highpass']);let day=1;
for(const q of Object.values(QUESTS)){if(q.sideJob||(Number(q.book)||1)>2)continue;s.world.completed[q.id]={day:day+=3,xp:120,gold:40,quality:['peaceful','force','costly','objective'][day%4]};for(const t of [q.town,q.nextTown])if(t)towns.add(t);}
s.world.unlockedTowns=[...towns];s.world.townId='highpass';s.story.nodeId='town-highpass';W.init(s);s=act(s,{type:'recruit',companionId:'nessa'});
for(let p;(p=E.buildView(s).progression.pending[0]);)s=act(s,{type:'choose-reward',level:p.level,optionId:p.options[0].id});
for(const i of E.buildView(s).world.shop)if(i.price<600)s=act(s,{type:'buy',market:'town',itemId:i.id,quantity:1});
s=act(s,{type:'bounty'});const names=E.buildView(s).combat.actors.filter(a=>a.team==='enemy').map(a=>a.name);
if(new Set(names).size===names.length)throw Error('Two enemies with the same name were expected: '+names);out(s);""",
    # The hero is down on their own turn: only the death save and End turn are left.
    'fallen': ENGINE + """
let s=E.createNewGame({name:'Fallen Hero',classId:'fighter',backgroundId:'outlander',difficulty:'standard'});
for(const choiceId of ['leave-village','main-road'])if(!s.combat||!s.combat.active)s=E.resolveAction(s,{type:'story-choice',choiceId},()=>.8).state;
for(let i=0;i<9&&!(s.combat&&s.combat.active);i++){const c=E.buildView(s).scene.choices.filter(c=>!c.locked&&!c.completed).at(-1);s=E.resolveAction(s,{type:'story-choice',choiceId:c.id},()=>.8).state;}
const me=s.combat.actors.find(a=>a.id==='player');me.hp=0;s.player.hp=0;s=E.normalizeIncomingState(s);
if(!E.buildView(s).combat.actions.some(a=>a.id==='death-save'))throw Error('No death save');out(s);""",
    # Levels given, not earned: the permanent choice of the 2nd job at level 20, and the trial for the 3rd at 40.
    'branch': ENGINE + """
const s=S.makeSandbox({classId:'fighter',level:10,questId:'aftermath'});E.awardXp(s,P.XP_NEXT[19]-s.player.xp,[],'Sandbox fixture - not earned progression');
if(E.buildView(s).progression.specializationOptions.length!==3)throw Error('Fixture changed');out(s);""",
    'third': ENGINE + """
const s=S.makeSandbox({classId:'fighter',level:10,questId:'aftermath'});E.awardXp(s,P.XP_NEXT[39]-s.player.xp,[],'Sandbox fixture - not earned progression');
s.player.progression.specialization='guardian';if(!E.buildView(E.normalizeIncomingState(s)).world.director.trial)throw Error('Fixture changed');out(s);""",
}


MAKING = threading.Lock()  # two parts can ask for the same one at the same time


def fixture(name):
    with MAKING:
        return made(name)


@functools.lru_cache(maxsize=None)
def made(name):
    return json.dumps(node(FIXTURES[name]))


def post(base, path, body):
    request = Request(base + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'Origin': base})
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def open_fixture(page, name, offline, answer='discard'):
    """Open a fixture as a player opens a save, from a running game."""
    state = json.loads(fixture(name))
    hero, practice = state['player']['name'], state.get('publicTest', {}).get('mode') == 'sandbox'
    created = state['createdAt']
    go(page, 'settings')
    if offline:
        page.locator('#backupFile').set_input_files({'name': name + '.json', 'mimeType': 'application/json', 'buffer': json.dumps(state).encode()})
    else:
        slot = ('sandbox-' if practice else '') + 'fixture-' + name
        post(page.evaluate('location.origin'), '/api/session/save', {'slot': slot, 'state': state})
        page.evaluate('Game.session.list()')
        page.locator(f'[data-save-slot={slot}]').get_by_role('button', name='Load').click()
    ready = "(made)=>(state&&state.createdAt===made&&!busy)||Boolean(document.querySelector('#sessionDecision'))"
    page.wait_for_function(ready, arg=created)
    if page.locator('#sessionDecision').count():
        page.locator(f'#sessionDecision button[value={answer}]').click()
    page.wait_for_function("(made)=>state.createdAt===made&&!busy", arg=created)
    assert page.evaluate('state.player.name') == hero
    settle(page)


# ---------------------------------------------------------------- what is on the screen
# The tabs lie above the page, below it on a phone, or along its left edge on a phone held sideways.
VIEWPORT = """const nav=document.getElementById('workspaceNav').getBoundingClientRect(),across=nav.width>innerWidth/2,low=across&&nav.top>innerHeight/2,head=document.getElementById('runningHead').getBoundingClientRect();
  let top=low||!across?head.bottom:nav.bottom,bottom=low?nav.top:innerHeight;"""


def in_view(page, selector, whole=True):
    """Whether the first visible match is on the screen: between the bars, and not under anything else.

    Returns '' when it is, or a description of where it is instead. whole=False asks only for its first line.
    """
    return page.evaluate("""([selector,whole])=>{%s
      const n=[...document.querySelectorAll(selector)].find(x=>x.getClientRects().length);if(!n)return selector+' is not there';
      if(n.closest('dialog[open],#setupOverlay')){top=0;bottom=innerHeight}
      let b=n.getBoundingClientRect();if(!whole){const r=document.createRange();r.selectNodeContents(n);b=[...r.getClientRects()].find(x=>x.width>1)||b}
      const where=`${selector} at ${Math.round(b.top)}..${Math.round(b.bottom)}, screen ${Math.round(top)}..${Math.round(bottom)} of ${innerWidth}x${innerHeight}`;
      if(b.top<top-1||b.bottom>bottom+1||b.left<-1||b.right>innerWidth+1)return where;
      const at=document.elementFromPoint((Math.max(0,b.left)+Math.min(innerWidth,b.right))/2,(b.top+b.bottom)/2);
      return at&&(n.contains(at)||at.contains(n)||at.closest('label')?.contains(n))?'':where+', covered by '+(at?at.tagName+'.'+at.className:'nothing');
    }""" % VIEWPORT, [selector, whole])


OUTSIDE = """const outside=()=>{const wide=document.documentElement.scrollWidth>innerWidth?[`the page is ${document.documentElement.scrollWidth} wide on ${innerWidth}`]:[];
      const roots='#gameLayout *,#setupOverlay *,dialog[open],dialog[open] *,#toChoices,#waitNotice,#toastRegion *';
      return wide.concat([...document.querySelectorAll(roots)].filter(n=>{
        const b=n.getBoundingClientRect();if(!(b.width>1&&b.height>1&&(b.right>innerWidth+1||b.left<-1)))return false;
        return !n.closest('[aria-hidden=true],.sr-only,svg');
      }).slice(0,4).map(n=>{const b=n.getBoundingClientRect();return `${n.tagName.toLowerCase()}${n.id?'#'+n.id:''}.${n.className} ${Math.round(b.left)}..${Math.round(b.right)} "${(n.innerText||'').slice(0,30)}"`}))};"""


def outside(page):
    """Everything that reaches past the left or right edge of the window. A row that scrolls sideways counts too."""
    return page.evaluate('()=>{%s return outside()}' % OUTSIDE)


# What else goes wrong with a page at some size: a name cut short or running into the next one, headings that a screen
# reader cannot follow (one main heading, first, and no level left out), and a name that is a button too low to press.
UNTIDY = """const untidy=()=>{const seen=[...document.querySelectorAll('#gameLayout *')].filter(n=>n.getClientRects().length&&!n.closest('[aria-hidden=true]')),out=[];
      const cut=n=>{const s=getComputedStyle(n);return s.textOverflow==='ellipsis'&&s.overflowX!=='visible'&&n.scrollWidth>n.clientWidth+1};
      const spills=n=>{const r=document.createRange();r.selectNodeContents(n);return r.getBoundingClientRect().right>n.closest('.face').getBoundingClientRect().right+1};
      for(const n of seen)if(!n.closest('.running-head')&&(cut(n)||(n.matches('.face small')&&spills(n))))out.push(`"${n.textContent.trim().slice(0,30)}" does not fit in its place`);
      const heads=seen.filter(n=>/^H[1-6]$/.test(n.tagName)).map(n=>[+n.tagName[1],n.textContent.trim().slice(0,30)]);
      if(heads[0]?.[0]!==1||heads.filter(x=>x[0]===1).length!==1)out.push('not one main heading, first: '+JSON.stringify(heads.slice(0,3)));
      heads.forEach((x,i)=>{if(i&&x[0]>heads[i-1][0]+1)out.push(`a heading level is left out between "${heads[i-1][1]}" and "${x[1]}"`)});
      for(const n of seen)if(n.matches('.thing-open')&&n.getBoundingClientRect().height<24)out.push(`the name "${n.textContent.slice(0,30)}" is ${n.getBoundingClientRect().height} high`);
      return out};"""


def outside_everywhere(page, pages, tidy=True):
    """The same on every page in turn, in one go: [tab, part, what sticks out]. Also says when a page is empty or, with tidy, UNTIDY."""
    return page.evaluate("""async ([pages,tidy])=>{%s%s const found=[];await new Promise(d=>requestAnimationFrame(()=>requestAnimationFrame(d)));
      for(const [tab,part] of pages){Game.go(tab,{part:part||undefined,top:true});await null;
        const over=outside().concat(tidy?untidy():[]);if(!document.getElementById('workspace-'+tab).innerText.trim())over.push('nothing at all is on it');
        if(over.length)found.push([tab,part,over.join('; ')])}
      return found}""" % (OUTSIDE, UNTIDY), [[list(p) for p in pages], tidy])


def small_targets(page):
    """Controls that are too low for a finger: 44 pixels, or 40 for a link in a line of text."""
    return page.evaluate("""()=>[...document.querySelectorAll('#gameLayout,#setupOverlay,dialog[open],#toChoices')].flatMap(r=>r.matches('button')?[r]:[...r.querySelectorAll('button,a[href],select,input,textarea,summary,[role=button]')])
      .filter(n=>n.getClientRects().length&&!n.closest('[aria-hidden=true]')&&!n.disabled&&n.type!=='hidden').map(n=>{
        const label=['radio','checkbox'].includes(n.type)&&n.closest('label'),fixed=getComputedStyle(n).position==='static';
        // A control may reach further than its box with an invisible layer: over the whole row it stands in, or a little around it.
        const reach=['::before','::after'].map(p=>getComputedStyle(n,p)).filter(l=>l.content!=='none'&&l.position==='absolute').map(l=>['top','bottom','left','right'].map(s=>parseFloat(l[s])||0));
        const row=fixed&&reach.some(r=>r.every(x=>x<=0))?n.offsetParent:null,b=(label||row||n).getBoundingClientRect();
        const high=b.height+(fixed||label?0:Math.max(0,...reach.map(([t,b])=>Math.max(0,-t)+Math.max(0,-b)))),need=n.matches('a,.link')?40:44;
        return high<need-.5?`${n.tagName.toLowerCase()}${n.id?'#'+n.id:''}.${n.className} is ${Math.round(high*10)/10} high, not ${need}: "${(n.innerText||n.getAttribute('aria-label')||n.type||'').trim().replace(/\\s+/g,' ').slice(0,30)}"`:''}).filter(Boolean)""")


# Words that belong to the program: what String() makes of a missing value or an object, and ids.
CODE = re.compile(r'\[object \w+\]|\bundefined\b|\bnull\b|\bNaN\b|\b(?:quest|clue|decision|companion|enemy|told|personal|item|town|road|courier):[a-z0-9][\w:-]*|\b[a-z]+[a-z0-9]*_[a-z_]+\b')
IDS = """()=>{const found=new Set(),add=x=>{if(typeof x==='string'&&/^[a-z][a-z0-9]*([-:_][a-z0-9]+)+$/i.test(x))found.add(x)};
  const walk=(x)=>{if(Array.isArray(x))x.forEach(walk);else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){if(/^(id|kind|type|nodeId|.*Id|.*Ids)$/.test(k))[].concat(v).forEach(add);walk(v)}};
  walk(view);walk(state);Object.keys(state.story.flags||{}).forEach(add);Object.keys(state.world.completed||{}).forEach(add);return [...found]}"""


def code_words(page, text):
    """Program words in a text a player reads: see CODE, and every id with a dash in it that this game holds."""
    found = {m.group(0) for m in CODE.finditer(text)}
    # "Set out" is both an id and English; a dashed id is only ever an id, unless the story hyphenates the same words.
    english = {'level-up', 'one-handed', 'two-handed', 'saving-throw', 'short-rest', 'long-rest'}
    return sorted(found | {i for i in page.evaluate(IDS) if i not in english and re.search(r'(?<![\w-])' + re.escape(i) + r'(?![\w-])', text)})


def parts(page):
    """Every page inside every tab, as (tab, part) for go_to."""
    people = page.evaluate('Game.partyMembers().map(a=>a.id)')
    out = [('adventure', '')] + [('party', p) for p in people + ['pack', 'growth']]
    go(page, 'journal')
    out += [('journal', p) for p in page.evaluate("[...document.querySelectorAll('#journalParts [data-part]')].map(n=>n.dataset.part)")]
    go(page, 'prepare')
    out += [('prepare', p) for p in page.evaluate("[...document.querySelectorAll('.door[data-part]')].map(n=>n.dataset.part)")]
    return out + [('settings', '')]


def go_to(page, tab, part):
    """The same as go, straight through the game's own router: a sweep over every page opens some hundreds of them."""
    page.evaluate("([tab,part])=>Game.go(tab,{part:part||undefined,top:true})", [tab, part])
    settle(page)
