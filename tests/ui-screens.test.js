'use strict';
// What the town, the party page and a fight must offer and must say, read from the real pages with the real rules
// behind them (tests/helpers-page.js). The frame and the story page are in ui-handlers.test.js.
const test=require('node:test'),assert=require('node:assert/strict');
const {openPage,inTown,payload}=require('./helpers-page');
const E=require('../src/engine'),D=require('../src/director'),{ITEMS}=require('../src/content');
const draft=require('./fixtures/director-draft');
const rows=page=>page.$$('[data-row]').filter(n=>!n.hiddenHere),row=(page,key)=>rows(page).find(n=>n.dataset.row===key);
const place=async(page,name)=>{if(page.game.current!=='prepare')await page.tab('prepare');await page.press(new RegExp('^'+name+':'));};
// A save with an adventure on the board that the AI wrote.
function written(){const s=inTown({level:12,gold:3000,done:['bell','road','marsh','bridge','archive']}),{state}=E.resolveAction(s,{type:'director-commission',draft:draft()});return {state,quest:E.buildView(state).world.quests.find(q=>q.generated)};}
const fightWith=(conditions={})=>{const {state}=E.resolveAction(inTown(),{type:'practice'},()=>.5);for(const [who,list] of Object.entries(conditions))state.combat.actors.find(a=>a.id===who||a.team===who).conditions=list;return state;};

// ---------------------------------------------------------------- what can be set out on
for(const [where,open] of [['the story page',async()=>{}],['the notice board',page=>place(page,'Notice board')]])
  test(`an AI adventure offers its difficulty beside Set out on ${where}, and the answer stands there too`,async()=>{
    const {state,quest}=written(),page=await openPage({game:state}),key='quest-'+quest.id;await open(page);
    const deed=()=>row(page,key),names=page.names(deed());
    assert.ok(names.includes(`Set out: ${quest.name}`));for(const t of ['Normal','Hard','Heroic'])assert.ok(names.includes(t),t);
    assert.equal(page.text(deed().querySelector('.adventure-tier [aria-pressed=true]')),'Normal');
    await page.press('Hard',deed());
    assert.deepEqual(page.actions(),[{type:'adventure-tier',questId:quest.id,tier:'hard'}]);
    assert.equal(page.text(deed().querySelector('.adventure-tier [aria-pressed=true]')),'Hard');
    const now=page.view.world.quests.find(q=>q.id===quest.id);assert.ok(now.reward.xp>quest.reward.xp);
    assert.match(page.text(deed().querySelector('.receipt')),new RegExp(`Set to Hard.*${now.reward.xp.toLocaleString('en-US')} XP`));
    assert.equal(page.$$('.receipt').length,1);assert.equal(page.state.lastNarration,'The square is quiet.');
    await page.press('Hard',deed());assert.equal(page.actions().length,1,'the difficulty that is set already asks for nothing');
  });
