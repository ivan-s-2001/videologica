import test from 'node:test';
import assert from 'node:assert/strict';
import {StageAudio,cueFor} from '../public/assets/sfx.js';
test('эффекты: без автозапуска, без дублирования, остановка при выключении',()=>{
 let now=0,made=[],played=[],paused=[];
 const audio=new StageAudio(src=>{made.push(src);return {play(){played.push(src);return Promise.resolve()},pause(){paused.push(src)},currentTime:0}},()=>now);
 audio.play('question');assert.equal(made.length,0);assert.equal(played.length,0);
 audio.setEnabled(true);assert.equal(made.length,11);assert.match(played.at(-1),/click1\.ogg$/);
 audio.play('ready');audio.play('ready');assert.equal(played.length,2);
 now=170;audio.play('ready');assert.equal(played.length,3);
 audio.play('reveal');assert.match(played.at(-1),/party-answer-reveal\.ogg$/);
 audio.setEnabled(false);assert(paused.length>=5);audio.play('final');assert.equal(played.length,4);
 audio.setEnabled(true);assert.equal(made.length,11);assert.equal(played.length,5);
});
test('события: звук только при реальной смене фазы, подключении или принятом ответе',()=>{
 const state=(phase,roundId='a',players=[])=>({phase,roundId,players});
 assert.equal(cueFor(null,state('question')),null);
 assert.equal(cueFor(state('lobby'),state('lobby','a',[{}])),'join');
 assert.equal(cueFor(state('intro'),state('question','b')),'question');
 assert.equal(cueFor(state('question','a',[{done:false}]),state('question','a',[{done:true}])),'ready');
 assert.equal(cueFor(state('question','a',[{done:true}]),state('question','a',[{done:true}])),null);
 assert.equal(cueFor(state('question'),state('creative-ready')),'sealed');
 assert.equal(cueFor(state('creative-ready'),state('creative-vote')),'vote');
 assert.equal(cueFor(state('creative-vote'),state('reveal')),'reveal');
 assert.equal(cueFor(state('reveal'),state('final')),'final');
});

test('предупреждение таймера звучит только по разу на последние пять секунд и отдельную фазу',()=>{let played=[];const a=new StageAudio(src=>({play(){played.push(src);return Promise.resolve()},pause(){},currentTime:0}));a.setEnabled(true);for(let n=6;n>=0;n--){for(let i=0;i<5;i++)a.countdown('round','question',n)}assert.equal(played.filter(x=>x.endsWith('party-timer-warning.ogg')).length,5);a.countdown('round','creative-vote',5);a.countdown('round','creative-vote',5);assert.equal(played.filter(x=>x.endsWith('party-timer-warning.ogg')).length,6);a.countdown('new','question',5,false);assert.equal(played.filter(x=>x.endsWith('party-timer-warning.ogg')).length,6);});

test("раскрытие и финал звучат по ситуации",()=>{
 const prior={phase:"question",roundId:"r",players:[]};
 const next={phase:"reveal",roundId:"r",question:{input:"choice"},players:[{result:{answer:0,correct:false}}]};
 assert.equal(cueFor(prior,next),"miss");
 assert.equal(cueFor(prior,{...next,players:[{result:{answer:1,correct:true}}]}),"reveal");
 assert.equal(cueFor(prior,{...next,question:{input:"poll"}}),"neutral");
});
