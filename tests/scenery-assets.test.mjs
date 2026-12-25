import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
const dir=new URL("../public/assets/scenery/",import.meta.url),catalog=JSON.parse(readFileSync(new URL("catalog.json",dir),"utf8"));
test("10 оформлений, полноценные фоны и независимые прозрачные SVG",()=>{
 const ids=new Set(catalog.themes.map(t=>t.id));assert.equal(ids.size,10);
 const idsExpected=["studio","newyear","birthday","wedding","party","family","spring","cinema","halloween","corporate"];assert.deepEqual([...ids],idsExpected);
 assert.equal(readdirSync(dir).filter(x=>x.endsWith(".svg")).length,30);
 for(const t of catalog.themes){
  for(const file of [t.background,...t.decor]){
   const xml=readFileSync(new URL(file,dir),"utf8");assert.match(xml,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);assert.match(xml,/<\/svg>\n$/);assert(!/<(?:text|filter|script|foreignObject|image|use|iframe|style)\b|\bhref=|\bon\w+=/i.test(xml),file);assert(xml.length<12000,file);
   if(file===t.background){assert.match(xml,/viewBox="0 0 1920 1080"/);assert(xml.includes('width="1920" height="1080" fill="'+t.palette.base+'"'));}
   else{assert.match(xml,/viewBox="0 0 260 260"/);assert(!xml.includes('width="260" height="260" fill='));}
  }
 }
});