test('the difficulty of a trial is not the player’s to choose, and neither is one that is under way',async()=>{
  const {state,quest}=written(),page=await openPage({game:E.resolveAction(state,{type:'depart',questId:quest.id}).state});await page.tab('prepare');
  assert.equal(page.$$('.adventure-tier').length,0,'nothing to press while the adventure runs');
  const s=inTown({level:40,done:['bell','road','marsh','bridge','archive']});s.player.progression.specialization='guardian';
  const trial=await openPage({game:s}),offer=()=>row(trial,'trial');assert.match(trial.text(offer()),/Level 40, always hard/i);
  const out=D.commissionTrial(s,null,[]);assert.equal(out.ok,true);
  const taken=await openPage({game:s});assert.match(taken.text(row(taken,'quest-'+out.questId)),/A trial is always hard/i);assert.equal(taken.$$('.adventure-tier').length,0);
});
test('a bounty is offered under the story and on the notice board, with what it pays and costs, and not before the bell is solved',async()=>{
  for(const open of [async()=>{},page=>place(page,'Notice board')]){
    const page=await openPage({game:inTown()});await open(page);const {bounty}=page.view.world,deed=row(page,'bounty');
    const words=page.text(deed);for(const part of [`Level ${bounty.level}`,bounty.name,`${bounty.reward.gold} gold`,`costs ${bounty.loss} gold`])assert.ok(words.includes(part),part);
    await page.press('Take the bounty',deed);assert.deepEqual(page.actions(),[{type:'bounty'}]);assert.equal(page.view.combat.active,true);assert.equal(page.game.current,'adventure','the fight is shown at once');
  }
  const early=await openPage({game:inTown({done:[],level:1})});assert.equal(row(early,'bounty'),undefined);await place(early,'Notice board');assert.equal(row(early,'bounty'),undefined);
});
test('a chapter above the hero says before Set out how much harder it is, in the numbers the fight will use',async()=>{
  const page=await openPage({game:inTown({level:2,done:['bell','road','marsh','bridge','archive','signal','summit'],town:'highpass'})});
  const quest=page.view.world.quests.find(q=>q.underSteps);assert.ok(quest,'the fixture has a chapter above the hero');
  const words=page.text(row(page,'quest-'+quest.id));
  assert.match(words,new RegExp(`${quest.underBy} levels under`));assert.match(words,new RegExp(`\\+${quest.underSteps} to hit and ${quest.underSteps*10}% more damage`));assert.match(words,new RegExp(`checks are ${quest.underChecks??quest.underSteps} harder`));
  assert.match(words,/Bounties help you catch up/);
});
test('the notice board says what is missing before the party leaves, and leads to the place that mends it',async()=>{
  const s=inTown();s.player.hp=5;s.player.inventory=s.player.inventory.filter(i=>i.itemId!=='healing-potion');const page=await openPage({game:s});await place(page,'Notice board');
  assert.match(page.text('#readinessPanel'),/You are hurt.*Nobody carries a healing potion/);
  await page.press('Go to the inn');assert.equal(page.$('#worldPanel').dataset.place,'inn');
});

// ---------------------------------------------------------------- answers beside the press
const kept='The square is quiet.';
function answered(page,key,action,words){
  const at=row(page,key);assert.ok(at,`the row ${key} is still there`);assert.deepEqual(page.actions(),[action]);
  assert.match(page.text(at.querySelector('.receipt')),words);assert.equal(page.$$('.receipt').length,1);assert.equal(page.state.lastNarration,kept);
}
test('a night at the inn, a blessing and a purchase answer in their own row and leave the story as it was',async()=>{
  const hurt=inTown();hurt.player.hp=5;let page=await openPage({game:hurt});await place(page,'Inn and shrine');
  await page.press(/^Sleep here/);answered(page,'service-civic-rest',{type:'town-service',serviceId:'civic-rest'},/Everyone slept well/);assert.equal(page.view.player.hp,page.view.player.maxHp);
  page.sent.length=0;await page.press(/^Bless yourself/);answered(page,'service-blessing',{type:'town-service',serviceId:'blessing',targetId:'player'},/You are blessed/);
  page=await openPage({game:inTown()});await place(page,'Outfitter');await page.press(/^Buy, .*: Potion of Healing$/);answered(page,'good-healing-potion',{type:'buy',market:'town',itemId:'healing-potion',quantity:1},/Bought for 15 gold\. You have 2 now/);
  await page.tab('adventure');assert.match(page.text('#narrationCard'),/The square is quiet/);assert.equal(page.$$('.receipt').length,0,'an old answer does not follow the player to another page');
});
test('the inn promises the temporary health that it then gives',async()=>{
  for(const level of [5,25]){
    const page=await openPage({game:inTown({level})});await place(page,'Inn and shrine');
    const said=Number(/wake with (\d+) extra health/.exec(page.text(row(page,'service-inn')))[1]);
    await page.press(/^Take the rooms/);assert.equal(page.view.player.temporaryHp,said,`level ${level}`);assert.match(page.text('.receipt'),new RegExp(`${said} extra health each`));
  }
});
test('what was bought can be put on in the shop: the comparison comes true and the story stays as it was',async()=>{
  const page=await openPage({game:inTown()});await place(page,'Outfitter');const maren=()=>page.view.party.find(a=>/Maren/.test(a.name)),before=maren().ac;
  const at=()=>row(page,'good-studded-leather'),promised=Number(/Best for Maren: \+(\d+) armour/.exec(page.text(at()))[1]);
  await page.press(/^Buy, .*: Studded Leather$/);page.sent.length=0;await page.press('Give it to Maren',at());
  answered(page,'good-studded-leather',{type:'equip',itemId:'studded-leather',actorId:maren().id},/Maren wears it now\. The .+ is back in the pack/);assert.equal(maren().ac-before,promised);
});
test('a refused purchase says why and takes nothing',async()=>{
  const page=await openPage({game:inTown({gold:20}),routes:{'/api/action':body=>({...payload(body.state),result:{ok:false,error:'The shelf is empty.'},narration:{text:'The shelf is empty.',source:'deterministic',model:null}})}});
  await place(page,'Outfitter');await page.press(/^Buy, .*: Potion of Healing$/);
  assert.equal(page.view.player.gold,20);assert.match(page.text('#toastRegion')+page.text('main'),/The shelf is empty/);assert.equal(page.state.lastNarration,kept);assert.doesNotMatch(page.text('main'),/Bought/);
});

