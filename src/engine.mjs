import {AVATARS,isPaperAvatar} from "../public/assets/avatar-roster.js";
import "../public/assets/themes.js";
import "../public/assets/scoring.js";
import "../public/assets/social.js";
const SOCIAL=globalThis.VideologicaSocial;
import {randomBytes,randomInt,randomUUID} from "node:crypto";
import {normalizeLook} from '../public/assets/avatar-options.js';
import {modeTitles} from "./packs.mjs";
import {TIE_SECONDS,tieQuestion,rankTie} from "./tiebreak.mjs";
import {sceneBounds} from "../public/assets/stage-navigation.js";
import {MEDIA,decodeData,validateClip} from "./media.mjs";
const inputs=new Set(["choice","text","number","order","multiple","boolean","match","poll","fill","rating","hotspot","creative","bluff","player-poll","consensus"]);
const safeId=/^[a-zA-Z0-9_-]{1,80}$/;
const slug=/^@[a-z0-9-]{1,64}$/;
const image=/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/;
const str=(v,l)=>typeof v==="string"&&v.length<=l;
const unit=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1;
const point=v=>v&&typeof v==="object"&&!Array.isArray(v)&&unit(v.x)&&unit(v.y);
const area=v=>point(v)&&unit(v.rx)&&unit(v.ry)&&v.rx>=.02&&v.rx<=.5&&v.ry>=.02&&v.ry<=.5;
// Ограничиваем размер декодируемого фото и проверяем контейнер WebP.
function validPhoto(token,max=1024){
 const {bytes:b}=decodeData(token);if(b.length<24||b.length>MEDIA.MAX_PHOTO_BYTES||b.subarray(0,4).toString()!=="RIFF"||b.subarray(8,12).toString()!=="WEBP"||b.readUInt32LE(4)!==b.length-8)return false;
 let at=12,frame=false;
 const size=(w,h)=>w>=1&&h>=1&&w<=max&&h<=max;
 while(at+8<=b.length){const tag=b.subarray(at,at+4).toString(),n=b.readUInt32LE(at+4),start=at+8,end=start+n;if(end>b.length)return false;
 if(tag==="VP8X"){if(n!==10||b[start]&2||!size(1+b.readUIntLE(start+4,3),1+b.readUIntLE(start+7,3)))return false;}
 if(tag==="VP8 "){if(n<10||b[start]&1||b[start+3]!==0x9d||b[start+4]!==1||b[start+5]!==0x2a||!size(b.readUInt16LE(start+6)&0x3fff,b.readUInt16LE(start+8)&0x3fff))return false;frame=true;}
 if(tag==="VP8L"){if(n<5||b[start]!==0x2f)return false;const bits=b.readUInt32LE(start+1);if(!size(1+(bits&0x3fff),1+((bits>>>14)&0x3fff)))return false;frame=true;}
 if(tag==="ANIM"||tag==="ANMF")return false;at=end+(n%2);}
 return frame&&at===b.length;
}

