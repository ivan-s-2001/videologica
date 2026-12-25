import test from "node:test";
import assert from "node:assert/strict";
import {Game,validatePack} from "../src/engine.mjs";
const make=(input,over={})=>({id:"q-"+input,mode:"logic",input,prompt:"Проверка",rows:[],options:["Первый","Второй","Третий"],correct:1,explanation:"Пояснение",seconds:5,points:100,...over});
const pack=(...items)=>validatePack({version:1,id:"test",items});
test("2–6 вариантов, прежний формат, уникальность и индексы",()=>{
 for(let n=2;n<=6;n++)assert.equal(pack(make("choice",{options:Array.from({length:n},(_,i)=>"Ответ "+i),correct:n-1})).items[0].options.length,n);
 assert.throws(()=>pack(make("choice",{options:["ёлка","Елка!"]})));
 assert.throws(()=>pack(make("choice",{options:["А"]})));
 assert.throws(()=>pack(make("choice",{options:["А","Б"],correct:2})));
});
test("правда/ложь, пары, опрос: валидация, секретность, таймаут, повторный вход",()=>{
 let now=0;const g=new Game({now:()=>now});const ps=Array.from({length:5},(_,i)=>g.join("Игрок "+i,i));
 const p=pack(make("boolean",{correct:0}),make("match",{matchOptions:["А","Б","В"],correctMatch:[2,0,1]}),make("poll",{points:0}));
 assert.deepEqual(p.items[0].options,["Верно","Неверно"]);
 assert.equal(p.items[2].points,0);
 assert.throws(()=>pack(make("match",{matchOptions:["А","А","В"],correctMatch:[2,0,1]})));
 assert.throws(()=>pack(make("match",{matchOptions:["А","Б","В"],correctMatch:[2,2,1]})));
 g.start(p);g.begin();
 const act=(player,value)=>g.action(player.token,{type:"answer",roundId:g.roundId,value},()=>p);
 const next=()=>g.action(g.host,{type:"next",phase:g.phase,roundId:g.roundId},()=>p);
 assert.equal(g.view(g.host).question.correct,undefined);
 assert.throws(()=>act(ps[0],2));for(const player of ps)act(player,0);
 assert.equal(g.scores[ps[0].id],100);next();
 assert.equal(g.view(g.host).question.correctMatch,undefined);
 assert.throws(()=>act(ps[0],[0,0,1]));assert.throws(()=>act(ps[0],[2,1]));
 const answer=g.current().correctMatch;assert.deepEqual(answer.map(i=>g.current().matchOptions[i]),["В","А","Б"]);
 act(ps[0],answer);assert.deepEqual(g.view(ps[0].token).mine,answer);assert.equal(g.view(ps[1].token).mine,null);assert.throws(()=>act(ps[0],answer));
 now=6000;g.tick();assert.equal(g.phase,"reveal");assert.equal(g.scores[ps[0].id],200);assert.equal(g.results[ps[1].id].answer,null);next();
 assert.equal(g.view(g.host).question.pollCounts,undefined);
 act(ps[0],1);act(ps[1],1);act(ps[2],0);act(ps[3],2);act(ps[4],1);
 assert.deepEqual(g.view(g.host).question.pollCounts,[1,3,1]);assert.equal(g.view(g.host).question.correct,undefined);assert.equal(g.results[ps[0].id].correct,null);assert.equal(g.scores[ps[0].id],200);
});
test("несколько пропусков и оценка: точная проверка, тайное раскрытие, отсутствие баллов",()=>{
 const f=make("fill",{segments:["Снег ",". Ёлка ",". ", ""],gaps:[["белый","белоснежный"],["зелёная"],["Новый год!"]]});
 const r=make("rating",{points:0});
 const p=pack(f,r);
 assert.deepEqual(p.items[0].options,[]);
 for(const patch of [{segments:[""]},{segments:["","",""]},{gaps:[["A"],[],["C"]]},{gaps:[["а","А!"],["Б"],["В"]]}])assert.throws(()=>pack({...f,...patch}));
 let now=0;const g=new Game({now:()=>now});const ps=Array.from({length:5},(_,i)=>g.join("Участник "+i,i));g.start(p);g.begin();
 const act=(player,value)=>g.action(player.token,{type:"answer",roundId:g.roundId,value},()=>p);
 assert.equal(g.view(g.host).question.gaps,undefined);
 assert.throws(()=>act(ps[0],["белый","зелёная"]));assert.throws(()=>act(ps[0],["белый","зелёная",42]));
 act(ps[0],["БЕЛЫЙ!","зеленая","новый год"]);assert.deepEqual(g.view(ps[0].token).mine,["БЕЛЫЙ!","зеленая","новый год"]);
 act(ps[1],["Белоснежный","зелёная","новый год"]);act(ps[2],["белый","красная","новый год"]);
 now=5000;g.tick();assert.equal(g.phase,"reveal");assert.equal(g.scores[ps[0].id],100);assert.equal(g.scores[ps[1].id],100);assert.equal(g.scores[ps[2].id],0);
 assert.deepEqual(g.view(g.host).question.gaps,f.gaps);
 g.action(g.host,{type:"next",phase:g.phase,roundId:g.roundId},()=>p);
 assert.equal(g.view(g.host).question.ratingCounts,undefined);
 for(const wrong of [0,6,2.5,"5",null])assert.throws(()=>act(ps[0],wrong));
 act(ps[0],5);act(ps[1],5);act(ps[2],2);
 now=11000;g.tick();assert.equal(g.phase,"reveal");assert.deepEqual(g.view(g.host).question.ratingCounts,[0,1,0,0,2]);assert.equal(g.scores[ps[0].id],100);assert.equal(g.results[ps[0].id].correct,null);
});

