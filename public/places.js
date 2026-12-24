/* Which picture goes with the place the player is looking at.
 * Pure: reads the public view (src/engine.js buildView), touches nothing, and never throws.
 *
 * A place is written 'scene' or 'scene:option,option' ('interior:beds'). The scenes are drawn in
 * art-kit.js, art-towns.js and art-wilds.js. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.BriarwatchPlaces=factory();
})(typeof window==='object'?window:globalThis,function(){
 'use strict';
 const has=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);

 const TOWNS={briarwatch:'briarwatch',ashford:'ashford',highpass:'highpass',merrowgate:'merrowgate',cinderfold:'cinderfold',saltwick:'saltwick',vell:'vell',lantry:'lantry',orme:'orme'};
 // A bounty is fought outside the town that posted it (src/bounty.js).
 const BOUNTIES={briarwatch:'forest',ashford:'road',highpass:'summit',merrowgate:'merrowgate',cinderfold:'gallery',saltwick:'ironroad:fires',vell:'ironroad:fires',lantry:'white',orme:'white'};

 // Story pages by id. A page without its own line uses the longest beginning that has one:
 // 'scene-bridge-camp-night' is found under 'scene-bridge-camp'.
 const NODES={
  // Book One: the bell
  'briarwatch-square':'briarwatch','dera-forge':'forge','tovin-infirmary':'interior:beds','nessa-offer':'interior',
  'forest-edge':'forest','old-shrine':'shrine','mist-hollow':'hollow','mist-hollow-after':'hollow:after','ambush-aftermath':'forest',
  'underroad':'tunnel','root-gate':'rootgate','hollow-court':'court','vault-antechamber':'bellvault:door','bell-vault':'bellvault:ringing','ending':'briarwatch',
  'lantern-road-wagon':'road','lantern-road-crossing':'ford:brook','lantern-road-infirmary':'interior:beds',
  // Nights and mornings between the chapters
  'scene-bridge-camp':'camp','scene-chairs-camp':'highpass','scene-fenmere-bakery':'gloam','scene-southroad-camp':'bridge','scene-harbour-camp':'interior',
  'scene-keeper-cards':'interior:beds','scene-hollin-camp':'interior','scene-cinderfold-camp':'signal:snow','scene-vote-camp':'forge',
  'scene-oath-epilogue':'forge','scene-oath-epilogue-account':'hall','scene-oath-epilogue-oath':'casting','scene-oath-epilogue-end':'briarwatch',
  'scene-letter-camp':'forge','scene-rite-camp':'highpass','scene-pass-camp':'interior','scene-saltwick-camp':'ironroad:fires','scene-vell-ysolde':'vell',
  'scene-vell-camp':'interior','scene-witness-camp':'ironroad:fires','scene-home-aster':'briarwatch','scene-home-camp':'briarwatch','scene-vault-camp':'vell',
  'scene-b3-partone-end':'forge','scene-b3-partone-end-corvane':'highpass','scene-price-camp':'interior','scene-wren-nessa':'cinderfold','scene-order-mags':'saltwick',
  'scene-ashford-camp':'ashford','scene-seal-sable':'interior:cell','scene-seal-sable-snow':'highpass','scene-winter-camp':'briarwatch',
  'scene-firstbell':'given','scene-firstbell-home':'forge',
  'scene-walker-camp':'interior','scene-records-camp':'interior','scene-ballad-camp':'forge','scene-company-camp':'merrowgate','scene-davin-camp':'saltwick',
  'scene-book-camp':'interior','scene-key-camp':'casting','scene-letters-camp':'vault:door','scene-embassy-camp':'interior','scene-b4-partone-end':'northdoor',
  'scene-lantry-camp':'interior','scene-sheddon-camp':'orme','scene-orme-camp':'tally','scene-greve-camp':'interior','scene-thrum-nessa':'village','scene-reckoning-camp':'orme',
  'scene-potbells-camp':'potbell:empty','scene-hush-camp':'white','scene-column-camp':'peaks','scene-b4-parttwo-end':'northdoor',
  'scene-knot-camp':'interior','scene-invoice-camp':'interior','scene-quietnight-camp':'briarwatch','scene-gatehouse-camp':'highpass','scene-ford-camp':'camp',
  'scene-hospice-camp':'interior:beds','scene-signal-camp':'signal:snow','scene-b4-parting-end':'casting','scene-b4-parting-end-telling':'cinderfold','scene-b4-parting-end-home':'forge',
  // Side jobs
  'job-room':'interior','job-letters':'highpass','job-nightbell':'shrine','job-afterdark':'merrowgate','job-boat':'merrowgate','job-boat-hospice':'interior:beds',
  'job-minersvote':'hall','job-well':'briarwatch','job-coach':'cinderfold','job-apprentice':'briarwatch','job-library':'interior:cell','job-beds':'interior','job-beds-night':'highpass',
  'job-oil':'saltwick','job-census':'interior','job-brothers':'vell','job-debtbook':'merrowgate','job-debtbook-strongroom':'interior','job-mould':'gallery','job-lamps':'saltwick',
  'job-roster':'briarwatch','job-roster-hall':'hall','job-rue-doors':'interior','job-third-verse':'briarwatch','job-bett-berth':'merrowgate','job-ninth-rope':'lid',
  'job-painted-door':'lantry','job-white-wool':'lantry','job-burdock-mistake':'tally','job-southern-hand':'tally','job-other-invoice':'interior',
  'job-wold-family':'briarwatch','job-lower-town':'ashford','job-walkers-names':'interior:beds',
  // Special monsters, the inn's night scenes, and a companion who will not leave you at the stair
  'special-snapjaw':'marsh','special-greyback':'summit','special-tollclaw':'merrowgate','special-clinker':'gallery','special-tallow':'saltwick',
  'special-candle-eater':'deep','special-whitecoat':'northdoor','special-snowcat':'pass',
  'tavern':'interior','away-orin-stay':'vault:door','away-maren-stay':'vault:door','away-nessa-stay':'vault:door'
 };

 // Chapters by id: one picture, or one for each page in PHASES order (a shorter list keeps its last).
 const PHASES=['start','approach','crisis','after','ledge'];
 const QUESTS={
  bell:'bellvault:ringing',
  road:'road',marsh:'marsh',bridge:'bridge',archive:'archive',signal:'signal',summit:'summit',breach:'quiet',beacon:'beacon',trial:'trial',aftermath:'road',
  // Book Two
  chairs:['hall','highpass','pass','hall'],fenmere:'gloam',southroad:['briarwatch','bridge'],harbour:['merrowgate','merrowgate','hall','merrowgate'],
  keeper:['interior','merrowgate','interior:beds'],hollin:['ruins','ruins','hall','ruins'],cinderfold:['cinderfold','gallery','lid','cinderfold'],
  vote:['forge','briarwatch'],motherbell:['cinderfold','casting','casting:ringing','casting'],oath:['casting','casting','casting:ringing','casting'],
  // Book Three
  'b3-letter':['briarwatch','forge','briarwatch'],'b3-rite':['highpass','interior:cell'],'b3-pass':'pass','b3-saltwick':['ironroad','saltwick'],'b3-vell':'vell','b3-witness':'vell',
  'b3-home':['ironroad','briarwatch'],'b3-vault':['vell','vault'],'b3-greatbell':'vell','b3-paid':['vell','ironroad:fires','ironroad:fires','ironroad'],
  'b3-price':'merrowgate','b3-wren':['cinderfold','lid','lid','cinderfold'],'b3-order':['ironroad:fires','saltwick'],'b3-ashford':['ashford','ashford','gloam'],
  'b3-seal':['highpass','hall','highpass'],'b3-winter':['briarwatch','hall','watchline','hall'],'b3-company':['vell','vault:door'],
  'b3-deep':'deep','b3-promise':'given','b3-firstbell':'given',
  // Book Four
  'b4-walker':['highpass','pass','pass','highpass'],'b4-records':'ashford','b4-ballad':['briarwatch','watchline:summer','watchline:summer','briarwatch'],'b4-company':'merrowgate',
  'b4-davin':['ironroad:fires','saltwick'],'b4-book':['highpass','pass','pass','highpass'],'b4-key':['cinderfold','lid','lid','casting'],'b4-letters':['vell','given'],
  'b4-embassy':['hall','highpass','pass','hall'],'b4-peaks':['peaks','peaks','northdoor','peaks'],
  'b4-lantry':['white','lantry'],'b4-sheddon':['village','white'],'b4-orme':['orme','tally'],'b4-greve':['village:long','village:long','village:long','interior'],'b4-thrum':'village',
  'b4-reckoning':'tally:doors','b4-potbells':'potbell','b4-hush':'white','b4-column':['white','peaks'],'b4-northdoor':'northdoor',
  'b4-knot':['pass','highpass','pass','highpass'],'b4-invoice':['hall','hall','highpass','hall'],
  // The one night Briarwatch chose not to ring: the tower stands, and no sound goes out from it.
  'b4-quietnight':['briarwatch:silent','watchline:summer','watchline:summer','briarwatch:silent'],
  'b4-gatehouse':'highpass','b4-ford':['ashford','ford','ford','camp'],'b4-hospice':['interior:beds','merrowgate'],'b4-signal':['cinderfold','signal:snow'],
  'b4-ropes':['cinderfold','cinderfold','lid','casting'],'b4-lid':['lid','lid','lid','casting'],'b4-parting':['casting','casting','lid','casting']
 };

 // The fights of Book One, which has no chapters of its own.
 const FIGHTS={'Ambush on the Bell Road':'forest',"The Snare-Keeper's Pack":'hollow','The Hollow Court':'court','The Bell Beneath Briarwatch':'bellvault:ringing','The Traitor at the Bell':'bellvault:ringing'};
 // For adventures written during play, whose ids say nothing: the first line that matches the place's own words.
 const WORDS=[
  [/proving ground|echo court|\btrials?\b|\barena\b/,'trial'],[/north door/,'northdoor'],[/hall of legends|north road|north face|\bsaddle\b/,'peaks'],
  [/hollin/,'ruins'],[/fenmere (marsh|fen|spillway)/,'marsh'],[/fenmere|\bgloam\b/,'gloam'],[/quiet district|tallowmarket/,'quiet'],[/\biron road/,'ironroad'],[/long tally|long hall/,'tally'],
  [/hollow court/,'court'],[/briarwood|bramble/,'forest'],
  [/under-?road|tunnel|sewer|drains?\b|catacomb|crypt|\btombs?\b|barrow|\bcaves?\b|cavern|passage|undercroft/,'tunnel'],[/\bmines?\b|\bgaller(y|ies)\b|quarry|mineshaft|\bshafts?\b/,'gallery'],
  [/\bvaults?\b/,'vault'],[/\bthe deep\b|abyss|chasm|\bpit\b/,'deep'],
  [/drowned|sunken|archive|library|scriptori/,'archive'],[/shrine|chapel|temple|\baltar|abbey|monastery|pilgrim/,'shrine'],
  [/marsh|\bfens?\b|\bbogs?\b|swamp|\bmires?\b|\breeds?\b|wetland/,'marsh'],[/bridge|\bspan\b/,'bridge'],[/\bfords?\b|river|\bbrook|stream\b|\bmills?\b|\bweir|\blakes?\b/,'ford:brook'],
  [/beacon/,'beacon'],[/tower|lighthouse|\bspire|observatory|\bsignal/,'signal'],
  [/hospice|infirmar|sick-?room|hospital/,'interior:beds'],[/\bcells?\b|prison|\bgaol|\bjail|dungeon/,'interior:cell'],
  [/\binns?\b|tavern|taproom|lodging|\bkitchen|\bcellar/,'interior'],
  [/\bwold\b|snow|\bcairn|\bice\b|glacier|blizzard|frozen|\bwhite\b/,'white'],
  [/\bcamps?\b|campsite|encampment|\btents?\b|watch-?fire|bonfire/,'camp'],[/summit|\bcrags?\b|\bpeaks?\b|mountain|\bcliffs?\b|\bridge\b|glasswind/,'summit'],[/\bpass\b|palisade|switchback/,'pass'],
  [/\bruin|burned|burnt|ashen/,'ruins'],[/foundry|casting|furnace|\bkilns?\b/,'casting'],[/\bforge|smithy/,'forge'],
  [/briarwatch/,'briarwatch'],[/ashford/,'ashford'],[/highpass/,'highpass'],[/merrowgate/,'merrowgate'],[/cinder ?fold/,'cinderfold'],[/saltwick/,'saltwick'],[/\bvell\b/,'vell'],[/lantry/,'lantry'],[/\borme\b/,'orme'],
  [/harbou?r|\bquays?\b|\bdocks?\b|wharf|\bcoast|\bbay\b|\bcove\b|\bpier\b|\bsea\b/,'merrowgate'],
  [/\bforest|\bwoods?\b|woodland|briar|copse|thicket|\bglade|\bgrove|\btrees\b/,'forest'],
  [/council|\bcourt\b|\bhalls?\b|\bmoot\b|assembly|castle|\bkeep\b|manor|palace|auction/,'hall'],[/\boffice|\bhouse\b|\bshop\b|cottage|\broom\b/,'interior'],
  [/\bgates?\b|border/,'pass'],[/\broads?\b|crossroads|\bhighway|caravan|\blanes?\b/,'road']
 ];

 const byNode=id=>{for(let k=id;k;k=k.slice(0,Math.max(0,k.lastIndexOf('-'))))if(has(NODES,k))return NODES[k];return null;};
 const byQuest=(id,phase)=>{if(!has(QUESTS,id))return null;const q=QUESTS[id];return Array.isArray(q)?q[Math.min(Math.max(0,PHASES.indexOf(phase)),q.length-1)]:q;};
 const byWords=text=>{const s=typeof text==='string'?text.toLowerCase():'';const hit=s&&WORDS.find(([re])=>re.test(s));return hit?hit[1]:null;};

 function find(view){
  const scene=view.scene||{},world=view.world||{},id=typeof scene.id==='string'?scene.id:'',active=world.activeQuest,fight=String(view.combat?.name||'');
  // Fights that borrow a town's page but are not fought in its square: a bounty, practice, or one gone back to after a rescue.
  if(/^the echo court/i.test(fight))return 'trial';
  if(has(FIGHTS,fight||scene.lostFight))return FIGHTS[fight||scene.lostFight];
  const townPage=id.startsWith('town-')?id.slice(5):null;
  if(/^bounty\b/i.test(fight))return has(BOUNTIES,townPage||world.townId)?BOUNTIES[townPage||world.townId]:'road';
  if(fight&&townPage&&active){const at=byQuest(active,'crisis');if(at)return at;}
  // A lost fight is shown where it was lost.
  if(scene.defeat||id==='defeat'){
   const lost=byQuest(active,'crisis')||byWords(scene.location);if(lost)return lost;
   if(!active&&world.bellComplete!==true)return QUESTS.bell;
   return has(TOWNS,world.townId)?TOWNS[world.townId]:'road';
  }
  const page=/^q-(.+)-(start|approach|crisis|after|ledge)$/.exec(id);
  return (has(TOWNS,townPage)&&TOWNS[townPage])||byNode(id)||(page&&byQuest(page[1],page[2]))||byQuest(active,'start')
   ||(has(TOWNS,world.town?.id)&&TOWNS[world.town.id])||byWords(scene.location)||byWords(scene.title)||'road';
 }

 // What the player is looking at: { scene, options } for BriarwatchArt.svg(scene, format, options).
 function place(view){
  const v=view&&typeof view==='object'?view:{},[scene,list='']=find(v).split(':'),options={};
  for(const k of list.split(','))if(k)options[k]=true;
  // Until the first book ends the ward-bell is silent and it rains. Every ending of that book brings the bell back,
  // and its last page already hears it ("The ward-bell sounds once across the wet roofs"), one step before the save says so.
  if(scene==='briarwatch'&&!options.silent&&v.world?.bellComplete!==true&&v.scene?.id!=='ending')Object.assign(options,{silent:true,rain:true});
  return {scene,options};
 }
 return {place,TOWNS,NODES,QUESTS,WORDS};
});
