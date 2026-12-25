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
 function rule(q,players=5){
  const n=Number(q.points)||0;
  if(["poll","rating"].includes(q.input)||(["player-poll","consensus"].includes(q.input)&&q.socialScoring==="none"))return {label:"Без очков",detail:"Здесь нет правильного ответа."};
  if(q.input==="creative")return players<3?{label:"Без очков",detail:"Вдвоём просто сравним ответы."}:{label:n+" за голос",detail:"Баллы за каждый голос другого игрока."};
  if(q.input==="bluff")return {label:n+" за правду · "+q.bluffPoints+" за обман",detail:"Найди правду. За каждого, кто поверит твоей версии, — дополнительные очки."};
  if(q.input==="player-poll")return {label:n+" за большинство",detail:"Выбери того, за кого проголосует большинство. Ничья лидеров тоже засчитывается."};
  if(q.input==="consensus")return {label:n+" за совпадение",detail:"По "+n+" очков за каждого другого игрока с таким же ответом."};
  if(q.input==="number")return {label:n+" очков",detail:q.numberRule==="exact"?"Только точное число.":q.numberRule==="tolerance"?"Засчитывается число с отклонением не более ±"+q.numberTolerance+".":"Побеждает ближайшее число. При одинаковой точности баллы получают все."};
  if(q.partialCredit&&types.includes(q.input)){const details={multiple:"Верные варианты добавляют очки, лишние уменьшают.",order:"По доле элементов на правильных позициях.",match:"По доле правильно составленных пар.",fill:"По доле правильно заполненных пропусков."};return {label:"До "+n+" очков",detail:details[q.input]};}
  const exact={choice:"Один правильный вариант.",boolean:"Выбери верное утверждение.",multiple:"Отметь все верные варианты, ни одного лишнего.",order:"Баллы за полностью верный порядок.",match:"Баллы, если все пары верны.",fill:"Баллы, если все пропуски заполнены верно.",text:"Засчитываются верный ответ и допустимые формулировки.",hotspot:"Баллы, если точка внутри правильной области."};
  return {label:n+" очков",detail:exact[q.input]??"Баллы за правильный ответ."};
 }
 function maximum(q,players=8){
  const n=Number(q.points)||0;
  if(["poll","rating"].includes(q.input)||(["player-poll","consensus"].includes(q.input)&&q.socialScoring==="none"))return 0;
  if(q.input==="creative")return players<3?0:n*(players-1);
  if(q.input==="consensus")return n*(players-1);
  if(q.input==="bluff")return n+(Number(q.bluffPoints)||0)*(players-1);
  return n;
 }
 globalThis.VideologicaScoring=Object.freeze({types,partial,rule,maximum});
})();
