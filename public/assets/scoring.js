/* Общий чистый подсчёт для игрового движка и предпросмотра автора. */
(()=>{
 const types=Object.freeze(["multiple","order","match","fill"]);
 const norm=v=>String(v??"").normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
 function partial(q,a){
  if(!q.partialCredit||!types.includes(q.input)||!Array.isArray(a))return null;
  let hits=0,total=0,wrong=0,ratio=0;
  if(q.input==="multiple"){
   const valid=new Set(q.correctChoices),given=new Set(a);
   total=valid.size;hits=[...given].filter(i=>valid.has(i)).length;wrong=given.size-hits;
   const distractors=q.options.length-total;
   ratio=hits/total-(distractors?wrong/distractors:0);
  }else if(q.input==="fill"){
   total=q.gaps.length;hits=q.gaps.filter((g,i)=>g.some(x=>norm(x)===norm(a[i]))).length;ratio=hits/total;
  }else{
   const expected=q.input==="order"?q.correctOrder:q.correctMatch;total=expected.length;
   hits=expected.filter((v,i)=>a[i]===v).length;ratio=hits/total;
  }
  ratio=Math.max(0,Math.min(1,ratio));
  const points=ratio===1?q.points:Math.min(Math.max(0,q.points-1),Math.round(q.points*ratio));
  return {hits,total,wrong,points,partial:points>0&&ratio<1};
 }
 globalThis.VideologicaScoring=Object.freeze({types,partial});
})();
