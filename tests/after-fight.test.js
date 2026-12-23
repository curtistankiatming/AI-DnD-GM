'use strict';
// The page after a fight, the side stories told in plain words, and the small answers for play without an AI game master.
const test=require('node:test');const assert=require('node:assert/strict');
const E=require('../src/engine'),N=require('../src/narrator'),Chat=require('../src/chat-runtime'),Glossary=require('../src/glossary'),Decisions=require('../src/decisions'),Passage=require('../public/passage'),Places=require('../public/places');
const {chooseAction}=require('./player-policy');
const {openPage}=require('./helpers-page');
const newGame=()=>E.createNewGame({name:'Aster',classId:'fighter'});
const seeded=(seed)=>()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
const move=(state,action,rng)=>E.resolveAction(state,action,rng);
// Walks into the first fight of the game and plays it to its end, one side made weak so that it ends quickly.
function fought({weak='enemy',last=null,rng=seeded(7)}={}){
  let s=E.createNewGame({name:'Aster',classId:'fighter'}),m={};
  s.story.nodeId='forest-edge';s=move(s,{type:'story-choice',choiceId:E.buildView(s).scene.choices.find(c=>/road/i.test(c.label)).id},rng).state;
  assert.ok(s.combat,'the ambush starts');const name=s.combat.name;
  for(let i=0;i<60;i++){
    for(const a of s.combat.actors)if(a.team===weak){a.hp=Math.min(a.hp,1);}else a.ac=30;
    const out=move(s,last||chooseAction(E.buildView(s),m),rng);if(!out.state.combat)return {...out,before:s,name};s=out.state;
  }
  throw new Error('the fight never ended');
}
const page=(out,gained={})=>{const v=E.buildView(out.state),text=N.deterministicFallback(out.state,v,{type:'combat'},out.events,out.result);return Passage.compose({text,events:out.events,lastOutcome:v.scene.lastOutcome,heading:`${v.scene.act}: ${v.scene.title}`,fight:out.result.fight,gained});};

