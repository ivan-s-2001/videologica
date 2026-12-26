import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AVATARS,AVATAR_ORDER,isPaperAvatar} from '../public/assets/avatar-roster.js';
import {customAvatarUrl} from '../public/assets/avatar-options.js';
const dir=new URL('../public/assets/paper-cast/',import.meta.url),cat=JSON.parse(readFileSync(new URL('catalog.json',dir)));
test('Старые 16 ID неизменны; 12 новых бумажных персонажей имеют пять разных состояний',()=>{
 assert.equal(AVATARS.length,28);assert.deepEqual(AVATAR_ORDER.slice(0,12),Array.from({length:12},(_,i)=>16+i));assert.deepEqual(AVATAR_ORDER.slice(12),Array.from({length:16},(_,i)=>i));
 for(let i=0;i<16;i++){assert(!isPaperAvatar(i));assert.equal(customAvatarUrl(i,'idle',null),'./assets/characters/'+i+'-idle.svg')}
 for(let i=16;i<28;i++){
  const files=['idle','think','ready','cheer','miss'].map(p=>customAvatarUrl(i,p,null));
  assert.equal(new Set(files).size,5);assert(isPaperAvatar(i));
  for(const file of files){const b=readFileSync(new URL(file.split('/').pop(),dir));assert.equal(b.toString('ascii',8,12),'WEBP')}
 }
 assert.equal(cat.characters.length,12);
});
