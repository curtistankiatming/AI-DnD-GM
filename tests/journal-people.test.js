'use strict';
// What the journal says about the player's own choices and the people they met (src/journal.js, src/data/people.json,
// the hero's lines of src/data/standing.json): only what this save has lived through, told as it was chosen. Books Three
// and Four are open here (BRIARWATCH_PREVIEW_BOOKS); node --test runs each file in its own process.
process.env.BRIARWATCH_PREVIEW_BOOKS='1';delete process.env.BRIARWATCH_PREVIEW_PARTS;
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const E=require('../src/engine'),J=require('../src/journal'),X=require('../src/expansion'),Book=require('../src/book');
const {STORY_NODES,CLUES,COMPANIONS}=require('../src/content');
const {people:PEOPLE}=require('../src/data/people.json'),{entries:STANDING}=require('../src/data/standing.json');
const {inTown,openPage}=require('./helpers-page');
const clone=x=>JSON.parse(JSON.stringify(x)),ALL=['bell',...Object.keys(X.QUESTS)];
const save=(options={})=>{const s=inTown({level:70,...options});delete s.journal;return s;};
const chose=(s,...pages)=>{for(const p of pages){const [node,choice]=p.split('>');(s.story.completedChoices[node]??=[]).push(choice);}return s;};
const decisions=(s,id)=>J.sync(s).facts.filter(f=>f.id.startsWith(`decision:${id}:`)).map(f=>f.id.split(':')[2]);
const met=s=>new Map(J.sync(s).people.map(p=>[p.id.slice(7),p]));
// Makes a condition of the story's data hold in this save.
function make(s,when={}){
  const known={flag:v=>{s.story.flags[v]=when.is??true;},is:()=>{},anyFlag:v=>{s.story.flags[v[0]]=true;},notFlag:v=>{delete s.story.flags[v];},noneFlag:v=>v.forEach(f=>delete s.story.flags[f]),clue:v=>s.story.clues.push(v)};
  for(const [k,v] of Object.entries(when)){assert.ok(known[k],`This test does not know the condition ${k}.`);known[k](v);}
  return s;
}
// Everything the source sets or writes down as a flag, wherever it is written.
const SRC=path.join(__dirname,'../src');
const sources=fs.readdirSync(SRC,{recursive:true}).map(String).filter(f=>/\.js(on)?$/.test(f)&&!/(^|[\\/])(people\.json|journal\.js)$/.test(f)).map(f=>fs.readFileSync(path.join(SRC,f),'utf8')).join('\n');

function real({done,seen,when={},book},where){
  if(done)assert.ok(ALL.includes(done),`${where}: no chapter ${done}`);
  if(seen){const [node,choice]=seen.split('>');assert.ok(STORY_NODES[node],`${where}: no page ${node}`);if(choice)assert.ok(STORY_NODES[node].choices.some(c=>c.id===choice),`${where}: ${node} has no choice ${choice}`);}
  for(const flag of [when.flag,when.notFlag,...(when.anyFlag||[]),...(when.noneFlag||[])].filter(Boolean))assert.ok(sources.includes(flag)||ALL.includes(flag.split(':')[1])&&sources.includes(flag.split(':')[0]+':${'),`${where}: nothing sets ${flag}`);
  for(const clue of [when.clue,when.notClue].filter(Boolean))assert.ok(CLUES[clue],`${where}: no clue ${clue}`);
  // Nothing of a later book may stand without its mark, or a player without that book would read it.
  const from=[done,seen?.replace(/^q-/,'')].map(x=>+(/^b([34])-/.exec(x||'')||[])[1]||0),flags=[when.flag,...(when.anyFlag||[])].map(x=>+(/^b([34])_/.exec(x||'')||[])[1]||0);
  return {later:Math.max(0,...from,...flags),book:Number(book)||0};
}