test('a won fight ends in one strip: no blow is read out again, and the story goes on under it',()=>{
  const out=fought(),p=page(out,{xp:78,gold:0});
  assert.equal(out.result.fight.name,out.name);assert.ok(['victory','objective'].includes(out.result.fight.result));
  assert.equal(p.fight.won,true);assert.equal(p.fight.title,'Victory');assert.equal(p.fight.xp,78);assert.ok(p.fight.loot.some(x=>x.name==='Potion of Healing'));
  assert.deepEqual(p.rolls,[]);assert.doesNotMatch(JSON.stringify(p),/ dealt | vs AC|unconscious|\+70 XP/);
  assert.match(p.lines[0].narration,/The last goblin runs off/);
  assert.doesNotMatch(out.state.lastNarration||'',/undefined/);
});
test('leaving a fight says what it cost in one sentence, and does not describe the town again',()=>{
  const out=fought({last:{type:'combat',actionId:'retreat'}}),p=page(out,{gold:-2,place:'Briarwatch'});
  assert.equal(out.result.fight.result,'retreat');assert.equal(p.fight.won,false);assert.equal(p.fight.title,'You got away');
  assert.equal(p.lines.length,1);assert.match(p.lines[0].narration,/^You are back in Briarwatch\. Getting away cost you 2 gold\. You keep everything else\./);
});
test('losing an early fight is told where it was fought, not beneath the bell',()=>{
  const s=E.createNewGame({classId:'fighter'});s.world.activeQuest='bell';s.world.failedEncounter='road-ambush';E.enterNode(s,'defeat',[]);
  const v=E.buildView(s);assert.equal(v.scene.title,'The party falls');assert.equal(v.scene.lastOutcome.title,'The party falls');assert.equal(v.scene.location,'Bell Road Ambush Site');assert.doesNotMatch([v.scene.opening,v.scene.objective,...v.scene.choices.map(c=>c.label+c.description)].join(' '),/\bwards?\b|Sable|bell keeps/i);
  assert.equal(Places.place(v).scene,'forest');
  s.world.failedEncounter='finale-full';E.enterNode(s,'defeat',[]);assert.equal(E.buildView(s).scene.title,'The Bell Keeps Tolling');assert.equal(Places.place(E.buildView(s)).scene,'bellvault');
});
test('a bounty and practice come home without the town being told all over again',()=>{
  const events=[{type:'damage',text:'Mace dealt 8 damage to Golem.'},{type:'reward',tone:'good',text:'Bounty claimed (hard battle): 206 gold. No more XP for now: bounties take a hero to level 20; AI adventures or the next book go further.'},{type:'item',tone:'good',text:"You receive Slag Golem's Core (Legendary). Equip in the accessory slot."}];
  const p=Passage.compose({text:'A mining town built in steps.',events,lastOutcome:{text:'A mining town built in steps.'},fight:{name:'Bounty: Slag Golem',result:'victory',kind:'bounty',from:1},gained:{gold:206,place:'Cinder Fold'}});
  assert.equal(p.fight.title,'Bounty claimed');assert.deepEqual(p.fight.loot,[{name:"Slag Golem's Core",rarity:'legendary',count:1}]);
  assert.deepEqual(p.lines,[{narration:'You are back in Cinder Fold, and the board pays what it promised. Bounties take a hero to level 20; AI adventures or the next book go further.'}]);assert.deepEqual(p.notes,[]);
  const q=Passage.compose({text:'Highpass.',events:[{type:'practice',text:'Practice is over.'}],lastOutcome:{text:'Highpass.'},fight:{name:'The Echo Court: practice',result:'practice',kind:'practice',from:0}});
  assert.equal(q.fight.title,'Practice is over');assert.match(q.lines[0].narration,/as they were before/);
});
test('an enemy that resists is bad news, and one that fails to is good news',()=>{
  const save=(tone,total)=>({type:'roll',tone,text:'Slag Golem Dexterity save: d20 14 +1 = 15 vs DC 17 — failed.',roll:{natural:14,rolls:[14],mode:'normal',bonus:1,total,dc:17}});
  const foes=['Slag Golem'];const [failed]=Passage.compose({events:[save('good',15)],foes}).rolls,[held]=Passage.compose({events:[save('bad',18)],foes}).rolls;
  assert.equal(failed.tone,'good');assert.equal(failed.word,'Failure');assert.equal(held.tone,'bad');assert.equal(held.word,'Success');assert.equal(failed.what,'Dexterity save');assert.equal(failed.who,'Slag');
});

test('a side story shows the odds of each step and tells its rolls like any other check',()=>{
  let s=E.resolveAction(newGame(),{type:'road',optionId:'start'},()=>.5).state;
  const o=E.buildView(s).chat.road.options.find(x=>x.id==='inspect');assert.ok(o.check.probability>0&&o.check.probability<=100);assert.equal(o.check.skill,'Investigation');assert.doesNotMatch(o.about,/DC|d20/);
  const out=E.resolveAction(s,{type:'road',optionId:'inspect'},()=>.99),roll=Passage.compose({text:out.result.outcomeText,events:out.events}).rolls[0];
  assert.equal(roll.what,'Investigation');assert.equal(roll.hero,true);assert.equal(roll.word,'Success');
  for(const known of [E.buildView(out.state).chat.road.known,out.result.outcomeText])assert.doesNotMatch(JSON.stringify(known),/\bDC\b|trust \d|verified|delay is/i);
});

