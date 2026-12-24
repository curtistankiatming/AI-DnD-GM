'use strict';
// What the player decided, read from the save. The journal, the song about the hero and the AI storyteller all ask here,
// so they always name the same answer.

// A page is left behind once a choice on it was made ("page", or "page>choice" for one choice of it).
const chosen=(state,page)=>{const [node,choice]=page.split('>'),made=state.story?.completedChoices?.[node];return Array.isArray(made)&&(choice?made.includes(choice):made.length>0);};
const everybody=state=>[...new Set([...(state.party||[]),...Object.values(state.world?.away||{}).map(a=>a?.member)].filter(Boolean).map(m=>m.id))];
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
module.exports={taken,chosen,everybody};
