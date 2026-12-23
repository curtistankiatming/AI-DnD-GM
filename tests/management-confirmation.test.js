'use strict';
// Choices that cannot be taken back ask first: the 2nd job, which lasts for the whole save, and leaving a fight.
// The real page with the real rules (tests/helpers-page.js), not a browser or a natural campaign.
const test=require('node:test'),assert=require('node:assert/strict');
const {openPage,inTown,payload}=require('./helpers-page');
const E=require('../src/engine');
const BOOK_ONE=['bell','road','marsh','bridge','archive','signal','summit','breach','beacon','trial','aftermath'];
const ready=()=>{const s=inTown({level:20,done:BOOK_ONE});Object.assign(s.player.progression.choices,{3:'x',4:'x',5:'x',6:'x',8:'x'});return s;};
const GUARDIAN={type:'specialize',specializationId:'guardian'};
async function growth(game=ready()){
  const page=await openPage({game});await page.run("window.Game.go('party',{part:'growth'})");await page.settle();
  if(page.$('[data-key="open-branch"]'))await page.press(page.$('[data-key="open-branch"]'));
  return page;
}
async function asking(){const page=await growth();await page.press(page.$('[data-option=guardian] .option-pick'));assert.equal(page.actions().length,0,'picking an option only opens it');await page.press('Become a Guardian');return page;}

test('permanent choice preview is explicit and cancellation does not send an action',async()=>{
  for(const no of ['Keep deciding','Escape']){
    const page=await asking(),asked=page.dialog(),option=page.view.progression.specializationOptions.find(o=>o.id==='guardian');
    assert.equal(page.actions().length,0);const words=page.text(asked);
    assert.match(words,/Become a Guardian\?/);assert.ok(words.includes(option.skills[0].name),'the skill it starts with');assert.match(words,/You cannot change it later/);assert.ok(words.includes(option.third)&&words.includes(option.fourth),'what it leads to is said too');
    assert.equal(asked.querySelector('button').value,'cancel');assert.equal(page.document.activeElement.value,'cancel','Enter by accident keeps the choice open');
    if(no==='Escape')await page.escape();else await page.press(no);
    assert.equal(page.actions().length,0);assert.equal(page.dialog(),null);assert.equal(page.view.progression.specialization,null);assert.ok(page.find('Become a Guardian'),'it can still be chosen');
  }
});
test('confirmed choice delegates exactly the original action once',async()=>{
  const page=await asking();await page.press('Choose Guardian');
  assert.deepEqual(page.actions(),[GUARDIAN]);assert.equal(page.view.progression.specialization,'guardian');
});
test('repeated selection while the question is open cannot queue more choices',async()=>{
  const page=await asking();await page.run("void window.Game.send({type:'specialize',specializationId:'guardian'})");await page.settle();
  assert.equal(page.$$('dialog').length,1);await page.press('Choose Guardian');assert.equal(page.actions().length,1);
});
for(const change of ['busy','state'])test('stale confirmation is ignored after '+change+' changes',async()=>{
  const page=await asking();
  if(change==='busy')page.run('window.Game.setBusy(true)');else{page.run('window').__next=payload(inTown({name:'Somebody Else',level:20,done:BOOK_ONE}));page.run('window.Game.ingest(window.__next,{played:false})');}
  await page.press('Choose Guardian');assert.equal(page.actions().length,0);
});
test('nothing opens the question while a move is under way',async()=>{
  const page=await growth();page.run('window.Game.setBusy(true)');await page.run("window.Game.send({type:'specialize',specializationId:'guardian'})");
  assert.equal(page.dialog(),null);assert.equal(page.actions().length,0);
});
test('in a fight the choice can be read but not made',async()=>{
  const page=await growth(E.resolveAction(ready(),{type:'practice'},()=>.5).state);
  await page.press(page.$('[data-option=guardian] .option-pick'));assert.match(page.text('[data-option=guardian]'),/Finish the fight first/);assert.equal(page.find(/^Become a/),null);
});
test('unavailable specialization still goes to the original authoritative rejection',async()=>{
  const page=await growth();await page.run("window.Game.send({type:'specialize',specializationId:'missing'})");await page.settle();
  assert.deepEqual(page.actions(),[{type:'specialize',specializationId:'missing'}]);assert.equal(page.$('#sessionDecision'),null);assert.equal(page.view.progression.specialization,null);
});

test('retreat asks first: only the plain yes leaves the fight',async()=>{
  const game=E.resolveAction(inTown(),{type:'practice'},()=>.5).state;
  for(const answer of ['Keep fighting','Escape','Retreat']){
    const page=await openPage({game});await page.press(page.$('[data-action-id=retreat]'));
    assert.match(page.text(page.dialog()),/Retreat from this fight\?/);assert.equal(page.actions().length,0);assert.equal(page.document.activeElement.value,'cancel');
    if(answer==='Escape')await page.escape();else await page.press(answer);
    assert.equal(page.actions().filter(a=>a.actionId==='retreat').length,answer==='Retreat'?1:0,answer);assert.equal(Boolean(page.view.combat?.active),answer!=='Retreat');
  }
});
test('unrelated moves are not held up by a question',async()=>{
  const page=await openPage({game:E.resolveAction(inTown(),{type:'practice'},()=>.5).state});
  await page.press(page.$('#fightEndTurn'));assert.deepEqual(page.actions(),[{type:'combat',actionId:'end-turn'}]);assert.equal(page.$('#sessionDecision'),null);
});
test('a companion’s way of settling their request is asked about once more on the party page',async()=>{
  const game=inTown({done:['bell','road','marsh']});const quest=E.buildView(game).world.personal[0];game.world.personal[quest.companionId]={started:true};
  for(const q of Object.values(require('../src/expansion').QUESTS))if(E.buildView(game).world.personal[0].canResolve)break;else game.world.completed[q.id]={xp:0,gold:0,quality:'force',day:1};
  const page=await openPage({game});await page.tab('party');await page.press(page.$('#party-'+quest.companionId));
  await page.press(page.$('[data-settle=watchful]'));assert.match(page.text(page.dialog()),/for good/);await page.escape();assert.equal(page.actions().length,0);
});