export function validatePack(p,{assets=null}={}){
 if(!p||p.version!==1||!Array.isArray(p.items)||p.items.length<1||p.items.length>300)throw Error("Нужен набор от 1 до 300 заданий");
 if(p.id!==undefined&&!safeId.test(p.id))throw Error("Некорректный ID игры");
 if(p.title!==undefined&&(!str(p.title,100)||!p.title.trim()))throw Error("Введите название");
 if(p.description!==undefined&&!str(p.description,1000))throw Error("Описание слишком длинное");
 const seen=new Set(),items=[];
 for(const raw of p.items){
  if(!raw||!safeId.test(raw.id)||seen.has(raw.id)||!Object.hasOwn(modeTitles,raw.mode)||!str(raw.prompt,240)||!raw.prompt.trim())throw Error("Проверьте ID, категорию и вопрос");
  seen.add(raw.id);const input=raw.input??"choice";if(!inputs.has(input))throw Error("Неизвестный тип ответа");
  if(!Array.isArray(raw.rows)||raw.rows.length>6||raw.rows.some(row=>!Array.isArray(row)||row.length>12))throw Error("Слишком много подсказок");
  let pics=0;
  for(const row of raw.rows)for(const token of row){
   if(typeof token!=="string"||!token.trim())throw Error("Некорректная подсказка");
   if(token.startsWith("@")){if(!slug.test(token)||assets&&!assets.has(token.slice(1)))throw Error("Неизвестная картинка: "+token);}
   else if(token.startsWith("data:")){if(!MEDIA.photo(token)||++pics>MEDIA.MAX_PHOTOS||!validPhoto(token,input==="hotspot"?768:1024))throw Error("Фото должны быть WebP, до 128 КБ, не больше восьми.");}
   else if(!str(token,100))throw Error("Подсказка слишком длинная");
  }
  const clip=raw.clip==null?null:validateClip(raw.clip);
  const memory=raw.memory===true;if(memory&&(clip||input==="hotspot"||!raw.rows.some(row=>row.some(t=>t.trim()))))throw Error("Для задания на память нужны подсказки без видео и поиска точки");
  const opts=input==="boolean"?["Верно","Неверно"]:["fill","rating","hotspot","creative","bluff","player-poll","consensus"].includes(input)?[]:(raw.options??[]);
  if(!Array.isArray(opts)||opts.length>6||opts.some(x=>!str(x,140))||(["choice","multiple","order","poll","match","boolean"].includes(input)&&(opts.some(x=>!x.trim())||new Set(opts.map(norm)).size!==opts.length)))throw Error("Варианты ответа не должны повторяться");
  const visualOptions=raw.visualOptions==null?null:raw.visualOptions;
  if(visualOptions!==null){
   if(!["choice","multiple","order"].includes(input)||memory||!Array.isArray(visualOptions)||visualOptions.length!==opts.length||visualOptions.length<2||visualOptions.length>6)throw Error("Нужно от двух до шести изображений вариантов");
   for(const t of visualOptions){if(typeof t!=="string"||!(slug.test(t)?!assets||assets.has(t.slice(1)):MEDIA.photo(t)&&++pics<=MEDIA.MAX_PHOTOS&&validPhoto(t,1024)))throw Error("Некорректное изображение варианта");}
  }
  const ix=x=>Number.isInteger(x)&&x>=0&&x<opts.length;
  const correct=raw.correct;
  if(["choice","order","multiple","poll","match","boolean"].includes(input)&&opts.length<2)throw Error("Нужно минимум два варианта");
  if(["choice","boolean"].includes(input)&&!ix(correct))throw Error("Выберите правильный ответ");
  if(input==="text"&&(!Array.isArray(raw.acceptedTexts)||!raw.acceptedTexts.length||raw.acceptedTexts.length>16||raw.acceptedTexts.some(x=>!str(x,140)||!norm(x))))throw Error("Добавьте правильные ответы");
  if(input==="number"&&(!Number.isFinite(raw.targetNumber)||Math.abs(raw.targetNumber)>1e9))throw Error("Укажите правильное число");
  if(input==="number"&&(!["closest","exact","tolerance"].includes(raw.numberRule??"closest")||(raw.numberRule==="tolerance"&&(!Number.isFinite(raw.numberTolerance)||raw.numberTolerance<=0||raw.numberTolerance>1e9))))throw Error("Проверьте правило начисления баллов и допуск");
  if(input==="order"&&(!Array.isArray(raw.correctOrder)||raw.correctOrder.length!==opts.length||new Set(raw.correctOrder).size!==opts.length||raw.correctOrder.some(x=>!ix(x))))throw Error("Укажите полный правильный порядок");
  if(input==="multiple"&&(!Array.isArray(raw.correctChoices)||!raw.correctChoices.length||new Set(raw.correctChoices).size!==raw.correctChoices.length||raw.correctChoices.some(x=>!ix(x))))throw Error("Отметьте правильные варианты");
  if(input==="match"&&(!Array.isArray(raw.matchOptions)||raw.matchOptions.length!==opts.length||raw.matchOptions.some(x=>!str(x,140)||!norm(x))||new Set(raw.matchOptions.map(norm)).size!==opts.length||!Array.isArray(raw.correctMatch)||raw.correctMatch.length!==opts.length||new Set(raw.correctMatch).size!==opts.length||raw.correctMatch.some(x=>!ix(x))))throw Error("Укажите уникальные пары и соответствия");
  if(input==="fill"&&(!Array.isArray(raw.segments)||raw.segments.length<2||raw.segments.length>4||raw.segments.some(x=>!str(x,160))||!raw.segments.some(x=>x.trim())||!Array.isArray(raw.gaps)||raw.gaps.length!==raw.segments.length-1||raw.gaps.some(g=>!Array.isArray(g)||!g.length||g.length>8||g.some(x=>!str(x,60)||!norm(x))||new Set(g.map(norm)).size!==g.length)))throw Error("Укажите 1–3 пропуска, текст и допустимые ответы");
  if(input==="hotspot"){const tokens=raw.rows.flat();if(tokens.length!==1||!slug.test(tokens[0])&&(!image.test(tokens[0])||!validPhoto(tokens[0],768))||!area(raw.hotspot))throw Error("Укажите одно изображение, точку и допуск");}
  if(["creative","bluff"].includes(input)&&(!Number.isInteger(raw.voteSeconds??30)||(raw.voteSeconds??30)<5||(raw.voteSeconds??30)>180))throw Error("Укажите время голосования от 5 до 180 секунд");
  const bluffDecoys=raw.bluffDecoys??[];
  if(input==="bluff"&&(!str(raw.truth,80)||!norm(raw.truth)||!Array.isArray(bluffDecoys)||bluffDecoys.length>4||bluffDecoys.some(x=>!str(x,80)||!norm(x))||new Set([raw.truth,...bluffDecoys].map(norm)).size!==bluffDecoys.length+1||!Number.isInteger(raw.bluffPoints??50)||(raw.bluffPoints??50)<1||(raw.bluffPoints??50)>10000))throw Error("Укажите правду, уникальные запасные версии и баллы за обман");
  const social=SOCIAL.is(input),socialScoring=raw.socialScoring??"none";
  if(social&&(!["none",SOCIAL.rule(input)].includes(socialScoring)||raw.options?.length))throw Error("У социального задания нет заданных вариантов; проверьте правило начисления очков");
  if(!Number.isInteger(raw.seconds)||raw.seconds<5||raw.seconds>180||!Number.isInteger(raw.points)||raw.points<(["poll","rating"].includes(input)||social&&socialScoring==="none"?0:1)||raw.points>10000||!str(raw.explanation??"",500))throw Error("Проверьте время, очки и объяснение");
  items.push({id:raw.id,mode:raw.mode,...(typeof raw.scenario==="string"&&/^[a-z0-9-]{1,60}$/.test(raw.scenario)?{scenario:raw.scenario}:{}),prompt:raw.prompt.trim(),rows:raw.rows.filter(row=>row.length>0),options:opts,...(visualOptions?{visualOptions}:{}),correct:ix(correct)?correct:0,explanation:raw.explanation??"",seconds:raw.seconds,points:["poll","rating"].includes(input)||social&&socialScoring==="none"?0:raw.points,input,...(social?{socialScoring}:{}),...(raw.partialCredit===true&&globalThis.VideologicaScoring.types.includes(input)?{partialCredit:true}:{}),...(clip?{clip}:{}),...(memory?{memory:true}:{}),...(input==="text"?{acceptedTexts:raw.acceptedTexts}:input==="number"?{targetNumber:raw.targetNumber,numberRule:raw.numberRule??"closest",...(raw.numberRule==="tolerance"?{numberTolerance:raw.numberTolerance}:{})}:input==="order"?{correctOrder:raw.correctOrder}:input==="multiple"?{correctChoices:raw.correctChoices}:{}),...(input==="match"?{matchOptions:raw.matchOptions,correctMatch:raw.correctMatch}:{}),...(input==="fill"?{segments:raw.segments,gaps:raw.gaps}:{}),...(input==="hotspot"?{hotspot:{x:raw.hotspot.x,y:raw.hotspot.y,rx:raw.hotspot.rx,ry:raw.hotspot.ry}}:{}),...(["creative","bluff"].includes(input)?{voteSeconds:raw.voteSeconds??30}:{}),...(input==="bluff"?{truth:raw.truth.trim(),bluffDecoys:bluffDecoys.map(x=>x.trim()),bluffPoints:raw.bluffPoints??50}:{})});
 }
 if(Buffer.byteLength(JSON.stringify(items))>MEDIA.MAX_PACK_BYTES)throw Error("Медиа-набор превышает 32 МБ");
 const roundTitles={};for(const k of Object.keys(modeTitles)){const title=p.roundTitles?.[k];if(str(title,70)&&title.trim())roundTitles[k]=title.trim()}
 return {version:1,id:p.id??randomUUID(),title:p.title?.trim()||"Моя игра",description:p.description??"",theme:Object.hasOwn(globalThis.VideologicaThemes,p.theme)?p.theme:"studio",roundTitles,items};
}
export function norm(v){return String(v??"").normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ")}
const shuffle=a=>{const x=[...a];for(let i=x.length-1;i>0;i--){const j=randomInt(i+1);[x[i],x[j]]=[x[j],x[i]]}return x};
function same(a,b){return a.length===b.length&&a.every((x,i)=>x===b[i])}
function answer(q,a,players){
 if(q.input==="player-poll")return typeof a==="string"&&players.some(p=>p.id===a)?a:null;
 if(q.input==="consensus")return typeof a==="string"&&a.length<=80&&norm(a)?a.replace(/[\x00-\x1f\x7f]/g," ").replace(/\s+/g," ").trim():null;
 if(["creative","bluff"].includes(q.input)){const text=typeof a==="string"&&a.length<=(q.input==="bluff"?80:140)?a.replace(/[\x00-\x1f\x7f]/g," ").replace(/\s+/g," ").trim():"";return text&&(q.input!=="bluff"||norm(text))?text:null;}
 if(q.input==="hotspot")return point(a)?{x:a.x,y:a.y}:null;
 if(q.input==="rating")return Number.isInteger(a)&&a>=1&&a<=5?a:null;
 if(q.input==="fill")return Array.isArray(a)&&a.length===q.gaps.length&&a.every(x=>typeof x==="string"&&x.length<=60&&norm(x))?a.map(x=>x.trim()):null;
 if(["choice","boolean","poll"].includes(q.input))return Number.isInteger(a)&&a>=0&&a<q.options.length?a:null;
 if(q.input==="text")return typeof a==="string"&&a.length<=140&&norm(a)?a.trim():null;
 if(q.input==="number")return typeof a==="number"&&Number.isFinite(a)&&Math.abs(a)<=1e9?a:null;
 if(!Array.isArray(a)||a.length===0||new Set(a).size!==a.length||a.some(x=>!Number.isInteger(x)||x<0||x>=q.options.length))return null;
 return ["order","match"].includes(q.input)&&a.length!==q.options.length?null:[...a];
}
function right(q,a,nearest){
 if(a===undefined)return false;
 switch(q.input){case"boolean":case"choice":return a===q.correct;case"rating":case"poll":return false;case"hotspot":return ((a.x-q.hotspot.x)/q.hotspot.rx)**2+((a.y-q.hotspot.y)/q.hotspot.ry)**2<=1+1e-9;case"fill":return q.gaps.every((g,i)=>g.some(x=>norm(x)===norm(a[i])));case"match":return same(a,q.correctMatch);case"text":return q.acceptedTexts.some(x=>norm(x)===norm(a));case"number":return q.numberRule==="exact"?a===q.targetNumber:q.numberRule==="tolerance"?Math.abs(a-q.targetNumber)<=q.numberTolerance:Math.abs(a-q.targetNumber)===nearest;case"order":return same(a,q.correctOrder);case"multiple":return same([...a].sort((a,b)=>a-b),[...q.correctChoices].sort((a,b)=>a-b));}
}
function reorderOptions(q){
 const copy=structuredClone(q),natural=q.options.map((_,i)=>i);
 const visuals=options=>q.visualOptions?{visualOptions:options.map(o=>q.visualOptions[q.options.indexOf(o)])}:{};
 if(q.input==="match"){
  let matchOptions=shuffle(q.matchOptions),correctMatch=q.correctMatch.map(i=>matchOptions.indexOf(q.matchOptions[i]));
  if(same(correctMatch,natural)){matchOptions=[...matchOptions.slice(1),matchOptions[0]];correctMatch=q.correctMatch.map(i=>matchOptions.indexOf(q.matchOptions[i]))}
  return {...copy,matchOptions,correctMatch};
 }
 if(q.input==="order"){
  let options=shuffle(q.options),correctOrder=q.correctOrder.map(i=>options.indexOf(q.options[i]));
  // Никогда не выдаём уже собранную правильную последовательность.
  if(same(correctOrder,natural)){options=[...options.slice(1),options[0]];correctOrder=q.correctOrder.map(i=>options.indexOf(q.options[i]))}
  return {...copy,options,...visuals(options),correctOrder};
 }
 if(q.input==="multiple"&&(q.mode!=="odd"||q.visualOptions)){
  const options=shuffle(q.options);return {...copy,options,...visuals(options),correctChoices:q.correctChoices.map(i=>options.indexOf(q.options[i]))};
 }
 if(q.input!=="choice"||q.mode==="odd"&&!q.visualOptions)return copy;
 const options=shuffle(q.options);return {...copy,options,...visuals(options),correct:options.indexOf(q.options[q.correct])};
}
export class Game{
 constructor({now=()=>Date.now()}={}){this.now=now;this.code=randomBytes(3).toString("hex").toUpperCase();this.host=randomBytes(24).toString("hex");this.players=[];this.phase="lobby";this.used=new Map();this.revision=0;this.roundId=null;this.answers={};this.scores={};this.results={};this.winnerId=null;this.tie=null;this.lobbyEpoch=randomUUID();this.stage=null;}
 join(name,avatar,rawLook=null){
  if(this.phase!=="lobby"||this.players.length>=8)throw Error("Игра уже началась или нет мест");
  const n=String(name??"").trim();if(!n||n.length>24||this.players.some(p=>norm(p.name)===norm(n)))throw Error("Введите уникальное имя (до 24 символов)");
  if(!Number.isInteger(avatar)||avatar<0||avatar>=AVATARS.length||this.players.some(p=>p.avatar===avatar))throw Error("Этот персонаж уже занят");
  if(isPaperAvatar(avatar)&&rawLook!=null)throw Error("Для бумажного персонажа используется готовый образ");
  const look=normalizeLook(avatar,rawLook);const p={id:randomUUID(),name:n,avatar,...(look?{look}:{}),token:randomBytes(24).toString("hex")};this.players.push(p);this.revision++;return p;
 }
 role(token){if(token===this.host)return {host:true};const p=this.players.find(x=>x.token===token);return p?{player:p.id,vip:p===this.players[0]}:null}
 start(pack,{limit=3,theme=pack.theme}={}){
  if(this.phase!=="lobby"||this.players.length<2)throw Error("Нужно минимум два игрока");
  this.pack={...pack,theme:Object.hasOwn(globalThis.VideologicaThemes,theme)?theme:pack.theme};this.index=0;this.winnerId=null;this.tie=null;this.answers={};this.results={};this.scores=Object.fromEntries(this.players.map(p=>[p.id,0]));
  const used=this.used.get(pack.id)??new Set();const modes=Object.keys(modeTitles),questions=[];
  if(pack.id!=="newyear-2027"){questions.push(...pack.items.map(reorderOptions));}
  else {
  for(const mode of modes){const all=pack.items.filter(q=>q.mode===mode);const count=Math.min(limit,all.length);if(!count)continue;const fresh=shuffle(all.filter(q=>!used.has(q.id))).slice(0,count);if(fresh.length<count){for(const q of all)used.delete(q.id);fresh.push(...shuffle(all.filter(q=>!fresh.includes(q))).slice(0,count-fresh.length));}for(const q of fresh){used.add(q.id);questions.push(reorderOptions(q));}}
  }
  if(!questions.length)throw Error("В игре нет заданий");
  this.used.set(pack.id,used);this.questions=questions;this.phase="intro";this.deadline=null;this.roundId=randomUUID();this.revision++;
 }
 current(){return this.questions?.[this.index]??null}
 begin(){this.answers={};this.results={};this.ballot=[];this.votes={};if(this.current().clip||this.current().memory){this.phase="media";this.deadline=null;this.roundId=randomUUID();this.revision++;return}this.beginAnswers()}
 beginAnswers(){this.phase="question";this.deadline=this.now()+this.current().seconds*1000;this.roundId=randomUUID();this.revision++}
 resolve(){
  if(this.phase!=="question")return;const q=this.current();
  if(SOCIAL.is(q.input)){const {results}=SOCIAL.tally(q,this.players,this.answers);this.results=results;for(const p of this.players)this.scores[p.id]+=results[p.id].points;this.phase="reveal";this.deadline=null;this.revision++;return;}
  if(q.input==="bluff"){
   // Игрок может угадать настоящий ответ при сочинении: принимаем
   // его без подсказки, но не создаём вторую карточку с правдой.
   const truth=norm(q.truth),groups=new Map();
   for(const p of this.players){
    if(!Object.hasOwn(this.answers,p.id))continue;
    const text=this.answers[p.id],key=norm(text);if(!key||key===truth)continue;
    const old=groups.get(key);
    if(old)old.authors.push(p.id);else groups.set(key,{id:randomUUID(),text,authors:[p.id],truth:false});
   }
   for(const text of q.bluffDecoys??[]){
    if(groups.size>=2)break;const key=norm(text);
    if(!groups.has(key))groups.set(key,{id:randomUUID(),text,authors:[],truth:false});
   }
   this.ballot=shuffle([{id:randomUUID(),text:q.truth,authors:[],truth:true},...groups.values()]);
   this.votes={};this.phase="creative-ready";this.deadline=null;this.revision++;return;
  }
  if(q.input==="creative"){
   this.ballot=shuffle(this.players.filter(p=>Object.hasOwn(this.answers,p.id)).map(p=>({id:randomUUID(),author:p.id,text:this.answers[p.id]})));
   this.votes={};this.phase="creative-ready";this.deadline=null;this.revision++;return;
  }
  const values=Object.values(this.answers),nearest=q.input==="number"?Math.min(Infinity,...values.map(x=>Math.abs(x-q.targetNumber))):Infinity;
  for(const p of this.players){const a=this.answers[p.id],ok=right(q,a,nearest);const credit=globalThis.VideologicaScoring.partial(q,a);const points=ok?q.points:credit?.points??0;this.results[p.id]={answer:a??null,correct:["poll","rating"].includes(q.input)?null:ok,points,...(credit?{partialInfo:{hits:credit.hits,total:credit.total,wrong:credit.wrong},partial:credit.partial}:{})};this.scores[p.id]+=points;}
  this.phase="reveal";this.deadline=null;this.revision++;
 }
 beginVote(){
  if(this.phase!=="creative-ready")return;
  if(this.current().input==="bluff"?this.ballot.length<3:(this.ballot.length<2||this.players.length<3)){this.finishVote();return}
  this.phase="creative-vote";this.deadline=this.now()+this.current().voteSeconds*1000;this.revision++;
 }
 finishVote(){
  if(!["creative-ready","creative-vote"].includes(this.phase))return;const q=this.current(),votes=Object.values(this.votes);
  const counts=new Map(this.ballot.map(e=>[e.id,votes.filter(id=>id===e.id).length]));
  if(q.input==="bluff"){
   for(const p of this.players){
    const voted=this.ballot.find(e=>e.id===this.votes[p.id]);
    const entry=this.ballot.find(e=>e.authors?.includes(p.id));
    const fooled=entry?counts.get(entry.id):0;
    const truthPoints=voted?.truth?q.points:0,bluffPoints=fooled*q.bluffPoints,points=truthPoints+bluffPoints;
    this.results[p.id]={answer:this.answers[p.id]??null,voteText:voted?.text??null,correct:voted?!!voted.truth:null,fooled,truthPoints,bluffPoints,points};
    this.scores[p.id]+=points;
   }
   this.phase="reveal";this.deadline=null;this.revision++;return;
  }
  for(const p of this.players){const entry=this.ballot.find(e=>e.author===p.id),received=entry?counts.get(entry.id):0,points=received*q.points;
   this.results[p.id]={answer:this.answers[p.id]??null,correct:null,votes:received,points};this.scores[p.id]+=points;}
  this.phase="reveal";this.deadline=null;this.revision++;
 }
 // The normal score ledger remains immutable once the last regular round is over.
 beginFinal(){
  const max=Math.max(...this.players.map(p=>this.scores[p.id]??0));
  const leaders=this.players.filter(p=>(this.scores[p.id]??0)===max).map(p=>p.id);
  if(leaders.length===1){this.winnerId=leaders[0];this.enterFinal();return}
  this.tie={leaders,attempt:0,accepted:new Map()};this.prepareTie();
 }
 prepareTie(){
  const t=this.tie;t.attempt++;Object.assign(t,tieQuestion(t.attempt));t.accepted=new Map();t.rows=null;this.winnerId=null;
  this.phase="tie-ready";this.deadline=null;this.roundId=randomUUID();this.revision++;
 }
 openTie(){
  this.phase="tie-question";this.deadline=this.now()+TIE_SECONDS*1000;this.roundId=randomUUID();this.revision++;
 }
 resolveTie(){
  if(this.phase!=="tie-question")return;
  const result=rankTie(this.tie.leaders,this.tie.accepted,this.tie.target);this.tie.rows=result.rows;this.winnerId=result.winnerId;
  this.phase="tie-reveal";this.deadline=null;this.roundId=randomUUID();this.revision++;
 }
 enterFinal(){
  if(!this.winnerId)throw Error("Сначала определите победителя");
  this.phase="final";this.deadline=null;this.roundId=randomUUID();this.revision++;
 }
 tick(){if(this.phase==="question"&&this.now()>=this.deadline)this.resolve();else if(this.phase==="creative-vote"&&this.now()>=this.deadline)this.finishVote();else if(this.phase==="tie-question"&&this.now()>=this.deadline)this.resolveTie()}

 resetLobby(){this.lobbyEpoch=randomUUID();this.stage=null;this.winnerId=null;this.tie=null;this.phase="lobby";this.roundId=null;this.deadline=null;this.answers={};this.results={};this.ballot=[];this.votes={};this.scores={};this.pack=null;this.questions=[];this.index=0;this.revision++}
 // The presentation cursor is separate from scores and game phases.
 scene(){
  const key=this.phase+":"+this.roundId;
  if(this.stage?.key!==key)this.stage={key,seq:0,cluePage:0,resultPage:0,revealPage:"answer"};
  const q=this.current(),social=SOCIAL.is(q?.input)&&this.phase==="reveal"?SOCIAL.tally(q,this.players,this.answers):null;
  const bounds=sceneBounds({phase:this.phase,q,players:this.players.map(p=>({...p,result:this.results[p.id]})),groups:social?.groups??[],detail:this.stage.revealPage});
  if(this.phase==="tie-reveal"&&this.tie?.board)bounds.details=true;
  return {...this.stage,...bounds};
 }
 changeScene(a){
  const v=this.scene();
  if(a.phase!==this.phase||a.roundId!==this.roundId||a.seq!==v.seq)throw Error("Экран уже сменился");
  if(a.target==="clue"){if(!Number.isInteger(a.page)||a.page<0||a.page>=v.clues||a.page===v.cluePage)throw Error("Другие подсказки недоступны");this.stage.cluePage=a.page}
  else if(a.target==="result"){if(!Number.isInteger(a.page)||a.page<0||a.page>=v.results||a.page===v.resultPage)throw Error("Другие ответы недоступны");this.stage.resultPage=a.page}
  else if(a.target==="video"){if(this.phase!=="media"||!this.current()?.clip||!["toggle","restart"].includes(a.page))throw Error("Управление видео недоступно");this.stage.videoCommand={kind:a.page,seq:this.stage.seq+1}}
  else if(a.target==="detail"){if(!v.details||!["answer","details"].includes(a.page)||a.page===v.revealPage)throw Error("Этот экран недоступен");this.stage.revealPage=a.page;this.stage.resultPage=0;this.stage.cluePage=0}
  else throw Error("Неизвестный экран");
  this.stage.seq++;this.revision++;
 }
 action(token,a,packLookup){
  const role=this.role(token);if(!role)throw Error("Подключитесь повторно");
  this.tick();
  if(a.type==="start"){if(!role.host&&!role.vip)throw Error("Только ведущий");if(role.vip&&a.lobbyEpoch!==this.lobbyEpoch)throw Error("Комната уже изменилась");const pack=packLookup(a.packId);if(!pack)throw Error("Игра не найдена");this.start(pack,{limit:[2,3,4,99].includes(a.limit)?a.limit:3,theme:a.theme??pack.theme});}
  else if(a.type==="next"){if(!role.host&&!role.vip)throw Error("Следующий экран переключает ведущий");if(a.roundId!==this.roundId||a.phase!==this.phase)throw Error("Экран уже сменился");if(this.phase==="intro")this.begin();else if(this.phase==="media"){this.beginAnswers()}else if(this.phase==="creative-ready")this.beginVote();else if(this.phase==="reveal"){const prev=this.current();if(++this.index>=this.questions.length){this.beginFinal();}else if(this.current().mode!==prev.mode){this.phase="intro";this.roundId=randomUUID();this.revision++;}else this.begin();}else if(this.phase==="tie-ready")this.openTie();else if(this.phase==="tie-reveal"){if(this.winnerId)this.enterFinal();else this.prepareTie()}else throw Error("Сначала завершите вопрос");}
  else if(a.type==="scene"){if(!role.host&&!role.vip)throw Error("Экран переключает ведущий");this.changeScene(a);}
  else if(a.type==="answer"&&this.phase==="tie-question"){
   const t=this.tie;if(!role.player||!t.leaders.includes(role.player)||a.roundId!==this.roundId||t.accepted.has(role.player))throw Error("Ответ тай-брейка недоступен");
   if(!Number.isInteger(a.value)||a.value<0||a.value>1e9)throw Error("Введите целое число от 0 до 1 000 000 000");
   t.accepted.set(role.player,a.value);this.revision++;if(t.leaders.every(id=>t.accepted.has(id)))this.resolveTie();
  }
  else if(a.type==="answer"){if(!role.player||this.phase!=="question"||a.roundId!==this.roundId||Object.hasOwn(this.answers,role.player))throw Error("Ответ уже недоступен");const v=answer(this.current(),a.value,this.players);if(v===null)throw Error("Некорректный ответ");this.answers[role.player]=v;this.revision++;if(this.players.every(p=>Object.hasOwn(this.answers,p.id)))this.resolve();}
  else if(a.type==="vote"){
  if(!role.player||this.phase!=="creative-vote"||a.roundId!==this.roundId||Object.hasOwn(this.votes,role.player))throw Error("Голосование уже недоступно");
  const entry=this.ballot.find(e=>e.id===a.value);if(!entry||entry.author===role.player||entry.authors?.includes(role.player))throw Error("Нельзя голосовать за себя");
  this.votes[role.player]=entry.id;this.revision++;if(this.players.every(p=>Object.hasOwn(this.votes,p.id)))this.finishVote();
 }
 else if(a.type==="leave"){if(!role.player||this.phase!=="lobby")throw Error("Выйти из комнаты можно в меню");this.players=this.players.filter(p=>p.id!==role.player);this.revision++;}
 else if(a.type==="remove"){if(!role.host||this.phase!=="lobby")throw Error("Удалять игрока можно только в меню");const n=this.players.length;this.players=this.players.filter(p=>p.id!==a.playerId);if(this.players.length===n)throw Error("Игрок уже отключён");this.revision++;}
  else if(a.type==="abort"){if(!role.host||this.phase==="lobby")throw Error("Только ТВ во время игры");this.resetLobby();}
  else if(a.type==="finish"){if(!role.host&&!role.vip)throw Error("Только ведущий");if(role.vip&&(a.roundId!==this.roundId||a.phase!==this.phase))throw Error("Экран уже сменился");if(this.phase!=="final")throw Error("Игра ещё не завершена");this.resetLobby();}
  else throw Error("Неизвестное действие");return this.revision;
 }
 view(token){
  const role=this.role(token);if(!role)throw Error("Подключитесь повторно");
  const q=this.current(),reveal=this.phase==="reveal",voting=this.phase==="creative-vote";
  const tiePhase=["tie-ready","tie-question","tie-reveal"].includes(this.phase),t=this.tie;
  const tieBreak=tiePhase?{leaders:[...t.leaders],attempt:t.attempt,seconds:TIE_SECONDS,answered:t.accepted.size,...(this.phase==="tie-question"?{prompt:t.prompt,...(t.board?{visual:true,...(role.host?{board:t.board}:{})}:{})}:{}),...(this.phase==="tie-reveal"?{prompt:t.prompt,target:t.target,rows:t.rows,...(t.board?{visual:true,...(role.host?{board:t.board}:{})}:{})}:{}),...(role.player&&t.accepted.has(role.player)?{mine:t.accepted.get(role.player)}:{})}:undefined;
  let creative;
  const social=SOCIAL.is(q?.input)&&reveal?SOCIAL.tally(q,this.players,this.answers):null;
  if(["creative","bluff"].includes(q?.input)&&["creative-ready","creative-vote","reveal"].includes(this.phase)){
   const bluff=q.input==="bluff",own=this.ballot.find(e=>e.author===role.player||e.authors?.includes(role.player))?.id??null;
   creative={submitted:bluff?Object.keys(this.answers).length:this.ballot.length,voted:Object.keys(this.votes).length,ownEntry:own,mineVote:role.player?this.votes[role.player]??null:null,
    ...(bluff?{canVote:this.ballot.length>=3}:{}),
    ...(voting||reveal?{entries:this.ballot.map(e=>({id:e.id,text:e.text,...(reveal?(bluff?{authorIds:e.authors,truth:e.truth,votes:Object.values(this.votes).filter(id=>id===e.id).length}:{authorId:e.author,votes:this.results[e.author]?.votes??0,points:this.results[e.author]?.points??0}):{})}))}:{})};
  }
  const question=q&&["media","question","creative-ready","creative-vote","reveal"].includes(this.phase)?{id:q.id,mode:q.mode,input:q.input,...(q.input==="number"?{numberRule:q.numberRule??"closest",...(q.numberRule==="tolerance"?{numberTolerance:q.numberTolerance}:{})}:{}),...(q.partialCredit?{partialCredit:true}:{}),prompt:q.memory&&this.phase==="media"?"Запомните детали":q.prompt,...(q.memory?{memory:true}:{}),rows:q.memory&&!reveal&&!(role.host&&this.phase==="media")?[]:q.rows.map((row,i)=>row.map((t,j)=>t.startsWith("data:image/")?"!photo:"+i+":"+j:t)),...(q.clip?{hasClip:true,...(role.host&&this.phase==="media"?{clip:{name:q.clip.name,start:q.clip.start,end:q.clip.end,duration:q.clip.duration}}:{})}:{}),options:q.memory&&this.phase==="media"?[]:q.options,...(q.visualOptions&&this.phase!=="media"?{visualOptions:q.visualOptions.map((t,i)=>t.startsWith("data:image/")?"!photo:6:"+i:t)}:{}),matchOptions:q.memory&&this.phase==="media"?undefined:q.matchOptions,segments:q.memory&&this.phase==="media"?undefined:q.segments,seconds:q.seconds,points:q.points,...(SOCIAL.is(q.input)?{socialScoring:q.socialScoring}:{}),voteSeconds:q.voteSeconds,...(q.input==="bluff"?{bluffPoints:q.bluffPoints}:{}),...(reveal?{...(q.input==="bluff"?{truth:q.truth}:{}),correct:["poll","rating","fill","hotspot","creative","bluff","player-poll","consensus"].includes(q.input)?undefined:q.correct,hotspot:q.hotspot,gaps:q.gaps,ratingCounts:q.input==="rating"?Array.from({length:5},(_,i)=>Object.values(this.answers).filter(a=>a===i+1).length):undefined,correctMatch:q.correctMatch,pollCounts:q.input==="poll"?q.options.map((_,i)=>Object.values(this.answers).filter(a=>a===i).length):undefined,acceptedTexts:q.acceptedTexts,targetNumber:q.targetNumber,correctOrder:q.correctOrder,correctChoices:q.correctChoices,explanation:q.explanation}:{})}:null;
  return {code:this.code,phase:this.phase,revision:this.revision,roundId:this.roundId,serverNow:this.now(),deadline:this.deadline,host:!!role.host,vip:!!role.vip,...(role.host||role.vip?{stage:this.scene(),...(this.phase==="lobby"?{lobbyEpoch:this.lobbyEpoch}:{})}:{}),you:role.player??null,players:this.players.map(({id,name,avatar,look})=>({id,name,avatar,...(look?{look}:{}),score:this.scores[id]??0,done:tiePhase?t.accepted.has(id):Object.hasOwn(voting?this.votes:this.answers,id),...(reveal?{result:this.results[id]}:{})})),title:this.pack?.title??"Видеологика",theme:this.pack?.theme??"studio",mode:q?.mode??null,modeTitle:this.pack?.roundTitles?.[q?.mode]??modeTitles[q?.mode]??"",number:Math.min((this.index??0)+1,this.questions?.length??0),total:this.questions?.length??0,question,...(tieBreak?{tieBreak}:{}),...(this.winnerId?{winnerId:this.winnerId}:{}),...(this.phase==="final"&&t?{winnerDecidedByTie:true}:{}),...(creative?{creative}:{}),...(social?{social:{groups:social.groups,submitted:social.submitted,max:social.max}}:{}),mine:tiePhase?role.player&&t.accepted.has(role.player)?t.accepted.get(role.player):null:role.player&&Object.hasOwn(this.answers,role.player)?this.answers[role.player]:null};
 }
}
