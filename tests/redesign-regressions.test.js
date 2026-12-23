'use strict';
// Faults that the rewrite of the interface brought to light in the rules and the texts behind it. Each test failed on
// the code before it, except where a comment says that it guards something new.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),net=require('node:net'),{spawn}=require('node:child_process');
const E=require('../src/engine'),N=require('../src/narrator'),J=require('../src/journal'),X=require('../src/expansion'),Passage=require('../public/passage');
const {createClient}=require('../src/public-preview');
const {inTown}=require('./helpers-page');
const clone=x=>JSON.parse(JSON.stringify(x)),kept='The square is quiet.';
const move=(state,action,die=.5)=>{const out=E.resolveAction(state,action,()=>die);assert.equal(out.result.ok,true,`${action.type}: ${out.result.error}`);return out;};
const disk=()=>{const kept=new Map();return {get length(){return kept.size;},key:i=>[...kept.keys()][i]??null,getItem:k=>kept.get(k)??null,setItem:(k,v)=>void kept.set(k,String(v)),removeItem:k=>void kept.delete(k)};};
const post=(client,route,body)=>client.request(route,{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
const hurt=(options={})=>{const s=inTown(options);s.player.hp=5;s.player.inventory.push({itemId:'studded-leather',quantity:1});return s;};

// ---------------------------------------------------------------- the journal
// Every decision of the written chapters, taken in one save.
function decided(party){
  let s=inTown({level:70,done:['bell',...Object.keys(X.QUESTS)]});if(party.includes('nessa'))s=move(s,{type:'recruit',companionId:'nessa'}).state;s.party=s.party.filter(m=>party.includes(m.id));
  for(const q of Object.values(X.QUESTS))for(const d of q.decisions||[])s.story.flags[d.flag]=true;
  return J.sync(s).facts.filter(f=>f.id.startsWith('decision:'));
}
test('what a decision led to reads as text in the journal, never as a data structure',()=>{
  const facts=decided(['orin','maren','nessa']);assert.ok(facts.length>40);
  for(const f of facts){assert.equal(typeof f.text,'string',f.id);assert.ok(f.text.trim(),f.id);assert.doesNotMatch(f.text,/\[object|undefined|"narrate"/,f.id);if(f.lines)assert.ok(f.lines.every(l=>l.narration||l.speaker&&l.text),f.id);}
});
test('the journal tells only the lines of a decision that apply to this save',()=>{
  const told=party=>decided(party).find(f=>f.id==='decision:keeper:keep').text;
  // One of these two is written for a party with Orin in it, the other for one without him.
  const both=told(['orin','maren']),alone=told(['maren']);
  assert.match(both,/Orin: Good\. That's evidence/);assert.match(both,/Maren: So does the lower town's lamps/);assert.doesNotMatch(both,/Evidence keeps, I suppose/);
  assert.doesNotMatch(alone,/Orin:/);assert.match(alone,/Maren: Evidence keeps, I suppose/);assert.doesNotMatch(alone,/So does the lower town's lamps/);
});
test('the journal keeps the one decision that was taken at the end of a chapter',()=>{
  // Some chapters give two or three of their answers the same flag.
  const end=(id,choiceId,party,level)=>{
    const all=Object.keys(X.QUESTS);let s=inTown({level,done:['bell',...all.slice(0,all.indexOf(id))]});s=move(s,{type:'recruit',companionId:'nessa'}).state;s.party=s.party.filter(m=>party.includes(m.id));
    Object.assign(s.world,{activeQuest:id,onExpedition:true});s.story.nodeId=`q-${id}-after`;
    return J.sync(move(s,{type:'story-choice',choiceId}).state).facts.filter(f=>f.id.startsWith(`decision:${id}:`)).map(f=>f.id);
  };
  assert.deepEqual(end('marsh','council',['orin','maren'],9),['decision:marsh:council']);
  assert.deepEqual(end('trial','companions',['orin','maren'],19),['decision:trial:companions'],'one oath is sworn, not three');
  assert.deepEqual(end('b4-signal','signal',['orin','maren','nessa'],70),['decision:b4-signal:signal'],'Nessa kept the signal, so she was there');
});
test('the journal never speaks of rules, rewards or records to the player',()=>{
  const s=inTown({level:70,done:['bell',...Object.keys(X.QUESTS)]}),j=J.sync(s);
  for(const list of [j.completed,j.leads,j.relationships])for(const x of list)assert.doesNotMatch(x.text,/already accounted for|as recorded|has already been recorded|objective reward|confirmed adventure choices/,x.id);
});

// ---------------------------------------------------------------- the first book
function vault(){const s=inTown({level:3,done:[]});s.story.nodeId='bell-vault';s.world.activeQuest='bell';s.world.onExpedition=true;s.player.inventory.push({itemId:'warden-ledger',quantity:1});s.story.clues.push('sable-payments');return E.normalizeIncomingState(s);}
function finish(state,choiceId){
  let out=move(state,{type:'story-choice',choiceId},.99);
  for(let i=0;out.state.combat?.active&&i<60;i++){
    for(const a of out.state.combat.actors)if(a.team==='enemy')a.hp=Math.min(a.hp,1);
    const {combat}=E.buildView(out.state),blow=combat.actions.find(a=>!a.disabled&&/^attack|weapon/i.test(a.id)),foe=combat.actors.find(a=>a.team==='enemy'&&a.hp>0);
    out=move(out.state,blow?{type:'combat',actionId:blow.id,targetId:foe.id}:{type:'combat',actionId:'end-turn'},.95);
  }
  return out;
}
test('Book One settled by turning Sable’s followers is remembered as settled without a fight',()=>{
  const turned=finish(vault(),'expose-sable');assert.equal(turned.state.combat,null);assert.equal(turned.state.story.flags.cultDefects,true);
  const {state}=move(turned.state,{type:'story-choice',choiceId:'report-bell'});assert.equal(state.world.completed.bell.quality,'peaceful');assert.equal(state.world.completed.bell.method,'peace');
  assert.match(J.sync(state).completed.find(c=>c.id==='quest:bell').text,/without a fight/i);
  const fought=move(finish(vault(),'attack-final').state,{type:'story-choice',choiceId:'report-bell'}).state;assert.equal(fought.world.completed.bell.quality,'force');
});
test('the scene that a won fight leads into is told when the AI is off',()=>{
  const {state,events}=finish(vault(),'attack-final');assert.equal(state.story.nodeId,'ending');
  const text=N.deterministicFallback(state,E.buildView(state),{type:'combat'},events);
  assert.match(text,/\+220 XP/,'what the fight brought');assert.doesNotMatch(text,/ dealt |unconscious| vs /,'not every blow again');assert.match(text,/The immediate threat beneath Briarwatch has ended/,'and what comes after them');
});

// ---------------------------------------------------------------- moves that are not a page of the story
const RECEIPTS=[['buying',{type:'buy',market:'town',itemId:'healing-potion',quantity:1}],['selling',{type:'sell',market:'town',itemId:'healing-potion',quantity:1}],['equipping',{type:'equip',itemId:'studded-leather',actorId:'player'}],['sleeping',{type:'town-service',serviceId:'civic-rest'}],
  ['drinking a potion',{type:'use-item',itemId:'healing-potion',targetId:'player'}],['storing',{type:'store',itemId:'silk-rope'}],['saving Inspiration',{type:'prepare-inspiration'}],['changing who rolls',{type:'check-roller',roller:'hero'}]];
for(const [name,action] of RECEIPTS)test(`${name} answers with a receipt and leaves the page being read as it was, with the server and offline`,async()=>{
  const start=hurt();start.player.inspiration=1;const {state,events,result}=move(clone(start),action);
  // The server narrates with N.narrate. An AI that is on is not asked about such a move.
  const ai={narrationEnabled:async()=>true,narrate:async()=>assert.fail('a receipt is not a page to write')};
  const told=await N.narrate(state,E.buildView(state),action,events,result,ai);
  assert.equal(told.receipt,true);assert.ok(told.text.trim());assert.notEqual(told.text,kept);assert.equal(state.lastNarration,kept);
  const out=await post(createClient(disk(),{},()=>.5),'/api/action',{state:start,action});
  assert.equal(out.result.ok,true);assert.equal(out.narration.receipt,true);assert.equal(out.narration.text,told.text);assert.equal(out.state.lastNarration,kept);
});
// A guard, not a fault: the change above must not reach the story.
test('a page of the story is not a receipt: it takes the place of the one before',async()=>{
  const action={type:'depart',questId:'road'},start=inTown(),{state,events,result}=move(clone(start),action);
  const told=await N.narrate(state,E.buildView(state),action,events,result,null);assert.equal(told.receipt,undefined);assert.equal(state.lastNarration,told.text);
  const out=await post(createClient(disk(),{},()=>.5),'/api/action',{state:start,action});assert.equal(out.narration.receipt,undefined);assert.equal(out.state.lastNarration,out.narration.text);
});

// ---------------------------------------------------------------- towns
test('travelling to a town tells that town’s own opening',()=>{
  for(const townId of ['ashford','highpass']){
    const action={type:'travel-town',townId},{state,events}=move(inTown(),action),view=E.buildView(state),text=N.deterministicFallback(state,view,action,events);
    assert.match(text,/travels to/);assert.ok(text.includes(view.scene.opening.replace(/\s+/g,' ').trim().slice(0,80)),`${townId}: ${text}`);assert.doesNotMatch(text,/Stock and progress are preserved/);
  }
});
test('a town does not say that it is empty before that has happened',()=>{
  const at=flags=>E.buildView(inTown({level:55,done:['bell'],town:'vell',flags})).world.town;
  assert.equal(at({}).id,'vell');assert.equal('emptied' in at({}),false);assert.doesNotMatch(JSON.stringify(at({})),/Empty City/);assert.ok(at({}).services.includes('inn'));
  assert.equal(at({b3_bell_evacuate:true}).emptied,true);assert.equal(at({b3_bell_evacuate:true}).subtitle,'The Empty City');
});
test('the inn’s own words promise the temporary HP that it gives, at every level',()=>{
  for(const level of [1,5,20,21,45,70]){
    const s=inTown({level}),inn=E.buildView(s).world.services.find(x=>x.id==='inn'),said=Number(/(\d+) temporary HP/.exec(inn.description)[1]);
    assert.equal(move(s,{type:'town-service',serviceId:'inn'}).state.player.temporaryHp,said,`level ${level}`);
  }
});

// ---------------------------------------------------------------- the list of saves
test('the list of saves says each hero’s class, so their picture can be drawn',async()=>{
  const wizard=inTown({name:'Tamsin',classId:'wizard'}),client=createClient(disk());
  await post(client,'/api/session/save',{slot:'Tamsin',state:wizard});assert.equal((await (await client.request('/api/session/list')).json()).saves[0].classId,'wizard');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'briarwatch-saves-')),port=await new Promise(done=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>done(port));});});
  await fs.writeFile(path.join(dir,'Tamsin.json'),JSON.stringify({savedAt:'2026-12-01T10:00:00.000Z',state:wizard}));
  const child=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{PATH:process.env.PATH,HOST:'127.0.0.1',PORT:String(port),SAVE_DIR:dir,AI_CONFIG_DIR:dir,OLLAMA_ENABLED:'false'},stdio:'ignore'});
  try{
    let list=null;for(let i=0;!list&&i<160;i++)try{list=await (await fetch(`http://127.0.0.1:${port}/api/session/list`)).json();}catch{await new Promise(r=>setTimeout(r,50));}
    assert.equal(list.saves.find(s=>s.slot==='Tamsin').classId,'wizard');
  }finally{child.kill();await new Promise(r=>child.exitCode!==null||child.signalCode?r():child.once('exit',r));await fs.rm(dir,{recursive:true,force:true});}
});

