'use strict';
// The frame of the interface and the story page, run from the real files with the real rules behind them
// (tests/helpers-page.js). Not a substitute for the browser tests.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {openPage,payload,inTown,SCRIPTS}=require('./helpers-page');
const E=require('../src/engine'),Chat=require('../src/chat-runtime'),Profiles=require('../src/model-profiles');
const PUBLIC=path.join(__dirname,'../public'),read=f=>fs.readFileSync(path.join(PUBLIC,f),'utf8');
const newGame=(name='Rowan')=>E.createNewGame({name,classId:'fighter'});
const refuse=error=>body=>({...payload(body.state),result:{ok:false,error},narration:{text:error,source:'deterministic',model:null}});
// What the server says about its AI, with a cloud or local model on.
const ai=(config={},more={})=>{const c={...Profiles.normalize({}),enabled:true,provider:'claude',...config};return {'/api/ai/settings':(body)=>({config:body?.config?Object.assign(c,body.config):c,...Profiles.manifest?.(),claudeKeyConfigured:true,openaiKeyConfigured:true,...more})};};
const writing=page=>page.type('#actionInput','My next message');
async function boxOpen(options){const page=await openPage(options);if(page.$('#openComposerBtn'))await page.press(page.$('#openComposerBtn'));return page;}

// ---------------------------------------------------------------- opening and leaving a game
test('the cover comes first and the hero form follows New story',async()=>{
  const page=await openPage();
  assert.equal(page.$('#setupOverlay').hidden,false);assert.equal(page.$('#gameLayout').hidden,true);
  assert.match(page.text('#setupTitle'),/Roads\s*Beyond\s*the Bell/);assert.equal(page.$('#heroForm'),null);
  await page.press(page.$('#titleNewBtn'));
  assert.ok(page.$('#heroForm'));assert.equal(page.$('#cover'),null);
  await page.press(page.$('#backToCoverBtn'));assert.ok(page.$('#cover'));
});
test('a hero can begin at once: name and class are filled in, and the rest waits behind one line',async()=>{
  const page=await openPage();await page.press(page.$('#titleNewBtn'));
  assert.ok(page.$('#setupName').value);assert.equal(page.$$('#classCards [role=radio]').length,6);assert.equal(page.$$('#classCards [aria-checked=true]').length,1);
  assert.ok(page.$('#startCampaignBtn'));assert.ok(page.$('#surpriseNameBtn'));
  for(const id of ['setupBackground','setupDifficulty','abilityBuilder'])assert.equal(page.$('#'+id),null,id+' starts closed');
  await page.press(page.$('#detailsBtn'));for(const id of ['setupBackground','setupDifficulty','abilityBuilder'])assert.ok(page.$('#'+id),id+' is one press away');
  const name=page.$('#setupName').value;await page.press(page.$('#startCampaignBtn'));
  const sent=page.sent.find(x=>x.path==='/api/session/new');assert.equal(sent.body.setup.name,name);assert.ok(sent.body.setup.classId&&sent.body.setup.backgroundId&&sent.body.setup.difficulty&&sent.body.setup.abilities);
  assert.equal(page.state.player.name,name);assert.equal(page.$('#setupOverlay').hidden,true);assert.ok(page.$$('#storyChoices button').length>1);
});
test('a new story keeps the open game until the new one has loaded',async()=>{
  const page=await openPage({game:newGame('Old Hero')});
  await page.tab('settings');await page.press(page.$('#newGameBtn'));assert.equal(page.state.player.name,'Old Hero');
  await page.type('#setupName','New Hero');const release=page.hold('/api/session/new');
  await page.press(page.$('#startCampaignBtn'));assert.ok(page.dialog(),'the unsaved moves are asked about first');
  assert.equal(page.sent.some(x=>x.path==='/api/session/new'),false);
  await page.press('Go on without a copy');assert.equal(page.state.player.name,'Old Hero','the old game stands while the new one is made');
  await release();assert.equal(page.state.player.name,'New Hero');assert.equal(page.$('#setupOverlay').hidden,true);
});
test('a new story that cannot be opened leaves the old game and the hero being made',async()=>{
  const page=await openPage({game:newGame('Old Hero')});await page.run('window.BriarwatchTitle.create()');await page.settle();
  await page.type('#setupName','New Hero');page.fail('/api/session/new');
  await page.press(page.$('#startCampaignBtn'));await page.press('Go on without a copy');
  assert.equal(page.state.player.name,'Old Hero');assert.equal(page.$('#setupName').value,'New Hero');assert.match(page.text('#toastRegion'),/has not begun/);
  await page.press(page.$('#returnToGameBtn'));assert.equal(page.$('#gameLayout').hidden,false);assert.ok(page.$$('#storyChoices button').length);
});
test('a new story asks before it writes over the autosave of another one, and can keep a copy',async()=>{
  const auto=inTown({name:'Tamsin',level:4});
  const page=await openPage({saves:{autosave:auto}});assert.match(page.text('#continueBtn'),/Continue as Tamsin/);
  await page.press(page.$('#titleNewBtn'));await page.press(page.$('#startCampaignBtn'));
  assert.match(page.text(page.dialog()),/Tamsin/);await page.escape();assert.equal(page.sent.some(x=>x.path==='/api/session/new'),false,'Escape is the safe answer');
  await page.press(page.$('#startCampaignBtn'));await page.press('Keep a copy and begin');
  const kept=page.sent.find(x=>x.path==='/api/session/save');assert.equal(kept.body.slot,'Tamsin');assert.equal(kept.body.state.player.level,4);
  assert.ok(page.state);assert.notEqual(page.state.player.name,'Tamsin');
});