test("Универсальный пробный эфир содержит все пятнадцать форматов и завершается с пятью игроками",async()=>{
 const {default:demo}=await import("../packs/community/studio-demo.json",{with:{type:"json"}});
 const pack=validatePack(demo);assert.equal(new Set(pack.items.map(x=>x.input)).size,15);
 const game=new Game(),players=Array.from({length:5},(_,i)=>game.join("Тест "+i,i));
 game.start(pack,{limit:99});
 for(let steps=0;steps<100&&game.phase!=="final";steps++){
  if(game.phase==="tie-question"){for(const id of game.tie.leaders){const p=players.find(p=>p.id===id);game.action(p.token,{type:"answer",roundId:game.roundId,value:0});}continue}
  if(["tie-ready","tie-reveal"].includes(game.phase)){game.action(game.host,{type:"next",phase:game.phase,roundId:game.roundId});continue}
  const q=game.current();
  if(game.phase==="intro"||game.phase==="media"||game.phase==="creative-ready"||game.phase==="reveal"){game.action(game.host,{type:"next",phase:game.phase,roundId:game.roundId});continue}
  if(game.phase==="creative-vote"){for(const p of players){const c=game.view(p.token).creative;game.action(p.token,{type:"vote",roundId:game.roundId,value:c.entries.find(e=>e.id!==c.ownEntry).id})}continue}
  if(["creative","bluff"].includes(q.input)){for(const [i,p] of players.entries())game.action(p.token,{type:"answer",roundId:game.roundId,value:"Вариант "+i});continue}
  const value=q.input==="player-poll"?players[0].id:q.input==="consensus"?"Один ответ":q.input==="text"?q.acceptedTexts[0]:q.input==="number"?q.targetNumber:q.input==="order"?q.correctOrder:q.input==="multiple"?q.correctChoices:q.input==="match"?q.correctMatch:q.input==="fill"?q.gaps.map(g=>g[0]):q.input==="rating"?5:q.input==="poll"?0:q.input==="hotspot"?{x:q.hotspot.x,y:q.hotspot.y}:q.correct;
  for(const p of players)game.action(p.token,{type:"answer",roundId:game.roundId,value});
 }
 assert.equal(game.phase,"final");assert.equal(game.players.length,5);
});

