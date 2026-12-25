import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,validatePack} from '../src/engine.mjs';
import {validateClip} from '../src/media.mjs';
import {visualCluePages} from '../public/assets/clue-pages.js';
const box=(type,body)=>{const head=Buffer.alloc(8);head.writeUInt32BE(body.length+8,0);head.write(type,4);return Buffer.concat([head,body])};
const container=Buffer.concat([box('ftyp',Buffer.from('mp42isom')),box('moov',Buffer.alloc(8)),box('mdat',Buffer.from([1,2,3,4]))]);
const clip={name:'Мой фрагмент.mp4',data:'data:video/mp4;base64,'+container.toString('base64'),duration:5,start:1,end:3};
const raw={id:'q',mode:'logic',input:'choice',prompt:'Что увидели?',rows:[],options:['А','Б'],correct:0,seconds:5,points:10,explanation:'Верно',clip};
const make=q=>validatePack({version:1,id:'game',items:[q]});
test('clip JSON roundtrip validates structure and limit, rejects malformed input',()=>{
 assert.deepEqual(make(raw).items[0].clip,clip);
 for(const patch of [{data:'https://example.invalid/video.mp4'},{data:'data:video/mp4;base64,'+Buffer.from('<html>').toString('base64')},{data:clip.data+'='},{end:34,duration:50},{start:-1},{start:3,end:3},{duration:Infinity},{data:'data:video/webm;base64,AAAA'}])assert.throws(()=>validateClip({...clip,...patch}));
});
test('video phase has no timer, players cannot advance or answer, no clip bytes leak',()=>{
 let now=100;const game=new Game({now:()=>now});const pack=make(raw);
 const players=Array.from({length:8},(_,i)=>game.join('Игрок '+i,i));game.start(pack);game.action(game.host,{type:'next',phase:'intro',roundId:game.roundId});
 assert.equal(game.phase,'media');assert.equal(game.deadline,null);
 now=50000;game.tick();assert.equal(game.phase,'media');
 const view=game.view(game.host),phone=game.view(players[0].token);
 assert.equal(view.question.clip.data,undefined);assert.equal(view.question.correct,undefined);assert.equal(phone.question.clip,undefined);
 const videoControl={type:'scene',phase:'media',roundId:game.roundId,seq:game.scene().seq,target:'video',page:'toggle'};assert.throws(()=>game.action(players[1].token,videoControl));game.action(players[0].token,videoControl);assert.equal(game.scene().videoCommand.kind,'toggle');assert.equal(game.phase,'media');assert.throws(()=>game.action(players[0].token,videoControl));assert.equal(game.view(players[1].token).stage,undefined);
 assert.throws(()=>game.action(players[1].token,{type:'next',phase:'media',roundId:game.roundId}));assert.throws(()=>game.action(players[0].token,{type:'answer',roundId:game.roundId,value:0}));
 const old=game.roundId;game.action(game.host,{type:'next',phase:'media',roundId:old});assert.equal(game.phase,'question');assert.equal(game.deadline,55000);assert.notEqual(old,game.roundId);
 assert.throws(()=>game.action(players[0].token,{type:'answer',roundId:old,value:0}));
 for(const p of players)game.action(p.token,{type:'answer',roundId:game.roundId,value:game.current().correct});
 assert.equal(game.phase,'reveal');assert(game.players.every(p=>game.scores[p.id]===10));
});
test('pure photos are split in groups of four, without loss of row positions',()=>{
 const rows=[Array.from({length:4},(_,i)=>'!photo:0:'+i),Array.from({length:4},(_,i)=>'!photo:1:'+i)];
 const result=visualCluePages(rows);
 assert.equal(result.pages.length,2);
 assert.deepEqual(result.pages.flat().flatMap(r=>r.tokens),rows.flat());
 assert(result.pages.every(p=>p.reduce((n,r)=>n+r.tokens.length,0)===4));
});