// ---------------------------------------------------------------- saving
test('both the save button and Ctrl+S write the save that is open, never an older destination',async()=>{
  const page=await openPage({saves:{'rowan-road':newGame()},kept:{'dnd-ai-gm-v4-last-slot':'somebody-else'}});
  await page.run("window.Game.session.load('rowan-road')");await page.settle();page.sent.length=0;
  await page.press(page.$('[data-choice-id=leave-village]'));
  const saved=()=>page.sent.filter(x=>x.path==='/api/session/save').map(x=>x.body.slot);
  await page.press(page.$('#saveQuickBtn'));assert.deepEqual(saved(),['rowan-road']);
  const event=await page.key('s',{ctrlKey:true});assert.equal(event.defaultPrevented,true,'the browser’s own save dialog stays away');assert.deepEqual(saved(),['rowan-road','rowan-road']);
  await page.key('S',{metaKey:true});assert.equal(saved().length,3);assert.equal(page.text('#saveStatus'),'Saved');
});
test('Ctrl+S does nothing on the title page or over a question',async()=>{
  const page=await openPage();await page.key('s',{ctrlKey:true});assert.equal(page.sent.some(x=>/save$/.test(x.path)),false);
  const fight=await openPage({game:E.resolveAction(inTown(),{type:'practice'},()=>.5).state});
  await fight.press(fight.$('[data-action-id=retreat]'));assert.ok(fight.dialog());await fight.key('s',{ctrlKey:true});assert.equal(fight.sent.length,0);
});
test('the page warns before it is closed while a message is unsent, and not when everything is kept',async()=>{
  const page=await boxOpen({game:newGame()});const leaving=()=>{const e=page.run("new Event('beforeunload',{returnValue:undefined})");page.document.defaultView.dispatchEvent(e);return e.defaultPrevented;};
  assert.equal(leaving(),false,'the autosave has every move');await writing(page);assert.equal(leaving(),true);
});
test('a browser that keeps nothing still plays',async()=>{
  const page=await openPage({blocked:true});await page.press(page.$('#titleNewBtn'));await page.press(page.$('#startCampaignBtn'));
  await page.press(page.$('[data-choice-id=leave-village]'));assert.equal(page.view.scene.id,'forest-edge');assert.deepEqual(page.problems,[]);
});