test("Вечер друзей: 19 заданий, 8 игроков и пять анонимных голосований",async()=>{
 const {default:demo}=await import("../packs/community/friends-night.json",{with:{type:"json"}});
 const pack=validatePack(demo);assert.equal(pack.items.length,19);assert.equal(pack.items.filter(x=>x.input==="creative").length,5);assert.equal(new Set(pack.items.map(x=>x.input)).size,15);
 const game=new Game(),players=Array.from({length:8},(_,i)=>game.join("Тест "+i,i));
 game.start(pack,{limit:99});
 for(let steps=0;steps<100&&game.phase!=="final";steps++){
  if(game.phase==="tie-question"){for(const id of game.tie.leaders){const p=players.find(p=>p.id===id);game.action(p.token,{type:"answer",roundId:game.roundId,value:0});}continue}
  if(["tie-ready","tie-reveal"].includes(game.phase)){game.action(game.host,{type:"next",phase:game.phase,roundId:game.roundId});continue}
  const q=game.current();
  if(game.phase==="intro"||game.phase==="media"||game.phase==="creative-ready"||game.phase==="reveal"){game.action(game.host,{type:"next",phase:game.phase,roundId:game.roundId});continue}
  if(game.phase==="creative-vote"){for(const p of players){const c=game.view(p.token).creative;game.action(p.token,{type:"vote",roundId:game.roundId,value:c.entries.find(e=>e.id!==c.ownEntry).id})}continue}
  if(["creative","bluff"].includes(q.input)){for(const [i,p] of players.entries())game.action(p.token,{type:"answer",roundId:game.roundId,value:"Вариант "+i});continue}
  const value=q.input==="player-poll"?players[0].id:q.input==="consensus"?"Один ответ":q.input==="text"?q.acceptedTexts[0]:q.input==="number"?q.targetNumber:q.input==="order"?q.correctOrder:q.input==="multiple"?q.correctChoices:q.input==="match"?q.correctMatch:q.input==="fill"?q.gaps.map(g=>g[0]):q.input==="rating"?5:q.input==="poll"?0:q.input==="hotspot"?{x:q.hotspot.x,y:q.hotspot.y}:q.correct;
  for(const p of players)game.action(p.token,{type:"answer",roundId:game.roundId,value});
 }
 assert.equal(game.phase,"final");assert.equal(game.players.length,8);
});

test("область изображения: точные координаты, допуск по осям, закрытый ответ и таймаут",()=>{
 const h=make("hotspot",{rows:[["@christmas-tree"]],hotspot:{x:.25,y:.75,rx:.1,ry:.2}});
 const p=pack(h);assert.deepEqual(p.items[0].options,[]);
 const fake=Buffer.alloc(24);fake.write("RIFF");fake.writeUInt32LE(16,4);fake.write("WEBP",8);assert.throws(()=>pack({...h,rows:[["data:image/webp;base64,"+fake.toString("base64")]]}));
 for(const patch of [{rows:[["@tree","@book"]]},{rows:[["текст"]]},{rows:[]},{hotspot:{x:-.1,y:.3,rx:.1,ry:.1}},{hotspot:{x:.5,y:.5,rx:0,ry:.1}},{hotspot:{x:.5,y:.5,rx:.1,ry:.51}},{hotspot:{x:"0.25",y:.5,rx:.1,ry:.1}}])assert.throws(()=>pack({...h,...patch}));
 let now=0;const g=new Game({now:()=>now});const ps=Array.from({length:8},(_,i)=>g.join("Игрок "+i,i));g.start(p);g.begin();const roundId=g.roundId;
 const act=(player,value)=>g.action(player.token,{type:"answer",roundId,value},()=>p);
 assert.equal(g.view(g.host).question.hotspot,undefined);
 for(const wrong of [null,{x:.1,y:-.01},{x:Infinity,y:.1},[.1,.2],{x:"0.1",y:.2}])assert.throws(()=>act(ps[0],wrong));
 act(ps[0],{x:.25,y:.75});act(ps[1],{x:.35,y:.75});act(ps[2],{x:.25,y:.95});act(ps[3],{x:.35,y:.95});
 assert.throws(()=>act(ps[0],{x:.4,y:.4}));assert.deepEqual(g.view(ps[0].token).mine,{x:.25,y:.75});
 assert.equal(g.view(ps[4].token).mine,null);assert.equal(g.view(g.host).players[0].result,undefined);
 now=5000;g.tick();assert.equal(g.phase,"reveal");assert.deepEqual(g.view(g.host).question.hotspot,h.hotspot);
 assert.deepEqual(ps.map(p=>g.scores[p.id]),[100,100,100,0,0,0,0,0]);assert.throws(()=>act(ps[4],{x:.25,y:.75}));
 g.action(g.host,{type:"next",phase:g.phase,roundId},()=>p);assert.equal(g.phase,"tie-ready");g.action(g.host,{type:"next",phase:g.phase,roundId:g.roundId});for(const id of g.tie.leaders)g.action(ps.find(p=>p.id===id).token,{type:"answer",roundId:g.roundId,value:0});assert.equal(g.phase,"tie-reveal");g.action(g.host,{type:"next",phase:g.phase,roundId:g.roundId});assert.equal(g.phase,"final");assert(g.winnerId);
});
