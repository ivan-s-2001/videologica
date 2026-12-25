import fs from "node:fs";import path from "node:path";import {validatePack} from "../src/engine.mjs";import {starter} from "../src/packs.mjs";
const dest=path.resolve("site");fs.rmSync(dest,{recursive:true,force:true});fs.mkdirSync(path.join(dest,"packs"),{recursive:true});
const assets=JSON.parse(fs.readFileSync("public/assets/logic/catalog.json","utf8")),assetNames=new Set(assets.map(x=>x.slug));
const packs=[validatePack(starter,{assets:assetNames})];
for(const file of fs.readdirSync("packs/community").filter(x=>x.endsWith(".json"))){const raw=fs.readFileSync(path.join("packs/community",file),"utf8");if(Buffer.byteLength(raw)>4*1024*1024)throw Error("Набор слишком большой "+file);packs.push(validatePack(JSON.parse(raw),{assets:assetNames}))}
if(new Set(packs.map(p=>p.id)).size!==packs.length)throw Error("Duplicate pack IDs");
const rank=id=>id==="videologica-studio-demo"?0:id==="friends-night"?1:id==="newyear-2027"?2:3;packs.sort((a,b)=>rank(a.id)-rank(b.id)||a.title.localeCompare(b.title,"ru"));
for(const p of packs)fs.writeFileSync(path.join(dest,"packs",p.id+".json"),JSON.stringify(p,null,2));
fs.writeFileSync(path.join(dest,"catalog.json"),JSON.stringify(packs.map(p=>({id:p.id,title:p.title,description:p.description,theme:p.theme,count:p.items.length,formats:[...new Set(p.items.map(q=>q.input))],path:"packs/"+p.id+".json"})),null,2));
fs.copyFileSync("docs/index.html",path.join(dest,"index.html"));fs.copyFileSync("public/logic-editor.html",path.join(dest,"logic-editor.html"));
fs.mkdirSync(path.join(dest,"festival"),{recursive:true});fs.cpSync("public/assets/logic",path.join(dest,"festival","logic"),{recursive:true});fs.cpSync("LICENSES",path.join(dest,"LICENSES"),{recursive:true});fs.copyFileSync("public/assets/logo.svg",path.join(dest,"logo.svg"));fs.mkdirSync(path.join(dest,"assets"),{recursive:true});for(const name of ["design-tokens.css","icons.svg","logo.svg","paper.css","clue-pages-core.js","scenarios.js"])fs.copyFileSync("public/assets/"+name,path.join(dest,"assets",name));fs.cpSync("public/assets/characters",path.join(dest,"assets","characters"),{recursive:true});fs.cpSync("public/assets/type",path.join(dest,"assets","type"),{recursive:true});fs.writeFileSync(path.join(dest,".nojekyll"),"");
console.log("Catalogue:",packs.length,"games");
