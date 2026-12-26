/* Editor preview uses the same scene renderer as the live game. These are demo players,
   not room credentials or real responses. Nothing is sent to the game server. */
globalThis.VideologicaPreviewState=function(raw,{title,theme,modeTitle,index,total,reveal,vote,clip=false}){
 if(!raw)return null;
 const q=structuredClone(raw);q.prompt=q.prompt||"Ваш вопрос";q.explanation=q.explanation||"";q.rows=q.rows.filter(r=>r.length);
 const input=q.input??"choice";q.input=input;q.options=q.options.map((o,i)=>o||"Вариант "+(i+1));
 if(["choice","order","multiple","match","poll"].includes(input)&&q.options.length<2)q.options=["Вариант 1","Вариант 2"];
 if(q.visualOptions){q.visualOptions=q.visualOptions.slice(0,6);if(q.visualOptions.length<2)delete q.visualOptions;}
 if(input==="boolean")q.options=["Верно","Неверно"];
 const indices=q.options.map((_,i)=>i);
 q.correct=indices.includes(q.correct)?q.correct:0;
 q.correctOrder=q.correctOrder?.length===indices.length?q.correctOrder:indices;
 q.correctChoices=q.correctChoices?.length?q.correctChoices:[0];
 q.matchOptions=indices.map(i=>q.matchOptions?.[i]||"Соответствие "+(i+1));q.correctMatch=indices;
 q.acceptedTexts=q.acceptedTexts?.filter(x=>x.trim()).length?q.acceptedTexts.filter(x=>x.trim()):["Пример ответа"];
 q.targetNumber=Number.isFinite(q.targetNumber)?q.targetNumber:0;q.numberRule=q.numberRule??"closest";q.numberTolerance=Number.isFinite(q.numberTolerance)?q.numberTolerance:1;
 q.segments=q.segments?.length>1?q.segments:["Начало "," конец"];q.gaps=q.segments.slice(1).map((_,i)=>q.gaps?.[i]?.filter(x=>x.trim()).length?q.gaps[i].filter(x=>x.trim()):["слово"]);
 if(input==="hotspot"){q.rows=[[q.rows.flat().find(x=>x.startsWith("@")||x.startsWith("data:image/"))??"@christmas-tree"]];q.hotspot=q.hotspot??{x:.5,y:.5,rx:.12,ry:.12}}
 q.seconds=q.seconds||35;q.voteSeconds=q.voteSeconds||30;
 const phase=clip&&(q.clip||q.memory)?"media":reveal?"reveal":vote&&["creative","bluff"].includes(input)?"creative-vote":"question";
 if(q.memory&&phase!=="media"&&phase!=="reveal")q.rows=[];
 if(q.memory&&phase==="media")q.prompt="Запомните детали";
 const demoTexts=["Первый придуманный ответ","Самый неожиданный вариант","Ещё один смешной ответ","Идея четвёртого игрока","Пятый вариант"];
 const normalAnswer=i=>{switch(input){case"choice":case"boolean":return i<3?q.correct:(q.correct+1)%q.options.length;case"multiple":return i<3?q.correctChoices:[(q.correctChoices[0]+1)%q.options.length];case"order":return i<3?q.correctOrder:[...q.correctOrder].reverse();case"match":return i<3?q.correctMatch:[...q.correctMatch].reverse();case"fill":return q.gaps.map(g=>g[0]);case"text":return i<3?q.acceptedTexts[0]:"Другой ответ";case"number":return q.targetNumber+(i<3?0:i);case"hotspot":return i<3?{x:q.hotspot.x,y:q.hotspot.y}:{x:.04,y:.04};case"rating":return i+1;case"poll":return i%q.options.length;case"creative":case"bluff":return demoTexts[i];default:return null}};
 const neutral=["poll","rating","creative"].includes(input);
 const players=Array.from({length:5},(_,i)=>({id:"preview-"+i,name:["Игрок 1","Игрок 2","Игрок 3","Игрок 4","Игрок 5"][i],avatar:16+i,score:reveal&&i<3?q.points:0,done:reveal,...(reveal?{result:{answer:normalAnswer(i),correct:neutral?null:i<3,points:neutral?input==="creative"?(i===0?2*q.points:0):0:i<3?q.points:0,...(input==="creative"?{votes:i===0?2:0}:{})}}:{})}));
 q.pollCounts=q.options.map((_,i)=>players.filter((p,j)=>j%q.options.length===i).length);q.ratingCounts=[1,1,1,1,1];
 let creative={submitted:5,entries:demoTexts.map((text,i)=>({id:"entry-"+i,text,...(reveal?{authorId:players[i].id,votes:i===0?2:i===1?1:0,points:i===0?q.points*2:i===1?q.points:0}:{})})),ownEntry:"entry-0",mineVote:null,voted:reveal?3:0,total:5};
 if(input==="bluff"){
 const truth=q.truth||"Настоящий ответ";q.bluffPoints=q.bluffPoints??50;
 const fake=demoTexts.map((text,i)=>({id:"entry-"+i,text,...(reveal?{authorIds:[players[i].id],truth:false,votes:i===0?2:0,points:i===0?q.bluffPoints*2:0}:{})}));
 const right={id:"true-version",text:truth,...(reveal?{authorIds:[],truth:true,votes:3,points:0}:{})};
 creative={submitted:5,entries:[...fake.slice(0,2),right,...fake.slice(2)],ownEntry:"entry-0",mineVote:reveal?"true-version":null,voted:reveal?5:0,total:5,canVote:true};
 if(reveal)players.forEach((p,i)=>{const correct=i===0||i===3||i===4,fooled=i===0?2:0,truthPoints=correct?q.points:0,bluffPoints=fooled*q.bluffPoints;p.result={answer:demoTexts[i],voteText:correct?truth:demoTexts[0],correct,fooled,truthPoints,bluffPoints,points:truthPoints+bluffPoints};p.score=p.result.points;});
 if(reveal)q.truth=truth;else delete q.truth;delete q.bluffDecoys;
 }
 if(reveal&&q.partialCredit&&globalThis.VideologicaScoring)for(const p of players){const c=globalThis.VideologicaScoring.partial(q,p.result?.answer);if(c&&p.result){p.result.points=c.points;p.result.partial=c.partial;p.result.partialInfo={hits:c.hits,total:c.total,wrong:c.wrong};p.score=c.points}}
 let social;
 if(globalThis.VideologicaSocial.is(input)){
  q.socialScoring=q.socialScoring??"none";
  if(reveal){
   const values=input==="player-poll"?["preview-0","preview-0","preview-2","preview-0","preview-2"]:["Мандарин","мандарин!","Шар","Мандарин","Шар"];
   const a=Object.fromEntries(players.map((p,i)=>[p.id,values[i]]));
   const t=globalThis.VideologicaSocial.tally(q,players,a);social={groups:t.groups,submitted:t.submitted,max:t.max};
   players.forEach(p=>{p.result=t.results[p.id];p.score=p.result.points});
  }
 }
 const now=Date.now();return {code:"ЭСКИЗ",phase,roundId:"preview-"+q.id+"-"+phase,serverNow:now,deadline:["reveal","media"].includes(phase)?null:now+1000*(phase==="creative-vote"?q.voteSeconds:q.seconds),title:title||"Моя игра",theme,mode:q.mode,modeTitle,number:index,total:Math.max(total,index),players,question:q,creative,...(social?{social}:{}),you:players[0].id,vip:false,host:true,mine:reveal?players[0].result.answer:null};
};
