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

test("Универсальный пробный эфир содержит все десять форматов и завершается с пятью игроками",async()=>{
 const {default:demo}=await import("../packs/community/studio-demo.json",{with:{type:"json"}});
 const pack=validatePack(demo);assert.equal(new Set(pack.items.map(x=>x.input)).size,10);
 const game=new Game(),players=Array.from({length:5},(_,i)=>game.join("Тест "+i,i));
 game.start(pack,{limit:99});
 for(let steps=0;steps<100&&game.phase!=="final";steps++){
  const q=game.current();
  if(game.phase==="intro"||game.phase==="reveal"){game.action(game.host,{type:"next",phase:game.phase,roundId:game.roundId});continue}
  const value=q.input==="text"?q.acceptedTexts[0]:q.input==="number"?q.targetNumber:q.input==="order"?q.correctOrder:q.input==="multiple"?q.correctChoices:q.input==="match"?q.correctMatch:q.input==="fill"?q.gaps.map(g=>g[0]):q.input==="rating"?5:q.input==="poll"?0:q.correct;
  for(const p of players)game.action(p.token,{type:"answer",roundId:game.roundId,value});
 }
 assert.equal(game.phase,"final");assert.equal(game.players.length,5);
});
