import test from "node:test";
import assert from "node:assert/strict";
import {Game,validatePack} from "../src/engine.mjs";
const item={id:"a",mode:"logic",input:"text",prompt:"Что видели?",rows:[Array.from({length:12},(_,i)=>"Длинная заметка номер "+i+" с подробностями")],options:[],correct:0,acceptedTexts:["да"],seconds:30,points:100,explanation:"Пояснение",memory:true};
const pack=validatePack({version:1,id:"vip",title:"Ведущий",items:[item,{...item,id:"b",memory:false}]});
function fixture(n){
 const g=new Game(),p=Array.from({length:n},(_,i)=>g.join("Игрок "+i,i)),lookup=()=>pack;
 const act=(i,a)=>g.action(i===-1?g.host:p[i].token,a,lookup);
 const command=(target,page)=>({type:"scene",phase:g.phase,roundId:g.roundId,seq:g.scene().seq,target,page});
 const next=()=>({type:"next",phase:g.phase,roundId:g.roundId});
 return {g,p,act,command,next};
}
test("Первый игрок может начать игру и листать кадры; обычный игрок не может",()=>{
 const {g,p,act,command,next}=fixture(5);
 const start={type:"start",packId:"vip",lobbyEpoch:g.view(p[0].token).lobbyEpoch};
 assert.equal(g.view(p[0].token).vip,true);assert.equal(g.view(p[1].token).vip,false);
 assert.equal(g.view(p[1].token).stage,undefined);assert.equal(g.view(p[1].token).lobbyEpoch,undefined);
 assert.throws(()=>act(1,start));assert.throws(()=>act(0,{...start,lobbyEpoch:"old"}));act(0,start);
 assert.throws(()=>act(0,start));const intro=next();act(0,intro);assert.throws(()=>act(0,intro));
 assert.equal(g.phase,"media");assert.deepEqual(g.view(p[0].token).question.rows,[]);assert.equal(g.view(p[0].token).question.acceptedTexts,undefined);
 assert(g.scene().clues>1);const c=command("clue",1);assert.throws(()=>act(1,c));act(0,c);assert.throws(()=>act(0,c));assert.equal(g.view(g.host).stage.cluePage,1);
 act(-1,command("clue",0));assert.equal(g.view(p[0].token).stage.cluePage,0);
 assert.throws(()=>act(0,command("clue",99)));assert.throws(()=>act(0,command("detail","details")));
 const media=next();act(0,media);assert.throws(()=>act(0,media));assert.throws(()=>act(0,c));assert.equal(g.phase,"question");assert.equal(g.view(p[0].token).question.acceptedTexts,undefined);
 act(0,{type:"answer",roundId:g.roundId,value:"да"});assert.equal(g.view(p[0].token).mine,"да");
});
test("Разбор, перелистывание, возвращение и повторные команды не меняют начисленных очков",()=>{
 const {g,p,act,command,next}=fixture(8);g.start(pack);act(-1,next());act(0,next());
 for(let i=0;i<8;i++)act(i,{type:"answer",roundId:g.roundId,value:i===0?"да":"нет"});
 const scores={...g.scores};assert.equal(g.phase,"reveal");const oldRound=g.roundId;
 act(0,command("detail","details"));assert.equal(g.view(g.host).stage.revealPage,"details");assert.equal(g.scene().results,2);
 const page=command("result",1);act(-1,page);assert.equal(g.view(p[0].token).stage.resultPage,1);assert.throws(()=>act(0,page));assert.throws(()=>act(1,command("result",0)));
 act(0,command("result",0));act(0,command("detail","answer"));assert.equal(g.scene().revealPage,"answer");assert.deepEqual(g.scores,scores);
 assert.throws(()=>act(0,{type:"answer",roundId:oldRound,value:"да"}));const last=next();act(0,last);assert.throws(()=>act(0,last));assert.throws(()=>act(0,page));assert.deepEqual(g.scores,scores);
});
test("При уходе ведущего в лобби право получает следующий, финал закрывает только ведущий",()=>{
 const {g,p,act}=fixture(5);act(0,{type:"leave"});assert.equal(g.view(p[1].token).vip,true);assert.throws(()=>act(0,{type:"start",packId:"vip",lobbyEpoch:g.lobbyEpoch}));
 g.phase="final";g.roundId="final-round";
 assert.throws(()=>act(2,{type:"finish",phase:"final",roundId:"final-round"}));assert.throws(()=>act(1,{type:"finish",phase:"final",roundId:"old"}));act(1,{type:"finish",phase:"final",roundId:"final-round"});assert.equal(g.phase,"lobby");assert.notEqual(g.lobbyEpoch,null);
});
