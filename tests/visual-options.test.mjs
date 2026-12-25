import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,validatePack} from '../src/engine.mjs';
const frames=['@snow','@clock','@star','@snowman','@gift','@tree'];
const labels=frames.map((_,i)=>'Кадр '+(i+1));
const raw=(input='choice')=>({version:1,id:'visual',title:'Визуальные ответы',items:[{id:'q',mode:'logic',input,prompt:'Кадры',rows:[],options:labels,visualOptions:frames,correct:1,correctChoices:[1,3],correctOrder:[5,4,3,2,1,0],seconds:30,points:100}]});
test('Visual options validate metadata independently from clue rows',()=>{
 assert.deepEqual(validatePack(raw()).items[0].visualOptions,frames);
 for(const bad of [{visualOptions:['@snow']},{visualOptions:frames.map(()=> 'https://x/a.jpg')},{memory:true,rows:[['@star']]},{input:'text'}])assert.throws(()=>validatePack({...raw(),items:[{...raw().items[0],...bad}]}));
});
test('Every permutation preserves image/label/answer identity',()=>{
 for(const input of ['choice','multiple','order'])for(let n=0;n<20;n++){
  const g=new Game(),p=validatePack(raw(input));g.join('А',0);g.join('Б',1);g.start(p);
  const q=g.current()??g.questions[0];
  assert(q.options.every((t,i)=>q.visualOptions[i]===frames[labels.indexOf(t)]));
  if(input==='choice')assert.equal(q.options[q.correct],labels[1]);
  if(input==='multiple')assert.deepEqual(q.correctChoices.map(i=>q.options[i]),[labels[1],labels[3]]);
  if(input==='order'){assert.deepEqual(q.correctOrder.map(i=>q.options[i]),[...labels].reverse());assert.notDeepEqual(q.correctOrder,[0,1,2,3,4,5]);}
 }
});