// ---------------------------------------------------------------- the shop
test('goods show their price, what they do, how rare they are and how much gold is missing',async()=>{
  const page=await openPage({game:inTown({gold:30})});await place(page,'Outfitter');await page.press(/^All/);
  for(const good of page.view.world.shop.filter(i=>!page.$(`[data-row="good-${i.id}"]`).hiddenHere)){
    const at=row(page,'good-'+good.id),words=page.text(at);
    assert.ok(words.startsWith(good.name),good.name);
    if(good.rarity!=='Common')assert.ok(words.includes(good.rarity),`${good.name} says ${good.rarity}`);
    if(good.stock<1)continue;
    const buy=page.find(new RegExp(`^Buy, .*: ${good.name.replace(/[^\w ]/g,'.')}$`),at);assert.match(page.text(buy),new RegExp(`${good.price.toLocaleString('en-US')} gold`));
    assert.equal(buy.disabled,good.price>30,good.name);if(good.price>30)assert.ok(words.includes(`${good.price-30} gold short`),good.name);
  }
});
test('gear that nobody in the party can use says so, and for whom it is',async()=>{
  // Levels are checked in book-four-release.test.js; here it is the class and the ability.
  const page=await openPage({game:inTown({gold:5000})});await place(page,'Outfitter');await page.press(/^All/);
  const later=page.view.world.shop.filter(i=>i.comparisons?.length&&i.comparisons.every(c=>c.unmet));assert.ok(later.length>1);
  const fold=page.$('[data-shop-group=later]');assert.equal(fold.open,false,'out of the way until it is asked for');fold.querySelector('summary').click();await page.settle();
  for(const item of later){const words=page.text(row(page,'good-'+item.id));assert.match(words,/Nobody (?:with you )?can use this yet|Only an? /);for(const need of item.requires.split(/ · |, | or /))assert.ok(words.includes(need),`${item.name} is for ${item.requires}: ${words}`);}
});
test('something useful or rare is only sold on a second press, and the first press lands on Keep it',async()=>{
  const s=inTown();s.player.inventory.push({itemId:'studded-leather',quantity:1});const page=await openPage({game:s});await place(page,'Storage');
  await page.press(/^Sell, .*: Studded Leather$/);assert.equal(page.actions().length,0);const at=()=>row(page,'spare-studded-leather');
  assert.match(page.text(at()),/would do better with this/);assert.equal(page.text(page.document.activeElement),'Keep it','a hasty second press sells nothing');
  await page.press('Keep it');assert.equal(page.actions().length,0);
  await page.press(/^Sell, .*: Studded Leather$/);await page.press(/^Sell it, .*: Studded Leather$/);assert.deepEqual(page.actions(),[{type:'sell',market:'town',itemId:'studded-leather',quantity:1}]);assert.equal(page.state.player.inventory.some(i=>i.itemId==='studded-leather'),false);
});
test('items: averages, and plain words for every thing in the game',async()=>{
  const items=(await openPage({game:inTown()})).run('window.BriarwatchItems');
  for(const [dice,mean] of [['1d10+7',12.5],['2d6−1',6],['d4',2.5],['1d8 + 1d6',8]])assert.equal(items.average(dice),mean,dice);
  for(const item of Object.values(ITEMS)){
    const lines=[...items.effects(item)];assert.ok(lines.length,item.id);
    for(const l of lines){assert.ok(l.trim(),item.id);assert.doesNotMatch(l,/undefined|NaN|null|\bAC\b|\bDC\b/,`${item.id}: ${l}`);}
    // The numbers are the engine's own.
    const words=lines.join('; ');if(item.weapon&&item.damageBonus)assert.ok(words.includes(`${item.weapon.damage}+${item.damageBonus}`),`${item.id}: ${words}`);
    if(item.armor)assert.ok(words.includes(`Armour ${item.armor.base}`),`${item.id}: ${words}`);
  }
});
test('who gains by a thing is worked out from the numbers it changes for them',async()=>{
  const page=await openPage({game:inTown({gold:900})}),items=page.run('window.BriarwatchItems');let seen=0;
  for(const item of page.view.world.shop.filter(i=>i.comparisons?.length))for(const w of items.who(item)){
    const c=item.comparisons.find(x=>x.actorId===w.member.id),ac=c.acAfter-c.acBefore,line=[...w.lines].map(l=>l.text).find(t=>/^[+−-]\d+ armour$/.test(t));
    assert.equal(w.can,!c.unmet);if(ac){seen++;assert.equal(Number(line?.replace('−','-').split(' ')[0]),ac,item.id);assert.equal([...w.lines].find(l=>l.text===line).tone,ac>0?'good':'bad');}else assert.equal(line,undefined,item.id);
  }
  assert.ok(seen>2);
});

