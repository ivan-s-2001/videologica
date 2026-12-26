import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {PAPER_RIGS} from "../public/assets/paper-rig-data.js";
const dir=new URL("../public/assets/paper-rig/",import.meta.url),cat=JSON.parse(readFileSync(new URL("rig-catalog.json",dir),"utf8"));
test("12 героев, 108 оригинальных раздельных слоёв: контрольные суммы, координаты, размеры и выражения",()=>{
 assert.equal(cat.characters.length,12);assert.equal(cat.files.length,108);
 assert.equal(new Set(cat.files.map(f=>f.path)).size,108);
 for(const ch of cat.characters){
  const rig=PAPER_RIGS[ch.avatarId];assert(rig);assert.deepEqual(rig.canvas,[400,440]);assert.equal(Object.keys(rig.states).length,6);assert.equal(Object.keys(rig.poses).length,3);
  assert.deepEqual(rig.head.pivot,[.5,.9]);assert.deepEqual(rig.body.pivot,[.5,1]);
  for(const [part,paths] of [[rig.head,Object.values(rig.states)],[rig.body,Object.values(rig.poses)]])for(const path of paths){
   const f=cat.files.find(o=>o.path===path);assert(f);assert.deepEqual(f.size,part.size);
   const b=readFileSync(new URL(path,dir));assert.equal(b.toString("ascii",8,12),"WEBP");assert.equal(createHash("sha256").update(b).digest("hex"),f.sha256);
   assert(part.x>=0&&part.x<=400&&part.y>=0&&part.y<=440);
  }
 }
});