test('questions about the rules are answered without an AI, beside the box and not in place of the page',async()=>{
  assert.match(Glossary.answer('What is armour?'),/how hard someone is to hit/);assert.match(Glossary.answer('how does advantage work'),/two twenty-sided dice/);
  for(const other of ['What happened at the bell?','What armour does Orin wear?','I open the door','What should I do next?'])assert.equal(Glossary.answer(other),null,other);
  const s=newGame();s.lastNarration='The square is quiet.';
  for(const request of [{mode:'question',text:'What are hit dice?'},{mode:'action',text:'What are hit dice?'}]){const out=await Chat.resolveChat(s,request);assert.match(out.narration.text,/short rest/);assert.equal(out.narration.receipt,true);assert.equal(out.state.lastNarration,'The square is quiet.');}
  const off=await Chat.resolveChat(s,{mode:'action',text:'I sing to the bell'});assert.match(off.narration.text,/only knows the choices on the page/);assert.equal(off.state.lastNarration,'The square is quiet.');
});
test('the answer stands under the message box, which closes on Escape and keeps a half-written message',async()=>{
  const page=await openPage({game:newGame()}),pages=page.game.pages.length;
  await page.press(page.$('#openComposerBtn'));await page.type('#actionInput','What is armour?');await page.press(page.$('#actionSubmitBtn'));
  assert.match(page.text('#adventureComposer .receipt'),/What is armour\?.*how hard someone is to hit/);assert.equal(page.game.pages.length,pages,'the page being read is still the page');
  await page.type('#actionInput','Half a thought');await page.press(page.$('#closeComposerBtn'));
  assert.ok(page.$('#actionInput').hidden);assert.match(page.text('#openComposerBtn'),/Go on with your message/);
  await page.press(page.$('#openComposerBtn'));assert.equal(page.$('#actionInput').value,'Half a thought');
});
test('one of the listed choices, typed out, is asked back on the page with its odds',async()=>{
  const page=await openPage({game:newGame()}),pages=page.game.pages.length,c=page.view.scene.choices.find(x=>x.check&&!x.locked);
  await page.press(page.$('#openComposerBtn'));await page.type('#actionInput',c.label);await page.press(page.$('#actionSubmitBtn'));
  assert.equal(page.game.pages.length,pages);assert.ok(page.text('#chatPending').includes(`${c.check.probability}`));assert.doesNotMatch(page.text('#workspace-adventure'),/You could:|anything else you mentioned/);
});
test('the song, the journal and the storyteller read a decision the same way',()=>{
  const quest={id:'x',decisions:[{id:'a',flag:'f'},{id:'b',flag:'f'},{id:'c',flag:'g'}]};
  assert.deepEqual(Decisions.taken({story:{flags:{f:true},completedChoices:{'q-x-after':['b']}}},quest).map(d=>d.id),['b']);
  assert.deepEqual(Decisions.taken({story:{flags:{f:true}}},quest).map(d=>d.id),['a'],'an older save kept only the flag: one answer for it');
});
test('an unclear message on the Lantern Road is answered beside the box, in plain words',async()=>{
  const s=E.resolveAction(newGame(),{type:'road',optionId:'start'},()=>.5).state;s.lastNarration='Tamsin waits.';
  for(const text of ['I do not repair the wagon','I repair the wagon and then depart','Could I repair the wheel?']){
    const out=await Chat.resolveChat(s,{mode:'action',text});assert.equal(out.narration.receipt,true,text);assert.equal(out.state.lastNarration,'Tamsin waits.');assert.equal(out.state.chat.pending,null);assert.doesNotMatch(out.narration.text,/approach|mode|proposal/i);
  }
  const known=(await Chat.resolveChat(s,{mode:'question',text:'What about the axle?'})).narration.text;assert.doesNotMatch(known,/Verified|trust: |delay/i);
});
test('a preference can be forgotten again in the browser edition',()=>{
  const kept=new Map(),c=require('../src/public-preview').createClient({get length(){return kept.size;},key:i=>[...kept.keys()][i],getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)});
  c.storage.setItem('tip','seen');assert.equal(c.storage.getItem('tip'),'seen');c.storage.removeItem('tip');assert.equal(c.storage.getItem('tip'),null);
});
