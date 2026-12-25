import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,validatePack} from '../src/engine.mjs';
import {renderAvatar,renderAvatarPreviewSprite} from '../src/avatar.mjs';
import {PRESET_LOOKS,FACES,HEADS,ACCESSORIES,FACIAL_HAIR,SKINS,HAIRS,SHIRTS,normalizeLook,customAvatarUrl} from '../public/assets/avatar-options.js';
test('Любой образ собирается локально из проверенных частей, пять выражений лица',()=>{
 for(const [key,values] of Object.entries({head:HEADS,accessory:ACCESSORIES,beard:FACIAL_HAIR,skin:SKINS,hair:HAIRS,shirt:SHIRTS})){
  for(const [value] of values){const svg=renderAvatar(0,'idle',{...PRESET_LOOKS[0],[key]:value});assert(svg.startsWith('<svg'));assert(!/<script|<foreignObject|onload=/i.test(svg));}
 }
 const look={...PRESET_LOOKS[0],head:'longCurly',hair:'c93305',shirt:'315b54',beard:'full'};
 const images=Object.keys(FACES).map(pose=>renderAvatar(0,pose,look));
 assert.equal(new Set(images).size,5);assert(images[0].includes('fill="#c93305" stroke="#201b19"'));assert.notEqual(renderAvatar(0,"idle",{...look,hair:"e8e1e1"}),images[0]);assert.equal(renderAvatar(0,'idle',look),images[0]);assert.equal(normalizeLook(0,PRESET_LOOKS[0]),null);
 assert.match(customAvatarUrl(0,'think',look),/^\/api\/avatar\.svg\?base=0&pose=think/);
 for(const wrong of [{...look,head:'<script>'},{...look,skin:'url(https://evil.example)'},{...look,shirt:'12345'},{...look,extra:'x'},[],{},'test']){
  assert.throws(()=>renderAvatar(0,'idle',wrong));
 }
 assert.throws(()=>renderAvatar(100,'idle',look));assert.throws(()=>renderAvatar(0,'unknown',look));
});
test('Внешность героя сохраняется в комнате, на ТВ, при раскрытии и повторном эфире',()=>{
 const game=new Game(),look={...PRESET_LOOKS[2],head:'longCurly',accessory:'glasses',shirt:'315b54'};
 const p=game.join('Герой',2,look);const peer=game.join('Друг',3);assert.throws(()=>game.join('Копия',2,look));
 const pack=validatePack({version:1,id:'avatar-test',title:'Тест',items:[{id:'one',mode:'logic',input:'choice',prompt:'1+1?',rows:[],options:['2','3'],correct:0,seconds:10,points:10,explanation:''}]});
 const view=token=>game.view(token).players.find(x=>x.id===p.id);
 assert.deepEqual(view(game.host).look,look);assert.deepEqual(view(p.token).look,look);assert.equal(view(peer.token).token,undefined);
 game.start(pack);game.action(game.host,{type:'next',roundId:game.roundId,phase:'intro'});assert.deepEqual(view(game.host).look,look);
 game.action(p.token,{type:'answer',roundId:game.roundId,value:0});game.action(peer.token,{type:'answer',roundId:game.roundId,value:1});assert.deepEqual(view(game.host).look,look);
 game.action(game.host,{type:'next',roundId:game.roundId,phase:'reveal'});assert.deepEqual(view(game.host).look,look);
 game.action(game.host,{type:'finish'});assert.deepEqual(view(game.host).look,look);assert.equal(game.players[1].look,undefined);
});
test("Цвет всех видимых причесок меняется; головной убор можно окрасить отдельно",()=>{
 const covered=new Set(["noHair1","hatBeanie","hatHip","hijab","turban","bear"]);
 for(const [head] of HEADS.filter(([h])=>!covered.has(h))){
  const red=renderAvatar(0,"idle",{...PRESET_LOOKS[0],head,hair:"c93305"}),blond=renderAvatar(0,"idle",{...PRESET_LOOKS[0],head,hair:"d6b370"});
  const layer=svg=>svg.slice(svg.indexOf('<g transform="matrix(.99789 0 0 1 156 62)">'),svg.indexOf('<g transform="translate(315 248)">'));
  assert.ok(layer(red).includes("#c93305"),head);assert.ok(layer(blond).includes("#d6b370"),head);assert.notEqual(red,blond);
 }
 for(const head of ["hatBeanie","hijab","turban"]){
  const a=renderAvatar(0,"idle",{...PRESET_LOOKS[0],head,headwear:"315b54"}),b=renderAvatar(0,"idle",{...PRESET_LOOKS[0],head,headwear:"d46c51"});
  assert.notEqual(a,b);assert.ok(a.includes('fill="#315b54"'));assert.ok(a.includes('fill="#e9b56b"'));
 }
});

test("Локальная карусель содержит 44 реальных миниатюры",()=>{const svg=renderAvatarPreviewSprite();assert.equal((svg.match(/<symbol /g)||[]).length,44);assert.equal(svg,renderAvatarPreviewSprite());assert.ok(svg.includes('id="head-longCurly"'));assert.ok(!/<script|<foreignObject|onload=/i.test(svg));});

test("Независимый цвет головного убора передаётся и хранится в комнате",()=>{const look={...PRESET_LOOKS[8],headwear:"315b54"};const g=new Game(),p=g.join("Герой",8,look);assert.deepEqual(g.view(g.host).players[0].look,look);assert.match(customAvatarUrl(8,"idle",look),/headwear=315b54/);assert.throws(()=>g.join("Ошибочный",9,{...PRESET_LOOKS[9],headwear:"bad"}))});
