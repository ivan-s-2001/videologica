import {randomInt} from "node:crypto";

// Independent, locally generated questions with exact arithmetical answers.
// None of the answers comes from a game pack or gets sent before the reveal.
export const TIE_SECONDS=25;
const targets=[
 {asset:"coin",label:"монет",single:"Монета"},
 {asset:"key",label:"ключей",single:"Ключ"},
 {asset:"wrapped-gift",label:"подарков",single:"Подарок"},
 {asset:"gem-stone",label:"бриллиантов",single:"Бриллиант"},
 {asset:"alarm-clock",label:"будильников",single:"Будильник"},
 {asset:"candy",label:"конфет",single:"Конфета"}
];
const distractors=["coin","key","wrapped-gift","gem-stone","alarm-clock","candy","bell","lemon","ornament","hourglass-done","book","ribbon","compass","chest"];
function scatter(attempt){
 const goal=targets[randomInt(targets.length)],target=randomInt(15,26),other=distractors.filter(a=>a!==goal.asset);
 const objects=[...Array(target).fill(goal.asset),...Array.from({length:48-target},()=>other[randomInt(other.length)])];
 for(let i=objects.length-1;i>0;i--){const j=randomInt(i+1);[objects[i],objects[j]]=[objects[j],objects[i]]}
 return {prompt:`Сколько ${goal.label} в этой россыпи?`,target,board:{goal:goal.asset,label:goal.single,objects:objects.map(asset=>({asset,angle:randomInt(-25,26),scale:randomInt(86,106)}))}};
}
export function tieQuestion(attempt){
 if(attempt%2===1)return scatter(attempt);
 const a=randomInt(13,40),b=randomInt(23,60),c=randomInt(4,12);
 const templates=[
  {prompt:`В театре ${a} одинаковых рядов, в каждом по ${b} мест. Сколько всего мест?`,target:a*b},
  {prompt:`На ${a} столах лежит по ${b} конфет. Затем с каждого стола взяли по ${c}. Сколько осталось конфет?`,target:a*(b-c)},
  {prompt:`В ${c} пакетах лежит по ${a} пачек, а в каждой пачке ${b} салфеток. Сколько салфеток всего?`,target:a*b*c},
  {prompt:`Маршрут состоит из двух отрезков: ${a} км и ${b} км. Автобус проехал маршрут ${c} раз. Сколько километров он проехал?`,target:(a+b)*c},
 ];
 return {...templates[(attempt/2-1)%templates.length],board:null};
}
export function rankTie(leaderIds,accepted,target){
 // Map insertion order is the receipt order of valid server actions, never a
 // timestamp reported by a client (or ordering by player id/name).
 const order=new Map([...accepted.keys()].map((id,i)=>[id,i+1]));
 const rows=leaderIds.map(id=>{
  const answer=accepted.get(id);
  return {playerId:id,answer:answer??null,distance:answer===undefined?null:Math.abs(answer-target),order:order.get(id)??null};
 }).sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity)||(a.order??Infinity)-(b.order??Infinity));
 return {rows,winnerId:rows[0]?.answer!=null?rows[0].playerId:null};
}
