import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("Studio and Broadcast use shared local design resources and complete icon sprites",()=>{
 const icons=fs.readFileSync("public/assets/icons.svg","utf8");
 const ids=new Set([...icons.matchAll(/id="i-([^"]+)"/g)].map(m=>m[1]));
 for(const file of ["public/logic-editor.html","public/app.js","docs/index.html"]){const text=fs.readFileSync(file,"utf8");for(const m of text.matchAll(/#i-([a-z0-9-]+)/g))assert(ids.has(m[1]),file+": missing "+m[1]);}
 for(const f of ["design-tokens.css","GolosText.woff2","icons.svg","studio-normal.webp","studio-newyear.webp"])assert(fs.statSync("public/assets/"+f).size>0);
 const editor=fs.readFileSync("public/logic-editor.html","utf8");
 for(const id of ["librarySelect","editor","stage","phone","canvasBoard","packSettings","assetList","revealToggle","previewExpand","exportBtn","gameSave","gameLoad"])assert.match(editor,new RegExp('id="'+id+'"'));
 assert.match(editor,/data-workview="library"/);assert.match(editor,/data-workview="edit"/);assert.match(editor,/data-workview="preview"/);
});

import {AVATARS,answerLetter} from "../public/assets/avatar-roster.js";
test("Универсальные персонажи имеют устойчивые ID, русские подписи и локальные изображения",()=>{
 assert.equal(AVATARS.length,16);assert.equal(new Set(AVATARS.map(a=>a.asset)).size,16);assert.equal(new Set(AVATARS.map(a=>a.name)).size,16);
 for(const a of AVATARS){assert.match(a.name,/^[А-ЯЁа-яё]+$/);assert(fs.statSync("public/assets/logic/"+a.asset+".webp").size>0);}
 assert.equal(Array.from({length:6},(_,i)=>answerLetter(i)).join(""),"АБВГДЕ");
});
