import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('../public/assets/paper-objects/',import.meta.url);
const cat=JSON.parse(readFileSync(new URL('catalog.json',dir),'utf8'));
const audit=JSON.parse(readFileSync(new URL('asset-audit.json',dir),'utf8'));
test('48 оригинальных объектов доступны локально и совпадают с утверждёнными исходниками',()=>{
 assert.equal(cat.assets.length,48);assert.equal(new Set(cat.assets.map(a=>a.id)).size,48);
 for(const a of cat.assets){
  const b=readFileSync(new URL(a.path,dir));
  assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert(b.length<=128*1024);
  assert.equal(createHash('sha256').update(b).digest('hex'),audit.assets.find(e=>e.id===a.id).webp_sha256);
  assert(a.alpha&&a.width>100&&a.height>100);
 }
});
