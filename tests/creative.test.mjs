import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,validatePack} from '../src/engine.mjs';
function pack(over={}){return validatePack({version:1,id:'creative',title:'Творческий эфир',items:[{id:'one',mode:'logic',input:'creative',prompt:'Придумай забавный ответ',rows:[],options:[],correct:0,seconds:10,voteSeconds:10,points:100,explanation:'Обсудим!',...over}]})}
test('Творческий конкурс: анонимность, ручной старт голосования, запрет своего и второго голоса, точные очки и ничья',()=>{
 let now=0;const g=new Game({now:()=>now});const ps=Array.from({length:5},(_,i)=>g.join('Игрок '+i,i));g.start(pack());g.begin();
 const answer=(i,value)=>g.action(ps[i].token,{type:'answer',roundId:g.roundId,value});
 const vote=(i,value)=>g.action(ps[i].token,{type:'vote',roundId:g.roundId,value});
 assert.equal(g.view(g.host).creative,undefined);
 assert.throws(()=>answer(0,' '));assert.throws(()=>answer(0,'x'.repeat(141)));
 for(let i=0;i<5;i++)answer(i,'Шутка '+i);
 assert.equal(g.phase,'creative-ready');assert.equal(g.deadline,null);assert.equal(g.view(g.host).creative.entries,undefined);assert.equal(g.view(g.host).mine,null);
 assert.equal(g.view(ps[2].token).mine,'Шутка 2');assert.throws(()=>vote(0,'fake'));
 now=30000;g.tick();assert.equal(g.phase,'creative-ready'); // ждём ведущего сколько нужно
 assert.throws(()=>g.action(ps[2].token,{type:'next',phase:g.phase,roundId:g.roundId}));
 g.action(ps[0].token,{type:'next',phase:g.phase,roundId:g.roundId});assert.equal(g.phase,'creative-vote');assert.equal(g.deadline,40000);
 const shown=g.view(g.host).creative.entries;assert.equal(shown.length,5);assert(shown.every(e=>Object.keys(e).sort().join(',')==='id,text'));assert.equal(g.view(g.host).creative.ownEntry,null);assert(!JSON.stringify(shown).includes(ps[0].id));
 const own=ps.map(p=>g.view(p.token).creative.ownEntry);assert.equal(new Set(own).size,5);
 assert.throws(()=>vote(0,own[0]));assert.throws(()=>vote(0,'not-a-ballot'));
 vote(0,own[1]);vote(1,own[0]);vote(2,own[0]);vote(3,own[1]);assert.throws(()=>vote(3,own[2]));assert.equal(g.view(ps[0].token).creative.mineVote,own[1]);assert.equal(g.view(g.host).creative.mineVote,null);assert.equal(g.view(g.host).creative.voted,4);
 now=40000;g.tick();assert.equal(g.phase,'reveal');assert.equal(g.view(g.host).question.correct,undefined);
 const result=g.view(g.host).creative.entries;assert.equal(result.find(e=>e.authorId===ps[0].id).votes,2);assert.equal(result.find(e=>e.authorId===ps[1].id).votes,2);assert.deepEqual(ps.map(p=>g.scores[p.id]),[200,200,0,0,0]);assert.throws(()=>vote(4,own[0]));g.tick();assert.equal(g.scores[ps[0].id],200);
 g.action(g.host,{type:'next',phase:'reveal',roundId:g.roundId});assert.equal(g.phase,'tie-ready');g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId});for(const p of ps.slice(0,2))g.action(p.token,{type:'answer',roundId:g.roundId,value:0});assert.equal(g.phase,'tie-reveal');g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId});assert.equal(g.phase,'final');assert.equal(g.winnerId,ps[0].id);
 g.action(g.host,{type:'finish'});assert.equal(g.phase,'lobby');assert.equal(g.view(g.host).creative,undefined);
});
test('Конкурс выдерживает ноль, один и два ответа, совпавшие тексты и истечение времени',()=>{
 for(const submitted of [0,1,2]){
  let now=0;const g=new Game({now:()=>now});const ps=[g.join('Один',0),g.join('Два',1),g.join('Три',2)];
  g.start(pack());g.begin();for(let i=0;i<submitted;i++)g.action(ps[i].token,{type:'answer',roundId:g.roundId,value:'Одинаковый ответ'});
  now=10000;g.tick();assert.equal(g.phase,'creative-ready');g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId});
  if(submitted<2){assert.equal(g.phase,'reveal');assert.equal(g.view(g.host).creative.entries.length,submitted);assert.equal(g.view(g.host).creative.voted,0);}
  else{assert.equal(g.phase,'creative-vote');const own=g.view(ps[0].token).creative.ownEntry;const other=g.view(ps[1].token).creative.ownEntry;assert.notEqual(own,other);
   g.action(ps[0].token,{type:'vote',roundId:g.roundId,value:other});g.action(ps[1].token,{type:'vote',roundId:g.roundId,value:own});g.action(ps[2].token,{type:'vote',roundId:g.roundId,value:own});assert.equal(g.phase,'reveal');assert.deepEqual(ps.map(p=>g.scores[p.id]),[200,100,0]);}
 }
 for(const v of [0,4,181,1.5,'30'])assert.throws(()=>pack({voteSeconds:v}));assert.equal(pack({voteSeconds:undefined}).items[0].voteSeconds,30);
});

test('Вдвоём конкурс раскрывает ответы без бессмысленного обязательного голосования',()=>{const g=new Game();const players=[g.join('Один',0),g.join('Два',1)];g.start(pack());g.begin();for(const [i,p] of players.entries())g.action(p.token,{type:'answer',roundId:g.roundId,value:'Ответ '+i});g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId});assert.equal(g.phase,'reveal');assert.equal(g.view(g.host).creative.voted,0);assert.deepEqual(players.map(p=>g.scores[p.id]),[0,0]);});
