import {randomInt} from "node:crypto";

// Independent, locally generated questions with exact arithmetical answers.
// None of the answers comes from a game pack or gets sent before the reveal.
export const TIE_SECONDS=25;
export function tieQuestion(attempt){
 const a=randomInt(13,40),b=randomInt(23,60),c=randomInt(4,12);
 const templates=[
  {prompt:`Сколько минут в интервале ${a} ч ${b} мин?`,target:a*60+b},
  {prompt:`В театре ${a} одинаковых рядов, в каждом по ${b} мест. Сколько всего мест?`,target:a*b},
  {prompt:`Сколько секунд в интервале ${c} мин ${b} сек?`,target:c*60+b},
  {prompt:`На ${a} столах лежит по ${b} конфет. Затем с каждого стола взяли по ${c}. Сколько осталось конфет?`,target:a*(b-c)},
  {prompt:`В ${c} пакетах лежит по ${a} пачек, а в каждой пачке ${b} салфеток. Сколько салфеток всего?`,target:a*b*c},
  {prompt:`Маршрут состоит из двух отрезков: ${a} км и ${b} км. Автобус проехал маршрут ${c} раз. Сколько километров он проехал?`,target:(a+b)*c},
 ];
 return templates[(attempt-1)%templates.length];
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
