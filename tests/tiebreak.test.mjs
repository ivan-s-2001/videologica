import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,validatePack} from '../src/engine.mjs';
import {tieQuestion,rankTie,TIE_SECONDS} from '../src/tiebreak.mjs';
const pack=validatePack({version:1,id:'tie',title:'Тест',items:[{id:'q',mode:'logic',input:'choice',prompt:'Один из вариантов?',rows:[],options:['Да','Нет'],correct:0,seconds:10,points:100,explanation:'Тест'}]});
function room(n,winners=n){
 let time=0;const g=new Game({now:()=>time});const players=Array.from({length:n},(_,i)=>g.join('Участник '+i,i));g.start(pack);g.begin();
 const normalRound=g.roundId;qAnswer();
 function qAnswer(){for(let i=0;i<n;i++)g.action(players[i].token,{type:'answer',roundId:normalRound,value:i<winners?g.current().correct:1-g.current().correct});}
 assert.equal(g.phase,'reveal');
 const before=structuredClone(g.scores),next=()=>g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId});
 next();
 return {g,players,next,before,normalRound,tick:()=>{time+=TIE_SECONDS*1000;g.tick()},answer:(i,value,roundId=g.roundId)=>g.action(players[i].token,{type:'answer',roundId,value})};
}
test('Уникальный лидер: финал сразу, единственный победитель, очки неизменны',()=>{
 for(let n=2;n<=8;n++){const {g,players,before}=room(n,1);assert.equal(g.phase,'final');assert.equal(g.winnerId,players[0].id);assert.equal(g.view(g.host).winnerId,players[0].id);assert.deepEqual(g.scores,before);assert.equal(g.view(g.host).winnerDecidedByTie,undefined)}
});
test('2–8 игроков, только лидеры, ближайший ответ, раскрытие и ручное продолжение',()=>{
 for(let n=2;n<=8;n++){
  const leaders=n===2?2:n-1;const {g,players,next,before,answer,normalRound}=room(n,leaders);
  assert.equal(g.phase,'tie-ready');assert.equal(g.view(g.host).tieBreak.prompt,undefined);assert.equal(g.view(g.host).tieBreak.target,undefined);
  assert.equal(g.view(g.host).tieBreak.leaders.length,leaders);next();
  assert.equal(g.phase,'tie-question');assert.equal(g.deadline,TIE_SECONDS*1000);assert.equal(g.view(g.host).tieBreak.target,undefined);assert.equal(g.view(players[0].token).tieBreak.rows,undefined);assert.throws(()=>answer(0,0,normalRound));
  assert.throws(()=>g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId}));
  if(n>2)assert.throws(()=>answer(n-1,g.tie.target));
  answer(0,g.tie.target+10);assert.equal(g.view(players[0].token).mine,g.tie.target+10);assert.equal(g.view(players[1].token).mine,null);assert.throws(()=>answer(0,0));
  for(let i=1;i<leaders;i++)answer(i,g.tie.target+i-1);
  assert.equal(g.phase,'tie-reveal');assert.equal(g.view(g.host).tieBreak.target,g.tie.target);assert.equal(g.winnerId,players[1].id);assert(g.view(g.host).tieBreak.rows.every(x=>Number.isInteger(x.distance)));
  assert.deepEqual(g.scores,before);g.tick();assert.equal(g.phase,'tie-reveal');next();assert.equal(g.phase,'final');assert.equal(g.view(g.host).winnerDecidedByTie,true);assert.equal(g.view(g.host).winnerId,players[1].id);assert.deepEqual(g.scores,before);
 }
});
test('Равная точность: не ID, имя, позиция в лобби или клиентское время; первым принят валидный ответ',()=>{
 const {g,players,next,before,answer}=room(4);next();const t=g.tie.target;
 for(const v of [-1,0.5,'100',Infinity,null,1e9+1])assert.throws(()=>answer(3,v));
 assert.throws(()=>answer(0,0,'old'));
 answer(2,t+1);answer(0,t-1);answer(1,t+1);answer(3,t+3);
 assert.equal(g.winnerId,players[2].id);assert.deepEqual(g.tie.rows.map(r=>r.order),[1,2,3,4]);assert.deepEqual(g.scores,before);
 next();assert.equal(g.phase,'final');
});
test('Таймаут с нулём ответов не назначает победителя: новый вопрос, новая фаза, свежие идентификаторы',()=>{
 const {g,players,next,before,tick,answer}=room(5);next();const first=g.roundId;const oldPrompt=g.tie.prompt;tick();
 assert.equal(g.phase,'tie-reveal');assert.equal(g.winnerId,null);assert.equal(g.view(g.host).winnerId,undefined);assert(g.view(g.host).tieBreak.rows.every(r=>r.answer===null&&r.distance===null));assert.throws(()=>answer(0,0,first));
 assert.throws(()=>g.action(g.host,{type:'finish'}));
 next();assert.equal(g.phase,'tie-ready');assert.equal(g.tie.attempt,2);assert.notEqual(g.tie.prompt,oldPrompt);next();assert.notEqual(g.roundId,first);
 assert.throws(()=>answer(0,0,first));answer(3,0); // zero is a valid response
 tick();assert.equal(g.phase,'tie-reveal');assert.equal(g.winnerId,players[3].id);assert.equal(g.view(players[3].token).mine,0);assert.deepEqual(g.scores,before);next();assert.equal(g.phase,'final');
 g.action(g.host,{type:'finish'});assert.equal(g.winnerId,null);assert.equal(g.tie,null);assert.equal(g.view(g.host).winnerId,undefined);
});
test('Все обычные очки нулевые: все реально участвуют, порядок принятия решает точные ничьи',()=>{
 const {g,players,next,before,answer}=room(8,0);assert(Object.values(before).every(x=>x===0));next();const t=g.tie.target;
 for(const i of [7,2,0,1,3,4,5,6])answer(i,t);
 assert.equal(g.winnerId,players[7].id);next();assert.equal(g.phase,'final');assert(Object.values(g.scores).every(x=>x===0));
});
test('Генератор даёт положительные целые цели, ранжирование не мутирует ответы и сохраняет истинные расстояния',()=>{
 for(let i=1;i<100;i++){const q=tieQuestion(i);assert(q.prompt&&Number.isSafeInteger(q.target)&&q.target>0);}
 const map=new Map([['b',10],['a',8]]);const result=rankTie(['a','b','c'],map,9);assert.equal(result.winnerId,'b');assert.deepEqual(result.rows.map(x=>[x.playerId,x.distance,x.order]),[['b',1,1],['a',1,2],['c',null,null]]);assert.deepEqual([...map],[['b',10],['a',8]]);
});

test("Визуальная россыпь: ровно 48 предметов, сервер считает только заданные, телефоны не получают поле",()=>{for(let i=0;i<50;i++){const q=tieQuestion(1);assert.equal(q.board.objects.length,48);assert.equal(q.target,q.board.objects.filter(o=>o.asset===q.board.goal).length);assert(q.target>=15&&q.target<=25);assert(q.board.objects.every(o=>o.scale>=86&&o.scale<=105));}const {g,players,next}=room(4);next();assert(g.view(g.host).tieBreak.board);assert.equal(g.view(players[0].token).tieBreak.board,undefined);assert.equal(g.view(g.host).tieBreak.target,undefined);});