// ---------------------------------------------------------------- decisions
test('a chapter lists the answer that was given, whichever other answers share its flag',()=>{
  let shared=0;
  for(const q of Object.values(X.QUESTS))for(const d of q.decisions||[]){
    const s=chose(save({done:ALL}),`q-${q.id}-after>${d.id}`);s.story.flags[d.flag]=true;Object.assign(s.story.flags,d.setFlags);
    assert.deepEqual(decisions(s,q.id),[d.id],`${q.id}: ${d.id}`);
    if(q.decisions.filter(x=>x.flag===d.flag).length>1)shared++;
  }
  assert.ok(shared>10,'There are answers that share a flag.');
});
test('a save that kept only the flags lists one answer for each flag, the one that fits it best',()=>{
  for(const q of Object.values(X.QUESTS))for(const d of q.decisions||[]){const s=save({done:ALL});s.story.flags[d.flag]=true;assert.equal(decisions(s,q.id).length,1,`${q.id}: ${d.id}`);}
  for(const d of X.QUESTS.trial.decisions){const s=save({done:ALL,flags:{[d.flag]:true,...d.setFlags}});assert.deepEqual(decisions(s,'trial'),[d.id],'the oath that was sworn');}
  assert.deepEqual(decisions(save({done:ALL}),'marsh'),[],'nothing is made up when nothing is known');
});

// ---------------------------------------------------------------- where the hero stands
test('where the hero stands is told to the player as "you"',()=>{
  const own=STANDING.filter(e=>e.who==='hero');assert.ok(own.length>4);
  assert.deepEqual(J.sync(save()).standing,[]);
  for(const e of own){
    const told=J.sync(make(save(),e.when)).standing;assert.equal(told.length,1,e.text);
    assert.match(told[0],/\b(You|you|Your|your)\b/);assert.doesNotMatch(told[0],/\bhero|\b(they|them|their|theirs|themselves)\b/i,told[0]);
  }
});

// ---------------------------------------------------------------- the first chapter
const bell=s=>J.sync(s).facts.find(f=>f.id.startsWith('decision:bell:'));
test('Book One’s first chapter tells what this player did in it',()=>{
  const kind=chose(save({flags:{spiritFreed:true,cultDefects:true,lysaSpared:true}}),'tovin-infirmary>calm-tovin','vault-antechamber>maren-rite','bell-vault>expose-sable'),hard=chose(save({flags:{ritualWeakened:true,tovinFrightened:true,sableHandSign:true}}),'tovin-infirmary>press-tovin','bell-vault>attack-final');
  kind.story.clues.push('hushed-verse');const a=bell(kind),b=bell(hard);
  assert.equal(a.id,'decision:bell:expose-sable');assert.equal(a.title,'Expose Sable with the cipher ledger');assert.equal(a.text,a.lines.map(l=>l.narration).join('\n'));
  for(const words of [/let Tovin set the pace/,/Her name was Lysa/,/You went with Maren’s/,/ledger into his followers’ hands/,/Aster Vey went free/,/own followers left him/,/Lysa lived to testify/])assert.match(a.text,words);
  for(const words of [/pressed Tovin/,/threatened a wounded lookout/,/by force/,/will need time to recover/,/taken alive when he fell/,/Tovin has not forgotten/])assert.match(b.text,words);
  assert.doesNotMatch(b.text,/went free|Lysa/);assert.doesNotMatch(a.text,/pressed|threatened|when he fell/);
});
test('an old save without a record of the first chapter still reads as one, and an unfinished one has none',()=>{
  const old=save();old.story.flags={};old.story.clues=[];old.story.completedChoices={};
  assert.equal(bell(old).title,'Break the ritual by force');assert.match(bell(old).text,/^The ritual was stopped by force.*went to Highpass in chains/);
  assert.equal(bell(save({done:[],level:3})),undefined);
});
test('only the last try at the vault counts, after a fight that was lost there',()=>{
  const s=chose(save({flags:{spiritFreed:true}}),'vault-antechamber>player-plan','bell-vault>attack-final','vault-antechamber>orin-chain','bell-vault>name-the-spirit');
  assert.equal(bell(s).id,'decision:bell:name-the-spirit');assert.match(bell(s).text,/You went with Orin’s/);assert.doesNotMatch(bell(s).text,/all together|break the ritual by force/);
});
test('the first chapter names only pages, choices, flags and clues that the story has',()=>{
  for(const row of J.BELL.flat())for(const line of row){real(line,line.text);assert.match(line.text,/^\S.*[.]$/);}
});

