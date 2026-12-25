// Some legacy browser playthroughs deliberately give everyone the same answers.
// Finish the additional round without changing the scripted normal score ledger.
import assert from 'node:assert/strict';
async function snapshot(base,host){
 const r=await fetch(base+'/api/events?token='+encodeURIComponent(host));
 const reader=r.body.getReader(),dec=new TextDecoder();let text='';
 try{while(!text.includes('\n\n')){const {value,done}=await reader.read();if(done)throw Error('SSE closed');text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}
}
export async function finishTestTie(base,host,players){
 const action=async(token,body)=>{const r=await fetch(base+'/api/action',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});assert(r.ok,'Тай-брейк пресечён: '+r.status)};
 for(let i=0;i<5;i++){
  const s=await snapshot(base,host);
  if(s.phase==='final'){assert(s.winnerId);return s;}
  assert(s.phase.startsWith('tie-'),s.phase);
  if(s.phase==='tie-question'){
   for(const id of s.tieBreak.leaders){const p=players.find(p=>p.id===id);assert(p,'Лидер должен иметь токен');await action(p.token,{type:'answer',roundId:s.roundId,value:0})}
  }else await action(host,{type:'next',roundId:s.roundId,phase:s.phase});
 }
 throw Error('Тай-брейк не завершён');
}
