'use strict';
// Durable player knowledge is projected from confirmed engine records, not from
// narration or the short chat transcript. Notes are kept separately and cannot
// authorize mechanics. This is save continuity, not anti-cheat for edited saves.
const {CLUES,STORY_NODES,COMPANIONS}=require('./content');
const {PERSONAL,standing,storyLine,liveLines,dialogueText,lineApplies}=require('./expansion');
const Book=require('./book');
const RoadState=require('./road-state');
const Improvise=require('./improvise');
const Director=require('./director');
const Chronicle=require('./chronicle');
const Telling=require('./telling');
const {people:PEOPLE}=require('./data/people.json');
// How a finished adventure was settled, in words for the player.
const SETTLED={peaceful:'Settled without a fight.',objective:'Won by getting the job done in the middle of the fight.',force:'Won by fighting.',costly:'Settled, at a cost.'};
// What a decision led to: plain text, or a written list told only where it applies to this save.
function consequence(state,text){
  if(!Array.isArray(text))return {text:String(text||'')};
  const lines=liveLines(state,text.map(storyLine));
  return {text:dialogueText(lines),lines:lines.map(l=>l.narration?{narration:l.narration}:{speaker:l.speaker,speakerId:l.speakerId||'',text:l.text})};
}
// ---- What this save has lived through, for the records written by hand below and in src/data/people.json.
// A page is left behind once a choice on it was made ("page", or "page>choice" for one choice of it).
const chosen=(state,page)=>{const [node,choice]=page.split('>'),made=state.story?.completedChoices?.[node];return Array.isArray(made)&&(choice?made.includes(choice):made.length>0);};
const holds=(state,{done,seen,when,book})=>(!book||Book.reads(state,book))&&(!done||Boolean(state.world?.completed?.[done]))&&(!seen||chosen(state,seen))&&lineApplies(state,{when});
const firstOf=(state,lines)=>lines.find(l=>holds(state,l));
// The people the party has met, each with the latest thing worth knowing about them.
function people(state){
  return PEOPLE.filter(p=>holds(state,{book:p.book})&&p.met.some(m=>holds(state,m))).map(p=>{const line=firstOf(state,p.lines);return {id:'person:'+p.id,title:p.name,where:line.where||p.where,status:'met',text:line.text};});
}
// Where the hero stands (src/data/standing.json) is written about the hero, for the AI. The journal says it to the player.
const YOU=[[/\b(T|t)he hero's\b/g,(m,t)=>t==='T'?'Your':'your'],[/\b(T|t)he hero\b/g,(m,t)=>t==='T'?'You':'you'],[/\b(they|them)\b/g,'you'],[/\btheir\b/g,'your']];
const toYou=text=>YOU.reduce((t,[from,to])=>t.replace(from,to),text);

// ---- Decisions
// The answers a chapter ended with. The page keeps the one that was taken. Older saves kept only its flag, which several
// answers of a chapter may share: then the one that fits the save best is told, and never all of them.
function taken(state,quest){
  const all=quest.decisions||[],known=all.filter(d=>chosen(state,`q-${quest.id}-after>${d.id}`));
  if(known.length)return known;
  const flags=state.story?.flags||{},ids=everybody(state),best=new Map();
  for(const d of all){
    if(!flags[d.flag])continue;
    const r=d.requires||{},fit=Object.entries(d.setFlags||{}).filter(([k,v])=>flags[k]===v).length+(!r.companion||ids.includes(r.companion))+(!r.absent||!ids.includes(r.absent))+(r.flagsAll||[]).every(k=>flags[k])+(r.flagsNone||[]).every(k=>!flags[k]);
    if(!(best.get(d.flag)?.fit>=fit))best.set(d.flag,{d,fit});
  }
  return [...best.values()].map(x=>x.d);
}
const everybody=state=>[...new Set([...(state.party||[]),...Object.values(state.world?.away||{}).map(a=>a?.member)].filter(Boolean).map(m=>m.id))];
// The save as it was when a decision was taken: a companion who left for a chapter, or came back since, was there or was
// not. Who was there is kept from the first time the decision is written down (company). In a save from before that,
// everybody who has ever walked along counts as having been there.
function asDecided(state,key,needs,before,company){
  const ids=new Set(company[key]=Array.isArray(before?.[key])?before[key].filter(id=>Object.hasOwn(COMPANIONS,id)):before?(state.party||[]).map(m=>m.id):everybody(state));
  if(needs?.companion)ids.add(needs.companion);
  if(needs?.absent)ids.delete(needs.absent);
  const known=[...(state.party||[]),...Object.values(state.world?.away||{}).map(a=>a?.member).filter(Boolean)];
  return {...state,party:[...ids].map(id=>known.find(m=>m.id===id)||COMPANIONS[id])};
}

// ---- Book One's first chapter
// It ends without a decision, so its story is told from what was done on the way. In every row the first line that holds
// is told; a row in which none holds is left out, so a save that kept little still reads well.
const BELL=[
  [ // the village
    [{when:{clue:'black-wax'},text:'The cut bell rope in the square bore a thumbprint of black wax. Somebody had silenced the bell on purpose.'},{when:{flag:'ropeTimingKnown'},text:'The bell rope in the square told you one thing: the bell had stopped before anybody cut it.'}],
    [{seen:'briarwatch-square>question-reeve',when:{clue:'sable-dispute',notFlag:'infirmaryHint'},text:'Reeve Aveline told you that Warden Sable had argued with the bell-keeper in the tower, and had ridden north before dawn.'}],
    [{seen:'dera-forge>keep-lit',text:'You asked Dera to keep the forge lit, and she said that she was going to anyway.'},{seen:'dera-forge>pay-gossip',text:'You paid Dera in gossip, and she told you that the fog moved toward the village and not with the wind.'}],
    [{when:{flag:'tovinFrightened'},text:'You pressed Tovin for the verse that opens the old shrine, hurt as he was. He gave it to you with his face to the wall.'},{seen:'tovin-infirmary>press-tovin',text:'You pressed Tovin, hurt as he was, until Maren put you out of the room.'},{seen:'tovin-infirmary>calm-tovin',when:{clue:'hushed-verse'},text:'You let Tovin set the pace, and he gave you the verse that opens the old shrine.'},{seen:'tovin-infirmary>calm-tovin',text:'You let Tovin set the pace, and he drew you the old shrine with one finger in the dust.'}],
    [{when:{clue:'thorn-wound'},text:'The wound in Tovin’s shoulder came from a briar hook, and somebody had blessed it for the purpose.'}]
  ],
  [ // the Briarwood
    [{when:{flag:'ambushSurprise'},text:'On the north road you found an ambush before it closed, and turned it on the people who had laid it.'},{seen:'forest-edge>track-wagon',text:'You followed the wagon ruts into the fern, and masked figures rose on both sides of you.'},{seen:'forest-edge>main-road',text:'You went up the north road in the open, and masked figures were waiting for you.'},{seen:'forest-edge>pilgrim-path',text:'You took the old pilgrim path, up to a shrine that nobody had visited in a hundred years.'},{seen:'forest-edge>follow-whisper',text:'You followed an impossible bell note down into the mist.'}],
    [{when:{flag:'nessaRescuedQuietly'},text:'In Mist Hollow you took a scout down from a snare without the wolves hearing you. Her name was Nessa Reed, and she came along.'},{seen:'mist-hollow>hold-wolves',text:'In Mist Hollow Orin held off the wolves while you cut a scout down from a snare. Her name was Nessa Reed, and she came along.'},{seen:'mist-hollow',text:'In Mist Hollow you got a scout out of a snare the loud way, with the wolves already coming. Her name was Nessa Reed, and she came along.'}],
    [{when:{flag:'lysaSpared',anyFlag:['safeGateSign']},text:'You stopped for a wounded lookout of the cult. Her name was Lysa, and because you had stopped she told you the truth about Sable’s rite.'},{when:{flag:'lysaSpared'},text:'You stopped for a wounded lookout of the cult. Her name was Lysa, and you let her go.'},{when:{flag:'sableHandSign'},text:'You threatened a wounded lookout of the cult until she gave you Sable’s hand-sign, and then she crawled away.'},{seen:'ambush-aftermath>threaten-lookout',text:'You threatened a wounded lookout of the cult, and she called your bluff and got away into the trees.'}],
    [{when:{clue:'bell-true-name'},text:'At the old shrine the bell got its first name back: Aster Vey, the star that answers.'}],
    [{when:{clue:'wraith-bound'},text:'You learned who was in the bell: no monster, but the first bell-keeper, bound by a rite that Sable had changed.'}]
  ],
  [ // the Hollow Court and the last door
    [{seen:'root-gate>speak-true-name',text:'The root-gate opened to the bell’s true name.'},{seen:'root-gate>use-cult-seal',text:'You opened the root-gate with the cult’s own seal.'},{seen:'root-gate>pick-root-lock',text:'You found the living lock in the root-gate, and worked it open.'},{seen:'root-gate>break-gate',text:'You broke the root-gate down, and everybody beyond it knew that you were there.'}],
    [{seen:'hollow-court>nessa-steal-ledger',text:'Nessa stole Sable’s ledger from under his own desk. One of the buyers of his rite was Central Command, at Highpass.'},{when:{clue:'sable-payments'},text:'Sable’s ledger showed you who had paid for his rite. One of them was Central Command, at Highpass.'}],
    [{seen:'vault-antechamber>maren-rite',text:'At the last door everybody had a plan. You went with Maren’s: to give the verse back its real words.'},{seen:'vault-antechamber>orin-chain',text:'At the last door everybody had a plan. You went with Orin’s: to break the winch that pulled the chains.'},{seen:'vault-antechamber>nessa-key',text:'At the last door everybody had a plan. You went with Nessa’s: to take the key off Sable’s belt.'},{seen:'vault-antechamber>player-plan',text:'At the last door everybody had a plan. You went in all together instead, with nothing but what you knew.'}]
  ],
  [ // the vault, and what came of it
    [{seen:'bell-vault>name-the-spirit',text:'In the vault you rang the silver chime and called the spirit by her name.'},{seen:'bell-vault>expose-sable',text:'In the vault you put Sable’s own ledger into his followers’ hands.'},{seen:'bell-vault>turn-binding-key',text:'In the vault you turned Sable’s own key against his ritual.'},{seen:'bell-vault>attack-final',text:'In the vault you set out to break the ritual by force.'}],
    [{when:{flag:'spiritFreed'},text:'Aster Vey went free, and returned to the ward because she chose to.'},{when:{flag:'ritualWeakened'},text:'The ritual was broken, but the spirit in the bell will need time to recover.'},{text:'The ritual was stopped by force before it could spread beyond Briarwatch.'}],
    [{when:{flag:'cultDefects'},text:'Sable’s own followers left him. He was taken alive, and went to Highpass in chains to answer for the binding.'},{text:'Sable was taken alive when he fell, and went to Highpass in chains to answer for the binding.'}],
    [{when:{flag:'lysaSpared'},text:'Lysa lived to testify about the cult.'}],
    [{when:{flag:'tovinFrightened'},text:'Tovin has not forgotten how he was asked.'}]
  ]
];
// What the player did in the vault stands for the decision. Saves that did not keep it say what the flags still show.
// After a lost fight the last pages are chosen again, so there only the last answer counts.
function bellFact(save){
  const made={...save.story?.completedChoices};for(const page of ['vault-antechamber','bell-vault'])if(Array.isArray(made[page]))made[page]=made[page].slice(-1);
  const state={...save,story:{...save.story,completedChoices:made}};
  const did=STORY_NODES['bell-vault'].choices.find(c=>chosen(state,'bell-vault>'+c.id)),f=state.story?.flags||{};
  const title=did?.label||(f.spiritFreed?'Set the spirit in the bell free':f.cultDefects?'Turn Sable’s own followers against him':'Break the ritual by force');
  const told=BELL.map(rows=>rows.map(row=>firstOf(state,row)?.text).filter(Boolean).join(' ')).filter(Boolean);
  return {id:'decision:bell:'+(did?.id||'vault'),title,status:'verified',text:told.join('\n'),lines:told.map(narration=>({narration})),source:'What you did on the way to the bell'};
}

const MAX_NOTES=12,MAX_NOTE_LENGTH=400;
const safeText=(value,limit)=>typeof value==='string'?value.slice(0,limit):'';
function normalizeNotes(raw){
  const out=[],ids=new Set(),texts=new Set();let next=1;
  for(const item of (Array.isArray(raw)?raw:[]).slice(0,100)){
    const text=safeText(item?.text,MAX_NOTE_LENGTH).trim();
    if(!text||texts.has(text))continue;
    let id=typeof item.id==='string'&&/^note-[1-9][0-9]{0,5}$/.test(item.id)?item.id:'';
    if(!id||ids.has(id)){while(ids.has('note-'+next))next++;id='note-'+next++;}
    ids.add(id);texts.add(text);out.push({id,text,status:'player-note'});
    if(out.length===MAX_NOTES)break;
  }
  return out;
}
const isObject=v=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);
function sync(state){
  const before=isObject(state.journal?.company)?state.journal.company:null;
  const j={version:1,chronicle:[],telling:[],facts:[],rumors:[],promises:[],relationships:[],leads:[],completed:[],standing:standing(state,'hero').map(toYou),people:people(state),company:{},notes:normalizeNotes(state.journal?.notes)};
  const node=STORY_NODES[state.story?.nodeId];
  j.current={scene:node?.title||'Current adventure',objective:node?.objective||'Consult the available approaches.',combat:Boolean(state.combat?.active)};
  for(const id of [...new Set(state.story?.clues||[])]){
    const clue=CLUES[id];if(clue)j.facts.push({id:'clue:'+id,title:clue.name,text:clue.text,status:'verified',source:'Discovered through a resolved game action'});
  }
  j.facts.push(...Improvise.journalFacts(state));
  const r=RoadState.normalize(state.chat?.road);
  if(r){
    if(r.rumorHeard)j.rumors.push({id:'wagon-bandits',title:'Bandits damaged the medicine wagon',status:r.axleKnown?'disproved':'unverified',text:r.axleKnown?'Inspection established wood-rot as the cause of this wagon’s axle failure; the bandit claim is disproved for this wagon.':'A roadside bystander blamed bandits. The claim has not been verified.',source:r.axleKnown?'Confirmed axle inspection':'Bystander account'});
    if(r.axleKnown)j.facts.push({id:'axle',title:'Cause of the broken axle',text:'Old wood-rot caused the medicine wagon’s axle failure, not a blade cut.',status:'verified',source:'Confirmed axle inspection'});
    if(r.wagon!=='blocked')j.facts.push({id:'wagon',title:'Medicine wagon repaired',text:({repaired:'The hero repaired the wagon using Tamsin’s loaned tools; no payment was required.',hired:'An 8-gold payment hired a wheelwright.',crew:'The civic crew repaired the wagon without payment, costing delivery time.'})[r.wagon],status:'verified',source:'Confirmed repair outcome'});
    if(r.riverKnown)j.facts.push({id:'river',title:'A safer rope route',text:'Scouting confirmed sound upstream posts and a quiet eddy.',status:'verified',source:'Confirmed river scouting'});
    if(r.crossing!=='blocked')j.facts.push({id:'crossing',title:'Medicine crossed Lantern Brook',text:({rope:'The party used its owned rope, which was retained.',ferry:'The ferryman agreed to passage after negotiation.',raft:'The party waited for the free public relief raft.'})[r.crossing],status:'verified',source:'Confirmed crossing outcome'});
    if(r.promise!=='none')j.promises.push({id:'letter',title:'Tamsin’s sealed letter',status:r.promise,text:({active:'Deliver Tamsin’s letter to Iona unopened. The promise is still outstanding.',kept:'The letter was delivered unopened. The promise was kept.',broken:'The seal was opened after accepting the promise. The promise was broken.',declined:'You declined to carry the sealed letter. No promise was made.'})[r.promise],source:'Confirmed letter decision and delivery state'});
    const reasons=[];
    if(r.wagon==='repaired')reasons.push('You successfully repaired her wagon.');
    if(['active','kept','broken'].includes(r.promise))reasons.push('You accepted responsibility for her sealed letter.');
    if(r.promise==='kept')reasons.push('You kept the promise by delivering the letter unopened.');
    if(r.promise==='broken')reasons.push('Opening the seal broke that commitment and lowered trust.');
    if(r.care==='aided')reasons.push('You helped sort the medical supplies.');
    j.relationships.push({id:'tamsin',title:'Tamsin Reed',value:r.trust,status:r.trust>0?'trusting':r.trust<0?'wary':'neutral',text:reasons.join(' ')||'She has not made up her mind about you yet.',source:'Confirmed wagon, letter and medical-help outcomes'});
    if(r.phase!=='complete'){
      j.leads.push({id:'lantern-road',title:'Medicine for the old mill infirmary',status:r.active?'active':'paused',text:r.active?'Continue the '+r.phase+' stage; free alternatives remain available.':'The notice board in Briarwatch takes you back to it.'});
    }else{
      j.completed.push({id:'lantern-road',title:'Lantern Road medicine delivery',status:r.quality,text:r.quality==='timely'?'The medicine arrived in time.':'The medicine arrived late, but it arrived.'});
      if(r.trust>0&&!r.cacheClaimed)j.leads.push({id:'herbs',title:'Tamsin’s follow-up gift',status:'available',text:'Collect the promised medicinal herbs in Briarwatch. This is a one-time gift, not another XP reward.'});
      if(r.cacheClaimed)j.facts.push({id:'herbs-collected',title:'Medicinal herbs collected',status:'verified',text:'Tamsin’s one-time follow-up gift was collected.',source:'Confirmed collection'});
    }
  }
  const courier=state.chat?.courier;
  if(courier?.clue)j.facts.push({id:'courier-ledger',title:'Duplicate ferry toll',status:'verified',text:'The inspected ledger charged the courier twice for the same crossing.',source:'Confirmed ledger inspection'});
  if(courier?.rapport)j.facts.push({id:'courier-witness',title:'The ferryman’s testimony',status:'verified',text:'The ferryman agreed to testify that the courier already paid.',source:'Confirmed witness agreement; not an invented confession'});
  if(courier?.resolved)j.completed.push({id:'courier',title:'Ferry courier released',status:'completed',text:'You helped the courier go free.'});
  else if(courier)j.leads.push({id:'courier',title:'The detained ferry courier',status:courier.active?'active':'paused',text:'The notice board in Briarwatch takes you back to it.'});
  // A companion away for a chapter (src/away.js) keeps their place in the journal.
  for(const [id,a] of Object.entries(state.world?.away||{})){const m=a?.member;if(!m)continue;
    j.relationships.push({id:'companion:'+id,title:safeText(m.name,60),value:Number(m.bond)||0,status:'away',text:'Left the party for a while after a chapter of choices they could not stand behind. Back once the next chapter is done.',source:'Companion walked out'});}
  for(const member of state.party||[]){
    const bond=Number.isFinite(Number(member.bond))?Number(member.bond):0;
    const personal=state.world?.personal?.[member.id],def=PERSONAL[member.id];
    j.relationships.push({id:'companion:'+member.id,title:safeText(member.name,60),value:bond,status:bond>0?'friendly':bond<0?'strained':'neutral',text:[...standing(state,member.id),personal?.rewarded?'You settled what they asked of you. '+(personal.style==='watchful'?'They chose to be watchful.':'They chose to be decisive.'):'What they think of you comes from what you do.'].join(' '),source:'Companion bond and resolved personal request'});
    if(def&&personal?.started){
      if(personal.rewarded)j.completed.push({id:'personal:'+member.id,title:def.name,status:'completed',text:'Discussed and resolved with '+safeText(member.name,60)+'.'});
      else j.leads.push({id:'personal:'+member.id,title:def.name,status:state.world?.completed?.[def.quest]?'ready-to-discuss':'active',text:state.world?.completed?.[def.quest]?'Return to town and discuss the outcome with '+safeText(member.name,60)+'.':def.goal});
    }
  }
  for(const [id,record]of Object.entries(state.world?.completed||{})){
    const def=Director.quest(state,id);
    if(id!=='bell'&&!def&&!record?.name)continue;
    const title=def?.name||record?.name||'The Bell Beneath Briarwatch';
    j.completed.push({id:'quest:'+id,title,status:'completed',text:SETTLED[record?.quality]||'Done.'});
    if(id==='bell')j.facts.push(bellFact(state));
    for(const decision of def?taken(state,def):[]){
      const key=id+':'+decision.id,then=asDecided(state,key,decision.requires,before,j.company);
      j.facts.push({id:'decision:'+key,title:decision.label,status:'verified',...consequence(then,decision.text),source:'Your choice at the end of '+title});
    }
  }
  for(const [id,heard]of Object.entries(state.world?.rumors||{})){
    const def=Director.quest(state,id);
    if(heard&&def&&!state.world?.completed?.[id])j.rumors.push({id:'briefing:'+id,title:def.name+' briefing',status:'reported',text:def.threat,source:'A requested town briefing; not independent confirmation'});
  }
  const active=state.world?.activeQuest;
  const activeDef=Director.quest(state,active);
  if(activeDef&&!state.world?.completed?.[active])j.leads.push({id:'quest:'+active,title:activeDef.name,status:state.world.onExpedition?'active':'paused',text:activeDef.brief});
  for(const q of Director.open(state))if(q.id!==active)j.leads.push({id:'quest:'+q.id,title:q.name,status:'offered',text:q.brief,source:'Expedition board (AI-directed)'});
  // The Telling (src/telling.js): "What they tell of you", how Linus's song and
  // the Long Tally tell each finished chapter, side by side until the epilogue
  // names one keeper.
  for(const x of Telling.shown(state))j.telling.push({id:'told:'+x.id,title:x.chapter,status:'told',ballad:x.ballad,tally:x.tally,text:[x.ballad&&'The song: '+x.ballad,x.tally&&'The Long Tally: '+x.tally].filter(Boolean).join(' '),source:'How the story is told of you'});
  // The Wold's reputation, once the party has met it (src/director.js shownReputation).
  const wold=Director.shownReputation(state).wold;
  if(wold!==undefined)j.relationships.push({id:'faction:wold',title:'The Wold',value:wold,status:wold>=5?'trusted':wold>0?'friendly':wold<0?'wary':'unknown',text:wold>0?'The tally towns north of the peaks write you down as a giver, not a taker. Lantry and Orme sell to you for less.':wold<0?'The tally towns north of the peaks have written you down as a taker. They remember it on their doors.':'The tally towns north of the peaks have not decided what to write about you yet.',source:'The Wold\'s reputation, moved by your choices there'});
  // The hero's own story (src/chronicle.js): chapters, the people met and open threads.
  const story=Chronicle.journal(state);
  j.chronicle.push(...story.chronicle);j.relationships.push(...story.relationships);j.leads.push(...story.leads);
  state.journal=j;return j;
}
function addNote(state,value){
  if(typeof value!=='string'||!value.trim()||value.length>MAX_NOTE_LENGTH)return {ok:false,error:`A note must contain 1–${MAX_NOTE_LENGTH} characters. Existing notes were not changed.`};
  const j=sync(state),text=value.trim();
  if(j.notes.some(n=>n.text===text))return {ok:true,text:'That note is already in the journal.'};
  if(j.notes.length>=MAX_NOTES)return {ok:false,error:`The journal holds ${MAX_NOTES} notes, and it is full. Cross one out first.`};
  let n=1;while(j.notes.some(x=>x.id==='note-'+n))n++;
  j.notes.push({id:'note-'+n,text,status:'player-note'});return {ok:true,text:'Written in your notes.'};
}
function removeNote(state,id){
  const j=sync(state),i=j.notes.findIndex(x=>x.id===id);
  if(i<0)return {ok:false,error:'That note is not in the journal any more.'};
  j.notes.splice(i,1);return {ok:true,text:'Note crossed out.'};
}
function recap(state){
  const j=sync(state),out=[`Current: ${j.current.scene}. ${j.current.objective}`];
  if(j.current.combat)out.push('Initiative is active; consult combat controls for the current turn and targets.');
  for(const lead of j.leads.slice(0,4))out.push(`${lead.title} [${lead.status}]: ${lead.text}`);
  for(const p of j.promises.filter(x=>x.status==='active'))out.push(`Outstanding promise: ${p.text}`);
  if(j.completed.length)out.push('Completed: '+j.completed.slice(-3).map(x=>x.title).join('; ')+'.');
  return out.join('\n');
}
function answer(state,input){
  const text=String(input).toLowerCase();
  if(!/promise|letter|tamsin|bandit|wood.rot|axle|journal|recap|what (?:were|are) we doing|what happened|outstanding|unresolved|player notes|my notes/.test(text))return null;
  const j=sync(state);let entries;
  if(/my notes|player notes/.test(text))return j.notes.length?'Unverified player notes (not game facts):\n'+j.notes.map(n=>n.id+': '+n.text).join('\n'):'You have no player notes.';
  if(/promise|letter/.test(text))entries=j.promises;
  else if(/tamsin/.test(text))entries=j.relationships.filter(r=>r.id==='tamsin');
  else if(/bandit|wood.rot|axle/.test(text))entries=[...j.rumors.filter(r=>r.id==='wagon-bandits'),...j.facts.filter(f=>f.id==='axle')];
  else return recap(state);
  return entries.length?entries.map(x=>`${x.title} [${x.status}${x.value!==undefined?', '+x.value:''}]: ${x.text}`).join('\n'):'No confirmed record or heard report about that has been discovered. The journal does not invent an answer.';
}
function forPrompt(state,maxChars=1200){
  const j=sync(state),groups=['promises','rumors','leads','relationships','facts','completed','chronicle'];
  const candidates=groups.flatMap(group=>j[group].map(e=>({kind:group,id:e.id,status:e.status,text:e.text,...(e.value!==undefined?{value:e.value}:{})})));
  const selected=[];const out={authority:'Confirmed engine records. Rumors retain their status; omitted records are not absent. Player notes are excluded.',records:selected,omittedRecords:candidates.length};
  for(const candidate of candidates){selected.push(candidate);out.omittedRecords=candidates.length-selected.length;if(JSON.stringify(out).length>maxChars){selected.pop();out.omittedRecords=candidates.length-selected.length;}}
  return out;
}
module.exports={sync,taken,toYou,BELL,addNote,removeNote,answer,recap,forPrompt,MAX_NOTES,MAX_NOTE_LENGTH};