// ---------------------------------------------------------------- one turn as something to read (public/passage.js, new)
test('a page keeps who says what, and the dice stand beside it',()=>{
  const start=move(inTown({level:9}),{type:'depart',questId:'road'}).state,{state,events}=move(start,{type:'story-choice',choiceId:'investigate'},.9),view=E.buildView(state);
  const text=N.deterministicFallback(state,view,{type:'story-choice'},events),page=Passage.compose({text,events,lastOutcome:state.story.lastOutcome,heading:`${view.scene.act}: ${view.scene.title}`});
  const roll=events.find(e=>e.type==='roll');assert.ok(roll,'the fixture rolls a check');assert.equal(page.rolls.length,1);
  assert.equal(page.rolls[0].total,roll.roll.total);assert.equal(page.rolls[0].needs,roll.roll.dc);assert.equal(page.rolls[0].word,'Success');assert.equal(page.rolls[0].tone,'good');
  assert.deepEqual(page.lines.map(l=>l.narration?['',l.narration]:[l.speaker,l.text]),state.story.lastOutcome.dialogue.map(l=>l.narration?['',l.narration]:[l.speaker,l.text]),'every line of the scene, once, in order');
  assert.doesNotMatch(JSON.stringify(page.lines),/ vs DC |rolled \d/,'the dice are not read out in the story');
  assert.ok(page.notes.some(n=>/Clue discovered/.test(n.text)));
});
test('the prose of an AI keeps its paragraphs, its speakers and every word that is not a roll',()=>{
  const roll={type:'roll',tone:'bad',text:'Rowan rolled 4 +2 = 6 vs DC 12 Stealth: failure.',roll:{natural:4,bonus:2,total:6,dc:12,actor:'Rowan',actorId:'player',checkName:'Stealth'}};
  const page=Passage.compose({text:'The gravel shifts under your boot.\n\nOrin Stoneward: “We hold here.”\n\nA lantern turns. '+roll.text,events:[roll]});
  assert.deepEqual(page.lines,[{narration:'The gravel shifts under your boot.'},{speaker:'Orin Stoneward',text:'“We hold here.”'},{narration:'A lantern turns.'}]);
  assert.equal(page.rolls[0].who,'You');assert.equal(page.rolls[0].word,'Failure');assert.equal(page.rolls[0].tone,'bad');
});
test('an enemy that hits is bad news, and one that misses is good news',()=>{
  const blow=hit=>Passage.roll({type:'roll',text:`Bog Wolf attacks Rowan`,roll:{natural:12,bonus:4,total:16,ac:15,hit}},['Bog Wolf']);
  assert.equal(blow(true).tone,'bad');assert.equal(blow(false).tone,'good');assert.equal(blow(true).word,'Hit');
});
