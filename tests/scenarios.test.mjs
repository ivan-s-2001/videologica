import test from "node:test";
import assert from "node:assert/strict";
import "../public/assets/scenarios.js";
import {modeTitles} from "../src/packs.mjs";
const {groups,items,inputs}=globalThis.VideologicaScenarios;
test("каталог содержит уникальные сценарии и все поддержанные механики",()=>{
 assert.equal(items.length,37);assert.equal(new Set(items.map(x=>x.id)).size,items.length);
 assert.deepEqual(new Set(items.map(x=>x.input)),new Set(Object.keys(inputs)));
 for(const p of items){assert.ok(Object.hasOwn(groups,p.group));assert.ok(Object.hasOwn(modeTitles,p.mode));assert.ok(p.title&&p.example&&p.detail);if(p.input==="number")assert.ok(["closest","exact","tolerance"].includes(p.numberRule))}
});
