'use strict';
const M=require('./chat-memory');
const S=require('./road-state');
const R=require('./rules');
const Gear=require('./gear');
const {rolled,shown}=require('./courier-scene');
const TITLE='Lantern Road: A Promise in the Rain';
const NODES={
  wagon:{id:'lantern-road-wagon',title:'A Wheel in the Mud',location:'Briarwatch east gate',objective:'Get Tamsin’s medicine wagon moving, and decide whether to carry her sealed letter.',opening:'Tamsin Reed kneels beside a broken wagon wheel. Medicine for the old mill infirmary is packed under a tarpaulin. She can lend a repair tool, hire a wheelwright for 8 gold, or wait for the civic crew. A sealed letter rests in her hand. People are waiting for what is in that wagon.'},
  crossing:{id:'lantern-road-crossing',title:'The Flooded Mill Crossing',location:'Lantern Brook',objective:'Find a safe crossing for the medicine. What you did for Tamsin at the wagon counts here.',opening:'Lantern Brook has risen over the stepping stones. A narrow ferry strains against its mooring; upstream posts could anchor a rope. Tamsin keeps the medicine above the water. You can study the current, rig a crossing with your own rope, negotiate passage, or wait for a public raft.'},
  infirmary:{id:'lantern-road-infirmary',title:'The Infirmary Door',location:'Old mill infirmary',objective:'Hand over the medicine, and the letter if you carry it.',opening:'Sister Iona opens the mill door. Dry benches and patients wait inside. The crates are at her feet, and she has not yet dared to open one. If you carry Tamsin’s letter, this is where it was going.'}
};
function register(nodes){for(const n of Object.values(NODES))nodes[n.id]={...n,act:TITLE,sideStory:true,safeRest:false,choices:[]};}
function current(state){return M.ensure(state).road;}
function home(state){return !state.combat?.active&&['briarwatch-square','town-briarwatch'].includes(state.story.nodeId);}
function present(state){const r=current(state);return Boolean(r?.active&&!state.combat?.active&&NODES[r.phase]?.id===state.story.nodeId);}
function readyHelper(state,id){const p=state.party.find(x=>x.id===id);return Boolean(p&&p.hp>0&&!p.conditions.some(c=>c.id==='stunned'||c.id==='unconscious'));}
function facts(state){
  const r=current(state);if(!r)return [];
  const out=[];
  if(r.rumorHeard)out.push(r.axleKnown?'Verified: the axle failed through old wood-rot. The roadside bandit rumor is disproved for this wagon.':'Unverified rumor: a bystander blamed bandits for the damaged wagon. No evidence establishes that claim.');
  else if(r.axleKnown)out.push('Verified: old wood-rot, not a blade cut, caused this axle failure.');
  if(r.wagon!=='blocked')out.push(`The wagon is mobile (${r.wagon}).`);
  if(r.riverKnown)out.push('Verified: upstream posts are sound and the quiet eddy offers a safer rope route.');
  if(r.crossing!=='blocked')out.push(`Medicine crossed by ${r.crossing}.`);
  if(r.promise!=='none')out.push(`Sealed-letter promise: ${r.promise}.`);
  if(r.quality!=='pending')out.push(`Delivery completed: ${r.quality}.`);
  out.push(`Tamsin’s trust: ${r.trust}. Delay: ${r.delay} (3 or more means a delayed delivery).`);
  return out;
}
// The same facts in the player's words, for the page.
function known(state){
  const r=current(state);if(!r)return [];
  return [r.axleKnown?'The axle broke from old rot. Nobody cut it.':r.rumorHeard?'Somebody on the road blames bandits for the wagon. Nobody has seen proof.':'',
    r.riverKnown?'Upstream the posts are sound and the water is slow.':'',
    ({active:'You promised to bring Tamsin’s letter to Iona unopened.',broken:'You opened Tamsin’s letter.'})[r.promise]||'',
    r.phase==='complete'?'':r.delay>=3?'The medicine will be late now, and Iona can pay less for it.':r.delay?'You have lost some time. Lose much more and the medicine will be late.':''].filter(Boolean);
}
function options(state,api){
  const r=current(state);if(!r)return [];
  if(r.phase==='complete')return home(state)&&r.trust>0&&!r.cacheClaimed?[{id:'cache',label:'Collect Tamsin’s promised medicinal herbs',description:'She said she would keep a bundle for you, and she has.'}]:[];
  if(!present(state)||r.rewardClaimed)return [];
  const o=[];
  const add=d=>{if(!r.attempted.includes(d.id))o.push(d);};
  if(r.phase==='wagon'){
    add({id:'rumor',label:'Ask Tamsin what people say happened',detail:'She will tell you what she heard. It may not be true.'});
      if(r.promise==='none'){
        add({id:'promise',label:'Promise to deliver Tamsin’s letter unopened',detail:'She will trust you more for it. The promise is broken if you break the seal.'});
        add({id:'decline',label:'Decline the sealed-letter request',detail:'She will not hold it against you, and the medicine still needs taking.'});
      }
    if(r.wagon==='blocked'){
      add({id:'inspect',label:'Inspect the broken axle',detail:'If you see why it broke, mending it gets easier. If you do not, you have lost some time.',skill:'investigation',dc:10});
      add({id:'repair',label:'Repair the wagon in exchange for help at the crossing',detail:`You have one try, with Tamsin’s own tools. ${readyHelper(state,'orin')?'Orin braces the axle, which makes it a little easier. ':''}She will trust you more if it holds. If it does not, you have lost some time.`,skill:'athletics',dc:12-(r.axleKnown?2:0)-(readyHelper(state,'orin')?1:0)});
      if(state.player.gold>=8)add({id:'pay-repair',label:'Pay a wheelwright 8 gold',detail:'No roll. The wheel is mended properly and at once.',gold:8});
      add({id:'crew-repair',label:'Wait for the civic repair crew',detail:'No roll, and it costs nothing but time: the medicine will be a good while later.'});
    }else add({id:'depart',label:'Depart with the repaired medicine wagon',detail:'The road goes on to Lantern Brook.'});
  }
  if(r.phase==='crossing'){
    add({id:'scout',label:'Study the current and upstream posts',detail:'If you read the water right, crossing by rope gets easier. If you do not, you have lost some time.',skill:'survival',dc:10});
    if(api.hasItem(state,'silk-rope'))add({id:'rope',label:'Rig a medicine crossing with your rope',detail:'You keep the rope. A slip costs you 2 HP at most, and some time.',skill:'athletics',dc:12-(r.riverKnown?2:0),tools:['silk-rope']});
    add({id:'ferry',label:'Negotiate ferry passage for the medicine',detail:`${r.trust>0?'Tamsin speaks up for you, which helps. ':''}If he agrees, you cross for nothing. If he does not, you have lost some time.`,skill:'persuasion',dc:13-Math.max(0,r.trust)});
    add({id:'raft',label:'Wait for the public relief raft',detail:'No roll. It is safe and free, and slow: the medicine will be a good while later.'});
  }
  if(r.phase==='infirmary'){
    if(r.promise==='active')add({id:'open-parcel',label:'Open the entrusted letter before delivery',detail:'You gave your word that you would not. Tamsin will know.'});
    add({id:'care',label:'Help Iona sort and prepare the medicine',detail:`${readyHelper(state,'maren')?'Maren reads the labels aloud, which makes it easier. ':''}Iona and Tamsin will both think better of you. A mistake costs some time and nothing worse.`,skill:'medicine',dc:readyHelper(state,'maren')?9:11});
    add({id:'deliver',label:'Deliver the medicine and report to Iona',detail:`Pays 120 XP and ${r.delay>=3?15:25} gold. ${r.promise==='active'?'The letter goes with it, its seal unbroken. ':''}Then you walk home to Briarwatch.`});
  }
  return o.map(d=>{const plan=d.skill?api.checkPlan(state,{check:{skill:d.skill,dc:d.dc,tools:d.tools,hero:true}}):null;
    return {...d,plan,description:(d.detail||d.description)+(plan?` Roll d20 ${R.formatSigned(plan.bonus)} vs DC ${plan.dc}${plan.advantage?' with advantage':''}${plan.disadvantage?' with disadvantage':''}.`:'')};});
}
function note(state,line,events){const r=current(state);r.history.push(line);r.history=r.history.slice(-24);events.push({type:'story',text:line});}
function apply(state,id,rng,events,api){
  let r=current(state);
  if(id==='start'){
    if(!home(state))return {ok:false,error:'Tamsin waits at Briarwatch’s east gate. Go there first.'};
    if(r?.phase==='complete')return {ok:false,error:'The medicine is delivered. This story is finished.'};
    if(!r){r=S.normalize({active:true,returnNode:state.story.nodeId,trust:state.story.flags.courierHelped?1:0});M.ensure(state).road=r;}
    r.active=true;M.ensure(state).pending=null;
    if(M.ensure(state).courier)state.chat.courier.active=false;
    api.enterNode(state,NODES[r.phase].id,events);
    const line=NODES[r.phase].opening+(state.story.flags.courierHelped&&r.history.length===0?' Tamsin has heard what you did for the courier at the ferry, and she looks at you as if that settles something.':'');
    if(!r.history.length)note(state,line,events);
    return {ok:true,kind:'chat',outcomeText:line};
  }
  if(id==='pause'){
    if(!r||!r.active)return {ok:false,error:'You are not on Lantern Road.'};
    if(state.combat?.active)return {ok:false,error:'Finish the fight first.'};
    r.active=false;M.ensure(state).pending=null;api.enterNode(state,r.returnNode,events);
    return {ok:true,kind:'chat',outcomeText:'You leave the wagon for now. Everything stays as you left it, and the notice board in Briarwatch takes you back.'};
  }
  const choice=options(state,api).find(o=>o.id===id);
  if(!choice)return {ok:false,error:'You have tried that already, or it is not possible now.'};
  if(id==='cache'){
    r.cacheClaimed=true;api.addItem(state,'herb-bundle',1,events);
    const line='Tamsin has the bundle ready under the counter, tied with the same string as the letter. “I said I would,” she says.';note(state,line,events);
    return {ok:true,kind:'chat',outcomeText:line};
  }
  r.attempted.push(id);let success=true;
  if(choice.plan){
    const p=choice.plan,roll=R.rollD20(rng,p);success=roll.natural+p.bonus>=p.dc;
    if(p.usesInspiration){state.player.inspiration=Math.max(0,state.player.inspiration-1);state.player.inspirationPrepared=false;}
    Gear.spendStory(state,p);
    events.push(rolled(state,choice,p,roll,success));
    if(!success)r.delay=Math.min(8,r.delay+1);
  }
  let line='';
  if(id==='rumor'){r.rumorHeard=true;line=r.axleKnown?'Bandits, people say. Tamsin shrugs. You have seen the axle for yourself, and it was rot.':'Bandits, somebody on the road told her. She did not see anyone herself, and she says so.';}
  if(id==='inspect'){r.axleKnown=success;line=success?'The axle is rotten right through, and there is no cut in it anywhere. Nobody did this. It is an old wagon that nobody looked after.':'There is too much mud on the break to say what caused it, and scraping it off has cost you time.';}
  if(id==='promise'){r.promise='active';r.trust=Math.min(3,r.trust+1);line='You give your word: the letter goes to Iona, and nobody opens it on the way. Tamsin holds on to it a moment longer before she lets go.';}
  if(id==='decline'){r.promise='declined';line='You would rather not carry it. Tamsin puts the letter back inside her coat and says she understands.';}
  if(id==='repair'){if(success){r.wagon='repaired';r.trust=Math.min(3,r.trust+1);line='The wheel holds. Tamsin gives it a kick to be sure, and then she grins. She will put in a word for you at the crossing.';}else line='The new pin bends like a spoon. It has cost you time and nothing else, but this needs a wheelwright, or the town’s own crew.';}
  if(id==='pay-repair'){state.player.gold-=8;r.wagon='hired';line='The wheelwright is done before the kettle boils, and takes his 8 gold. The wagon is ready to go.';events.push({type:'world',text:'You pay the wheelwright 8 gold.'});}
  if(id==='crew-repair'){r.wagon='crew';r.delay=Math.min(8,r.delay+2);line='The crew comes in its own good time, mends the wheel and will not take a coin for it. Half the morning has gone.';}
  if(id==='depart'){r.phase='crossing';api.enterNode(state,NODES.crossing.id,events);line=NODES.crossing.opening;}
  if(id==='scout'){r.riverKnown=success;line=success?'Upstream the old posts are still sound, and below them the water turns slow and quiet. A rope would hold there.':'The brook will not hold still long enough to be read. You have lost some time over it.';}
  if(id==='rope'||id==='ferry'||id==='raft'){
    if(id==='raft'){r.delay=Math.min(8,r.delay+2);success=true;}
    if(success){r.crossing=id;r.phase='infirmary';api.enterNode(state,NODES.infirmary.id,events);line=`${({rope:'Crate by crate, hand over hand, the medicine goes across on your rope.',ferry:'The ferryman grumbles, and then he takes the heavy end himself.',raft:'The raft comes when it comes. The medicine goes across dry, and late.'})[id]} ${NODES.infirmary.opening}`;}
    else if(id==='rope'){const loss=Math.min(2,Math.max(0,state.player.hp-1));state.player.hp-=loss;line=`The knot slips and takes you into the water with it, for ${loss} HP and some lost time. You still have the rope. There is the ferryman to ask, or the raft to wait for.`;}
    else line='The ferryman looks at the water, and at the crates, and says no. Talking has cost you time. There is still the raft.';
  }
  if(id==='open-parcel'){r.promise='broken';r.trust=Math.max(-2,r.trust-2);line='You break the seal. It is a list: bandages, lamp oil, clean linen if anyone has it. That is all it ever was, and now you have to hand it over open.';}
  if(id==='care'){r.care=success?'aided':'setback';if(success)r.trust=Math.min(3,r.trust+1);line=success?'You work down the crates beside Iona until every bottle has its place. Tamsin has stopped worrying aloud, which is how you know.':'Iona takes a bottle gently out of your hand and moves it to another shelf, and then she moves most of the others. No harm done, but it has taken a while.';}
  if(id==='deliver'){
    if(r.promise==='active'){r.promise='kept';r.trust=Math.min(3,r.trust+1);}
    r.quality=r.delay>=3?'delayed':'timely';r.phase='complete';r.active=false;r.rewardClaimed=true;
    const gold=r.quality==='timely'?25:15;state.player.gold+=gold;api.awardXp(state,120,events,TITLE);
    const tradeBefore=state.world.reputation.trade;
    state.world.reputation.trade=Math.min(20,state.world.reputation.trade+(r.trust>0?1:0));
    const tradeChange=state.world.reputation.trade-tradeBefore;
    state.story.flags.lanternRoadDelivered=true;
    api.enterNode(state,r.returnNode,events);
    line=[r.quality==='timely'?'Iona signs for the medicine while it can still do some good, and counts 25 gold into your hand.':'Iona signs for the medicine. It is late, and she does not say so. She counts 15 gold into your hand.',
      ({kept:'She turns Tamsin’s letter over, sees the seal whole, and nods.',broken:'She looks at the open letter, and then at you, and folds it away without a word.'})[r.promise]||'',
      tradeChange>0?'By evening the traders of Briarwatch have heard about it, and they speak well of you.':'',
      r.trust>0?'Tamsin says there will be a bundle of herbs with your name on it at the gate.':'Tamsin thanks you, and does not ask when you will be back.'].filter(Boolean).join(' ');
    events.push({type:'reward',text:`The medicine is delivered: 120 XP and ${gold} gold.`});
  }
  M.ensure(state).pending=null;note(state,line,events);
  return {ok:true,kind:'chat',outcomeText:line};
}
// Recognize a complete affirmative repair request with a payment-only contrast.
// Never erase a global "not"/"without": the rest of a refusal, condition, quote
// or compound request must not become an affirmative action. Unknown wording
// stays on the conservative clarification/model path. No payment is negotiated
// here: this selects the existing no-gold repair option for confirmation only.
const NONPAYMENT_REPAIR=new RegExp(
  "^(?:(?:i(?:'ll|\\s+will)?\\s+)|please\\s+)?"+
  "(?:offer\\s+(?:(?:my\\s+)?(?:labor|labour|help|work)\\s+)?to\\s+|(?:try|attempt)\\s+to\\s+)?"+
  "(?:repair|fix|mend)\\s+(?:(?:the|this|that)\\s+)?(?:(?:merchant|tamsin)'s\\s+)?"+
  "(?:(?:broken|damaged)\\s+)?(?:wagon|wheel|axle)"+
  "(?:\\s+in\\s+exchange\\s+for\\s+help(?:\\s+at\\s+the\\s+crossing)?)?"+
  "(?:\\s*,\\s*|\\s+)(?:"+
    "not\\s+(?:a\\s+payment|payment|gold|money|(?:with|for)\\s+(?:gold|money)|by\\s+paying)|"+
    "no\\s+(?:payment|gold)|"+
    "without\\s+(?:payment|paying(?:\\s+(?:gold|money|full\\s+price))?|spending\\s+(?:gold|money))|"+
    "(?:instead\\s+of|rather\\s+than)\\s+(?:a\\s+payment|payment|pay(?:ing)?(?:\\s+(?:gold|money|full\\s+price))?)"+
  ")[.!]?$"
);
function infer(text,state,api){
  // A deliberately small offline grammar. Ambiguity never silently chooses a route.
  if(!present(state))return null;
  const input=String(text).toLowerCase().replace(/[‘’]/g,"'").trim();
  const repairMention=/\b(repair|fix|mend)\b[\s\S]*\b(wagon|wheel|axle)\b/.test(input);
  // Keep new repair-specific caution from changing other approaches (for example,
  // negotiating ferry passage without paying remains a separate supported action).
  if(/\b(and|then|while)\b/.test(input)||repairMention&&/\b(also|or)\b|[;\r\n]|[.!]\s+\S/.test(input))return {clarify:'That is more than one thing. Say the first one, and the next can follow.'};
  if(NONPAYMENT_REPAIR.test(input))return options(state,api).some(o=>o.id==='repair')
    ?{optionId:'road:repair'}
    :{clarify:'You have already had your try at that repair. Nothing has happened yet.'};
  if(/\b(not|never|don't|cannot|can't)\b/.test(input)||/^(can|could|should|would|what|how)\b/.test(input)||input.endsWith('?')||
      repairMention&&(/\b(no|won't|wouldn't|couldn't|shouldn't|refuse|decline|without|if|unless|maybe|perhaps|might|would|could|should)\b|\b(instead of|rather than)\b/.test(input)||input.includes('?')))return {clarify:'It is not clear whether you mean to do that. Say what you do, or switch to Ask for a question. Nothing has happened yet.'};
  const matches=[];const offered=options(state,api);
  const rules={repair:/\b(repair|fix|mend)\b.*\b(wagon|wheel|axle)\b/,inspect:/\b(inspect|examine|investigate)\b.*\b(axle|wheel|wagon)\b/,promise:/\b(promise|agree)\b.*\b(letter|sealed|unopened)\b/,rope:/\b(rope)\b.*\b(cross|anchor|rig|medicine)\b|\b(rig|cross|anchor)\b.*\brope\b/,ferry:/\b(negotiate|persuade|bargain)\b.*\b(ferry|ferryman|passage)\b/,deliver:/\b(deliver|hand over)\b.*\b(medicine|supplies)\b/,scout:/\b(study|inspect|scout)\b.*\b(current|river|posts)\b/};
  for(const [id,re]of Object.entries(rules))if(re.test(input)&&offered.some(o=>o.id===id))matches.push(id);
  if(matches.length===1)return {optionId:'road:'+matches[0]};
  if(matches.length>1)return {clarify:'That could mean more than one of the steps on the page. Say which one, or pick it there.'};
  return null;
}
function answer(state,text){
  const r=current(state);if(!r)return null;
  const q=String(text).toLowerCase();
  const told=known(state).join(' ');
  if(/promise|letter|trust|bandit|rumor|axle|happen|remember/.test(q))return told||(r.phase==='complete'?'The medicine reached the old mill infirmary. Lantern Road is behind you.':'You do not know more about that yet. Asking and looking around on the page will tell you.');
  if(present(state))return `${NODES[r.phase].objective} ${told}`.trim();
  return r.phase==='complete'?`The medicine reached the old mill infirmary. Lantern Road is behind you. ${told}`.trim():null;
}
function view(state,api){const r=current(state);return r?{...r,title:TITLE,facts:facts(state),known:known(state),present:present(state),options:options(state,api).map(shown)}:null;}
module.exports={TITLE,NODES,register,home,present,facts,options,apply,infer,answer,view};
