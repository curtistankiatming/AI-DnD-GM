'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const E=require('../src/engine');// also registers the Lantern Road pages
const {STORY_NODES}=require('../src/content'),X=require('../src/expansion');
const Art=require('../public/art-kit'),Places=require('../public/places');
for(const file of ['art-towns','art-wilds'])require('../public/'+file)(Art);
const FRAMES=['tall','band','wide'];
const known=p=>{assert.ok(p&&typeof p.scene==='string'&&p.options&&typeof p.options==='object');assert.ok(Object.hasOwn(Art.SCENES,p.scene),`no picture called ${p.scene}`);return p;};
const key=p=>[p.scene,...Object.keys(p.options).sort()].join(':');
const at=(id,world={},more={})=>Places.place({scene:{id,...more},world});

// ---- Every place has a picture ----
test('every town has its own picture',()=>{
 assert.deepEqual(Object.keys(Places.TOWNS).sort(),Object.keys(X.TOWNS).sort());
 const seen=Object.keys(X.TOWNS).map(id=>{const p=known(at('town-'+id,{townId:id,bellComplete:true}));assert.equal(p.scene,id);assert.deepEqual(known(Places.place({world:{town:{id},bellComplete:true}})),p);return p.scene;});
 assert.equal(new Set(seen).size,9);
});
test('every story page is placed on purpose, not by falling through to the road',()=>{
 const ids=Object.keys(STORY_NODES);assert.ok(ids.length>=457);
 // A companion's leaving or coming back is told in whatever town the party is in.
 const anywhere=/^away-\w+-(leave|back)$/;
 const lines=id=>{for(let k=id;k;k=k.slice(0,Math.max(0,k.lastIndexOf('-'))))if(Object.hasOwn(Places.NODES,k))return true;const q=/^q-(.+)-(start|approach|crisis|after|ledge)$/.exec(id);return Boolean(q&&Object.hasOwn(Places.QUESTS,q[1]))||id.startsWith('town-')||id==='defeat';};
 for(const id of ids){known(at(id,{},{location:STORY_NODES[id].location}));if(anywhere.test(id))assert.equal(at(id,{town:{id:'highpass'}}).scene,'highpass');else assert.ok(lines(id),id+' has no line in places.js');}
});
test('every line in places.js is used and names a real picture',()=>{
 const ids=Object.keys(STORY_NODES);
 for(const k of Object.keys(Places.NODES))assert.ok(ids.some(id=>id===k||id.startsWith(k+'-')),k+' matches no story page');
 const used=[...Object.values(Places.TOWNS),...Object.values(Places.NODES),...Object.values(Places.QUESTS).flat(),...Places.WORDS.map(w=>w[1])];
 for(const u of used)assert.ok(Object.hasOwn(Art.SCENES,u.split(':')[0]),u);
});
test('every chapter, side job and trial has a picture by its id alone',()=>{
 for(const id of ['bell',...Object.keys(X.QUESTS)]){assert.ok(Object.hasOwn(Places.QUESTS,id),id);known(at('',{activeQuest:id}));known(at('defeat',{activeQuest:id},{defeat:true}));}
 for(const id of Object.keys(X.SIDE_JOBS)){assert.ok(Object.hasOwn(Places.NODES,'job-'+id),id);known(at('job-'+id));}
 assert.equal(at('q-ai-7-4f2a-start',{activeQuest:'ai-7-4f2a'},{location:'The Proving Ground beyond the old border road'}).scene,'trial');
 assert.equal(at('q-ai-8-4f2a-start',{activeQuest:'ai-8-4f2a'},{location:'The Hall of Legends above the Highpass peaks'}).scene,'peaks');
});

