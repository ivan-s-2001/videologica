import {visualCluePages} from "./clue-pages.js";
import {answerLetter} from "./avatar-roster.js";
// Shared display and paging policy: the server validates scene controls against
// the same content that the TV actually renders, including long result cards.
export const stageAnswer=(q,i)=>q.visualOptions&&/^Кадр [1-9]\d*$/.test(q.options[i]??"")?"Кадр "+answerLetter(i):q.options[i];
export function playerAnswer(q,v,players){
 if(v==null)return "Нет ответа";
 if(q.input==="player-poll")return players.find(p=>p.id===v)?.name??"Игрок";
 if(["choice","boolean","poll"].includes(q.input))return stageAnswer(q,v);
 if(q.input==="hotspot")return `X ${Math.round(v.x*100)}% · Y ${Math.round(v.y*100)}%`;
 if(q.input==="fill")return v.join(" · ");
 if(q.input==="rating")return v+" / 5";
 if(q.input==="match")return v.map((x,i)=>answerLetter(i)+" — "+(x+1)).join(" · ");
 if(["order","multiple"].includes(q.input))return v.map(x=>stageAnswer(q,x)).join(q.input==="order"?" → ":" · ");
 return String(v);
}
export function playerResultPages(q,players){
 const cards=players.map(p=>({p,answer:playerAnswer(q,p.result?.answer,players)}));
 const max=Math.max(0,...cards.map(c=>c.answer.length));
 const size=max>300?1:max>110?2:cards.length<=6?6:4;
 return Array.from({length:Math.max(1,Math.ceil(cards.length/size))},(_,i)=>cards.slice(i*size,(i+1)*size));
}
export function socialResultPages(q,groups){
 const list=q.input==="player-poll"?groups.filter(g=>g.count>0):groups;
 const size=q.input==="consensus"&&list.some(g=>g.text?.length>45)?4:8;
 return Array.from({length:Math.max(1,Math.ceil(list.length/size))},(_,i)=>list.slice(i*size,(i+1)*size));
}
export const isPictureChoice=q=>!!q.visualOptions||q.mode==="odd"&&q.input==="choice"&&q.rows.length===1&&q.options.length===q.rows[0].length&&q.options.every(x=>/^Кадр [1-9]\d*$/.test(x)&&Number(x.slice(5))<=q.rows[0].length)&&new Set(q.options).size===q.options.length;
export function sceneBounds({phase,q,players,groups,detail}){
 if(!q)return {clues:1,results:1,details:false};
 const social=["player-poll","consensus"].includes(q.input);
 const details=phase==="reveal"&&!social&&(q.input!=="creative"||q.prompt.length>135||q.explanation.length>100);
 const normalReveal=phase==="reveal"&&!social&&!["bluff","creative"].includes(q.input);
 const clueVisible=phase==="media"?q.memory:((phase==="question"&&!q.memory)||normalReveal&&detail!=="details")&&q.input!=="hotspot"&&(!isPictureChoice(q)||q.visualOptions);
 return {
  clues:clueVisible?visualCluePages(q.rows).pages.length:1,
  results:phase==="reveal"?(social?socialResultPages(q,groups).length:detail==="details"&&normalReveal&&q.input!=="hotspot"?playerResultPages(q,players).length:1):1,
  details
 };
}
