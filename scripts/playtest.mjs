/* Reproducible virtual playtest: every answer goes through the real Game API. */
import assert from "node:assert/strict";
import fs from "node:fs";
import {Game,validatePack} from "../src/engine.mjs";
import {starter} from "../src/packs.mjs";
import friends from "../packs/community/friends-night.json" with {type:"json"};
import demo from "../packs/community/studio-demo.json" with {type:"json"};
let seed=20261225;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const pick=a=>a[Math.floor(rand()*a.length)];
const indices=a=>a.map((_,i)=>i);
const reorder=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b};
const packs=[starter,friends,demo].map(p=>validatePack(p));
const averages={};const batch=[];
function answer(q,p,players,skill){
 const exact=rand()<skill,incorrect=()=>reorder(indices(q.options));
 switch(q.input){
 case "choice":case "boolean":return exact?q.correct:pick(indices(q.options).filter(i=>i!==q.correct));
 case "text":return exact?q.acceptedTexts[0]:"Не знаю";
 case "number":return exact?q.targetNumber:q.targetNumber+(rand()<.5?-1:1)*(1+Math.floor(rand()*Math.max(3,Math.abs(q.targetNumber)/10)));
 case "order":return exact?q.correctOrder:incorrect();
 case "match":return exact?q.correctMatch:incorrect();
 case "multiple":return exact?q.correctChoices:indices(q.options).filter(()=>rand()<.55).slice(0,q.options.length)||[0];
 case "fill":return q.gaps.map(g=>exact||rand()<skill?g[0]:"Не знаю");
 case "hotspot":return exact?{x:q.hotspot.x,y:q.hotspot.y}:{x:rand(),y:rand()};
 case "rating":return 1+Math.floor(rand()*5);
 case "poll":return pick(indices(q.options));
 case "creative":return "Шутка "+players.indexOf(p);
 case "bluff":return rand()<.15?q.truth:rand()<.3?"Общая версия":"Версия "+players.indexOf(p);
 case "player-poll":return rand()<.65?players[0].id:pick(players).id;
 case "consensus":return rand()<.65?"Общая мысль":"Ответ "+players.indexOf(p);
 default:throw Error(q.input);
 }
}
for(const pack of packs)for(const population of [2,5,8]){
 let tied=0,questions=0,submitted=0,missed=0,settled=0;
 const runs=24;
 for(let run=0;run<runs;run++){
  let now=0;
  const g=new Game({now:()=>now});const ps=Array.from({length:population},(_,i)=>g.join("Участник "+i,i));
  g.start(pack,{limit:99});
  let steps=0;const scoresBefore={};
  while(g.phase!=="final"&&steps++<500){
   const phase=g.phase,roundId=g.roundId,q=g.current();
   if(phase==="tie-ready"){if(g.tie?.attempt===1)tied++;g.action(g.host,{type:"next",phase,roundId});continue;}
   if(phase==="tie-question"){
    const leaders=ps.filter(p=>g.tie.leaders.includes(p.id));assert(leaders.length>=2);
    assert.equal(g.view(g.host).tieBreak.target,undefined); // no answer leaks
    for(const p of reorder(leaders)){if(g.phase!==phase)break;if(rand()<.15)continue;g.action(p.token,{type:"answer",roundId,value:Math.max(0,Math.round(g.tie.target+(rand()-.5)*100))});}
    if(g.phase===phase){now=g.deadline+1;g.tick();}
    continue;
   }
   if(phase==="tie-reveal"){const before=g.revision;g.tick();assert.equal(g.revision,before);g.action(g.host,{type:"next",phase,roundId});continue;}
   if(["intro","media","creative-ready","reveal"].includes(phase)){
    if(phase==="reveal"){
     questions++;
     for(const p of ps){const value=g.results[p.id].points;assert(Number.isInteger(value)&&value>=0);assert.equal(g.scores[p.id],(scoresBefore[p.id]??0)+value);scoresBefore[p.id]=g.scores[p.id];const r=averages[q.input]??={n:0,points:0,max:0};r.n++;r.points+=value;r.max=Math.max(r.max,value);}
     const before=g.revision;g.tick();assert.equal(g.revision,before,"разбор ждёт человека");
    }
    g.action(g.host,{type:"next",phase,roundId});continue;
   }
   if(phase==="question"){
    for(const p of reorder(ps)){
     if(rand()<.08){missed++;continue}
     let a=answer(q,p,ps,.3+.5*ps.indexOf(p)/Math.max(1,population-1));if(q.input==="multiple"&&!a.length)a=[0];
     if(g.phase!==phase)break;
     g.action(p.token,{type:"answer",roundId,value:a});submitted++;
     assert.throws(()=>g.action(p.token,{type:"answer",roundId,value:a}),"двойное начисление");
    }
    if(g.phase===phase){now=g.deadline+1;g.tick();}
    continue;
   }
   if(phase==="creative-vote"){
    for(const p of reorder(ps)){
     if(rand()<.08||g.phase!==phase)continue;
     const c=g.view(p.token).creative;const avail=c.entries.filter(e=>e.id!==c.ownEntry);
     const truth=q.input==="bluff"&&rand()<.4?avail.find(e=>e.text===q.truth):null;
     if(avail.length)g.action(p.token,{type:"vote",roundId,value:(truth??pick(avail)).id});
    }
    if(g.phase===phase){now=g.deadline+1;g.tick()}
    continue;
   }
   throw Error("Необработанная фаза "+phase);
  }
  assert.equal(g.phase,"final");
  const values=Object.values(g.scores),max=Math.max(...values);if(Object.hasOwn(g,"winnerId")){assert(ps.some(p=>p.id===g.winnerId));assert.equal(g.scores[g.winnerId],max);if(values.filter(x=>x===max).length>1)settled++;}else if(values.filter(x=>x===max).length>1)tied++;
 }
 batch.push({pack:pack.title,players:population,runs,tied,settled,questions,submitted,missed});
}
const report={runs:batch.reduce((a,b)=>a+b.runs,0),rounds:batch.reduce((a,b)=>a+b.questions,0),batch,mechanics:Object.fromEntries(Object.entries(averages).map(([k,v])=>[k,{samples:v.n,mean:Math.round(v.points/v.n*10)/10,max:v.max}]))};
fs.mkdirSync("dist/playtest",{recursive:true});fs.writeFileSync("dist/playtest/report.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
