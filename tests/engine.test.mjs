import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {Game,validatePack,norm} from "../src/engine.mjs";
import {starter} from "../src/packs.mjs";
const assets=new Set(JSON.parse(fs.readFileSync("public/assets/logic/catalog.json","utf8")).map(x=>x.slug));
const deck=validatePack(starter,{assets});
const make=()=>{let time=1000;const g=new Game({now:()=>time});const players=Array.from({length:5},(_,i)=>g.join("Игрок "+i,i));return {g,players,set:v=>time=v}};
test("43 задания, 5 раундов и все 15 механик в новогодней игре",()=>{assert.equal(deck.items.length,43);assert.equal(new Set(deck.items.map(x=>x.mode)).size,5);assert.deepEqual(new Set(deck.items.map(x=>x.input)),new Set(["choice","text","number","order","multiple","boolean","match","poll","fill","rating","hotspot","creative","bluff","player-poll","consensus"]));assert.equal(new Set(deck.items.map(x=>x.id)).size,43);for(const q of deck.items)for(const t of q.rows.flat())if(t.startsWith("@"))assert(fs.existsSync("public/assets/logic/"+t.slice(1)+".svg"));});
test("manual reveal and no correct answer before reveal",()=>{const {g,players}=make();g.start(deck);assert.equal(g.phase,"intro");g.action(players[0].token,{type:"next",phase:"intro",roundId:g.roundId},()=>deck);assert.equal(g.phase,"question");const q=g.current();const before=g.view(g.host).question;assert.equal(before.correct,undefined);assert.equal(before.explanation,undefined);g.action(players[0].token,{type:"answer",roundId:g.roundId,value:q.correct},()=>deck);assert.equal(g.view(players[1].token).mine,null);assert.equal(g.view(g.host).players[0].result,undefined);assert.throws(()=>g.action(players[0].token,{type:"answer",roundId:g.roundId,value:0},()=>deck));for(const p of players.slice(1))g.action(p.token,{type:"answer",roundId:g.roundId,value:q.correct},()=>deck);assert.equal(g.phase,"reveal");assert.equal(g.view(g.host).question.correct,q.correct);assert.equal(g.scores[players[0].id],q.points);g.tick();assert.equal(g.phase,"reveal");assert.throws(()=>g.action(players[1].token,{type:"next",phase:"reveal",roundId:g.roundId},()=>deck));});
test("Все механики новогодней игры проходят до финала с пятью участниками и равным итогом",()=>{
 const {g,players}=make();g.start(deck,{limit:99});
 for(let i=0;i<140&&g.phase!=="final";i++){
  if(g.phase==="tie-question"){for(const id of g.tie.leaders){const p=players.find(p=>p.id===id);g.action(p.token,{type:"answer",roundId:g.roundId,value:0});}continue}
  if(["tie-ready","tie-reveal"].includes(g.phase)){g.action(g.host,{type:"next",phase:g.phase,roundId:g.roundId});continue}
  if(["intro","media","reveal","creative-ready"].includes(g.phase)){const phase=g.phase,roundId=g.roundId;g.action(g.host,{type:"next",phase,roundId},()=>deck);assert.throws(()=>g.action(g.host,{type:"next",phase,roundId},()=>deck));continue}
  const q=g.current();
  if(g.phase==="creative-vote"){for(const [n,p] of players.entries()){const entry=g.view(p.token).creative.entries.find(e=>e.text==="Ответ "+((n+1)%players.length));g.action(p.token,{type:"vote",roundId:g.roundId,value:entry.id},()=>deck)}continue}
  if(["creative","bluff"].includes(q.input)){for(const [n,p] of players.entries())g.action(p.token,{type:"answer",roundId:g.roundId,value:"Ответ "+n},()=>deck);continue}
  const answer=({"player-poll":players[0].id,consensus:"Общий ответ",choice:q.correct,boolean:q.correct,text:q.acceptedTexts?.[0],number:q.targetNumber,multiple:q.correctChoices,order:q.correctOrder,match:q.correctMatch,poll:0,fill:q.gaps?.map(g=>g[0]),rating:5,hotspot:q.hotspot&&{x:q.hotspot.x,y:q.hotspot.y}})[q.input];
  assert.notEqual(answer,undefined,q.id);
  for(const p of players)g.action(p.token,{type:"answer",roundId:g.roundId,value:answer},()=>deck);
 }
 assert.equal(g.phase,"final");assert(g.winnerId);
 for(const p of players)assert.equal(g.scores[p.id],deck.items.reduce((s,q)=>s+(q.input==="bluff"?q.bluffPoints:q.input==="consensus"?q.points*(players.length-1):q.points),0));
});
test("nearest ties, timeout, empty text, duplicate avatar and IDs",()=>{const {g,players,set}=make();assert.throws(()=>g.join("Новичок",1));const q=deck.items.find(x=>x.input==="number"&&x.numberRule==="closest");g.start({...deck,items:[q]});g.begin();g.action(players[0].token,{type:"answer",roundId:g.roundId,value:q.targetNumber-1},()=>deck);g.action(players[1].token,{type:"answer",roundId:g.roundId,value:q.targetNumber+1},()=>deck);set(180000);g.tick();assert.equal(g.results[players[0].id].correct,true);assert.equal(g.results[players[1].id].correct,true);assert.equal(g.results[players[2].id].correct,false);assert.equal(norm(" Ёлочка! "),"елочка");assert.throws(()=>validatePack({...starter,items:[starter.items[0],starter.items[0]]}));});
test("editor open text blank option fields and empty rows are accepted",()=>{const q={id:"draft",mode:"logic",input:"text",prompt:"Что?",rows:[[]],options:["","","",""],correct:0,acceptedTexts:["ёлка"],explanation:"Верно",seconds:20,points:100};assert.deepEqual(validatePack({version:1,id:"test",title:"Тест",items:[q]}).items[0].rows,[]);assert.throws(()=>validatePack({version:1,items:[{...q,rows:[["@not-exist"]]}]},{assets}));});
test("число: точное совпадение, допуск, ничья и отсутствие раскрытия",()=>{
 for(const [rule,tolerance,expected] of [["exact",undefined,[false,true,false,false,false]],["tolerance",2,[true,true,true,false,false]],["closest",undefined,[false,true,false,false,false]]]){
  const {g,players,set}=make();const raw={...starter.items.find(x=>x.input==="number"),targetNumber:10,numberRule:rule,numberTolerance:tolerance,scenario:"exact-number"};
  const pack=validatePack({...starter,items:[raw]});assert.equal(pack.items[0].scenario,"exact-number");
  g.start(pack);g.begin();assert.equal(g.view(g.host).question.targetNumber,undefined);assert.equal(g.view(g.host).question.numberRule,rule);
  [8,10,12,17].forEach((value,i)=>g.action(players[i].token,{type:"answer",roundId:g.roundId,value},()=>pack));set(180000);g.tick();
  assert.deepEqual(players.map(p=>g.results[p.id].correct),expected);
 }
 const raw={...starter.items.find(x=>x.input==="number"),targetNumber:10,numberRule:"tolerance",numberTolerance:0};
 assert.throws(()=>validatePack({...starter,items:[raw]}));
});