// ---- The order: page, chapter, town, words, road ----
test('page before chapter, chapter before town, town before words, words before the road',()=>{
 const world={activeQuest:'marsh',town:{id:'orme'}},location='a drowned library';
 assert.equal(at('root-gate',world,{location}).scene,'rootgate');
 assert.equal(at('unheard-of',world,{location}).scene,'marsh');
 assert.equal(at('unheard-of',{town:{id:'orme'}},{location}).scene,'orme');
 assert.equal(at('unheard-of',{},{location}).scene,'archive');
 assert.equal(at('unheard-of',{},{location:'nowhere at all'}).scene,'road');
});
test('an adventure written during play is placed by its own words',()=>{
 const want={'The marsh below Fenmere':'gloam','Reed beds east of the mill':'marsh','The Briarwood, two miles in':'forest','The old toll bridge':'bridge','A collapsed mine above Cinder Fold':'gallery','Merrowgate docks':'merrowgate',
  'The lighthouse at Gull Point':'signal','The council hall':'hall','A burned farmhouse':'ruins','The snowfields north of Orme':'white','The sewers under Merrowgate':'tunnel','The Gilded Goose inn':'interior','The Iron Road':'ironroad',
  'The prison at Vell':'interior','Highpass':'highpass','Dera\'s forge':'forge','A roadside shrine':'shrine'};
 for(const [location,scene]of Object.entries(want))assert.equal(known(at('q-ai-1-abc-start',{activeQuest:'ai-1-abc'},{location})).scene,scene,location);
});
test('a fight is shown where it is fought, and a defeat where it was lost',()=>{
 const fight=(name,id)=>known(Places.place({scene:{id},world:{town:null,townId:id.slice(5),bellComplete:true},combat:{name}})).scene;
 assert.equal(fight('Bounty: Bramble Poacher','town-briarwatch'),'forest');assert.equal(fight('Bounty: White-coat Bear','town-lantry'),'white');
 for(const id of Object.keys(X.TOWNS))fight('Bounty: anyone','town-'+id);
 assert.equal(fight('The Echo Court — practice','town-highpass'),'trial');
 assert.equal(key(at('defeat',{activeQuest:'bell'},{defeat:true})),'bellvault:ringing');
 assert.equal(at('defeat',{activeQuest:'b3-winter'},{defeat:true}).scene,'watchline');
 assert.equal(at('defeat',{activeQuest:null,townId:'ashford',bellComplete:true},{defeat:true}).scene,'ashford');
});
test('nothing a view can hold makes it throw',()=>{
 for(const v of [undefined,null,0,'x',[],{},{scene:null,world:null},{scene:{id:7,location:{}},world:{town:'x',activeQuest:[]},combat:{name:5}},...['__proto__','constructor','toString','hasOwnProperty','q-__proto__-start','town-constructor','-','--a-'].flatMap(id=>[{scene:{id}},{scene:{id:'defeat',defeat:true},world:{activeQuest:id,townId:id}},{world:{town:{id},activeQuest:id}},{scene:{id:'town-'+id},world:{townId:id},combat:{name:'Bounty: x'}}])])known(Places.place(v));
});

// ---- The bell of Briarwatch ----
test('the ward-bell is silent in the rain until the first book ends, and rings after it',()=>{
 for(const id of ['briarwatch-square','town-briarwatch','job-roster-board'])assert.deepEqual(at(id,{bellComplete:false}),{scene:'briarwatch',options:{silent:true,rain:true}},id);
 assert.deepEqual(at('ending',{bellComplete:false}),{scene:'briarwatch',options:{}});
 for(const id of ['town-briarwatch','q-b3-letter-start','q-vote-crisis','scene-home-camp-hours'])assert.deepEqual(at(id,{bellComplete:true}),{scene:'briarwatch',options:{}},id);
 // The one night the village chose not to ring: silent, and dry.
 assert.deepEqual(at('q-b4-quietnight-start',{bellComplete:true}),{scene:'briarwatch',options:{silent:true}});
});
test('a real new save opens on the silent bell',()=>{
 const state=E.createNewGame({name:'Test',classId:'fighter'}),view=E.buildView(state.state||state);
 assert.equal(view.scene.id,'briarwatch-square');assert.equal(view.world.bellComplete,false);
 assert.deepEqual(Places.place(view),{scene:'briarwatch',options:{silent:true,rain:true}});
});

// ---- The pictures themselves ----
const OPTIONS={};
const note=p=>(OPTIONS[p.scene]||=new Map()).set(key(p),p.options);
for(const s of Object.keys(Art.SCENES))note({scene:s,options:{}});
for(const u of [...Object.values(Places.NODES),...Object.values(Places.QUESTS).flat(),...Places.WORDS.map(w=>w[1])]){const [scene,o='']=u.split(':');note({scene,options:Object.fromEntries(o.split(',').filter(Boolean).map(k=>[k,true]))});}
note({scene:'briarwatch',options:{silent:true,rain:true}});
const LIMIT=112*1024;// drawn in the page, never sent: the limit keeps the drawing quick
for(const [scene,list]of Object.entries(OPTIONS))test('picture '+scene,()=>{
 for(const [name,options]of list)for(const frame of FRAMES){
  const svg=Art.svg(scene,frame,options),where=`${name} ${frame}`;
  assert.match(svg,/^<svg /,where);
  assert.doesNotMatch(svg,/NaN|Infinity|undefined|style=|<style|<script|<text|\son\w+=|href=/,where);
  assert.deepEqual([...svg.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)].map(m=>m[1]).filter(c=>!/^(#[0-9a-f]{6}|none)$/i.test(c)),[],where+' uses something that is not a colour');
  assert.equal(Art.svg(scene,frame,options),svg,where+' changes between calls');
  assert.ok(Buffer.byteLength(svg)<LIMIT,`${where} is ${Math.round(Buffer.byteLength(svg)/1024)} KB`);
 }
});
const lum=h=>{const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
const contrast=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
test('white text reads on the dark ink of every picture, and so does the light ink',()=>{
 for(const [name,ink]of Object.entries(Art.INKS)){assert.ok(contrast('#ffffff',ink.near)>=12,name+' near');assert.ok(contrast(ink.light,ink.near)>=7,name+' light');}
});
test('the pages load these files with nothing a strict content policy would stop',()=>{
 for(const f of ['places.js','art-wilds.js'])assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../public',f),'utf8'),/\beval\(|new Function|Math\.random|Date\.now|fetch\(/,f);
});