// ---------------------------------------------------------------- one move at a time
test('a second press while a move is being made sends nothing',async()=>{
  const page=await openPage({game:newGame()}),release=page.hold('/api/action');
  const choice=page.$('[data-choice-id=leave-village]');choice.click();choice.click();await page.settle();
  await page.press(page.$('[data-choice-id=leave-village]'));page.$$('#storyChoices button').at(-1).click();await page.settle();
  assert.equal(page.actions().length,1);await release();assert.equal(page.actions().length,1);assert.equal(page.view.scene.id,'forest-edge');
});
test('while the game master writes, reading, looking at gear and drafting go on, and nothing else is sent',async()=>{
  const page=await boxOpen({game:newGame()});const release=page.hold('/api/action');
  await page.press(page.$('[data-choice-id=question-aveline]')||page.$$('#storyChoices button')[0]);const before=page.sent.length,was=page.state;
  await writing(page);
  for(const id of ['journal','prepare','settings','party']){await page.tab(id);assert.equal(page.$('#workspace-'+id).hidden,false,id);assert.ok(page.text('#workspace-'+id).length>20,id);}
  await page.run("window.Game.go('party',{part:'pack'})");await page.settle();await page.press(page.$('[data-inventory-id=healing-potion] .thing-open'));
  assert.match(page.text(page.dialog()),/Potion of Healing/);
  await page.run("void window.Game.send({type:'short-rest'})");await page.press(page.$('#saveQuickBtn'));await page.settle();await page.escape();
  await page.tab('adventure');page.$('#actionForm').requestSubmit();await page.settle();
  assert.deepEqual(page.sent.slice(before).filter(x=>!['/api/session/list','/api/health'].includes(x.path)),[]);assert.equal(page.state,was);
  assert.equal(page.$('#actionInput').value,'My next message');
  await release();assert.notEqual(page.state,was);assert.equal(page.$('#actionInput').value,'My next message','the page turned and the draft is still there');
});
test('sending while another move is under way never clears the draft or sends it',async()=>{
  const page=await boxOpen({game:newGame()});const release=page.hold('/api/session/save');
  await page.press(page.$('#saveQuickBtn'));await writing(page);await page.key('Enter',{},page.$('#actionInput'));
  assert.equal(page.sent.some(x=>x.path==='/api/chat'),false);assert.equal(page.$('#actionInput').value,'My next message');
  await release();assert.equal(page.$('#actionInput').value,'My next message');
  await page.key('Enter',{},page.$('#actionInput'));assert.equal(page.sent.filter(x=>x.path==='/api/chat').length,1);assert.equal(page.$('#actionInput')?.value||'','','the message has gone');
});
test('a message that was refused or never arrived comes back to the box',async()=>{
  for(const how of ['refused','lost']){
    const page=await boxOpen({game:newGame(),routes:how==='refused'?{'/api/chat':refuse('The AI game master has no key yet.')}:{}});if(how==='lost')page.fail('/api/chat');
    await writing(page);await page.press(page.$('#actionSubmitBtn'));assert.equal(page.sent.filter(x=>x.path==='/api/chat').length,1);
    assert.equal(page.$('#actionInput').value,'My next message',how);assert.ok(page.text('#toastRegion')||page.text('#adventureComposer .receipt'),how+' is said out loud');
  }
});
test('a draft survives a fight that starts and a fight that ends around it',async()=>{
  const page=await boxOpen({game:inTown()});await writing(page);
  await page.run("window.Game.send({type:'practice'})");await page.settle();assert.ok(page.view.combat?.active);
  assert.equal(page.$('#actionInput')?.value,'My next message','the fight began');
  await page.press(page.$('[data-action-id=retreat]'));await page.press('Retreat');assert.ok(!page.view.combat?.active);
  assert.equal(page.$('#actionInput')?.value,'My next message','the fight ended');
});