// ---------------------------------------------------------------- a fight
test('what works on someone is marked good or bad from the party’s side',async()=>{
  const page=await openPage({game:fightWith({enemy:[{id:'weakened',name:'Weakened',rounds:2}],player:[{id:'guarded',name:'Guarded',rounds:1},{id:'poisoned',name:'Poisoned',rounds:2}]})});
  const tone=word=>page.$$('.chip').find(c=>page.text(c).startsWith(word)).dataset.tone;
  assert.equal(tone('Weakened'),'good','bad for an enemy is good for the party');assert.equal(tone('Guarded'),'good');assert.equal(tone('Poisoned'),'bad');
  await page.press(/^Rowan: Guarded/);assert.match(page.text(page.dialog()),/Guarded.*\+2 armour/);
});
test('a fight can be talked in: Do, Say and Ask are one press away, and the town keeps its name',async()=>{
  const page=await openPage({game:fightWith()});assert.equal(page.text('#nav-prepare'),'Town');
  await page.press('Say or ask something');assert.deepEqual(page.$$('#messageModes [role=radio]').map(b=>page.text(b)),['Do','Say','Ask']);assert.ok(page.$('#actionInput'));
});
test('every move of a fight is on the page, and pressing one sends that move with its target',async()=>{
  const page=await openPage({game:fightWith()}),ids=page.view.combat.actions?.filter(a=>!a.disabled).map(a=>a.id)||[];
  assert.ok(ids.length>3);const enemy=page.view.combat.actors.find(a=>a.team==='enemy');
  await page.press(/^Attack /,page.$('main'));const [action]=page.actions();assert.equal(action.type,'combat');assert.ok(ids.includes(action.actionId));assert.equal(action.targetId,enemy.id);
});
test('town pages say so when a fight is on, and offer the way back to it',async()=>{
  const page=await openPage({game:fightWith()});await page.tab('prepare');assert.match(page.text('#worldPanel'),/middle of a fight/);
  await page.press('Back to the fight');assert.equal(page.game.current,'adventure');
});

// ---------------------------------------------------------------- every page, every size
for(const phone of [false,true])test(`every page and every place in town can be opened${phone?' on a phone':''} without a script error`,async()=>{
  const page=await openPage({game:inTown({level:8,done:['bell','road','marsh']}),phone});
  for(const id of ['adventure','party','journal','prepare','settings']){await page.tab(id);assert.equal(page.$('#workspace-'+id).hidden,false,id);assert.ok(page.text('#workspace-'+id).length>40,id);for(const other of ['adventure','party','journal','prepare','settings'])if(other!==id)assert.equal(page.$('#workspace-'+other).hidden,true);}
  await page.tab('prepare');for(const door of page.$$('#preparationCategories button')){await page.press(door);assert.ok(page.text('#placeTitle'));}
  for(const id of ['adventure','party','journal','prepare','settings']){await page.tab(id);assert.doesNotMatch(page.text('main'),/undefined|NaN|\[object|null\b/,id);}
  assert.deepEqual(page.problems,[]);
  const ids=page.$$('[id]').map(n=>n.id);assert.deepEqual(ids.filter((x,i)=>ids.indexOf(x)!==i),[],'an id belongs to one element');
  assert.deepEqual(page.$$('button').filter(b=>!b.hiddenHere&&!page.names(b.parentNode).join('').trim()).map(b=>b.id||b.className),[],'every button has a name');
});
