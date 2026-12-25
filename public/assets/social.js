/* Social rounds: pure tally used by authority and editor preview alike. */
globalThis.VideologicaSocial=Object.freeze({
 types:["player-poll","consensus"],
 rule(input){return input==="player-poll"?"majority":"matches"},
 is(input){return this.types.includes(input)},
 normalize(text){return String(text??"").normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ")},
 tally(q,players,answers){
  const submitted=players.filter(p=>Object.hasOwn(answers,p.id));
  const groups=[];
  if(q.input==="player-poll"){
   for(const p of players)groups.push({targetId:p.id,authorIds:submitted.filter(a=>answers[a.id]===p.id).map(a=>a.id)});
  }else{
   const byKey=new Map();
   for(const p of submitted){
    const text=answers[p.id],key=this.normalize(text);
    let g=byKey.get(key);
    if(!g){g={text,authorIds:[]};byKey.set(key,g);groups.push(g)}
    g.authorIds.push(p.id);
   }
  }
  const max=Math.max(0,...groups.map(g=>g.authorIds.length));
  const ranked=groups.map(g=>({...g,count:g.authorIds.length,leading:max>=2&&g.authorIds.length===max})).sort((a,b)=>b.count-a.count);
  const results=Object.fromEntries(players.map(p=>{
   const group=ranked.find(g=>g.authorIds.includes(p.id));const matches=Math.max(0,(group?.count??0)-1);
   const points=q.socialScoring==="majority"&&group?.leading?q.points:q.socialScoring==="matches"?matches*q.points:0;
   return [p.id,{answer:answers[p.id]??null,correct:null,points,matches,leading:!!group?.leading}];
  }));
  return {groups:ranked,submitted:submitted.length,max,results};
 }
});