// ---------------------------------------------------------------- what a move leaves on the page
test('a refused move changes nothing and the page being read stays the saved one',async()=>{
  const page=await openPage({game:inTown({reading:'Saved story beat.'}),routes:{'/api/action':refuse('Not available.')}});
  const before=JSON.stringify([page.state.player,page.state.world,page.state.story]),pages=page.game.pages.length,prose=page.text('#storyProse');
  await page.tab('prepare');await page.press(/^Outfitter/);await page.press(/^Buy, .*: Potion of Healing$/);
  assert.equal(page.state.lastNarration,'Saved story beat.');assert.equal(JSON.stringify([page.state.player,page.state.world,page.state.story]),before);assert.equal(page.game.pages.length,pages);
  assert.match(page.text('[data-shop-item=healing-potion] .receipt'),/Not available\./,'the reason stands beside the press');
  await page.tab('adventure');assert.equal(page.text('#storyProse'),prose);assert.doesNotMatch(page.text('#workspace-adventure'),/Not available/);
});
test('a purchase is answered beside its button; the story page, the saved page and the place on the screen stay',async()=>{
  const page=await openPage({game:inTown({reading:'Saved story beat.'})});const pages=page.game.pages.length;
  await page.tab('prepare');await page.press(/^Outfitter/);const scrolls=page.scrolls.length,gold=page.view.player.gold;
  await page.press(/^Buy, .*: Potion of Healing$/);
  assert.equal(page.$('.receipt').closest('[data-row]').dataset.shopItem,'healing-potion');assert.match(page.text('.receipt'),/Bought for \d+ gold/);
  assert.ok(page.view.player.gold<gold);assert.equal(page.game.current,'prepare');assert.equal(page.scrolls.length,scrolls);
  assert.equal(page.state.lastNarration,'Saved story beat.');assert.equal(page.game.pages.length,pages);
  await page.tab('adventure');assert.match(page.text('#storyProse'),/Saved story beat\./);assert.equal(page.$('.receipt'),null,'an old answer does not follow to another page');
});
test('a story choice turns the page and says what was chosen',async()=>{
  const page=await openPage({game:newGame()});const pages=page.game.pages.length,label=page.view.scene.choices.find(c=>c.id==='leave-village').label;
  await page.press(page.$('[data-choice-id=leave-village]'));
  assert.equal(page.game.pages.length,pages+1);assert.match(page.text('#storyDid'),new RegExp(label));assert.ok(page.text('#storyProse').length>40);
  await page.press(page.$('#earlierBtn'));assert.equal(page.$$('.page-old').length,pages,'the page before it can be read back');
});
test('when the AI cannot tell a scene, the page tells it in the game’s own words and says so',async()=>{
  const page=await openPage({game:newGame(),routes:{'/api/action':async body=>{const out=E.resolveAction(body.state,body.action,()=>.5);const N=require('../src/narrator');const view=E.buildView(out.state);
    return {state:out.state,view,events:out.events,result:out.result,narration:await N.narrate(out.state,view,body.action,out.events,out.result,{narrationEnabled:async()=>true,complete:async()=>{throw new Error('HTTP 529 overloaded');}})};}}});
  await page.press(page.$('[data-choice-id=leave-village]'));
  assert.ok(page.text('#storyProse').length>40);assert.match(page.text('#narrationCard'),/told in the game's own words/);assert.doesNotMatch(page.text('#gameLayout'),/529|overloaded/);
});
test('an idea that was carried out while the AI could not tell it shows the result, not the technical failure',async()=>{
  // src/chat-runtime.js returns the result in `result.canonical` and an error text around it in `narration`.
  const idea={intent:'Climb the bell tower',skill:'athletics',ability:'',difficulty:'easy',success:'You stand among the bells.',failure:'The ladder gives way.',reward:'insight',risk:'none',remembered:true};
  const provider={config:async()=>({...Profiles.normalize({}),enabled:true,provider:'claude'}),complete:async({purpose})=>{if(purpose==='reply')throw new Error('HTTP 529 overloaded');return {text:JSON.stringify({kind:'improvise',optionId:'',reply:'You look up.',improvise:idea}),model:'mock'};}};
  const page=await boxOpen({game:newGame(),routes:{...ai(),'/api/chat':body=>Chat.resolveChat(body.state,body.request,provider,()=>.9)}});
  await page.type('#actionInput','I climb the bell tower');await page.press(page.$('#actionSubmitBtn'));
  assert.match(page.text('#chatPending'),/Climb the bell tower/);assert.match(page.text('#chatPending'),/Nothing has been rolled or spent yet/);
  await page.press('Roll the dice');
  assert.match(page.text('#narrationCard'),/You stand among the bells/);
  assert.doesNotMatch(page.text('#gameLayout'),/529|AI narration unavailable|already committed/);
  assert.match(page.state.lastNarration,/You stand among the bells/);assert.doesNotMatch(page.state.lastNarration,/529|unavailable/,'the save keeps the story, not the error');
});
test('an idea is confirmed before anything is rolled, and can be taken back',async()=>{
  const page=await boxOpen({game:newGame()});const label=page.view.scene.choices.find(c=>c.check&&!c.locked).label,turn=page.state.turnCount;
  await page.type('#actionInput',label);await page.press(page.$('#actionSubmitBtn'));assert.ok(page.$('#chatPending'));assert.equal(page.state.turnCount,turn);
  await page.press('No, something else');assert.equal(page.$('#chatPending'),null);assert.deepEqual(page.sent.at(-1).body.request.cancel,true);assert.equal(page.state.turnCount,turn);
});

// ---------------------------------------------------------------- the choices
test('the Lantern Road draws its own answers, and never says that a fight is on',async()=>{
  const page=await openPage({game:E.resolveAction(newGame(),{type:'road',optionId:'start'},()=>.5).state});
  assert.match(page.text('#roadScenario'),/Lantern Road/);assert.ok(page.$$('#roadScenario .choice').length>2);assert.doesNotMatch(page.text('#workspace-adventure'),/combat|the fight/i);
  await page.press(page.$('#roadScenario .choice'));const sent=page.sent.find(x=>x.path==='/api/chat').body.request;assert.match(sent.text,/^road:/);
  assert.equal(page.$('#chatPending'),null,'the card shows its chance, so nothing is asked twice');assert.equal(page.state.chat.pending,null);assert.match(page.text('#storyDid'),/Ask Tamsin/);
  await page.press('Set this tale aside for now');assert.equal(page.sent.at(-1).body.request.text,'/pause');
});
test('a choice shows its chance, who rolls it and what is needed; a locked one says why and cannot be pressed',async()=>{
  const game=newGame(),view=E.buildView(game),checked=view.scene.choices.find(c=>c.check&&!c.locked);
  const page=await openPage({game}),words=page.text(page.$(`[data-choice-id=${checked.id}]`));
  assert.ok(words.includes(`${checked.check.probability}`));assert.ok(words.includes(`needs ${checked.check.dc}`));assert.ok(words.includes(checked.check.skill));
  await page.run("const c=window.Game.view.scene.choices[0];c.locked=true;c.lockedReason='Find the rope first.';window.Game.render()");
  const locked=page.$('#storyChoices button');assert.equal(locked.disabled,true);assert.match(page.text(locked),/Find the rope first\./);await page.press(locked);assert.equal(page.actions().length,0);
});

// ---------------------------------------------------------------- the AI game master
test('a pasted key goes once to the game’s own server and is kept nowhere else',async()=>{
  const KEY='sk-ant-test-0123456789abcdef',keys=[];
  const page=await openPage({game:newGame(),routes:{...ai({enabled:false},{claudeKeyConfigured:false}),'/api/ai/key':body=>{keys.push(body);return {claudeKeyConfigured:true};},'/api/ai/test':()=>({ok:true})}});
  await page.run('window.BriarwatchGM.openSetup()');await page.settle();await page.type('#claudeKeyInput',KEY);await page.press(page.$('#gmConnect'));
  assert.deepEqual(keys.map(k=>k.key),[KEY]);
  assert.equal(page.sent.filter(x=>JSON.stringify(x).includes(KEY)).length,1);assert.equal(page.$$('input').some(i=>i.value.includes(KEY)),false,'the box is emptied');
  assert.equal(JSON.stringify([...page.local.kept,...page.disk.kept]).includes(KEY),false);assert.equal(JSON.stringify(page.state).includes(KEY),false);assert.equal(page.text().includes(KEY),false);
});
test('the AI form shows what a player needs and keeps the tuning folded away; a local model’s own fields stay in view',async()=>{
  const page=await openPage({game:newGame(),routes:ai()});await page.run('window.BriarwatchGM.openSetup()');await page.settle();
  const inside=id=>Boolean(page.$('#aiAdvanced').contains(page.$('#'+id)));
  assert.equal(page.$('#aiAdvanced').open,false);for(const id of ['claudeModel','claudeEffort','localAITimeout'])assert.ok(inside(id),id);
  const local=page.$('#gm-local');await page.press(local.querySelector('input'));
  for(const id of ['localAIBase','localAIModel'])assert.ok(page.$('#'+id)&&!inside(id),id+' stays in view');
  for(const id of ['localAIProfile','localAIContext','localAITokens','localAIUncapped','localAIFormat','localAIRoles','localAITimeout'])assert.ok(inside(id),id);
});
test('with OpenAI as the game master nothing on the page says that only Claude can write',async()=>{
  // Playtest with OpenAI on: "Needs the Claude API provider" and a "Turn on Claude" button.
  for(const [flags,level] of [[{},5],[{'books:finished':true},12]]){
    const page=await openPage({game:inTown({level,flags}),routes:ai({provider:'openai'},{claudeKeyConfigured:false})});
    for(const id of ['adventure','prepare']){await page.tab(id);assert.match(page.text('#workspace-'+id),/The AI game master (writes|ties)/);assert.doesNotMatch(page.text('#workspace-'+id),/Claude/);}
  }
  for(const file of fs.readdirSync(PUBLIC).filter(f=>f.endsWith('.js')))assert.doesNotMatch(read(file),/Needs the Claude|Turn on Claude|Claude writes|only Claude/i,file);
});
test('the box offers what works without an AI, and the way to turn one on',async()=>{
  const page=await boxOpen({game:newGame(),routes:ai({enabled:false})});assert.match(page.text('#adventureComposer'),/Without the AI game master/);
  await page.press('Turn on the AI game master');assert.ok(page.$('#gmSetup'));
});

// ---------------------------------------------------------------- the files of the page
test('every helper one screen calls on another is there once the page has loaded',async()=>{
  // Regression: a second window.BriarwatchChat assignment dropped `adventure`, so the "Ask the GM for a new
  // adventure" button threw and did nothing.
  const page=await openPage({game:newGame()});let used=0;
  for(const file of [...SCRIPTS,'testing-tools.js'])for(const [,name,member] of read(file).matchAll(/window\.(Briarwatch\w+)\??\.(\w+)/g)){
    if(['BriarwatchOffline','BriarwatchBackup'].includes(name))continue;// only in the single-file edition
    assert.equal(page.run(`window.${name}?.${member} !== undefined`),true,`${file} uses ${name}.${member}, which nothing provides`);used++;
  }
  assert.ok(used>40);
  for(const file of SCRIPTS)for(const [,member] of read(file).matchAll(/\bG\.(\w+)/g))if(/const G = window\.Game/.test(read(file)))assert.equal(page.run(`'${member}' in window.Game`),true,`${file} uses Game.${member}`);
  assert.equal(page.run('typeof window.BriarwatchChat.adventure'),'function');
});
test('the served page and the offline build carry the same scripts and styles, in the same order',()=>{
  const html=read('index.html'),build=require('../scripts/build-public');
  const all=re=>[...html.matchAll(re)].map(m=>'public/'+m[1]),scripts=all(/<script src="\/([\w.-]+)"><\/script>/g),styles=all(/<link rel="stylesheet" href="\/([\w.-]+)" \/>/g);
  assert.deepEqual(build.SCRIPTS.filter(f=>f!=='public/testing-tools.js'),scripts);assert.deepEqual(build.STYLES,styles);
  assert.equal(html.split('<script').length-1,scripts.length,'no script tag is written in a way the builder misses');
  // Nothing in public/ is left behind, and the parts others stand on come first.
  assert.deepEqual(fs.readdirSync(PUBLIC).filter(f=>f.endsWith('.js')&&!scripts.includes('public/'+f)),['testing-tools.js']);
  assert.deepEqual(fs.readdirSync(PUBLIC).filter(f=>f.endsWith('.css')&&!styles.includes('public/'+f)),[]);
  const at=f=>build.SCRIPTS.indexOf('public/'+f);assert.ok(at('dom.js')<at('app.js')&&at('board.js')<at('story.js')&&at('board.js')<at('town.js')&&at('party.js')<at('town.js'));
  assert.equal(build.SCRIPTS.at(-1),'public/start.js');assert.equal(build.SCRIPTS.at(-2),'public/testing-tools.js');
});
test('the offline build opens, begins and saves a story without a server',async()=>{
  const page=await openPage({offline:true});assert.equal(page.$('#coverGM'),null,'no AI to set up');
  await page.press(page.$('#titleNewBtn'));await page.press(page.$('#startCampaignBtn'));await page.press(page.$('[data-choice-id=leave-village]'));
  assert.equal(page.view.scene.id,'forest-edge');assert.equal(page.sent.length,0,'nothing left the page');assert.deepEqual(page.problems,[]);
  assert.ok([...page.local.kept.keys()].some(k=>/save:autosave$/.test(k)));
  await page.tab('settings');assert.ok(page.$('#exportSaveBtn'));assert.ok(page.$('#offlineTools'));assert.match(page.text('#settings-gm'),/has no AI/);
});
test('Combine actions use a companion\'s first name, not a title',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../src/combat.js'),'utf8');
  assert.match(src,/Combine: \$\{member\.name\.replace\(\/\^Sister \/,''\)/);
});
