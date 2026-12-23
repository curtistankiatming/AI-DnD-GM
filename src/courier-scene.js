'use strict';
// A bounded, optional interactive scenario. The model chooses an approach, never
// a DC, reward, item, story flag or dice result. All routes are also playable offline.
const M=require('./chat-memory');
const Gear=require('./gear');
const R=require('./rules');
const {SKILLS}=require('./content');
const {successProbability}=require('./engine-core');
const TITLE='The Courier at the Ferry';
const OPENING='At Briarwatch’s ferry, a courier is being held over a disputed toll. A ledger lies on the desk, a ferryman watches the quay, and a guard blocks the gangway. You could look into it, argue the case, distract the guard, or find some practical way to help.';
// A check of a side story, told the way every other check is: who rolled what, for the page and the log.
function rolled(state,choice,p,roll,success){
  const total=roll.natural+p.bonus;
  return {type:'roll',tone:success?'good':'bad',text:`${choice.label}: ${roll.rolls.join('/')} ${R.formatSigned(p.bonus)} = ${total} vs DC ${p.dc}: ${success?'success':'setback'}.`,roll:{...roll,bonus:p.bonus,total,dc:p.dc,success,actor:state.player.name,actorId:'player',checkName:SKILLS[p.skillId]?.name||p.skillId}};
}
// The odds of a choice, for the ring beside it.
function odds(plan){
  if(!plan)return null;
  const mode=plan.advantage?'advantage':plan.disadvantage?'disadvantage':'normal';
  return {actorId:'player',skill:SKILLS[plan.skillId]?.name||plan.skillId,bonus:plan.bonus,dc:plan.dc,mode,probability:Math.round(successProbability(plan.dc,plan.bonus,mode)*100)};
}
// What the page shows of one choice.
const shown=({id,label,detail,description,plan})=>({id,label,description,about:detail||description,check:odds(plan)});
function available(state){return !state.combat?.active && ['briarwatch-square','town-briarwatch'].includes(state.story.nodeId);}
function options(state,api){
  const c=M.ensure(state).courier;
  if(!c?.active||c.resolved||!available(state))return [];
  const definitions=[
    {id:'ledger',label:'Inspect the toll ledger',skill:'investigation',dc:10,detail:'Look for a mistake in the sums. If the guard catches you at it, you still learn that the ferryman saw the quarrel.'},
    {id:'ferryman',label:'Ask the ferryman for testimony',skill:'persuasion',dc:10,detail:'He saw what happened. If he will not say so in front of the guard, he can tell you who will help.'},
    {id:'distract',label:'Distract the guard while the party prepares',skill:'deception',dc:12,detail:'Get the guard to look the other way for a moment. That alone does not free the courier, and if it goes wrong the rescue gets harder.'},
    {id:'negotiate',label:'Challenge the toll and ask for the courier’s release',skill:'persuasion',dc:(c.clue?9:c.rapport?11:13),detail:'It is easier with proof or a witness. If the guard refuses, you can still ask the town for help.'},
    {id:'rope',label:'Use your rope to help the courier past the blocked gangway',skill:'athletics',dc:12,tools:['silk-rope'],detail:'The guard is looking the other way. A slip costs you 2 HP at most, and you can still ask the town for help.'},
    {id:'aid',label:'Request civic assistance and wait for a lawful release',detail:'No roll. It takes longer and pays 40 XP and no gold, but the courier goes free.'}
  ];
  return definitions.filter(d=>!c.attempted.includes(d.id) && (d.id!=='rope'||(c.distraction&&api.hasItem(state,'silk-rope'))))
    .map(d=>{const plan=d.skill?api.checkPlan(state,{check:{skill:d.skill,dc:d.dc+(c.setbacks>1?1:0),tools:d.tools,hero:true}}):null;
      return {...d,plan,description:plan?`${d.detail} ${plan.skillId}: d20 ${R.formatSigned(plan.bonus)} vs DC ${plan.dc}${plan.advantage?' with advantage':''}${plan.disadvantage?' with disadvantage':''}.` : d.detail};});
}
function apply(state,id,rng,events,api){
  const memory=M.ensure(state);
  if(id==='start'){
    if(!available(state))return {ok:false,error:'The courier is held at the ferry in Briarwatch. Go there first.'};
    if(memory.courier?.resolved)return {ok:false,error:'The courier is already free. This story is finished.'};
    if(!memory.courier)memory.courier={active:true,resolved:false,clue:false,rapport:false,distraction:false,setbacks:0,attempted:[],facts:[]};
    else memory.courier.active=true;
    memory.pending=null;events.push({type:'story',text:OPENING});
    return {ok:true,kind:'chat',outcomeText:OPENING};
  }
  if(id==='pause'){
    if(memory.courier)memory.courier.active=false;
    memory.pending=null;return {ok:true,kind:'chat',outcomeText:'You leave the courier for now. What you found out is not lost, and the notice board in Briarwatch takes you back.'};
  }
  const choice=options(state,api).find(o=>o.id===id);
  if(!choice)return {ok:false,error:'You have tried that already, or it is not possible now.'};
  const c=memory.courier; c.attempted.push(id);
  let success=true;
  if(choice.plan){
    const p=choice.plan,roll=R.rollD20(rng,p);success=roll.natural+p.bonus>=p.dc;
    if(p.usesInspiration){state.player.inspiration=Math.max(0,state.player.inspiration-1);state.player.inspirationPrepared=false;}
    Gear.spendStory(state,p);
    events.push(rolled(state,choice,p,roll,success));
  }
  let line='';
  if(id==='ledger'){c.clue=success;line=success?'The ledger charges the courier twice for the same crossing. That is proof, in the guard’s own hand.':'The guard shuts the ledger under your nose. Behind him the ferryman clears his throat: he was there, he says, he saw the whole quarrel.';}
  if(id==='ferryman'){c.rapport=success;line=success?'The ferryman will say it to anyone who asks: the courier had already paid. That makes your case a good deal stronger.':'The ferryman will not cross the guard. But he nods up the hill towards the town office. They will help, he says, and they will not want paying for it.';}
  if(id==='distract'){c.distraction=success;line=success?'The guard turns to see what the noise is. You have a moment, no more, and the courier is still on the wrong side of the gangway.':'The guard sees through it and plants his feet by the gangway. The courier is no worse off, but you will need another way.';}
  const resolved=id==='aid'||(['negotiate','rope'].includes(id)&&success);
  if(id==='negotiate'&&!success)line='The guard hears you out and shakes his head. The courier stays where he is. The town office could still settle it.';
  if(id==='rope'&&!success){const before=state.player.hp;state.player.hp=Math.max(1,state.player.hp-2);line=`The rope slips on the wet timber and you come down hard, for ${before-state.player.hp} HP. Someone catches your collar. The town office could still settle it.`;}
  if(!success)c.setbacks++;
  if(resolved){
    c.resolved=true;c.active=false;
    const xp=id==='aid'?40:80,gold=id==='aid'?0:20;
    line=id==='aid'?'An official comes down from the town office, reads the ledger twice and strikes out the second toll. The courier goes free, an hour later than he hoped.':'It works. The guard steps aside, the ferryman writes the toll down properly this time, and the courier shakes every hand in the party before he runs for the boat.';
    state.player.gold+=gold;api.awardXp(state,xp,events,TITLE);
    state.story.flags.courierHelped=true;
    state.world.reputation.trade=Math.min(20,state.world.reputation.trade+1);
    events.push({type:'reward',text:`The courier is free: ${xp} XP${gold?`, ${gold} gold`:''}, and Briarwatch’s traders think a little better of you.`});
  }
  c.facts.push(line);c.facts=c.facts.slice(-12);memory.pending=null;
  events.push({type:'story',text:line});return {ok:true,kind:'chat',outcomeText:line};
}
module.exports={TITLE,OPENING,available,options,apply,rolled,shown};
