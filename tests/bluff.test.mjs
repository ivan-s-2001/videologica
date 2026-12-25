import test from "node:test";
import assert from "node:assert/strict";
import {Game,validatePack} from "../src/engine.mjs";

const raw={id:"fake-fact",mode:"logic",input:"bluff",prompt:"Что было в запечатанной коробке?",rows:[],options:[],truth:"Ёлка",bluffDecoys:["Зонт","Кирпич"],seconds:10,voteSeconds:10,points:100,bluffPoints:50,explanation:"Это демонстрационный факт."};
const pack=over=>validatePack({version:1,id:"bluff-test",title:"Блеф",items:[{...raw,...over}]});
const room=(n,over)=>{
 let now=0;const g=new Game({now:()=>now}),players=Array.from({length:n},(_,i)=>g.join("Игрок "+i,i)),p=pack(over);
 g.start(p);g.begin();
 const answer=(i,value)=>g.action(players[i].token,{type:"answer",roundId:g.roundId,value},()=>p);
 const vote=(i,text)=>g.action(players[i].token,{type:"vote",roundId:g.roundId,value:g.view(g.host).creative.entries.find(x=>x.text===text)?.id},()=>p);
 const next=()=>g.action(g.host,{type:"next",phase:g.phase,roundId:g.roundId},()=>p);
 const tick=ms=>{now+=ms;g.tick()};
 return {g,players,answer,vote,next,tick};
};
test("Блеф: обязательная правда, необязательные уникальные запасные версии, два вида баллов",()=>{
 const q=pack({bluffDecoys:undefined}).items[0];assert.deepEqual(q.bluffDecoys,[]);assert.equal(q.truth,"Ёлка");assert.equal(q.bluffPoints,50);
 for(const bad of [{truth:" "},{truth:"?"},{bluffDecoys:["ЁЛКА!"]},{bluffDecoys:["зонт"," Зонт."]},{bluffDecoys:["?"]},{bluffPoints:0},{bluffPoints:10001},{voteSeconds:2}])assert.throws(()=>pack(bad));
});
test("Блеф вдвоём: придумать, вручную начать, выбрать правду или чужую ложь",()=>{
 const {g,players,answer,vote,next}=room(2);
 assert.equal(g.phase,"question");
 for(const p of [g.host,...players.map(x=>x.token)]){const v=g.view(p);assert.equal(v.question.truth,undefined);assert.equal(v.question.bluffDecoys,undefined);assert.equal(v.creative,undefined);}
 assert.throws(()=>answer(0,"!"));
 answer(0,"Шапка");assert.equal(g.view(players[1].token).mine,null);assert.throws(()=>answer(0,"Ещё"));
 answer(1,"Сыр");assert.equal(g.phase,"creative-ready");assert.equal(g.deadline,null);assert.equal(g.view(g.host).creative.entries,undefined);
 next();assert.equal(g.phase,"creative-vote");assert.equal(g.view(g.host).creative.canVote,true);assert.equal(g.view(g.host).creative.entries.length,3);
 for(const p of [g.host,...players.map(x=>x.token)]){const state=g.view(p);assert.equal(state.question.truth,undefined);for(const entry of state.creative.entries)assert.deepEqual(Object.keys(entry).sort(),["id","text"]);}
 assert.throws(()=>vote(0,"Шапка"));vote(0,"Ёлка");assert.equal(g.view(players[0].token).creative.mineVote,g.view(g.host).creative.entries.find(e=>e.text==="Ёлка").id);assert.throws(()=>vote(0,"Сыр"));
 vote(1,"Шапка");assert.equal(g.phase,"reveal");assert.equal(g.view(g.host).question.truth,"Ёлка");assert.deepEqual(g.results[players[0].id],{answer:"Шапка",voteText:"Ёлка",correct:true,fooled:1,truthPoints:100,bluffPoints:50,points:150});assert.equal(g.scores[players[1].id],0);
 next();assert.equal(g.phase,"final");
});
test("Блеф: нормализация дубликатов, соавторы, случайно угаданная правда и таймауты",()=>{
 const {g,players,answer,vote,next,tick}=room(5);
 answer(0,"Ковёр");answer(1,"ковер!");answer(2,"елка.");answer(3,"Руль");
 tick(10000);assert.equal(g.phase,"creative-ready");assert.equal(g.view(g.host).creative.submitted,4);
 next();const entries=g.view(g.host).creative.entries;
 assert.equal(entries.length,3);
 assert.equal(g.view(players[0].token).creative.ownEntry,g.view(players[1].token).creative.ownEntry);
 assert.equal(g.view(players[2].token).creative.ownEntry,null);
 assert.throws(()=>vote(1,"Ковёр"));
 vote(0,"Ёлка");vote(1,"Руль");vote(2,"Ковёр");vote(3,"Ковёр");
 tick(10000);assert.equal(g.phase,"reveal");
 const result=g.view(g.host).creative.entries.find(e=>e.text==="Ковёр");
 assert.deepEqual(new Set(result.authorIds),new Set([players[0].id,players[1].id]));assert.equal(result.votes,2);assert.equal(result.truth,false);
 assert.equal(g.results[players[0].id].points,200);assert.equal(g.results[players[1].id].points,100);
 assert.equal(g.results[players[2].id].points,0);assert.equal(g.results[players[4].id].voteText,null);assert.equal(g.results[players[4].id].points,0);
});
test("Блеф: запасные карточки не награждают автора, а без достаточных версий честно пропускается голосование",()=>{
 const a=room(2);a.tick(10000);a.next();assert.equal(a.g.phase,"creative-vote");
 a.vote(0,"Ёлка");a.vote(1,"Зонт");assert.equal(a.g.phase,"reveal");assert.equal(a.g.scores[a.players[0].id],100);assert.equal(a.g.scores[a.players[1].id],0);assert.deepEqual(a.g.view(a.g.host).creative.entries.find(x=>x.text==="Зонт").authorIds,[]);
 const b=room(2,{bluffDecoys:[]});b.answer(0,"Шапка");b.answer(1,"шапка!");assert.equal(b.g.phase,"creative-ready");assert.equal(b.g.view(b.g.host).creative.canVote,false);b.next();assert.equal(b.g.phase,"reveal");assert.equal(b.g.deadline,null);assert.deepEqual(Object.values(b.g.scores),[0,0]);
});
test("Восемь участников и максимум девять различных карточек, авторство раскрывается только после голосования",()=>{
 const {g,players,answer,vote,next}=room(8);
 players.forEach((_,i)=>answer(i,"Выдумка "+i));
 next();assert.equal(g.view(g.host).creative.entries.length,9);
 for(let i=0;i<8;i++){assert.throws(()=>vote(i,"Выдумка "+i));vote(i,i===0?"Выдумка 7":"Ёлка");}
 assert.equal(g.phase,"reveal");assert.equal(g.results[players[7].id].points,150);assert.equal(g.results[players[0].id].points,0);
});