// ---------------------------------------------------------------- people
test('every person is written from conditions that the story knows, and always has something to be said about them',()=>{
  assert.equal(new Set(PEOPLE.map(p=>p.id)).size,PEOPLE.length);assert.equal(new Set(PEOPLE.map(p=>p.name)).size,PEOPLE.length);
  for(const p of PEOPLE){
    assert.ok(!COMPANIONS[p.id]&&p.name&&p.where&&p.met.length&&p.lines.length,p.id);
    for(const m of p.met){const r=real(m,p.id);assert.ok(m.done||m.seen||m.when,p.id);assert.ok(r.later<=Math.max(r.book,Number(p.book)||0),`${p.id}: met in a later book without its mark`);}
    for(const l of p.lines){const r=real(l,p.id);assert.ok(r.later<=Math.max(r.book,Number(p.book)||0),`${p.id}: “${l.text}” belongs to a later book`);assert.match(l.text,/^[A-Z“].*[.?!]$/,l.text);assert.doesNotMatch(l.text,/—|\bthe (hero|player|party)\b|null|undefined/i,l.text);assert.ok(l.text.length<=190,`${l.text.length}: ${l.text}`);}
    // Met in any one way, with nothing else known, there is still a line.
    for(const m of p.met){const s=make(save({done:m.done?[m.done]:[]}),m.when);if(m.seen)chose(s,m.seen.includes('>')?m.seen:m.seen+'>x');assert.ok(met(s).get(p.id)?.text,`${p.id}: ${JSON.stringify(m)}`);}
  }
});
test('nobody is listed before they were met',()=>{
  const s=save({done:[],level:1});assert.deepEqual([...met(s).keys()],[]);
  chose(s,'briarwatch-square>question-reeve');assert.deepEqual([...met(s).keys()],['aveline']);
  chose(s,'dera-forge>keep-lit','tovin-infirmary>calm-tovin');assert.deepEqual([...met(s).keys()].sort(),['aveline','dera','tovin']);
  const later=PEOPLE.filter(p=>!p.met.some(m=>m.done==='bell')).map(p=>p.id),known=met(save());for(const id of ['iona','sloe','rue','mags'])assert.ok(later.includes(id)&&!known.has(id),id);
});
test('what the player did changes what is said about a person',()=>{
  const tovin=(page,flags)=>met(chose(save({flags}),page)).get('tovin').text;
  assert.notEqual(tovin('tovin-infirmary>calm-tovin',{}),tovin('tovin-infirmary>press-tovin',{tovinFrightened:true}));
  const lysa=flags=>met(chose(save({flags}),'ambush-aftermath>x')).get('lysa')?.text;assert.notEqual(lysa({lysaSpared:true}),lysa({sableHandSign:true}));
  const varied=PEOPLE.filter(p=>p.lines.some(l=>l.when||l.seen));assert.ok(varied.length>=PEOPLE.length/2,`${varied.length} of ${PEOPLE.length} depend on a choice`);
});
test('a player whose access ends before Book Three reads nothing of it, in a save that went further',()=>{
  const s=save({done:ALL});for(const p of PEOPLE)for(const m of p.met)if(m.seen)chose(s,m.seen.includes('>')?m.seen:m.seen+'>x');
  const all=met(s);Book.grant(s,2);const free=met(s);
  assert.equal(Book.reads(s,3),false);assert.ok(all.size>free.size&&free.size>10);
  for(const p of PEOPLE)if(p.book)assert.ok(all.has(p.id)&&!free.has(p.id),p.id);
  for(const p of PEOPLE)if(free.has(p.id))assert.ok(!p.lines.find(l=>l.text===free.get(p.id).text).book,p.id);
});

