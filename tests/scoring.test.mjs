import test from "node:test";
import assert from "node:assert/strict";
import "../public/assets/scoring.js";
import {Game,validatePack} from "../src/engine.mjs";
const calc=globalThis.VideologicaScoring.partial;
test("Частичные баллы: выбор всех вариантов не приносит очков, неверные уменьшают результат",()=>{
 const q={input:"multiple",options:["А","Б","В","Г"],correctChoices:[0,1],points:100,partialCredit:true};
 assert.deepEqual(calc(q,[0]),{hits:1,total:2,wrong:0,points:50,partial:true});
 assert.equal(calc(q,[0,1,2,3]).points,0);assert.equal(calc(q,[0,2]).points,0);assert.equal(calc(q,[0,1,2]).points,50);assert.equal(calc(q,[0,1]).points,100);
 assert.equal(calc({...q,partialCredit:false},[0]),null);
});
test("Частичный счёт для пар, порядка и пропусков",()=>{
 for(const [q,a] of [[{input:"order",correctOrder:[0,1,2]},[0,2,1]],[{input:"match",correctMatch:[2,0,1]},[2,1,0]],[{input:"fill",gaps:[["ёлка"],["снег"],["лёд"]]},["Елка","дождь","вода"]]])assert.equal(calc({...q,partialCredit:true,points:90},a).points,30);
});
test("Опциональные частичные баллы применяет только сервер, до раскрытия результат не виден",()=>{
 const q={id:"score",mode:"logic",input:"multiple",prompt:"Отметьте два",rows:[],options:["А","Б","В","Г"],correctChoices:[0,1],partialCredit:true,seconds:20,points:100,explanation:"А и Б"},p=validatePack({version:1,id:"partial",title:"Баллы",items:[q]});
 const game=new Game(),a=game.join("Аня",0),b=game.join("Макс",1);game.start(p);game.begin();const correct=game.current().correctChoices;assert.equal(game.view(game.host).question.correctChoices,undefined);game.action(a.token,{type:"answer",roundId:game.roundId,value:[correct[0]]});assert.equal(game.view(game.host).players[0].result,undefined);game.action(b.token,{type:"answer",roundId:game.roundId,value:correct});assert.equal(game.results[a.id].points,50);assert.equal(game.results[a.id].partial,true);assert.equal(game.results[b.id].points,100);assert.equal(game.results[b.id].correct,true);
});
