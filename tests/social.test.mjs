import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,validatePack} from '../src/engine.mjs';
function question(input,socialScoring='none',points=socialScoring==='none'?0:100) {
 return {id:'social',mode:'logic',input,socialScoring,points,prompt:'Кто или что?',rows:[],options:[],correct:0,seconds:10,explanation:'Обсудите ответы'};
}
function room(input,rule,n,points){
 const pack=validatePack({version:1,id:'social',title:'Социальная игра',items:[question(input,rule,points)]});
 let time=100;const g=new Game({now:()=>time});const players=Array.from({length:n},(_,i)=>g.join('Игрок '+i,i));g.start(pack);g.begin();
 const answer=(i,value)=>g.action(players[i].token,{type:'answer',roundId:g.roundId,value});
 return {g,players,pack,answer,tick:()=>{time=20000;g.tick()}};
}
test('Кто из нас: реальные игроки, себя выбрать можно, тайна голосов, начисление только выбравшим лидера',()=>{
 const {g,players,pack,answer}=room('player-poll','majority',5);
 assert.equal(pack.items[0].options.length,0);
 assert.throws(()=>answer(0,'выдуманный id'));assert.throws(()=>answer(0,0));
 answer(0,players[0].id);assert.equal(g.view(players[0].token).mine,players[0].id);
 for(const t of [g.host,players[1].token]){const v=g.view(t);assert.equal(v.mine,null);assert.equal(v.social,undefined);assert.equal(v.players[0].result,undefined);assert.equal(v.question.options.length,0);}
 assert.throws(()=>answer(0,players[1].id));
 answer(1,players[0].id);answer(2,players[1].id);answer(3,players[0].id);answer(4,players[4].id);
 assert.equal(g.phase,'reveal');
 const v=g.view(g.host);
 assert.deepEqual(v.social.groups[0],{targetId:players[0].id,authorIds:[players[0].id,players[1].id,players[3].id],count:3,leading:true});
 assert.deepEqual(players.map(p=>g.scores[p.id]),[100,100,0,100,0]);assert.equal(v.social.groups.length,5);
});
test('Кто из нас: ничья лидеров, нулевые голоса, таймаут, поздний голос и 2 игрока',()=>{
 const a=room('player-poll','majority',8);[0,0,2,2,4,5].forEach((v,i)=>a.answer(i,a.players[v].id));a.tick();
 assert.deepEqual(a.players.map(p=>a.g.scores[p.id]),[100,100,100,100,0,0,0,0]);
 assert.equal(a.g.view(a.g.host).social.groups.filter(x=>x.leading).length,2);
 assert.throws(()=>a.answer(7,a.players[1].id));assert.equal(a.g.view(a.g.host).social.submitted,6);
 const b=room('player-poll','none',2);b.answer(0,b.players[0].id);b.answer(1,b.players[1].id);assert.equal(b.g.phase,'reveal');assert.deepEqual(Object.values(b.g.scores),[0,0]);assert(!b.g.view(b.g.host).social.groups.some(g=>g.leading));
});
test('Одинаковая мысль: НФКС, ё и регистр, группы авторов, нечеткие совпадения не склеиваются',()=>{
 const {g,players,answer}=room('consensus','matches',5,50);
 for(const wrong of [' ',null,'!'.repeat(3), 'а'.repeat(81)])assert.throws(()=>answer(0,wrong));
 answer(0,'Ёлка');answer(1,'  елка!  ');answer(2,'Ёлка');answer(3,'Ёлочка');answer(4,'Мандарин');
 assert.equal(g.phase,'reveal');assert.deepEqual(g.view(g.host).social.groups[0],{text:'Ёлка',authorIds:players.slice(0,3).map(p=>p.id),count:3,leading:true});
 assert.deepEqual(players.map(p=>g.scores[p.id]),[100,100,100,0,0]);
});
test('Одинаковая мысль: разнобой не даёт победителя, без очков, тайм-аут без ответов',()=>{
 const a=room('consensus','matches',8);a.players.forEach((p,i)=>a.answer(i,'Ответ '+i));assert.equal(a.g.phase,'reveal');assert.equal(a.g.view(a.g.host).social.groups.length,8);assert(!a.g.view(a.g.host).social.groups.some(g=>g.leading));assert(Object.values(a.g.scores).every(v=>v===0));
 const b=room('consensus','none',2);b.answer(0,'Да');b.answer(1,'ДА');assert.equal(b.g.view(b.g.host).social.groups[0].count,2);assert.deepEqual(Object.values(b.g.scores),[0,0]);
 const c=room('consensus','matches',2);c.tick();assert.deepEqual(c.g.view(c.g.host).social.groups,[]);
});
test('Валидация: только соответствующее правило, без сохранённых имён участников',()=>{
 for(const patch of [{socialScoring:'matches'},{socialScoring:'majority',points:0},{options:['Иван','Саша']}]){
  assert.throws(()=>validatePack({version:1,items:[{...question('player-poll'),...patch}]}));
 }
});
