import test from "node:test";
import assert from "node:assert/strict";
import {Game,validatePack} from "../src/engine.mjs";
const item={id:"test",mode:"logic",input:"choice",prompt:"Что было показано?",rows:[["@key","@open-book"]],options:["Ключ","Карандаш","Молоко"],correct:0,seconds:20,points:100,explanation:"Ключ."};
const pack=q=>validatePack({version:1,id:"audit",title:"Аудит",items:[q]});
const game=()=>{let time=1000;const g=new Game({now:()=>time});const players=Array.from({length:5},(_,i)=>g.join("Игрок "+i,i));return {g,players,set:v=>time=v}};
test("Память: ведущий видит подсказки, телефоны ждут, после показа они скрыты",()=>{
 const p=pack({...item,memory:true}),{g,players,set}=game();g.start(p);g.begin();assert.equal(g.phase,"media");assert.equal(g.deadline,null);assert.deepEqual(g.view(g.host).question.rows,item.rows);assert.deepEqual(g.view(players[0].token).question.rows,[]);assert.equal(g.view(g.host).question.prompt,"Запомните детали");
 assert.throws(()=>g.action(players[0].token,{type:"answer",roundId:g.roundId,value:0},()=>p));assert.throws(()=>g.action(players[0].token,{type:"next",phase:"media",roundId:g.roundId},()=>p));
 set(30000);g.tick();assert.equal(g.phase,"media");const old=g.roundId;g.action(g.host,{type:"next",phase:"media",roundId:g.roundId},()=>p);assert.notEqual(g.roundId,old);assert.equal(g.phase,"question");assert.equal(g.deadline,50000);assert.deepEqual(g.view(g.host).question.rows,[]);assert.deepEqual(g.view(players[0].token).question.rows,[]);assert.equal(g.view(g.host).question.prompt,item.prompt);
 const right=g.current().correct;for(const player of players)g.action(player.token,{type:"answer",roundId:g.roundId,value:right},()=>p);assert.equal(g.phase,"reveal");assert.deepEqual(g.view(g.host).question.rows,item.rows);assert.equal(g.results[players[0].id].points,100);
 assert.throws(()=>pack({...item,memory:true,rows:[]}));assert.throws(()=>pack({...item,memory:true,input:"hotspot",hotspot:{x:.5,y:.5,rx:.1,ry:.1}}));
});
test("Порядок никогда не готов заранее; правильные индексы пересчитаны",()=>{
 const raw={...item,input:"order",correctOrder:[0,1,2]},p=pack(raw);
 for(let n=0;n<40;n++){const {g}=game();g.start(p);g.begin();const q=g.current();assert.notDeepEqual(q.correctOrder,[0,1,2]);assert.deepEqual(q.correctOrder.map(i=>q.options[i]),raw.correctOrder.map(i=>raw.options[i]));assert.equal(g.view(g.host).question.correctOrder,undefined)}
});
test("Несколько правильных и соответствия: перемешивание сохраняет смысл, не выдаёт готовые пары",()=>{
 for(let n=0;n<25;n++){
  const {g}=game(),raw={...item,input:"multiple",correctChoices:[0,2]};g.start(pack(raw));const q=g.current();assert.deepEqual(q.correctChoices.map(i=>q.options[i]),raw.correctChoices.map(i=>raw.options[i]));
  const h=game().g,m={...item,input:"match",matchOptions:["1","2","3"],correctMatch:[0,1,2]};h.start(pack(m));const v=h.current();assert.notDeepEqual(v.correctMatch,[0,1,2]);assert.deepEqual(v.correctMatch.map(i=>v.matchOptions[i]),m.matchOptions);
 }
});