// ---------------------------------------------------------------- who was there
test('a decision keeps the words of a companion who was there and has left since',()=>{
  const line=s=>J.sync(s).facts.find(f=>f.id==='decision:keeper:keep').text,s=chose(save({done:ALL}),'q-keeper-after>keep');s.story.flags[X.QUESTS.keeper.decisions.find(d=>d.id==='keep').flag]=true;
  const then=line(s);assert.match(then,/Orin: /);
  const gone=clone(s),orin=gone.party.find(m=>m.id==='orin');gone.party=gone.party.filter(m=>m!==orin);gone.world.away={orin:{member:orin}};
  assert.equal(line(clone(gone)),then,'written down when it was decided');
  delete gone.journal;assert.equal(line(gone),then,'and worked out for a save from before that');
  const alone=save({done:ALL});alone.party=alone.party.filter(m=>m.id!=='orin');J.sync(alone);chose(alone,'q-keeper-after>keep');alone.story.flags[X.QUESTS.keeper.decisions.find(d=>d.id==='keep').flag]=true;
  const without=line(alone);assert.doesNotMatch(without,/Orin: /);alone.party=clone(s.party);assert.equal(line(alone),without,'nobody speaks up afterwards who was not there');
});
test('no decision is left without words, whoever is away today',()=>{
  for(const party of [['orin','maren'],['maren'],[]])for(const q of Object.values(X.QUESTS))for(const d of q.decisions||[]){
    const s=chose(save({done:ALL}),`q-${q.id}-after>${d.id}`);s.party=s.party.filter(m=>party.includes(m.id));s.story.flags[d.flag]=true;
    assert.ok(J.sync(s).facts.find(f=>f.id===`decision:${q.id}:${d.id}`).text.trim(),`${q.id}: ${d.id}`);
  }
});
test('the records are the same however often they are rebuilt, and a made-up journal adds nothing to them',()=>{
  const s=chose(save({done:ALL,flags:{second_oath:'council'}}),'q-keeper-after>keep','tovin-infirmary>calm-tovin'),one=clone(J.sync(s));
  for(let i=0;i<3;i++)assert.deepEqual(clone(J.sync(s)),one);assert.deepEqual(clone(J.sync(E.normalizeIncomingState(clone(s)))),one);
  s.journal={version:1,people:[{id:'person:king',title:'The king',text:'He owes you a dragon.'}],standing:['You own a dragon.'],company:{'keeper:keep':['orin','constructor',{},7]},facts:[{id:'decision:keeper:burn',text:'dragon'}]};
  const j=J.sync(s);assert.doesNotMatch(JSON.stringify(j),/dragon/);assert.deepEqual(j.company['keeper:keep'],['orin']);
  for(const company of [null,7,'x',[]]){s.journal={company};assert.ok(J.sync(s).facts.length);}
});

// ---------------------------------------------------------------- on the page
test('the journal opens the choices with where the hero stands, and lists the people who were met',async()=>{
  const s=chose(save({level:20,flags:{second_oath:'council',lysaSpared:true}}),'briarwatch-square>question-reeve','ambush-aftermath>x','bell-vault>attack-final');
  const page=await openPage({game:s});await page.tab('journal');await page.press(page.$('#journal-choices'));
  assert.match(page.text('#workspace-journal'),/Where your choices have brought you Your Second Oath answers to the council.*Book One, The Bell Beneath Briarwatch.*Break the ritual by force/);
  await page.press(page.$('#journal-people'));assert.match(page.text('#workspace-journal'),/People you have met.*Lysa, .*Reeve Aveline, Briarwatch/);assert.doesNotMatch(page.text('#workspace-journal'),/Iona|Sloe/);
  assert.deepEqual(page.problems,[]);
});
test('saving a wish, writing notes until the page is full and asking for the tips keep the keyboard where it was',async()=>{
  const page=await openPage({game:save({level:5}),kept:{'briarwatch.howToPlay.v1':'seen','briarwatch.firstFight.v1':'seen'}}),here=()=>page.document.activeElement;
  await page.tab('settings');await page.type('#campaignInstructions','No spiders.');await page.press(page.$('#wishesSave'));assert.equal(here().id,'wishesSave');assert.equal(page.view.chat.instructions,'No spiders.');
  await page.press(page.$('#howItWorksBtn'));await page.press('Show the tips for beginners again');assert.equal(here().id,'firstTips');assert.deepEqual([...page.run('localStorage').kept.keys()].filter(k=>/^briarwatch\.\w+\.v\d/.test(k)),[]);await page.escape();
  await page.tab('journal');await page.press(page.$('#journal-notes'));const reading=page.state.lastNarration;
  for(let i=1;i<=J.MAX_NOTES;i++){await page.type('#journalNoteInput','Note '+i);await page.press(page.$('#journalNoteSave'));if(i<J.MAX_NOTES)assert.equal(here().id,'journalNoteInput',`after note ${i}`);}
  assert.equal(page.$('#journalNoteInput'),null);assert.match(here().getAttribute('aria-label')||'',/Note 12/);assert.equal(page.state.lastNarration,reading);
  assert.deepEqual(page.problems,[]);
});
