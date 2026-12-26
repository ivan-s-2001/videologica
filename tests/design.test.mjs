import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("Studio and Broadcast use shared local design resources and complete icon sprites",()=>{
 const icons=fs.readFileSync("public/assets/icons.svg","utf8");
 const ids=new Set([...icons.matchAll(/id="i-([^"]+)"/g)].map(m=>m[1]));
 for(const file of ["public/logic-editor.html","public/app.js","docs/index.html"]){const text=fs.readFileSync(file,"utf8");for(const m of text.matchAll(/#i-([a-z0-9-]+)/g))assert(ids.has(m[1]),file+": missing "+m[1]);}
 for(const f of ["design-tokens.css","type/onest-cyrillic-wght-normal.woff2","type/oswald-cyrillic-wght-normal.woff2","icons.svg","logo.svg"])assert(fs.statSync("public/assets/"+f).size>0);
 const editor=fs.readFileSync("public/logic-editor.html","utf8");
 for(const id of ["librarySelect","editor","stage","phone","canvasBoard","packSettings","assetList","revealToggle","previewExpand","exportBtn","gameSave","gameLoad"])assert.match(editor,new RegExp('id="'+id+'"'));
 assert.match(editor,/data-workview="library"/);assert.match(editor,/data-workview="edit"/);assert.match(editor,/data-workview="preview"/);
});

import {AVATARS,answerLetter} from "../public/assets/avatar-roster.js";
test("Универсальные персонажи имеют устойчивые ID, русские подписи и локальные изображения",()=>{
 assert.equal(AVATARS.length,28);assert.equal(new Set(AVATARS.map(a=>a.asset)).size,28);assert.equal(new Set(AVATARS.map(a=>a.name)).size,28);
 for(const a of AVATARS.slice(0,16)){assert.match(a.name,/^[А-ЯЁа-яё]+$/);for(const pose of ["idle","think","ready","cheer","miss"])assert(fs.statSync("public/assets/characters/"+a.asset+"-"+pose+".svg").size>0);}
 assert.equal(Array.from({length:6},(_,i)=>answerLetter(i)).join(""),"АБВГДЕ");
});

test("Каждая загадка имеет локальный векторный рисунок",()=>{const catalog=JSON.parse(fs.readFileSync("public/assets/logic/catalog.json"));for(const e of catalog){assert(e.vectorSource);assert(fs.statSync("public/assets/logic/"+e.slug+".svg").size>0);}});
test("Новые игровые рисунки имеют локальные источники и не заменяются генератором",()=>{
 const catalog=JSON.parse(fs.readFileSync("public/assets/logic/catalog.json")),credits=JSON.parse(fs.readFileSync("public/assets/logic/illustrations-sources.json"));
 assert.equal(credits.length,97);
 const seen=new Set();for(const a of credits){assert(!seen.has(a.slug));seen.add(a.slug);assert(a.url.startsWith("https://github.com/"));assert(a.artists);assert(["CC BY 3.0","CC BY-SA 4.0"].includes(a.license));assert(catalog.find(e=>e.slug===a.slug)?.source.startsWith(a.source==="Game-icons.net"?"game-icons:":"mulberry:"));}
});
