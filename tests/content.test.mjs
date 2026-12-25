import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {validatePack,norm} from "../src/engine.mjs";
import {starter} from "../src/packs.mjs";
import friends from "../packs/community/friends-night.json" with {type:"json"};
import demo from "../packs/community/studio-demo.json" with {type:"json"};

const assets=new Set(JSON.parse(fs.readFileSync("public/assets/logic/catalog.json","utf8")).map(x=>x.slug));
const expected=new Set(["choice","text","number","order","multiple","boolean","match","poll","fill","rating","hotspot","creative","bluff","player-poll","consensus"]);
const packs=[starter,friends,demo].map(p=>validatePack(p,{assets}));

test("Три готовых игры: уникальные задачи, все форматы и смысловые раунды",()=>{
 const unique=new Set();
 for(const pack of packs){
  assert.deepEqual(new Set(pack.items.map(q=>q.input)),expected,pack.id);
  assert.equal(new Set(pack.items.map(q=>q.mode)).size,5,pack.id);
  const completedModes=new Set();let mode;
  for(const q of pack.items){
   if(q.mode!==mode){assert(!completedModes.has(q.mode),"Раунд не должен повторяться после другого: "+q.id);completedModes.add(q.mode);mode=q.mode;}
   const fingerprint=norm(q.prompt)+"|"+q.rows.flat().map(norm).join("|");
   assert(!unique.has(fingerprint),"Повтор вопроса и подсказок: "+q.id);unique.add(fingerprint);
   assert(q.seconds>=15&&q.seconds<=50,"Таймер за пределами дружеского темпа: "+q.id);
   if(["rating","poll"].includes(q.input))assert.equal(q.points,0,"За мнение не начисляются очки");
   else if(q.input==="creative"){assert(q.voteSeconds>=25&&q.voteSeconds<=35);assert(q.points<=75,"Одна реплика не должна обесценивать весь эфир");}
   else assert(q.explanation.trim(),"Нужен понятный разбор "+q.id);
   for(const option of q.options)assert(option.length<70,"Короткий ответ для телефона: "+q.id);
  }
 }
 assert.equal(unique.size,77);
});

test("Лишний кадр не находится каждый раз на последнем месте, а числа проверяются по заявленному правилу",()=>{
 const odd=packs[0].items.filter(q=>q.mode==="odd"&&q.input==="choice");
 assert(new Set(odd.map(q=>q.correct)).size>=3);
 const exact=packs.flatMap(p=>p.items).filter(q=>q.input==="number"&&q.numberRule==="exact");
 const closest=packs.flatMap(p=>p.items).filter(q=>q.input==="number"&&q.numberRule==="closest");
 assert(exact.length>=3&&closest.length>=1);
});
