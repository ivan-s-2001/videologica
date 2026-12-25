import test from "node:test";
import assert from "node:assert/strict";
import {Game,validatePack} from "../src/engine.mjs";
import {starter} from "../src/packs.mjs";
test("праздничные темы сохраняются в наборе, выбор комнаты не меняет оригинал",()=>{
 const themes=globalThis.VideologicaThemes;
 assert.equal(Object.keys(themes).length,10);
 for(const id of Object.keys(themes)){const deck=validatePack({...starter,theme:id});assert.equal(deck.theme,id)}
 const deck=validatePack({...starter,theme:"birthday"}),g=new Game();g.join("Игрок 1",0);g.join("Игрок 2",1);
 g.action(g.host,{type:"start",packId:deck.id,theme:"wedding",limit:2},()=>deck);
 assert.equal(g.view(g.host).theme,"wedding");assert.equal(deck.theme,"birthday");
 assert.equal(validatePack({...starter,theme:"unknown"}).theme,"studio");
});
