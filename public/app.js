const $=s=>document.querySelector(s), app=$("#app");
const esc=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
import "./assets/themes.js";
import "./assets/scoring.js";
import {motionPreference,motionAllowed,setMotionEnabled,animateMove,animateArrival,animatePortrait} from "./assets/motion.js";
import { AVATARS, AVATAR_ORDER, PAPER_AVATAR_FIRST, isPaperAvatar, answerLetter } from "./assets/avatar-roster.js";
import {paperRigHTML,warmRigAvatar,hydratePaperRigs,normalizeRigMarkup,preserveSameRig} from "./assets/paper-rig.js";
import {StageAudio,cueFor} from "./assets/sfx.js";
import {StageMusic,MUSIC_SCENES} from "./assets/music.js";
import {visualCluePages} from "./assets/clue-pages.js";
import {stageAnswer,playerAnswer,playerResultPages,socialResultPages,isPictureChoice} from "./assets/stage-navigation.js";
import {PRESET_LOOKS,HEADS,ACCESSORIES,FACIAL_HAIR,SKINS,HAIRS,SHIRTS,COLORABLE_HEADWEAR,COVERED_HAIR,HEADWEAR_COLORS,normalizeLook,customAvatarUrl} from "./assets/avatar-options.js?v=021";
const names=AVATARS.map(a=>a.name);
let token=null,state=null,boot=null,qr=null,packId="",limit=99,interfaceIp="",order=[],selected=[],matches=[],fillDraft=[],ratingDraft=0,hotspotDraft=null,draft="",cluesShown=false,answerPending=false,notice="",source=null,joinAvatar=PAPER_AVATAR_FIRST,games=[],settingsOpen=false,revealPage="answer",resultPage=0,joinLook=null,joinPoll=null,lobbyInfo=null,pollBusy=false,cluePage=0,resumeInfo=null,creativeVoteDraft=null;
const params=new URLSearchParams(location.search), joinPage=location.pathname==="/join";
const previewMode=location.pathname.endsWith("/stage-preview.html");
const directLobby=params.get("lobby")==="1";let hostMenuView=directLobby?"lobby":"home",settingsBack="home",networkSettingsOpen=false;
let lastHostScene=null,lastPhoneScene=null;
const warmedPortraits=new Map();
function warmCast(){
 if(previewMode||!state?.players)return;
 for(const p of state.players)warmRigAvatar(p.avatar);
 for(const p of state.players)for(const pose of ["idle","think","ready","cheer","miss"]){
  const url=customAvatarUrl(p.avatar,pose,p.look??null);if(warmedPortraits.has(url))continue;
  const image=new Image();image.decoding="async";image.src=url;warmedPortraits.set(url,image);
  if(warmedPortraits.size>80)warmedPortraits.delete(warmedPortraits.keys().next().value);
 }
}

const themes=globalThis.VideologicaThemes;let roomTheme=null;const currentTheme=()=>roomTheme??games.find(g=>g.id===packId)?.theme??"studio";
const ROOM_THEME_KEY="videologica-room-theme-v2";
function readRoomTheme(){try{const v=localStorage.getItem(ROOM_THEME_KEY);return Object.hasOwn(themes,v)?v:null}catch{return null}}
function rememberRoomTheme(_id,value){try{if(value)localStorage.setItem(ROOM_THEME_KEY,value);else localStorage.removeItem(ROOM_THEME_KEY)}catch{}}

let hostMode=!joinPage, reconnecting=false, checkingSession=false, joining=false,leaving=false,networkBusy=false,networkNotice="";
const stageMusic=new StageMusic(),stageAudio=new StageAudio(undefined,undefined,cue=>stageMusic.duck(cue==="final"?4800:cue==="miss"?1100:cue==="tick"?180:420));
const icon=name=>`<svg class="vl-icon" aria-hidden="true" focusable="false"><use href="./assets/icons.svg#i-${name}"/></svg>`;
const soundButton=()=>`<button id="sound" type="button" aria-label="${stageAudio.enabled?"Выключить звуковые эффекты":"Включить звуковые эффекты"}" title="${stageAudio.enabled?"Выключить звуковые эффекты":"Включить звуковые эффекты"}" aria-pressed="${stageAudio.enabled}">${icon(stageAudio.enabled?"speaker-high":"speaker-slash")}</button>`;
let storagePrefix="";
const musicButton=()=>`<button id="music" type="button" aria-label="Музыка с этого компьютера" title="Музыка с этого компьютера" aria-pressed="${stageMusic.enabled}">${icon("music-notes")}</button>`;
let nativeFullscreen=false;
const fullscreenActive=()=>window.videologicaDesktop?nativeFullscreen:!!document.fullscreenElement;
const fullButton=()=>`<button type="button" id="full" aria-pressed="${fullscreenActive()}" aria-label="${fullscreenActive()?"Выйти из полноэкранного режима":"На весь экран"}" title="${fullscreenActive()?"Выйти из полноэкранного режима":"На весь экран"}">${icon(fullscreenActive()?"corners-in":"corners-out")}</button>`;
function syncFullButton(){const b=$("#full");if(!b)return;const t=document.createElement("template");t.innerHTML=fullButton();const n=t.content.firstElementChild;b.replaceWith(n);n.onclick=toggleFull;}
function toggleFull(){if(window.videologicaDesktop)window.videologicaDesktop.toggleFullscreen();else if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>{});}
document.addEventListener("fullscreenchange",syncFullButton);
window.videologicaDesktop?.getFullscreen?.().then(v=>{nativeFullscreen=!!v;syncFullButton()});
window.videologicaDesktop?.onFullscreen?.(v=>{nativeFullscreen=!!v;syncFullButton()});
let musicScene="all";
function openMusic(){
 let dialog=$("#musicDialog");if(!dialog){dialog=document.createElement("dialog");dialog.id="musicDialog";dialog.className="music-dialog";dialog.setAttribute("aria-label","Музыка общего экрана");app.append(dialog)}
 function refresh(){
  const name=stageMusic.nameFor(musicScene);
  dialog.innerHTML=`<div class="music-dialog-top"><h2>Музыка шоу</h2><button id="musicClose" type="button" aria-label="Закрыть">${icon("x")}</button></div><p>Назначь свои аудиофайлы сценам. Общий фон играет, если у сцены нет отдельной дорожки. Всё остаётся на компьютере.</p><label class="music-scene">Сцена<select id="musicScene">${MUSIC_SCENES.map(([id,label])=>`<option value="${id}" ${musicScene===id?"selected":""}>${esc(label)}${stageMusic.nameFor(id)?" · файл выбран":""}</option>`).join("")}</select></label><label class="music-file"><span>${name?esc(name):"Выбрать аудиофайл"}</span><input id="musicFile" type="file" accept="audio/*,.mp3,.ogg,.wav,.m4a,.flac,.opus"></label><label class="music-volume">Громкость <input id="musicVolume" type="range" min="0" max="100" value="${Math.round(stageMusic.volume*100)}"><span id="musicPercent">${Math.round(stageMusic.volume*100)}%</span></label><p class="music-now">${stageMusic.enabled?(stageMusic.playing?"Сейчас: "+esc(stageMusic.name):"Ожидание сцены с музыкой"):"Музыка выключена"}</p><div class="music-actions"><button id="musicPlay" class="primary" type="button" ${stageMusic.hasTracks?"":"disabled"}>${stageMusic.enabled?"Пауза":"Включить музыку"}</button><button id="musicRemove" type="button" ${name?"":"disabled"}>Убрать файл</button></div><p class="music-error" role="status">${esc(stageMusic.error)}</p>`;
  $("#musicClose").onclick=()=>dialog.close();
  $("#musicScene").onchange=e=>{musicScene=e.target.value;refresh()};
  $("#musicFile").onchange=e=>{const f=e.target.files?.[0];if(f){if(!stageMusic.select(f,musicScene))stageMusic.error="Выберите поддерживаемый аудиофайл.";refresh();syncMusicButton()}};
  $("#musicVolume").oninput=e=>{stageMusic.setVolume(Number(e.target.value)/100);$("#musicPercent").textContent=e.target.value+"%"};
  $("#musicPlay").onclick=async()=>{if(stageMusic.enabled)stageMusic.pause();else await stageMusic.play();refresh();syncMusicButton()};
  $("#musicRemove").onclick=()=>{stageMusic.remove(musicScene);refresh();syncMusicButton()};
 }
 refresh();dialog.showModal();
}
function syncMusicButton(){const b=$("#music");if(b)b.setAttribute("aria-pressed",String(stageMusic.enabled))}
window.addEventListener("pagehide",()=>stageMusic.clear());
const stored=key=>{try{return sessionStorage.getItem(storagePrefix+key)}catch{return null}};
const save=(key,v)=>{try{sessionStorage.setItem(storagePrefix+key,v)}catch{}};
// Только локальный браузер, одна последняя комната; новая вкладка предлагает, но не навязывает вход.
let RESUME_KEY="video-player-resume-v1";
function savedResume(){try{const r=JSON.parse(localStorage.getItem(RESUME_KEY)||"null");return r&&/^[A-F0-9]{6}$/.test(r.code)&&/^[a-f0-9]{48}$/.test(r.token)&&typeof r.id==="string"&&Date.now()-r.savedAt<24*3600000&&Date.now()>=r.savedAt?r:null}catch{return null}}
function forgetResume(credential){try{const r=savedResume();if(!credential||r?.token===credential)localStorage.removeItem(RESUME_KEY)}catch{}}
function rememberPlayer(view){
 if(hostMode||!token||!view.you)return;const me=view.players.find(p=>p.id===view.you);if(!me)return;
 const prior=savedResume();if(prior?.token===token&&prior.id===me.id&&prior.code===view.code&&Date.now()-prior.savedAt<60000)return;
 try{localStorage.setItem(RESUME_KEY,JSON.stringify({code:view.code,token,id:me.id,savedAt:Date.now()}))}catch{}
}
async function findResume(info){
 resumeInfo=null;const r=savedResume();if(!r)return;
 if(r.code!==info.code){forgetResume(r.token);return}
 const requested=params.get("room")?.toUpperCase();if(requested&&requested!==info.code)return;
 try{const response=await api("/api/session",null,r.token);
  if(response.code===info.code&&response.player?.id===r.id)resumeInfo={...response.player,token:r.token,code:r.code};else forgetResume(r.token)
 }catch(e){if(e.status===401)forgetResume(r.token)}
}
async function restorePlayer(){
 if(!resumeInfo||joining)return;joining=true;const r=resumeInfo,button=$("#resumePlayer");button.disabled=true;notice="";
 try{const response=await api("/api/session",null,r.token);if(response.code!==r.code||response.player?.id!==r.id)throw Object.assign(Error("Сессия истекла"),{status:401});
  token=r.token;save("video-player",token);resumeInfo=null;connect();
 }catch(e){joining=false;if(e.status===401){forgetResume(r.token);resumeInfo=null;$("#resumeCard")?.remove();$("#joinForm").hidden=false;$("#joinError").textContent="Эта сессия завершена. Подключитесь заново."}else{button.disabled=false;$("#resumeError").textContent="Не удалось восстановить связь. Попробуйте ещё раз."}updateJoinAvailability()}
}

async function api(url,body=null,credential=null){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 const options={cache:"no-store",signal:controller.signal,headers:{...(credential?{Authorization:"Bearer "+credential}:{}),...(body!==null?{"Content-Type":"application/json"}:{})},...(body!==null?{method:"POST",body:JSON.stringify(body)}:{})};
 try{
  const r=await fetch(url,options),data=await r.json();if(!r.ok){const e=Error(data.error||"Ошибка сервера");e.status=r.status;throw e}return data;
 }catch(e){if(e.name==="AbortError"||e instanceof TypeError)throw Error("Нет связи с компьютером. Проверьте Wi-Fi.");throw e}finally{clearTimeout(timeout)}
}
function puppet(n,action="idle",label="",look=null){const avatar=AVATARS[n]??AVATARS[0],pose=["think","ready","cheer","miss"].includes(action)?action:"idle",paper=isPaperAvatar(n);const fallback=`<img class="puppet ${pose} ${paper?"paper-puppet rig-fallback":""}" alt="${esc(label||avatar.name)}" src="${esc(customAvatarUrl(Number(avatar.asset),pose,look))}" draggable="false">`;return paper&&(!joinPage||state)?paperRigHTML(n,pose,label||avatar.name,fallback):fallback;}
function refreshRigs(animateScene=true){hydratePaperRigs(app,{phase:state?.phase??"",round:state?.roundId??"",animateScene,preview:previewMode&&document.documentElement.dataset.previewMotion==="still"})}

function windowToken(){return token??""}
function img(token){if(token.startsWith("@"))return `<img alt="${esc(token.slice(1).replaceAll("-"," "))}" src="./festival/logic/${esc(token.slice(1))}.svg" draggable="false">`;if(/^!photo:[0-6]:(?:[0-9]|1[01])$/.test(token)){const [,r,c]=token.split(":");return `<img class="user-photo" alt="Фото задания" src="./api/media/photo?round=${encodeURIComponent(state.roundId)}&amp;row=${r}&amp;col=${c}&amp;token=${encodeURIComponent(windowToken())}" draggable="false">`}if(token.startsWith("data:image/webp;base64,"))return `<img class="user-photo" alt="Фото задания" src="${esc(token)}" draggable="false">`;return `<span class="clue-symbol">${esc(token)}</span>`}
function clueRows(q,rows=q.rows.map((tokens,row)=>({tokens,row,start:0}))){
 return `<div class="clues ${rows.length>1?"multi-row":""} ${q.mode==="odd"?"odd":""}">${rows.map(({tokens,row,start})=>`<div class="clue-line">${tokens.map((t,i)=>`<div class="clue-token" data-clue-position="${row}:${start+i}">${img(t)}${q.mode==="odd"?`<small>${start+i+1}</small>`:""}</div>`).join("")}</div>`).join("")}</div>`;
}
function stageClues(q){
 const {pages,compact}=visualCluePages(q.rows),index=Math.min(cluePage,pages.length-1);
 const onlyPhotos=q.rows.flat().length&&q.rows.flat().every(t=>t.startsWith("!photo:")||t.startsWith("data:image/"));
 return `<div class="clue-pages ${compact?"compact-clues":""} ${onlyPhotos?"photo-gallery":""}">${clueRows(q,pages[index])}${pages.length>1?`<div class="clue-navigation"><button id="prevClues" type="button" aria-label="Предыдущие подсказки" ${index===0?"disabled":""}>←</button><span>Подсказки ${index+1} / ${pages.length}<small>${q.memory&&state.phase==="media"?"Все кадры на ТВ":"Все на телефоне"}</small></span><button id="nextClues" type="button" aria-label="Следующие подсказки" ${index===pages.length-1?"disabled":""}>→</button></div>`:""}</div>`;
}
function wireCluePages(){
 const set=(step,id)=>{const q=state.question,container=$(".challenge-art");if(!q||!container)return;
  const page=Math.max(0,Math.min(visualCluePages(q.rows).pages.length-1,cluePage+step));if(!previewMode){sceneAction("clue",page);return}cluePage=page;container.innerHTML=stageClues(q);wireCluePages();const target=$(id);if(target&&!target.disabled)target.focus({preventScroll:true});};
 if($("#prevClues"))$("#prevClues").onclick=()=>set(-1,"#prevClues");
 if($("#nextClues"))$("#nextClues").onclick=()=>set(1,"#nextClues");
}

const displayAnswer=stageAnswer;
const paperObject=(path,cls="")=>`<img class="paper-object ${cls}" src="./assets/paper-objects/${path}.webp" alt="" aria-hidden="true" draggable="false">`;
const paperRoundArt={rebus:["mechanics/puzzle","mechanics/photo-clues","game/magnifier"],common:["mechanics/matching-cards","game/question-mark","game/lightning"],odd:["mechanics/hotspot-target","game/magnifier","game/question-mark"],phrase:["mechanics/drawing-pencil","mechanics/speech-bubbles","game/blank-card"],logic:["mechanics/puzzle","mechanics/ordering-strips","mechanics/random-die"]};
const correct=q=>q.input==="hotspot"?"Правильная область":q.input==="fill"?q.segments.map((x,i)=>x+(q.gaps[i]?.[0]??"")).join(""):q.input==="rating"?"Оценки приняты":q.input==="match"?q.correctMatch.map((x,i)=>answerLetter(i)+" — "+(x+1)).join(" · "):q.input==="poll"?"Голоса приняты":q.input==="text"?q.acceptedTexts.join(" / "):q.input==="number"?String(q.targetNumber):q.input==="order"?q.correctOrder.map(x=>displayAnswer(q,x)).join(" → "):q.input==="multiple"?q.correctChoices.map(x=>displayAnswer(q,x)).join(" · "):displayAnswer(q,q.correct);
const personal=(q,v)=>playerAnswer(q,v,state.players);
const personalTV=(q,v)=>{const label=personal(q,v);if(label.length<=50||v===null||v===undefined)return label;if(q.input==="choice"||q.input==="poll")return answerLetter(v);if(q.input==="multiple"||q.input==="order")return v.map(i=>answerLetter(i)).join(q.input==="order"?" → ":" · ");return label};
const inputLabels={choice:"Один вариант",multiple:"Несколько вариантов",order:"В правильном порядке",text:"Свой ответ",number:"Ближайшее число",boolean:"Правда или ложь?",match:"Найди соответствия",poll:"Голосование без очков",fill:"Заполни пропуски",rating:"Оценка от 1 до 5",hotspot:"Укажи на изображении",creative:"Творческий конкурс",bluff:"Блеф","player-poll":"Кто из нас?",consensus:"Одинаковая мысль"};
const pictureChoice=isPictureChoice;
function visualPictureOptions(q,reveal=false,phone=false){
 const indices=q.input==="order"&&reveal?q.correctOrder:q.options.map((_,i)=>i);
 return `<div class="picture-options visual-options ${phone?"visual-phone":""} ${reveal?"visual-reveal":""}" style="--pictures:${Math.min(q.options.length,3)}">${indices.map((i,n)=>{
  const yes=reveal&&(q.input==="order"||q.input==="choice"&&q.correct===i||q.input==="multiple"&&q.correctChoices.includes(i));
  const chosen=phone&&!reveal&&(order.includes(i)||selected.includes(i)),badge=q.input==="order"?(reveal?n+1:order.includes(i)?order.indexOf(i)+1:answerLetter(i)):answerLetter(i);
  const el=phone&&!reveal?"button":"div";
  return `<${el} class="picture-option ${yes?"correct":""} ${reveal&&!yes?"incorrect":""} ${chosen?"chosen":""}" ${phone&&!reveal?`data-opt="${i}" aria-pressed="${chosen}" ${answerPending?"disabled":""}`:""}><div class="picture-art">${img(q.visualOptions[i]??"")}</div><span class="answer-index">${badge}</span><strong>${q.input==="order"&&reveal?`<small>${answerLetter(i)} · </small>`:""}${esc(/^Кадр [1-9]\d*$/.test(q.options[i])?"Кадр":q.options[i])}</strong>${yes&&q.input!=="order"?`<i aria-label="Правильно">${paperObject("game/correct-check","answer-art")}</i>`:""}</${el}>`
 }).join("")}</div>`;
}
function pictureOptions(q,reveal){if(q.visualOptions)return visualPictureOptions(q,reveal);return `<div class="picture-options" style="--pictures:${Math.min(q.options.length,6)}">${q.rows[0].map((t,i)=>{const index=q.options.indexOf("Кадр "+(i+1)),yes=reveal&&q.correct===index;return `<div class="picture-option ${yes?"correct":""} ${reveal&&!yes?"incorrect":""}"><div class="picture-art">${img(t)}</div><span class="answer-index">${answerLetter(index)}</span><strong>Кадр ${i+1}</strong>${yes?`<i aria-label="Правильно">${paperObject("game/correct-check","answer-art")}</i>`:""}</div>`}).join("")}</div>`}
function fillComposition(q,reveal=false){const length=q.segments.join("").length+(reveal?(q.gaps??[]).reduce((n,g)=>n+(g[0]?.length??0),0):q.segments.length*12);return `<div class="fill-stage ${length>250?"compact":length>100?"medium":""}"><div class="fill-text">${q.segments.map((t,i)=>`<span>${esc(t)}</span>${i<q.segments.length-1?`<strong class="fill-gap ${reveal?"solved":""}">${reveal?esc(q.gaps[i][0]):`<small>${i+1}</small><span aria-label="Пропуск ${i+1}">···</span>`}</strong>`:""}`).join("")}</div></div>`}
function ratingComposition(q,reveal=false){const counts=q.ratingCounts??[0,0,0,0,0],total=counts.reduce((a,b)=>a+b,0),mean=total?counts.reduce((a,b,i)=>a+b*(i+1),0)/total:null;return `<div class="rating-stage ${reveal?"rating-result":""}">${reveal?`<div class="rating-average"><strong>${mean===null?"—":mean.toLocaleString("ru-RU",{maximumFractionDigits:1})}</strong><span>из 5 · ${total} ${total===1?"оценка":total>=2&&total<=4?"оценки":"оценок"}</span></div>`:"<div class='answer-kicker'>Оцени от 1 до 5</div>"}<div class="rating-scale">${counts.map((n,i)=>`<div class="rating-tick"><div class="rating-bar" style="--height:${total?n/total:0}">${reveal?`<b>${n}</b>`:"<span class='rating-star'></span>"}</div><strong>${i+1}</strong></div>`).join("")}</div><div class="rating-labels"><span>Совсем нет</span><span>Максимально</span></div></div>`}
function spotStyle(v){return `--x:${100*v.x}%;--y:${100*v.y}%`}
function spotMap(q,{target=false,marks=[],interactive=false}={}){
 const area=target?q.hotspot:null;
 return `<div class="hotspot-map ${interactive?"spot-interactive":""}" ${interactive?'id="spotMap" tabindex="0" role="group" aria-label="Изображение. Укажите точку касанием или стрелками."':''}>${img(q.rows[0][0])}${area?`<span aria-label="Правильная область" class="spot-target" style="${spotStyle(area)};--rx:${200*area.rx}%;--ry:${200*area.ry}%"></span>`:""}${marks.map(({point,label,correct})=>`<span class="spot-marker ${correct===true?"spot-hit":correct===false?"spot-miss":""}" style="${spotStyle(point)}" aria-label="${esc(label)}">${esc(label)}</span>`).join("")}</div>`;
}
function spotTV(q,reveal=false){const players=state.players.filter(p=>p.result?.answer),groups=[];
 if(reveal)for(const p of players){const a=p.result.answer,i=state.players.indexOf(p)+1;let g=groups.find(g=>Math.hypot(g.point.x-a.x,g.point.y-a.y)<.035);if(g){g.label+="·"+i;if(g.correct!==p.result.correct)g.correct=null}else groups.push({point:a,label:String(i),correct:p.result.correct});}
 return `<div class="spot-stage ${reveal?"spot-reveal":""}">${spotMap(q,{target:reveal,marks:groups})}${reveal?`<div class="spot-legend"><small>Отметки игроков</small>${state.players.map((p,i)=>`<div><b class="${p.result?.correct?"spot-hit":"spot-miss"}">${i+1}</b><span>${esc(p.name)}</span><strong>${p.result?.answer?(p.result.correct?"В точку":"Мимо"):"Нет ответа"}</strong></div>`).join("")}</div>`:"<p>Поставь точку на телефоне</p>"}</div>`;
}
const socialInput=q=>["player-poll","consensus"].includes(q.input);
const socialTitle=q=>q.input==="player-poll"?"Кто из нас?":"Одинаковая мысль";
const socialRule=q=>q.socialScoring==="majority"?`+${q.points} за совпадение с большинством`:q.socialScoring==="matches"?`+${q.points} за каждый совпавший ответ`:"Без очков";
const countPeople=n=>n+" "+(n===1?"игрок":n>=2&&n<=4?"игрока":"игроков");
function socialAvatar(p,cls=""){return p?`<span class="social-avatar ${cls}">${puppet(p.avatar,"idle",p.name,p.look)}</span>`:"";}
function socialName(id){return state.players.find(p=>p.id===id)?.name??"Игрок";}
function socialCandidates(){return `<div class="social-candidates" data-count="${state.players.length}">${state.players.map(p=>`<article class="social-candidate">${socialAvatar(p)}<strong>${esc(p.name)}</strong></article>`).join("")}</div>`;}
const socialPages=q=>socialResultPages(q,state.social?.groups??[]);
function socialGroups(q){
 if(!state.social?.submitted)return '<div class="social-empty"><h2>Никто не успел ответить</h2><p>Продолжаем без начисления очков.</p></div>';
 const pages=socialPages(q),list=pages[Math.min(resultPage,pages.length-1)];
 return `<div class="social-groups" data-count="${list.length}" data-long="${q.input==="consensus"&&list.some(g=>g.text?.length>45)}">${list.map(g=>{
 const target=state.players.find(p=>p.id===g.targetId),voters=g.authorIds.map(id=>state.players.find(p=>p.id===id)).filter(Boolean);
 return `<article class="social-group ${g.leading?"leading":""}"><header>${target?socialAvatar(target):""}<strong>${esc(target?.name??g.text)}</strong><span>${q.input==="player-poll"?votesLabel(g.count):countPeople(g.count)}</span></header><div class="social-authors">${voters.map(p=>`<span class="social-author" title="${esc(p.name)}">${socialAvatar(p)}<b>${esc(p.name)}</b></span>`).join("")}</div></article>`}).join("")}</div>`;
}
function socialReveal(q,promptClass){
 const total=state.social?.submitted??0,max=state.social?.max??0;
 const title=total===0?"Ответов нет":q.input==="consensus"?(max>1?"Есть совпадения!":"У каждого свой ответ!"):(max>1&&(state.social?.groups??[]).filter(g=>g.leading).length===1?"Компания определилась!":"Голоса разделились!");
 const noVotes=q.input==="player-poll"?(state.social?.groups??[]).filter(g=>g.count===0).map(g=>socialName(g.targetId)):[];
 const missing=state.players.filter(p=>p.result?.answer==null);
 const pages=socialPages(q),page=Math.min(resultPage,pages.length-1);
 const nav=page<pages.length-1?`<button class="primary next" id="nextResults">Ещё ответы <span>→</span></button>`:nextButton(state.number===state.total?"К финалу":"Дальше");
 return `<section class="question reveal social-reveal ${promptClass}" data-input="${q.input}"><div class="reveal-header"><div><span class="eyebrow">${socialTitle(q)} · ${state.number} / ${state.total}</span><h1>${title}</h1></div>${nav}</div><p class="social-original">${esc(q.prompt)}</p>${socialGroups(q)}<div class="social-foot">${pages.length>1?`<div class="result-pagination"><button id="prevResults" class="reveal-toggle" ${page===0?"disabled":""} aria-label="Предыдущие ответы">←</button><span>Ответы ${page+1} / ${pages.length}</span></div>`:""}<span>${total} / ${state.players.length} ответили${missing.length?"; не ответили: "+esc(missing.map(p=>p.name).join(", ")):""}</span>${noVotes.length?`<span>Без голосов: ${esc(noVotes.join(", "))}</span>`:""}${q.explanation?`<span>${esc(q.explanation)}</span>`:""}</div></section>`;
}
function optionsTV(q,reveal=false){
 if(q.input==="player-poll")return socialCandidates();
 if(q.input==="consensus")return `<div class="creative-write social-write"><span class="creative-paper" aria-hidden="true"><i></i><i></i><i></i></span><div><strong>Попробуй мыслить как остальные</strong><small>Напиши один короткий ответ. Посмотрим, у кого совпали мысли.</small></div></div>`;
 if(q.input==="hotspot")return spotTV(q,reveal);
 if(q.input==="bluff")return `<div class="creative-write bluff-write"><span class="creative-paper" aria-hidden="true"><i></i><i></i><i></i></span><div><strong>Придумай правдоподобный ответ</strong><small>Потом отыщем настоящую правду среди всех версий.</small></div></div>`;
 if(q.input==="creative")return `<div class="creative-write"><span class="creative-paper" aria-hidden="true"><i></i><i></i><i></i></span><div><strong>Придумай свой вариант</strong><small>${state.players.length<3?"Вдвоём просто сравним ответы.":"Ответы появятся анонимно, затем проголосуем."}</small></div></div>`;

 if(q.input==="fill")return fillComposition(q,reveal);
 if(q.input==="rating")return ratingComposition(q,reveal);
 if(q.input==="boolean")return `<div class="truth-stage">${q.options.map((o,i)=>`<div class="truth-choice ${reveal&&i!==q.correct?"muted":""}"><span aria-hidden="true">${paperObject(i===0?"game/correct-check":"game/wrong-cross","truth-art")}</span><b>${esc(o)}</b></div>`).join("")}</div>`;
 if(q.input==="match")return `<div class="match-stage ${q.options.length>4?"many":""}"><div class="match-column">${q.options.map((o,i)=>`<div><b>${answerLetter(i)}</b><span>${esc(o)}</span></div>`).join("")}</div><div class="match-threads">${reveal?q.correctMatch.map((x,i)=>`<div>${answerLetter(i)} <i>→</i> ${x+1}</div>`).join(""):"<b>?</b>"}</div><div class="match-column">${q.matchOptions.map((o,i)=>`<div><b>${i+1}</b><span>${esc(o)}</span></div>`).join("")}</div></div>`;
 if(q.input==="poll"){const total=(q.pollCounts??[]).reduce((a,b)=>a+b,0);return `<div class="poll-stage"><div class="answer-kicker">${reveal?"Распределение голосов":"Что думает компания?"}</div>${q.options.map((o,i)=>{const count=q.pollCounts?.[i]??0;return `<div class="poll-line"><b>${answerLetter(i)}</b><span>${esc(o)}</span>${reveal?`<strong>${count} / ${total}</strong><i style="--share:${total?count/total:0}"></i>`:"<i></i>"}</div>`}).join("")}</div>`}

 if(q.input==="text"||q.input==="number")return reveal?`<div class="answer-hero ${q.input==="number"?"numeric":""}"><span class="answer-kicker">Правильный ответ</span><strong>${esc(q.input==="text"?q.acceptedTexts[0]:q.targetNumber)}</strong>${q.input==="text"&&q.acceptedTexts.length>1?`<small>Ещё ${q.acceptedTexts.length-1} допустимых вариантов</small>`:q.input==="number"&&q.numberRule==="tolerance"?`<small>Допуск ±${esc(q.numberTolerance)}</small>`:""}</div>`:`<div class="open-answer ${q.input==="number"?"numeric":""}"><span aria-hidden="true">${q.input==="text"?"Аа":"#"}</span><p>${q.input==="text"?"Напиши свой ответ":"Введи число"}<small>${q.input==="number"?(q.numberRule==="exact"?"Нужно точное число":q.numberRule==="tolerance"?"Засчитываем ответ с допуском":"Победит ближайший"):"на телефоне"}</small></p></div>`;
 if(pictureChoice(q))return pictureOptions(q,reveal);
 const indices=q.input==="order"&&reveal?q.correctOrder:q.options.map((_,i)=>i),dense=q.options.length>4||q.options.some(x=>x.length>45);
 return `<div class="answer-field ${dense?"dense":""} ${reveal?"is-reveal":""}" data-input="${q.input}" style="--answer-count:${q.options.length}"><div class="answer-kicker">${reveal?(q.input==="order"?"Правильный порядок":"Правильный ответ"):inputLabels[q.input]}</div><div class="tv-options ${q.options.length>4?"many":""}">${indices.map((i,n)=>{const yes=reveal&&(q.input==="choice"?q.correct===i:q.input==="multiple"?q.correctChoices.includes(i):true);return `<div class="tv-option ${yes?"correct":""} ${reveal&&!yes?"incorrect":""}"><span class="answer-index">${q.input==="order"&&reveal?n+1:answerLetter(i)}</span><strong>${q.input==="order"&&reveal?`<small class="original-letter">${answerLetter(i)} · </small>`:""}${esc(q.options[i])}</strong>${yes&&q.input!=="order"?`<i aria-label="Правильно">${paperObject("game/correct-check","answer-art")}</i>`:""}</div>`}).join("")}</div></div>`
}
function challengeBody(q,reveal=false){
 const picture=pictureChoice(q),hasArt=q.rows.length>0&&(!picture||q.visualOptions)&&q.input!=="hotspot",open=["text","number","creative","bluff","consensus"].includes(q.input);
 const lengthy=[...q.options,...(q.matchOptions??[])].some(x=>x.length>90)&&q.options.length>3;
 const size=q.rows.length>3?"crowded":q.rows.length>1?"multi":q.rows.some(r=>r.length>6)?"wide":"";const pagination=hasArt&&visualCluePages(q.rows).compact;
 return `<div class="challenge-body ${hasArt?"has-art":"no-art"} ${picture?"visual-choices":""} ${open?"open-task":""} ${size} ${lengthy?"wide-answers":""} ${pagination?"paged-clues":""}" data-input="${q.input}">${hasArt?`<div class="challenge-art">${stageClues(q)}</div>`:""}${optionsTV(q,reveal)}</div>`
}
// Keep each answer tied to its player, not in a second anonymous scoreboard.
function resultTone(q,p){
 const v=p.result?.answer;
 if(v===null||v===undefined)return "missing";
 return ["poll","rating"].includes(q.input)?"neutral":p.result?.correct?"yes":p.result?.partial?"partial":"no";
}
function resultCaption(q,p){
 const tone=resultTone(q,p);
 const info=p.result?.partialInfo;return tone==="missing"?"Нет ответа":tone==="neutral"?"Ответ принят":tone==="yes"?"Верно":info?`Верно ${info.hits} из ${info.total}${info.wrong?", лишних "+info.wrong:""}`:"Неверно";
}
function resultSeal(q,p){
 if(["poll","rating"].includes(q.input))return "";
 const tone=resultTone(q,p),points=p.result?.points??0;
 const mark=tone==="yes"?'M5 12.5 10 18l10-12':tone==="no"?'M6 6 18 18M18 6 6 18':tone==="partial"?'M5 13c4-8 9 6 14-1':'M6 12h12';
 return `<div class="result-seal ${tone}" aria-label="${esc(resultCaption(q,p))}, ${points} очков">${tone==="partial"&&p.result?.partialInfo?`<em class="result-fraction">${p.result.partialInfo.hits}/${p.result.partialInfo.total}</em>`:tone==="yes"||tone==="no"?paperObject(tone==="yes"?"game/correct-check":"game/wrong-cross","seal-art"):`<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="seal-outline" d="${mark}"/><path class="seal-fill" d="${mark}"/></svg>`}<b>${points?"+"+points:"0"}</b></div>`;
}
function resultBubble(q,p){
 const tone=resultTone(q,p),raw=personalTV(q,p.result?.answer);
 const label=q.input==="hotspot"?(tone==="yes"?"В точку":tone==="no"?"Мимо":"Нет ответа"):raw;
 const compact=label.length>36?label.slice(0,35).trimEnd()+"…":label;
 return `<div class="player-answer ${tone}" title="${esc(personal(q,p.result?.answer))}"><span>${esc(compact)}</span><small>${esc(resultCaption(q,p))}</small>${resultSeal(q,p)}</div>`;
}
function scoreboard(reveal=false){if(state.phase==="lobby"&&!state.players.length)return `<div class="roster"><div class="empty-players" data-player="empty-preview"><div class="empty-seats"><i></i><i></i><i></i></div><b>Здесь появятся игроки</b><small>Подключитесь по QR-коду</small></div></div>`;const showAnswers=reveal&&state.question&&!["creative","bluff","player-poll","consensus"].includes(state.question.input)&&revealPage!=="details";return `<div class="roster ${showAnswers?"answer-roster":""}" style="--count:${Math.max(state.players.length,2)}">${state.players.map((p,i)=>`<div data-player="${esc(p.id)}" data-seat="${i}" class="contestant ${p.name.length>16?"long-name":""} ${p.done?"is-done":""} ${p.result?.correct?"is-correct":""} ${isTiePhase(state.phase)&&!isTieLeader(p.id)?"tie-spectator":""}">${showAnswers?resultBubble(state.question,p):""}${puppet(p.avatar,p.result?(state.question?.input==="bluff"?(p.result.points>0?"cheer":p.result.correct===null?"idle":"miss"):p.result.correct===null?(["creative","player-poll","consensus"].includes(state.question?.input)&&p.result.points>0?"cheer":"idle"):p.result.correct?"cheer":"miss"):["question","creative-vote"].includes(state.phase)||state.phase==="tie-question"&&isTieLeader(p.id)?(p.done?"ready":"think"):"idle",p.name,p.look)}<div class="desk"><span>${esc(p.name)}</span>${state.phase==="lobby"?"":`<b>${p.score}${reveal&&!showAnswers&&p.result?.points?`<small>+${p.result.points}</small>`:""}</b>`}</div>${["question","creative-vote"].includes(state.phase)||state.phase==="tie-question"&&isTieLeader(p.id)?`<div class="status-light ${p.done?"ready":""}" role="img" aria-label="${p.done?(state.phase==="creative-vote"?"Голос принят":"Ответ принят"):(state.phase==="creative-vote"?"Ждём голос":"Ждём ответ")}"></div>`:state.phase==="lobby"?`<button class="remove-player" data-remove="${esc(p.id)}" aria-label="Убрать ${esc(p.name)}">×</button>`:""}</div>`).join("")}</div>`}
function nextButton(label){return `<button class="primary next" id="next">${label} <span>→</span></button>`}
const timerText=()=>String(Math.max(0,Math.ceil(((state?.deadline??serverNow)-serverNow-(Date.now()-baseNow))/1000))).padStart(2,"0");
function hostMenu(){
 const count=state.players.length;
 if(hostMenuView==="closed")return `<section class="launch-screen"><div class="game-select-head"><h1>Экран игры закрыт</h1><p>Чтобы полностью остановить сервер, закройте окно его запуска.</p></div><div class="launch-bottom"><button class="primary" id="menuBack">Вернуться в меню</button></div></section>`;
 if(hostMenuView==="games"){
  return `<section class="launch-screen game-select"><div class="launch-top"><button class="launch-back" id="menuBack">← В меню</button><span>Выбор игры</span></div><div class="game-select-head"><h1>Во что сыграем?</h1><p>Выберите готовую игру или свой набор из редактора.</p></div><div class="game-list">${games.map(g=>`<button class="game-choice ${g.id===packId?"chosen":""}" data-game-id="${esc(g.id)}"><span><strong>${esc(g.title)}</strong><small>${esc(g.description||"Своя игра")}</small></span><b>${g.count} <small>заданий</small></b></button>`).join("")}</div><div class="launch-bottom"><button id="refreshGames" class="launch-back">Обновить список</button><button id="openLobby" class="primary" ${games.length?"":"disabled"}>Продолжить →</button></div></section>`;
 }
 if(hostMenuView==="settings"){
  return `<section class="launch-screen launch-settings"><div class="launch-top"><button class="launch-back" id="menuBack">← Назад</button><span>Настройки</span></div><h1>Настройте шоу</h1><div class="settings-grid"><div class="setting-group"><h2>Оформление</h2><p>${esc(themes[currentTheme()]?.caption||"")}</p><div class="theme-options">${Object.entries(themes).map(([id,t])=>`<button class="theme-option" data-theme-option="${id}" aria-pressed="${id===currentTheme()}"><span class="theme-mini" style="--mini-dark:${t.colors[0]};--mini-paper:${t.colors[1]};--mini-accent:${t.colors[2]}"><i></i><i></i><i></i></span><span>${esc(t.title)}</span></button>`).join("")}</div><button id="resetTheme" class="launch-back">По оформлению набора</button></div><div class="setting-group"><h2>Звук и экран</h2><button class="setting-action" id="sound" aria-pressed="${stageAudio.enabled}">${icon(stageAudio.enabled?"speaker-high":"speaker-slash")} Звуковые эффекты <b>${stageAudio.enabled?"Включены":"Выключены"}</b></button><button class="setting-action" id="music" aria-pressed="${stageMusic.enabled}">${icon("music-notes")} Музыка по сценам <b>Настроить →</b></button><button class="setting-action" id="settingsFull">${icon("corners-out")} Режим экрана <b>F11</b></button><button class="setting-action" id="motionToggle" aria-pressed="${motionPreference()}">${icon("sparkle")} Анимации экрана <b>${motionAllowed()?"Включены":motionPreference()?"По настройкам системы":"Выключены"}</b></button>${window.videologicaDesktop?'<p>В оконном режиме Alt → «Экран» позволяет выбрать монитор.</p>':""}<h2>Параметры игры</h2>${games.find(x=>x.id===packId)?.id==="newyear-2027"?'<label for="length">Заданий на категорию</label><select id="length"><option value="2">2 · коротко</option><option value="3">3 · стандарт</option><option value="4">4 · подольше</option><option value="99">Все</option></select>':'<p>Игра использует все задания выбранного набора.</p>'}<details><summary>Пароль для редактора</summary><code>${esc(boot.editorToken)}</code></details></div></div></section>`;
 }
 if(hostMenuView==="home")return `<section class="launch-screen launch-home"><div class="home-copy"><p class="eyebrow">Интерактивная телеигра</p><h1>Видеологика</h1><div class="home-actions"><button class="primary menu-play" id="menuPlay">Играть ${icon("play")}</button><button class="menu-action" id="menuEditor" type="button">Редактор игр ${icon("pencil-simple")}</button><button class="menu-action" id="menuSettings">Настройки ${icon("gear")}</button><button class="menu-action menu-exit" id="menuExit">Выход ${icon("sign-out")}</button></div><p class="home-connected" id="menuConnected">${count?count+" из 8 игроков уже в комнате":"Игроки подключаются с телефонов"}</p></div><div class="home-stage" aria-hidden="true"><div class="home-disc"></div><div class="home-stars"></div><div class="home-hero hero-one">${puppet(16,"cheer")}</div><div class="home-hero hero-two">${puppet(17,"idle")}</div><div class="home-hero hero-three">${puppet(18,"cheer")}</div><div class="home-caption"><span>Вопросы · логика · компания</span></div></div></section>`;
 return hostLobby();
}
function hostLobby(){
 const g=games.find(x=>x.id===packId)??games[0];
 return `<section class="lobby compact-lobby"><div class="lobby-top"><button class="launch-back" id="menuBack">← Выбор игры</button><button class="launch-back" id="menuSettings">Настройки</button></div>
 <div class="lobby-center"><div class="join-board"><div class="eyebrow">${interfaceIp==="127.0.0.1"?"Тест на этом ПК":"Подключите телефон"}</div>${qr?`<img class="qr" src="${qr.qr}" alt="QR код подключения"><a class="join-url" href="${esc(qr.join)}" target="_blank" rel="noopener">Ссылка на подключение</a>`:'<div class="qr-placeholder">QR недоступен</div>'}<div class="roomcode">${state.code}</div>
 <details id="connectionSettings" class="connection-settings" ${networkSettingsOpen||interfaceIp==="127.0.0.1"||!qr?"open":""}><summary>${interfaceIp==="127.0.0.1"?"Нет локальной сети":"Подключение"}</summary><p class="join-hint">${interfaceIp==="127.0.0.1"?(boot.addresses.length?"QR для теста на ПК.":"Подключитесь к Wi-Fi."):"Телефоны и компьютер в одной сети Wi-Fi"}</p>${qr?`<small class="network-address">${esc(qr.join)}</small>`:""}<div class="network-controls">${boot.addresses.length?`<select id="interface" aria-label="Сеть для подключения" ${networkBusy?"disabled":""}>${(boot.networks??boot.addresses.map(address=>({address,name:address}))).map(n=>`<option value="${esc(n.address)}" ${n.address===interfaceIp?"selected":""}>${esc(n.name===n.address?n.address:n.name+" · "+n.address)}</option>`).join("")}<option value="127.0.0.1" ${interfaceIp==="127.0.0.1"?"selected":""}>Тест на этом ПК</option></select>`:""}<button id="refreshNetwork" type="button" ${networkBusy?"disabled":""}>${networkBusy?"Проверяем…":"Проверить сеть"}</button></div>${networkNotice?`<p class="network-notice" role="status">${esc(networkNotice)}</p>`:""}</details></div>
 <div class="lobby-copy"><p class="eyebrow"><span class="live-dot"></span> Комната открыта</p><h1>${esc(g?.title??"Видеологика")}</h1><p class="lobby-count" id="lobbyCount">${state.players.length} из 8 участников</p><button class="primary" id="start" ${state.players.length<2?"disabled":""}>${state.players.length<2?"Ждём игроков":"Начать шоу"} <svg class="vl-icon"><use href="./assets/icons.svg#i-play"/></svg></button></div></div></section>`;
}
// Длинный разбор получает собственный кадр: сохраняем крупный ответ, полный текст и игроков.
const resultPages=q=>playerResultPages(q,state.players);
function revealRows(q){
 const pages=resultPages(q),page=Math.min(resultPage,pages.length-1),cards=pages[page];
 return `<div class="reveal-answer-row result-cards" data-count="${cards.length}">${cards.map(({p,answer})=>`<div class="${resultTone(q,p)} result-card ${answer.length>300?"very-long":answer.length>110?"long-answer":""}" data-seat="${state.players.findIndex(x=>x.id===p.id)}"><div class="answer-portrait">${puppet(p.avatar,p.result?.correct?"cheer":"idle",p.name,p.look)}</div><div class="result-copy"><header><b>${esc(p.name)}</b><small>${esc(resultCaption(q,p))}</small></header><span>${esc(answer)}</span></div>${resultSeal(q,p)}</div>`).join("")}</div>`;
}
function revealFrame(q,promptClass){
 const details=revealPage==="details",label=state.number===state.total?"К финалу":"Дальше";
 const pages=resultPages(q),page=Math.min(resultPage,pages.length-1);
 if(details)return `<section class="question reveal reveal-details" data-input="${q.input}"><div class="reveal-header"><div><span class="eyebrow">Разбор · ${state.number} / ${state.total}</span><h1>Ответы игроков</h1></div>${nextButton(label)}</div><div class="detail-body result-detail-body">${q.input==="hotspot"?`<div class="detail-spot-answers">${spotTV(q,true)}</div>`:revealRows(q)}${q.explanation?`<p class="explanation">${esc(q.explanation)}</p>`:""}</div><div class="result-nav"><button id="revealDetails" class="reveal-toggle">← К правильному ответу</button>${q.input!=="hotspot"&&pages.length>1?`<div class="result-pagination"><button id="prevResults" class="reveal-toggle" ${page===0?"disabled":""} aria-label="Предыдущие ответы">←</button><span>${page+1} / ${pages.length}</span><button id="nextResults" class="reveal-toggle" ${page===pages.length-1?"disabled":""} aria-label="Следующие ответы">→</button></div>`:""}</div></section>`;
 return `<section class="question reveal ${promptClass} reveal-split" data-input="${q.input}"><div class="reveal-header"><div><span class="eyebrow">Разбор · ${state.number} / ${state.total}</span><h1>${esc(q.prompt)}</h1></div>${nextButton(label)}</div>${challengeBody(q,true)}<button id="revealDetails" class="reveal-toggle">${q.explanation?"Ответы и пояснение":"Ответы игроков"} <span>→</span></button></section>`;
}

const ballotLetter=i=>"АБВГДЕЖЗИ"[i]??String(i+1);
const votesLabel=n=>n+" "+(n===1?"голос":n>=2&&n<=4?"голоса":"голосов");
const creativeTimer=()=>`<div class="broadcast-counter"><small>${state.number} / ${state.total}</small><span class="timer" id="timer">${timerText()}</span><div class="countdown-track" aria-hidden="true"><i id="countdownBar"></i></div></div>`;
function creativeBallot(reveal=false){
 const entries=state.creative?.entries??[],max=reveal?Math.max(0,...entries.map(e=>e.votes)):0;
 if(!entries.length)return '<p class="creative-empty">Никто не успел отправить ответ.</p>';
 return `<div class="creative-ballot ${entries.length>5?"many":""} ${entries.some(e=>e.text.length>95)?"long-ballot":""}">${entries.map((e,i)=>{const winner=reveal&&max>0&&e.votes===max,author=reveal?state.players.find(p=>p.id===e.authorId)?.name:"";return `<article class="creative-note ${winner?"creative-winner":""}" data-entry="${esc(e.id)}"><span class="creative-letter">${ballotLetter(i)}</span><div class="creative-note-body"><p>${esc(e.text)}</p>${reveal?`<div class="creative-author"><b>${esc(author??"Игрок")}</b><span>${votesLabel(e.votes)}${e.points?" · +"+e.points:""}</span></div>`:""}</div></article>`}).join("")}</div>`;
}
function bluffRules(q){return `<div class="bluff-rules"><span><strong>+${q.points}</strong><small>за правду</small></span><span><strong>+${q.bluffPoints}</strong><small>за обман</small></span></div>`;}
function bluffBallot(q,reveal=false){
 const entries=state.creative?.entries??[];
 return `<div class="bluff-ballot ${entries.length>4?"many":""} ${entries.some(e=>e.text.length>50)?"long-ballot":""}" data-count="${entries.length}">${entries.map((e,i)=>{
  const truth=reveal&&e.truth,authors=reveal?state.players.filter(p=>e.authorIds?.includes(p.id)).map(p=>p.name):[];
  return `<article class="creative-note bluff-note ${truth?"bluff-truth":""}" data-entry="${esc(e.id)}"><span class="creative-letter">${ballotLetter(i)}</span><div class="creative-note-body"><p>${esc(e.text)}</p>${reveal?`<div class="bluff-author"><b>${truth?"Правда":authors.length?esc(authors.join(" · ")):"Запасная версия"}</b><span>${votesLabel(e.votes)}${!truth&&authors.length&&e.votes?" · +"+e.votes*q.bluffPoints+(authors.length>1?" каждому":""):""}</span></div>`:""}</div></article>`;
 }).join("")}</div>`;
}
function bluffPlayerScores(){
 return `<div class="bluff-player-scores" data-count="${state.players.length}">${state.players.map(p=>{
 const r=p.result??{};
 return `<div class="bluff-score-card">${puppet(p.avatar,(r.points??0)>0?"cheer":"idle",p.name,p.look)}<div><b>${esc(p.name)}</b><div class="bluff-score-split"><span>Правда <strong>+${r.truthPoints??0}</strong></span><span>Обман <strong>+${r.bluffPoints??0}</strong></span></div><small>${r.fooled??0} ${(r.fooled??0)===1?"игрок поверил":"поверили"} · Всего ${p.score}</small></div><strong class="bluff-score-total">+${r.points??0}</strong></div>`;
 }).join("")}</div>`;
}
function bluffFrame(q,promptClass){
 const c=state.creative,next=state.number===state.total?"К финалу":"Дальше";
 if(state.phase==="creative-ready")return `<section class="creative-ready bluff-ready"><div class="eyebrow">Блеф · ${state.number} / ${state.total}</div><div class="creative-sealed" aria-hidden="true"><span></span><span></span><span></span></div><h1>Версии собраны!</h1><p>${c.submitted} из ${state.players.length} участников</p><p class="creative-ready-caption">${c.canVote?"Теперь найди настоящий ответ. Авторы пока скрыты.":"Недостаточно разных версий. Сразу покажем правду, без начисления баллов."}</p>${nextButton(c.canVote?"Открыть голосование":"Раскрыть правду")}</section>`;
 if(state.phase==="creative-vote")return `<section class="question creative-vote bluff-vote ${promptClass}" data-input="bluff"><div class="question-top"><div class="round-caption"><span class="eyebrow">Блеф · Найди правду</span>${bluffRules(q)}</div>${creativeTimer()}</div><div class="creative-vote-main"><h1>${esc(q.prompt)}</h1>${bluffBallot(q)}</div><div class="question-footer" id="answerCount">${c.voted} / ${state.players.length} проголосовали</div></section>`;
 if(revealPage==="details")return `<section class="question reveal reveal-details bluff-details" data-input="bluff"><div class="reveal-header"><div><span class="eyebrow">Блеф · ${state.number} / ${state.total}</span><h1>За что начислены очки</h1></div>${nextButton(next)}</div><div class="detail-body">${bluffPlayerScores()}${q.explanation?`<p class="explanation">${esc(q.explanation)}</p>`:""}</div><button id="revealDetails" class="reveal-toggle">← К ответам</button></section>`;
 return `<section class="question reveal creative-reveal bluff-reveal ${promptClass}" data-input="bluff"><div class="reveal-header"><div><span class="eyebrow">Блеф · ${state.number} / ${state.total}</span><h1>Вот что было на самом деле!</h1></div>${nextButton(next)}</div>${bluffBallot(q,true)}<div class="creative-result-foot"><span>${c.canVote?c.voted+" / "+state.players.length+" проголосовали":"Без голосования"}</span><button id="revealDetails" class="reveal-toggle">Очки игроков →</button></div></section>`;
}
function creativeFrame(q,promptClass){
 const c=state.creative,next=state.number===state.total?"К финалу":"Дальше",canVote=c.submitted>=2&&state.players.length>=3;
 if(state.phase==="creative-ready")return `<section class="creative-ready"><div class="eyebrow">Творческий конкурс · ${state.number} / ${state.total}</div><div class="creative-sealed" aria-hidden="true"><span></span><span></span><span></span></div><h1>Ответы собраны!</h1><p>${c.submitted} из ${state.players.length} участников</p><p class="creative-ready-caption">${!canVote?(state.players.length<3?"Для голосования нужно не менее трёх игроков.":"Для голосования нужно хотя бы два ответа."):"Никто пока не знает, кто что придумал."}</p>${nextButton(canVote?"Открыть голосование":"К итогам")}</section>`;
 if(state.phase==="creative-vote")return `<section class="question creative-vote ${promptClass}" data-input="creative"><div class="question-top"><div class="round-caption"><span class="eyebrow">Анонимное голосование</span><strong class="round-points">${q.points}<small>за голос</small></strong></div>${creativeTimer()}</div><div class="creative-vote-main"><h1>${esc(q.prompt)}</h1>${creativeBallot()}</div><div class="question-footer" id="answerCount">${c.voted} / ${state.players.length} проголосовали</div></section>`;
 const details=revealPage==="details",longPrompt=q.prompt.length>135,hasDetails=longPrompt||q.explanation.length>100;
 if(details)return `<section class="question reveal reveal-details creative-reveal" data-input="creative"><div class="reveal-header"><div><span class="eyebrow">Творческий конкурс · ${state.number} / ${state.total}</span><h1>${longPrompt?"Вопрос и пояснение":"Пояснение"}</h1></div>${nextButton(next)}</div><div class="detail-body">${longPrompt?`<p class="creative-original-prompt">${esc(q.prompt)}</p>`:""}<p class="explanation">${esc(q.explanation)}</p></div><button id="revealDetails" class="reveal-toggle">← К результатам</button></section>`;
 return `<section class="question reveal creative-reveal ${promptClass}" data-input="creative"><div class="reveal-header"><div><span class="eyebrow">${longPrompt?"Творческий конкурс":"Голоса раскрыты"} · ${state.number} / ${state.total}</span><h1>${longPrompt?"Голоса раскрыты":esc(q.prompt)}</h1></div>${nextButton(next)}</div>${creativeBallot(true)}<div class="creative-result-foot"><span>${!canVote?(state.players.length<3?"Два игрока · без голосования":"Недостаточно ответов для голосования"):c.voted+" / "+state.players.length+" проголосовали"}</span>${hasDetails?`<button id="revealDetails" class="reveal-toggle">${longPrompt?"Вопрос и пояснение":"Пояснение"} →</button>`:q.explanation?`<span>${esc(q.explanation)}</span>`:""}</div></section>`;
}
function mediaFrame(q){
 if(q.memory&&!q.clip)return `<section class="video-scene memory-scene"><div class="video-heading"><div class="video-copy"><span class="eyebrow">Задание на память · ${state.number} / ${state.total}</span><h1>Запомните детали!</h1></div><div class="video-next"><span><strong>${q.seconds} сек.</strong> на ответы после просмотра</span>${nextButton("Скрыть и ответить")}</div></div><div class="challenge-art memory-art">${stageClues(q)}</div><p class="memory-caption">Рассмотрите все подсказки. Вопрос откроется после того, как ведущий их скроет.</p></section>`;

 const c=q.clip,src=previewMode?c.data:`./api/media/clip?round=${encodeURIComponent(state.roundId)}&amp;token=${encodeURIComponent(token)}`;
 const ctl=(name)=>icon(name==="replay"?"arrows-clockwise":name);
 return `<section class="video-scene">
  <div class="video-heading"><div class="video-copy"><span class="eyebrow">Фрагмент · ${state.number} / ${state.total}</span><h1>${esc(q.prompt)}</h1></div><div class="video-next"><span><strong>${q.seconds} сек.</strong> на ответы после просмотра</span>${nextButton("К ответам")}</div></div>
  <div class="video-frame"><video id="clipVideo" src="${previewMode?esc(src):src}" preload="auto" playsinline aria-label="Видео задания"></video><button id="clipOverlay" class="clip-overlay" type="button" aria-label="Воспроизвести видео"><span aria-hidden="true" class="clip-icon-play">${ctl("play")}</span><span aria-hidden="true" class="clip-icon-replay">${ctl("replay")}</span></button></div>
  <div class="video-transport"><button type="button" id="clipPlay" class="clip-button" disabled><i class="clip-icon-play">${ctl("play")}</i><i class="clip-icon-pause">${ctl("pause")}</i> <span>Воспроизвести</span></button><button type="button" id="clipReplay" class="clip-button" disabled>${ctl("replay")} С начала</button><label class="clip-timeline"><span id="clipPosition">0:00 / 0:00</span><input id="clipSeek" aria-label="Позиция видеофрагмента" type="range" min="0" max="${Math.max(.25,c.end-c.start)}" step=".1" value="0" disabled></label><span id="clipStatus" class="clip-status" aria-live="polite">Загрузка видео…</span></div>
 </section>`;
}
function applyRemoteClip(command){
 const video=$("#clipVideo");if(!video)return;
 const run=()=>{if(!video.isConnected)return;const button=$(command.kind==="restart"?"#clipReplay":"#clipPlay");if(button&&!button.disabled)button.click()};
 if(video.readyState>=1)run();else video.addEventListener("loadedmetadata",run,{once:true});
}
function wireClip(){
 const video=$("#clipVideo");if(!video)return;
 const c=state.question.clip,play=$("#clipPlay"),replay=$("#clipReplay"),seek=$("#clipSeek"),overlay=$("#clipOverlay"),position=$("#clipPosition"),status=$("#clipStatus");
 const start=c.start,end=c.end,duration=end-start;
 let ready=false,finished=false;
 const time=x=>Math.floor(x/60)+":"+String(Math.floor(x%60)).padStart(2,"0");
 const mark=()=>{const t=Math.max(0,Math.min(duration,video.currentTime-start));seek.value=String(t);position.textContent=time(t)+" / "+time(duration);play.classList.toggle("is-playing",!video.paused);play.querySelector("span").textContent=video.paused?"Воспроизвести":"Пауза";overlay.hidden=!video.paused;overlay.classList.toggle("is-finished",finished);};
 function clamp(){if(!ready)return;if(video.currentTime>=end-.025){finished=true;video.pause();if(video.currentTime>end+.04)video.currentTime=end;}else if(video.currentTime<start-.025){video.currentTime=start}mark()}
 function fail(){ready=false;video.pause();status.textContent="Не удалось воспроизвести видео. Можно перейти к ответам.";play.disabled=replay.disabled=seek.disabled=overlay.disabled=true;}
 video.addEventListener("loadedmetadata",()=>{if(!Number.isFinite(video.duration)||video.duration<end-.1||video.videoWidth<1||video.videoHeight<1||Math.max(video.videoWidth,video.videoHeight)>4096){fail();return}ready=true;video.currentTime=start;play.disabled=replay.disabled=seek.disabled=overlay.disabled=false;status.textContent="Таймер ответов ещё не идёт";mark()},{once:true});
 video.addEventListener("error",fail);video.addEventListener("timeupdate",clamp);
 for(const e of ["pause","play","seeked","ended"])video.addEventListener(e,mark);
 const toggle=async()=>{if(!ready)return;if(!video.paused){video.pause();return}if(finished||video.currentTime>=end-.025){finished=false;video.currentTime=start;}try{await video.play();status.textContent="Таймер ответов ещё не идёт";}catch{status.textContent="Не удалось запустить видео. Нажмите ещё раз или перейдите к ответам.";mark()}};
 play.onclick=overlay.onclick=toggle;
 replay.onclick=()=>{if(!ready)return;finished=false;video.pause();video.currentTime=start;mark();toggle()};
 seek.oninput=()=>{if(!ready)return;finished=false;video.currentTime=start+Number(seek.value);mark()};
 // timeupdate бывает редким; не показываем кадры за выбранным концом фрагмента.
 const guard=setInterval(()=>{if(!video.isConnected){clearInterval(guard);video.pause();return}if(!video.paused)clamp()},40);
}
const isTiePhase=phase=>["tie-ready","tie-question","tie-reveal"].includes(phase);
const isTieLeader=id=>state.tieBreak?.leaders.includes(id);
const tieValue=n=>n==null?"—":n.toLocaleString("ru-RU");
function tieNames(){
 return state.tieBreak.leaders.map(id=>state.players.find(p=>p.id===id)).filter(Boolean);
}
function tieCandidates(){
 const players=tieNames();
 return `<div class="tie-candidates" data-count="${players.length}">${players.map(p=>`<article class="tie-candidate">${socialAvatar(p)}<strong>${esc(p.name)}</strong></article>`).join("")}</div>`;
}
function tieBoard(board,proof=false){
 let count=0;
 return `<div class="tie-scatter ${proof?"tie-proof":""}" aria-label="Россыпь предметов">${board.objects.map((o,i)=>{const hit=o.asset===board.goal;return `<div class="tie-token ${proof&&hit?"is-target":proof?"not-target":""}" style="--tilt:${o.angle}deg;--scale:${o.scale/100};--item:${i}">${img("@"+o.asset)}${proof&&hit?`<b>${++count}</b>`:""}</div>`}).join("")}</div>`;
}
function tieFrame(){
 const t=state.tieBreak,players=tieNames();
 if(state.phase==="tie-ready")return `<section class="tie-ready intro"><div class="eyebrow">Решающий раунд · ${t.attempt}</div><h1>Ничья!</h1><p class="tie-intro-score">${countPeople(players.length)} с одинаковым счётом: ${players[0]?.score??0}</p>${tieCandidates()}<p>Отвечают только лидеры. Победит ближайший к верному числу. При равной точности — кто отправил ответ первым.</p>${nextButton("Начать тай-брейк")}</section>`;
 if(state.phase==="tie-question")return `<section class="question tie-question ${t.board?"visual-tie":""}"><div class="question-top"><div class="round-caption"><span class="eyebrow">Тай-брейк · ${t.attempt}</span><strong class="round-points">Решающий вопрос</strong></div><div class="broadcast-counter"><span class="timer" id="timer">${timerText()}</span><div class="countdown-track" aria-hidden="true"><i id="countdownBar"></i></div></div></div><div class="challenge-scene"><h1>${esc(t.prompt)}</h1>${t.board?`<div class="tie-visual-stage"><div class="tie-target-key">${img("@"+t.board.goal)}<b>${esc(t.board.label)}</b><small>Ищи только их</small></div>${tieBoard(t.board)}</div>`:`<div class="tie-answer-invite"><strong>Назови число</strong><small>Победит ближайший ответ. При равной точности — первый по порядку отправки.</small></div>`}</div><div class="question-footer" id="answerCount">${t.answered} / ${players.length} лидеров ответили</div></section>`;
 const winner=state.players.find(p=>p.id===state.winnerId),rows=t.rows??[],closest=rows[0]?.distance;
 const same=winner&&rows.filter(r=>r.distance===closest&&r.answer!=null).length>1;
 if(t.board&&revealPage==="details")return `<section class="question reveal tie-proof-scene"><div class="reveal-header"><div><span class="eyebrow">Проверяем вместе</span><h1>${esc(t.board.label)} · ${tieValue(t.target)}</h1></div>${nextButton(winner?"К финалу":"Ещё один вопрос")}</div>${tieBoard(t.board,true)}<button id="revealDetails" class="reveal-toggle">← К результатам</button></section>`;

 return `<section class="question reveal tie-reveal"><div class="reveal-header"><div><span class="eyebrow">Тай-брейк · ${t.attempt}</span><h1>${winner?`${esc(winner.name)} побеждает!`:"Ответов не поступило"}</h1></div>${nextButton(winner?"К финалу":"Ещё один вопрос")}</div><div class="tie-target"><span>Правильное число</span><strong>${tieValue(t.target)}</strong><small>${winner?same?"Точность совпала: победил первый принятый ответ.":"Ближайший к правильному числу.":"Победитель не назначен. Лидеры ответят на новый вопрос."}</small></div><div class="tie-result-list" data-count="${rows.length}">${rows.map(r=>{const p=state.players.find(x=>x.id===r.playerId),win=winner?.id===r.playerId;return `<article class="tie-result ${win?"tie-winner":""}">${socialAvatar(p)}<strong>${esc(p?.name)}</strong><span class="tie-guess"><small>Ответ</small><b>${tieValue(r.answer)}</b></span><span class="tie-distance">${r.distance==null?"Нет ответа":`Разница ${tieValue(r.distance)}`}${win?" · победитель":""}</span></article>`}).join("")}</div><div class="tie-footer"><p class="tie-foot">Игровые очки остаются прежними.</p>${t.board?`<button id="revealDetails" class="reveal-toggle">Показать на картинке →</button>`:""}</div></section>`;
}
function hostContent(){
 if(state.phase==="lobby")return hostMenu();
 if(state.phase==="intro")return `<section class="intro"><div class="eyebrow">Раунд · ${state.number} / ${state.total}</div><h1>${esc(state.modeTitle)}</h1><div class="intro-art" data-mode="${esc(state.mode)}" aria-hidden="true">${(paperRoundArt[state.mode]??["game/question-mark","game/laurel-star","game/lightning"]).map((asset,i)=>`<span class="intro-print print-${i}">${paperObject(asset)}</span>`).join("")}</div><p>Смотрите на большой экран. Ответы отправляйте с телефона.</p>${nextButton("Начать раунд")}</section>`;
 if(isTiePhase(state.phase))return tieFrame();
 if(state.phase==="final"){
  const winner=state.players.find(p=>p.id===state.winnerId);
  if(!winner)return '<section class="final"><h1>Определяем победителя…</h1></section>';
  const ranks=[winner,...state.players.filter(p=>p.id!==winner.id).sort((a,b)=>b.score-a.score)];
  const rank=(p,i)=>{const winning=p.id===winner.id,place=winning?1:ranks.findIndex((r,j)=>j>0&&r.score===p.score)+1;return `<div class="rank ${winning?"winner":""}" data-seat="${state.players.findIndex(x=>x.id===p.id)}"><strong class="place">${place}<small>место</small></strong><div class="rank-portrait">${puppet(p.avatar,winning?"cheer":"idle",p.name,p.look)}</div><div class="rank-info"><b>${esc(p.name)}</b><span>${p.score} очков</span>${winning&&state.winnerDecidedByTie?'<small class="tie-final-tag">Победа в тай-брейке</small>':""}</div></div>`};
  return `<section class="final single-winner"><div class="final-heading"><div class="eyebrow">Финал игры</div><h1>У нас победитель!</h1></div><div class="podium single"><div class="winner-stage">${state.winnerDecidedByTie?`<img class="paper-object winner-trophy" src="./assets/paper-surfaces/score-medal.webp" alt="" aria-hidden="true">`:paperObject("game/trophy","winner-trophy")}${rank(winner,0)}</div><div class="ranking-list">${ranks.slice(1).map((p,i)=>rank(p,i+1)).join("")}</div></div><button class="primary" id="finish">В меню</button></section>`;
 }
 const q=state.question;if(!q)return "<p>Загрузка…</p>";
 if(state.phase==="media")return mediaFrame(q);
 const promptClass=q.prompt.length>135?"long-prompt":q.prompt.length>68?"medium-prompt":"";
 if(q.input==="bluff"&&["creative-ready","creative-vote","reveal"].includes(state.phase))return bluffFrame(q,promptClass);
 if(q.input==="creative"&&["creative-ready","creative-vote","reveal"].includes(state.phase))return creativeFrame(q,promptClass);
 if(state.phase==="reveal"&&socialInput(q))return socialReveal(q,promptClass);
 if(state.phase==="reveal")return revealFrame(q,promptClass);
 return `<section class="question ${promptClass}" data-input="${q.input}"><div class="question-top"><div class="round-caption"><span class="eyebrow">${q.input==="bluff"?"Блеф · Придумай версию":q.input==="creative"?"Творческий конкурс":socialInput(q)?socialTitle(q):esc(state.modeTitle)}</span>${q.input==="bluff"?bluffRules(q):socialInput(q)?`<strong class="round-points social-rule">${esc(socialRule(q))}</strong>`:`<strong class="round-points">${q.input==="poll"?"Опрос":q.input==="rating"?"Оценка":q.input==="creative"&&state.players.length<3?"Конкурс":q.points}<small>${["poll","rating"].includes(q.input)||q.input==="creative"&&state.players.length<3?"без очков":q.input==="creative"?"за голос":q.partialCredit?"максимум":q.input==="number"&&q.numberRule==="closest"?"ближайшему":"очков"}</small></strong>`}</div><div class="broadcast-counter"><small>${state.number} / ${state.total}</small><span class="timer" id="timer">${timerText()}</span><div class="countdown-track" aria-hidden="true"><i id="countdownBar"></i></div></div></div><div class="challenge-scene"><h1>${esc(q.prompt)}</h1>${challengeBody(q)}</div><div class="question-footer" id="answerCount">${state.players.filter(p=>p.done).length} / ${state.players.length} ответили</div></section>`
}
// Only the changed contestant is replaced. A response never restarts everyone else's motion.
function patchRoster(nextRoster=null,priorPositions=null){
 const roster=$(".roster");if(!roster)return;warmCast();
 const oldPositions=priorPositions??new Map([...roster.querySelectorAll(".contestant")].map(el=>[el.dataset.player,el.getBoundingClientRect()]));
 if(!nextRoster){const parsed=document.createElement("template");parsed.innerHTML=scoreboard(state.phase==="reveal");nextRoster=parsed.content.firstElementChild}
 const byId=new Map([...roster.children].map(node=>[node.dataset.player,node]));
 roster.style.cssText=nextRoster.style.cssText;roster.className=nextRoster.className;
 [...nextRoster.children].forEach((next,i)=>{
  const prior=byId.get(next.dataset.player);byId.delete(next.dataset.player);
  let current=prior;
  if(!prior||normalizeRigMarkup(prior)!==normalizeRigMarkup(next)){if(prior){preserveSameRig(prior,next);prior.replaceWith(next)}current=next}
  if(roster.children[i]!==current)roster.insertBefore(current,roster.children[i]??null);
 });
 for(const orphan of byId.values())orphan.remove();refreshRigs();
 if(!previewMode&&(priorPositions||state.phase==="lobby"&&hostMenuView==="lobby")){
  for(const el of roster.querySelectorAll(".contestant")){const prior=oldPositions.get(el.dataset.player),next=el.getBoundingClientRect();if(prior)animateMove(el,prior,next);else animateArrival(el)}
 }
}
let editorShell=null,editorFrame=null,editorGameNotice=null,editorReturnFocus=null;
function editorVisible(){return !!editorShell&&!editorShell.hidden}
function openEmbeddedEditor(){
 if(previewMode||!hostMode||!state)return;
 if(editorVisible()){if(state.phase!=="lobby")editorGameNotice?.querySelector("button")?.focus();else editorFrame?.focus();return}
 if(state.phase!=="lobby"||reconnecting){notice=reconnecting?"Подождите восстановления связи.":"Редактор доступен после завершения игры. Текущая игра продолжается.";const studio=$(".studio");if(studio){let toast=studio.querySelector(".toast");if(!toast){toast=document.createElement("div");toast.className="toast";toast.setAttribute("role","status");studio.append(toast)}toast.textContent=notice}return}
 if(!editorShell){
  editorShell=document.createElement("section");editorShell.id="embeddedEditor";editorShell.className="embedded-editor";editorShell.setAttribute("aria-label","Редактор игр");
  editorGameNotice=document.createElement("aside");editorGameNotice.className="editor-room-notice";editorGameNotice.id="editorGameNotice";editorGameNotice.hidden=true;editorGameNotice.setAttribute("role","status");editorGameNotice.innerHTML='<span>Игра началась на телефоне. Черновик останется в редакторе.</span><button type="button" id="returnToLiveGame">Вернуться к игре →</button>';editorGameNotice.querySelector("button").onclick=()=>closeEmbeddedEditor({refresh:false});
  editorFrame=document.createElement("iframe");editorFrame.id="embeddedEditorFrame";editorFrame.title="Редактор игр Видеологика";editorFrame.src="/editor?embedded=1";editorFrame.setAttribute("allow","fullscreen");editorShell.append(editorGameNotice,editorFrame);document.body.append(editorShell);
 }
 editorReturnFocus=document.activeElement?.id??"menuEditor";editorShell.hidden=false;editorGameNotice.hidden=state.phase==="lobby";app.inert=true;app.setAttribute("aria-hidden","true");editorFrame.focus();
}
function closeEmbeddedEditor({refresh=true}={}){
 if(!editorVisible())return;
 // Keep the frame mounted: large media drafts may still be committing to IndexedDB.
 // A VIP can start a room from a phone without disturbing the editor's draft.
 editorShell.hidden=true;app.inert=false;app.removeAttribute("aria-hidden");
 if(!refresh)return;
 const focus=()=>document.getElementById(editorReturnFocus)?.focus({preventScroll:true});
 focus();if(state?.phase==="lobby")refreshPacks().then(()=>{if(state?.phase==="lobby"){renderHost();focus()}}).catch(()=>{});
}
window.addEventListener("message",e=>{
 if(e.origin!==location.origin||!editorFrame||e.source!==editorFrame.contentWindow)return;
 if(e.data?.type==="vl:editor-back")closeEmbeddedEditor();
});
window.addEventListener("keydown",e=>{if(!previewMode&&hostMode&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="e"){e.preventDefault();openEmbeddedEditor()}});
window.videologicaDesktop?.onOpenEditor?.(()=>openEmbeddedEditor());
window.videologicaDesktop?.onOpenGame?.(()=>closeEmbeddedEditor());
function renderHost(){
 const sceneKey=state.phase==="lobby"?"menu:"+hostMenuView:state.phase+":"+state.roundId+":"+(["reveal","tie-reveal"].includes(state.phase)?revealPage:"");
 const motion=lastHostScene!==sceneKey?"scene":"update";lastHostScene=sceneKey;warmCast();
 const roundTone=String((state.number??0)%3);const setDesign=state.phase==="lobby"?hostMenuView:["reveal","tie-reveal"].includes(state.phase)&&revealPage==="details"?"details":state.phase==="question"?state.question?.input??"question":state.phase;
 app.className="tv";const markup=`<div class="studio" data-phase="${esc(state.phase)}" data-screen="${state.phase==="lobby"?hostMenuView:"game"}" data-motion="${motion}" data-set="${esc(setDesign)}" data-round-tone="${roundTone}" data-theme="${state.phase==="lobby"?esc(currentTheme()):esc(state.theme)}"><div class="scene-paper" aria-hidden="true"><i></i><i></i></div><div class="theme-decor" aria-hidden="true"><i></i><i></i></div><header class="show-header"><div class="brand"><img src="./assets/logo.svg" alt=""><b>ВИДЕОЛОГИКА</b></div><div class="show-title">${state.phase!=="lobby"?esc(state.title):""}</div><div class="header-end"><span>${state.phase!=="lobby"?state.code:""}</span>${state.phase!=="lobby"&&state.phase!=="final"?`<button type="button" aria-label="Остановить игру" title="Остановить игру" id="abort">${icon("x")}</button>`:""}${state.phase!=="lobby"?soundButton()+musicButton():""}${fullButton()}</div></header><div class="led">${hostContent()}</div>${state.phase!=="final"?scoreboard(state.phase==="reveal"):""}${notice?`<div class="toast">${esc(notice)}</div>`:""}</div>`;
 const incoming=document.createElement("template");incoming.innerHTML=markup;const fresh=incoming.content.firstElementChild,studio=$(".studio");
 // Keep the stage's background and cast layer alive between phases.
 if(!studio){app.replaceChildren(fresh)}else{
  const priorPositions=motion==="scene"?new Map([...studio.querySelectorAll(".roster .contestant")].map(el=>[el.dataset.player,el.getBoundingClientRect()])):null;
  studio.dataset.phase=fresh.dataset.phase;studio.dataset.theme=fresh.dataset.theme;studio.dataset.screen=fresh.dataset.screen;studio.dataset.motion=fresh.dataset.motion;studio.dataset.set=fresh.dataset.set;studio.dataset.roundTone=fresh.dataset.roundTone;
  studio.querySelector(".show-header").replaceWith(fresh.querySelector(".show-header"));
  studio.querySelector(".led").replaceChildren(...fresh.querySelector(".led").childNodes);
  const nextRoster=fresh.querySelector(".roster"),oldRoster=studio.querySelector(".roster");
  if(nextRoster&&oldRoster)patchRoster(nextRoster,priorPositions);else if(nextRoster)studio.append(nextRoster);else oldRoster?.remove();
  studio.querySelector(".toast")?.remove();const toast=fresh.querySelector(".toast");if(toast)studio.append(toast);
 }
 refreshRigs(motion==="scene");wireCluePages();wireClip();
 function toggleSound(){stageAudio.setEnabled(!stageAudio.enabled);const button=$("#sound"),template=document.createElement("template");template.innerHTML=soundButton();button.replaceWith(template.content.firstElementChild);$("#sound").onclick=toggleSound;$("#sound").focus()}
 if($("#sound"))$("#sound").onclick=()=>{if(hostMenuView==="settings"&&state.phase==="lobby"){stageAudio.setEnabled(!stageAudio.enabled);renderHost();$("#sound")?.focus()}else toggleSound()};
 if($("#music"))$("#music").onclick=openMusic;
 $("#full").onclick=toggleFull;
 const showMenu=view=>{hostMenuView=view;renderHost()};
 if($("#menuPlay"))$("#menuPlay").onclick=()=>showMenu("games");
 if($("#menuEditor"))$("#menuEditor").onclick=openEmbeddedEditor;
 if($("#menuBack"))$("#menuBack").onclick=()=>showMenu(hostMenuView==="settings"?settingsBack:hostMenuView==="lobby"?"games":"home");
 if($("#menuSettings"))$("#menuSettings").onclick=()=>{settingsBack=hostMenuView;showMenu("settings")};
 if($("#menuExit"))$("#menuExit").onclick=()=>{if(window.videologicaDesktop)window.videologicaDesktop.quit();else showMenu("closed")};
 if($("#settingsFull"))$("#settingsFull").onclick=()=>$("#full").click();
 if($("#motionToggle"))$("#motionToggle").onclick=()=>{setMotionEnabled(!motionPreference());renderHost();$("#motionToggle")?.focus({preventScroll:true})};
 if($("#openLobby"))$("#openLobby").onclick=()=>showMenu("lobby");
 for(const b of app.querySelectorAll("[data-game-id]"))b.onclick=()=>{packId=b.dataset.gameId;roomTheme=readRoomTheme(packId);limit=packId==="newyear-2027"?3:99;renderHost();app.querySelector("[data-game-id].chosen")?.focus({preventScroll:true})};
 for(const b of app.querySelectorAll("[data-theme-option]"))b.onclick=()=>{roomTheme=b.dataset.themeOption;rememberRoomTheme(packId,roomTheme);renderHost();app.querySelector("[data-theme-option][aria-pressed=true]")?.focus({preventScroll:true})};
 if($("#resetTheme"))$("#resetTheme").onclick=()=>{roomTheme=null;rememberRoomTheme(packId,null);renderHost()};

 if($("#pack"))$("#pack").onchange=e=>{packId=e.target.value;roomTheme=readRoomTheme(packId);limit=packId==="newyear-2027"?3:99;renderHost()};
 if($("#roomTheme"))$("#roomTheme").onchange=e=>{roomTheme=Object.hasOwn(themes,e.target.value)?e.target.value:null;rememberRoomTheme(packId,roomTheme);renderHost();$("#roomTheme")?.focus({preventScroll:true})};
 if($("#length")){$("#length").value=String(limit);$("#length").onchange=e=>limit=Number(e.target.value)}
 if($("#start"))$("#start").onclick=()=>{settingsOpen=false;act({type:"start",packId,limit,theme:currentTheme()})};
 if($("#refreshGames"))$("#refreshGames").onclick=async()=>{await refreshPacks();renderHost()};
 if($("#connectionSettings"))$("#connectionSettings").ontoggle=e=>{networkSettingsOpen=e.target.open};
 if($("#interface"))$("#interface").onchange=e=>refreshNetwork(e.target.value);
 if($("#refreshNetwork"))$("#refreshNetwork").onclick=()=>refreshNetwork();
 if($("#next"))$("#next").onclick=()=>{if(previewMode&&state.phase==="media"){window.parent.postMessage({type:"vl:preview-clip-next"},location.origin);return}act({type:"next",phase:state.phase,roundId:state.roundId})};
 for(const [id,delta] of [["#prevResults",-1],["#nextResults",1]])if($(id))$(id).onclick=()=>{const page=Math.max(0,Math.min((socialInput(state.question)?socialPages(state.question):resultPages(state.question)).length-1,resultPage+delta));if(!previewMode){sceneAction("result",page);return}resultPage=page;renderHost();if(!$(id)?.disabled)$(id)?.focus({preventScroll:true});else $("#revealDetails")?.focus({preventScroll:true})};
 if($("#revealDetails"))$("#revealDetails").onclick=()=>{const page=revealPage==="details"?"answer":"details";if(!previewMode){sceneAction("detail",page);return}revealPage=page;resultPage=0;renderHost();$("#revealDetails")?.focus({preventScroll:true})};
 if($("#finish"))$("#finish").onclick=()=>{hostMenuView=directLobby?"lobby":"home";act({type:"finish"})};
 if($("#abort"))$("#abort").onclick=()=>{if(confirm("Остановить игру и вернуться в меню?")){hostMenuView=directLobby?"lobby":"home";act({type:"abort"})}};
 if(reconnecting)for(const b of app.querySelectorAll("#start,#next,#finish,#abort,[data-remove]"))b.disabled=true;
 for(const b of app.querySelectorAll("[data-remove]"))b.onclick=()=>{if(confirm("Убрать игрока из комнаты?"))act({type:"remove",playerId:b.dataset.remove})};
}
// Keep the last complete portrait visible until a newly selected image is decoded.
const portraitJobs=new WeakMap();
function swapPortrait(img,url){
 if(!img)return;
 if(img.getAttribute("src")===url&&!portraitJobs.has(img)){img.dataset.portraitStatus="ready";return}
 const mark={url};portraitJobs.set(img,mark);img.dataset.portraitStatus="loading";
 const fresh=new Image();fresh.onload=async()=>{try{await fresh.decode()}catch{}if(portraitJobs.get(img)!==mark||!img.isConnected)return;img.src=url;img.dataset.portraitStatus="ready";portraitJobs.delete(img);animatePortrait(img)};
 fresh.onerror=()=>{if(portraitJobs.get(img)===mark){img.dataset.portraitStatus="failed";portraitJobs.delete(img)}};fresh.src=url;
}
function openAvatarDialog(){
 const dialog=$("#avatarDialog");const customBase=isPaperAvatar(joinAvatar)?AVATAR_ORDER.find(i=>!isPaperAvatar(i)&&!(lobbyInfo?.avatars??[]).includes(i)):joinAvatar;if(customBase===undefined)return;let draft={...PRESET_LOOKS[customBase],...(customBase===joinAvatar?joinLook:null)},previewTimer=null;
 const arrows=key=>`<div class="avatar-rail-nav"><button type="button" data-rail-scroll="${key}" data-step="-1" aria-label="Предыдущие">‹</button><button type="button" data-rail-scroll="${key}" data-step="1" aria-label="Следующие">›</button></div>`;
 const features=(key,label,values)=>`<div class="avatar-feature-group"><div class="avatar-rail-header"><span class="avatar-rail-label">${label}</span>${arrows(key)}</div><div class="avatar-carousel" data-rail="${key}" role="group" aria-label="${label}">${values.map(([value,name])=>`<button type="button" class="avatar-option" data-feature="${key}" data-value="${value}" aria-pressed="${draft[key]===value}"><svg class="avatar-thumb" viewBox="0 0 704 704" aria-hidden="true"><use href="/api/avatar-previews.svg?v=2#${key}-${value}"/></svg><span>${esc(name)}</span></button>`).join("")}</div></div>`;
 const colors=(key,label,values)=>`<div class="avatar-colors" data-color-group="${key}"><div class="avatar-rail-header"><span class="avatar-rail-label" id="avatarLabel-${key}">${label}</span>${arrows(key)}</div><div class="avatar-carousel avatar-color-rail" data-rail="${key}" role="group" aria-label="${label}">${values.map(([value,name])=>`<button type="button" class="avatar-swatch" data-color="${key}" data-value="${value}" aria-label="${esc(label+": "+name)}" aria-pressed="${(draft[key]??(key==="headwear"?draft.shirt:""))===value}" style="--swatch:#${value}"><i></i><span>${esc(name)}</span></button>`).join("")}</div></div>`;
 dialog.innerHTML=`<div class="avatar-dialog-top"><h2>Свой персонаж</h2><button class="avatar-close" id="avatarCancel" type="button" aria-label="Закрыть">${icon("x")}</button></div><div class="avatar-preview"><div id="avatarPreview">${puppet(customBase,"cheer","Предпросмотр",draft)}</div><div><strong>Твой герой</strong><small>Та же внешность во всех раундах</small><button type="button" class="avatar-random" id="avatarRandom">Случайный образ</button></div></div><div class="avatar-fields">${features("head","Причёска и головной убор",HEADS)}${features("accessory","Очки и аксессуары",ACCESSORIES)}${features("beard","Борода и усы",FACIAL_HAIR)}${colors("skin","Оттенок кожи",SKINS)}${colors("hair","Цвет волос",HAIRS)}${colors("headwear","Цвет головного убора",HEADWEAR_COLORS)}${colors("shirt","Цвет одежды",SHIRTS)}<p class="avatar-fixed-color" id="fixedHeadColor" hidden>Для этого головного убора цвет фиксирован.</p></div><div class="avatar-dialog-actions"><button type="button" id="avatarReset" class="secondary">Сбросить</button><button type="button" id="avatarApply" class="primary">Выбрать героя</button></div>`;
 const scrollSelected=()=>{for(const rail of dialog.querySelectorAll("[data-rail]")){const chosen=rail.querySelector('[aria-pressed="true"]');if(chosen){const left=chosen.getBoundingClientRect().left-rail.getBoundingClientRect().left+rail.scrollLeft;rail.scrollLeft=Math.max(0,left-(rail.clientWidth-chosen.offsetWidth)/2)}}};
 const refresh=(scroll=false)=>{
  clearTimeout(previewTimer);portraitJobs.delete($("#avatarPreview img"));previewTimer=setTimeout(()=>{if(dialog.open)swapPortrait($("#avatarPreview img"),customAvatarUrl(customBase,"cheer",draft))},45);
  const covered=COVERED_HAIR.includes(draft.head),hat=COLORABLE_HEADWEAR.includes(draft.head);
  const hair=dialog.querySelector('[data-color-group="hair"]'),headwear=dialog.querySelector('[data-color-group="headwear"]');
  hair.hidden=covered&&draft.beard==="none";headwear.hidden=!hat;
  $("#avatarLabel-hair").textContent=covered?"Цвет бороды":draft.beard==="none"?"Цвет волос":"Цвет волос и бороды";
  $("#fixedHeadColor").hidden=!(covered&&!hat&&draft.head!=="noHair1"&&draft.beard==="none");
  for(const el of dialog.querySelectorAll("[data-feature]"))el.setAttribute("aria-pressed",String(draft[el.dataset.feature]===el.dataset.value));
  for(const el of dialog.querySelectorAll("[data-color]"))el.setAttribute("aria-pressed",String((draft[el.dataset.color]??(el.dataset.color==="headwear"?draft.shirt:""))===el.dataset.value));
  if(scroll)requestAnimationFrame(scrollSelected);
 };
 for(const el of dialog.querySelectorAll("[data-feature]"))el.onclick=()=>{draft[el.dataset.feature]=el.dataset.value;refresh()};
 for(const el of dialog.querySelectorAll("[data-color]"))el.onclick=()=>{draft[el.dataset.color]=el.dataset.value;refresh()};
 for(const el of dialog.querySelectorAll("[data-rail-scroll]"))el.onclick=()=>{const rail=dialog.querySelector('[data-rail="'+el.dataset.railScroll+'"]');rail.scrollBy({left:Number(el.dataset.step)*rail.clientWidth*.8,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})};
 $("#avatarReset").onclick=()=>{draft={...PRESET_LOOKS[customBase]};refresh(true)};
 $("#avatarRandom").onclick=()=>{const pick=xs=>xs[Math.floor(Math.random()*xs.length)][0];draft={head:pick(HEADS),accessory:pick(ACCESSORIES),beard:Math.random()<.25?pick(FACIAL_HAIR):"none",skin:pick(SKINS),hair:pick(HAIRS),shirt:pick(SHIRTS)};if(COLORABLE_HEADWEAR.includes(draft.head))draft.headwear=pick(HEADWEAR_COLORS);refresh(true)};
 $("#avatarCancel").onclick=()=>dialog.close();
 $("#avatarApply").onclick=()=>{joinAvatar=customBase;joinLook=normalizeLook(customBase,draft);dialog.close();updateJoinAvatar()};
 dialog.addEventListener("close",()=>{clearTimeout(previewTimer)},{once:true});
 dialog.showModal();refresh(true);
}
function updateJoinAvailability(info=lobbyInfo){
 if(!info||!$("#joinForm"))return;lobbyInfo=info;
 const taken=info.avatars??[],locked=info.phase&&info.phase!=="lobby",full=taken.length>=8;
 for(const b of app.querySelectorAll("[data-avatar]"))b.disabled=taken.includes(Number(b.dataset.avatar));
 const unavailable=taken.includes(joinAvatar);
 $("#customizeAvatar").disabled=unavailable||locked||full;
 $("#joinForm button.primary").disabled=joining||unavailable||locked||full;
 const hint=$("#joinAvailability");if(hint)hint.textContent=locked?"Игра уже началась. Можно подключиться после завершения.":full?"Комната заполнена.":unavailable?"Этот герой уже занят. Выбери другого.":"";
}
function watchJoin(){
 clearInterval(joinPoll);joinPoll=setInterval(async()=>{if(!$("#joinForm")){clearInterval(joinPoll);joinPoll=null;return}if(pollBusy)return;pollBusy=true;try{const info=await api("/api/lobby");updateJoinAvailability(info)}catch{}finally{pollBusy=false}},1800);
}
function updateJoinAvatar(){
 for(const b of app.querySelectorAll("[data-avatar]")){
  const picked=Number(b.dataset.avatar)===joinAvatar;b.classList.toggle("picked",picked);b.setAttribute("aria-pressed",String(picked));
  const img=b.querySelector("img"),url=customAvatarUrl(Number(b.dataset.avatar),"idle",picked?joinLook:null);swapPortrait(img,url);
 }
 const btn=$("#customizeAvatar");if(btn)btn.textContent=isPaperAvatar(joinAvatar)?"Открыть конструктор героя":joinLook?"Изменить свой образ":"Настроить выбранного героя";
 save("video-avatar-draft",JSON.stringify({avatar:joinAvatar,look:joinLook}));updateJoinAvailability();
}
function renderJoin(info={avatars:[],code:""}){
 app.dataset.motion=lastPhoneScene!=="join"?"scene":"update";lastPhoneScene="join";
 app.className="phone";joining=false;const code=params.get("room")??"",taken=info.avatars??[];
 try{const saved=JSON.parse(stored("video-avatar-draft")??"null");if(saved&&Number.isInteger(saved.avatar)&&AVATARS[saved.avatar]){joinAvatar=saved.avatar;joinLook=normalizeLook(joinAvatar,saved.look)}}catch{}
 if(taken.includes(joinAvatar)){joinAvatar=AVATAR_ORDER.find(i=>!taken.includes(i))??PAPER_AVATAR_FIRST;joinLook=null}
 app.innerHTML=`<section class="join-phone"><div class="phone-brand"><img src="./assets/logo.svg" alt=""><b>Видеологика</b></div><h1>В игру!</h1><p>Введите код с телевизора и выберите героя.</p>${resumeInfo?`<aside class="resume-card" id="resumeCard"><div class="resume-person">${puppet(resumeInfo.avatar,"idle",resumeInfo.name,resumeInfo.look)}<div><small>Вы уже в этой комнате</small><strong>${esc(resumeInfo.name)}</strong></div></div><button id="resumePlayer" class="primary" type="button">Вернуться в игру</button><button type="button" class="resume-dismiss" id="dismissResume">Другой игрок</button><div id="resumeError" role="status"></div></aside>`:""}<form id="joinForm" ${resumeInfo?"hidden":""}><label for="code">Код комнаты</label><input id="code" maxlength="6" value="${esc(code)}" placeholder="ABC123" autocapitalize="characters" autocomplete="off" required><label for="name">Твоё имя</label><input id="name" maxlength="24" value="${esc(stored("video-player-name-draft")??"")}" placeholder="Введите имя" autocomplete="nickname" required><label>Персонаж</label><div class="avatars">${AVATAR_ORDER.map(i=>{const name=names[i];return `<button type="button" aria-pressed="${joinAvatar===i}" class="avatar-choice ${joinAvatar===i?"picked":""}" data-avatar="${i}" ${taken.includes(i)?"disabled":""}>${puppet(i,"",name,joinAvatar===i?joinLook:null)}<span>${esc(name)}</span></button>`}).join("")}</div><button type="button" id="customizeAvatar" class="avatar-customize">${isPaperAvatar(joinAvatar)?"Открыть конструктор героя":joinLook?"Изменить свой образ":"Настроить выбранного героя"}</button><button class="primary">Подключиться →</button><div id="joinAvailability" role="status"></div><div id="joinError" role="status">${esc(notice)}</div></form><dialog class="avatar-dialog" id="avatarDialog" aria-label="Настройка персонажа"></dialog></section>`;
 app.querySelectorAll("[data-avatar]").forEach(b=>b.onclick=()=>{const next=Number(b.dataset.avatar);if(next!==joinAvatar){joinAvatar=next;joinLook=null}updateJoinAvatar()});
 $("#name").oninput=e=>save("video-player-name-draft",e.target.value);$("#customizeAvatar").onclick=openAvatarDialog;if($("#resumePlayer"))$("#resumePlayer").onclick=restorePlayer;if($("#dismissResume"))$("#dismissResume").onclick=()=>{resumeInfo=null;$("#resumeCard").remove();$("#joinForm").hidden=false;$("#name").focus()};updateJoinAvailability(info);watchJoin();
 $("#joinForm").onsubmit=async e=>{e.preventDefault();if(joining)return;joining=true;let joined=false;const button=e.currentTarget.querySelector("button.primary");button.disabled=true;try{const result=await api("/api/join",{code:$("#code").value,name:$("#name").value,avatar:joinAvatar,...(joinLook?{look:joinLook}:{})});token=result.token;joined=true;save("video-player-name-draft",$("#name").value);save("video-player",token);notice="";connect();}catch(e){$("#joinError").textContent=e.message;try{updateJoinAvailability(await api("/api/lobby"))}catch{}}finally{if(!joined)joining=false;updateJoinAvailability()}};
}
function phoneContent(){
 const me=state.players.find(x=>x.id===state.you);
 if(state.phase==="lobby")return `<div class="wait">${puppet(me?.avatar??0,"cheer",me?.name,me?.look)}<h1>Ты в игре!</h1><p>${esc(me?.name)} · ${esc(state.code)}</p><p>Ждём начала на телевизоре.</p><button id="leaveRoom" class="secondary leave-room" type="button">Выйти из комнаты</button></div>`;
 if(state.phase==="intro")return `<div class="wait"><div class="eyebrow">Раунд</div><h1>${esc(state.modeTitle)}</h1><p>Смотри на ТВ.</p></div>`;
 if(state.phase==="final")return `<div class="wait">${puppet(me?.avatar??0,state.winnerId===state.you?"cheer":"idle",me?.name,me?.look)}<h1>${state.winnerId===state.you?"Ты победил!":me?.score??0}</h1><p>${state.winnerId===state.you?String(me?.score??0)+" очков":"Твои очки"}</p><p>Итоги на телевизоре.</p></div>`;
 if(isTiePhase(state.phase)){
  const t=state.tieBreak,leader=isTieLeader(state.you);
  if(state.phase==="tie-ready")return `<div class="wait tie-phone"><div class="eyebrow">Решающий раунд</div><h1>${leader?"Ты среди лидеров!":"Ничья у лидеров"}</h1><p>${leader?"Ответь числом. Победит ближайший, при одинаковой точности — первый.":"Этот вопрос решит, кто победит. Ты наблюдаешь."}</p></div>`;
  if(state.phase==="tie-question"){
   if(!leader)return '<div class="wait tie-phone"><div class="eyebrow">Тай-брейк</div><h1>Лидеры отвечают</h1><p>Смотри на телевизор.</p></div>';
   if(state.mine!==null)return `<div class="wait tie-phone"><div class="locked">✓</div><h1>Ответ принят</h1><p>${tieValue(state.mine)}</p><p>Ждём остальных лидеров.</p></div>`;
   return `<div class="phone-question tie-phone-question" data-input="number"><div class="eyebrow">Тай-брейк · решающий вопрос</div><h1>${esc(t.prompt)}</h1><p>${t.visual?"Посчитай на телевизоре и введи число.":"Введи самое близкое число."}</p><form id="answerForm"><label for="answer">Твой ответ</label><input id="answer" type="number" step="1" min="0" max="1000000000" inputmode="numeric" value="${esc(draft)}" required placeholder="Введите число"><button class="primary" ${answerPending?"disabled":""}>Ответить →</button></form></div>`;
  }
  const r=t.rows?.find(x=>x.playerId===state.you),winner=state.players.find(p=>p.id===state.winnerId);
  return `<div class="wait tie-phone"><div class="eyebrow">Тай-брейк завершён</div><h1>${winner?(winner.id===state.you?"Ты победил!":esc(winner.name)+" побеждает!"):"Ответов нет"}</h1><p>Правильное число: <strong>${tieValue(t.target)}</strong></p>${r?`<p>${r.answer==null?"Ты не успел ответить.":"Твой ответ: "+tieValue(r.answer)+". Разница: "+tieValue(r.distance)}</p>`:""}<p>Игровые очки не изменились.</p></div>`;
 }
 const q=state.question;
 if(state.phase==="media")return `<div class="wait video-wait">${puppet(me?.avatar??0,"idle",me?.name,me?.look)}<div class="eyebrow">${q.memory?"Задание на память":"Видео задания"}</div><h1>Смотри на ТВ</h1><p>${q.memory?"Запоминай детали.":esc(q.prompt)}</p><p>Ответы откроются после просмотра.</p></div>`;
 if(q.input==="bluff"&&state.phase==="creative-ready")return `<div class="wait creative-phone-ready"><div class="eyebrow">Блеф</div><h1>Версии собраны</h1><p>${state.mine!==null?esc(state.mine):"Ты не успел отправить версию."}</p><p>${state.creative.canVote?"Дальше выбираем правду.":"Недостаточно разных версий — смотрим ответ."}</p></div>`;
 if(q.input==="bluff"&&state.phase==="creative-vote"){const c=state.creative;if(c.mineVote)return `<div class="wait"><div class="locked">✓</div><h1>Голос принят</h1><p>Ждём остальных игроков.</p></div>`;
 return `<div class="phone-question creative-phone-vote bluff-phone-vote" data-input="bluff"><div class="eyebrow">Блеф · Голосование</div><h1>Найди правду</h1><p class="bluff-original">${esc(q.prompt)}</p><p>+ ${q.points} за верный ответ. За свою версию голосовать нельзя.</p><div class="phone-ballot">${c.entries.map((e,i)=>`<button class="phone-option ${creativeVoteDraft===e.id?"chosen":""}" data-vote="${esc(e.id)}" aria-pressed="${creativeVoteDraft===e.id}" ${e.id===c.ownEntry||answerPending?"disabled":""}><span>${ballotLetter(i)}</span><b>${esc(e.text)}${e.id===c.ownEntry?"<small>Твоя версия</small>":""}</b></button>`).join("")}</div><button id="voteSubmit" class="primary" ${!creativeVoteDraft||answerPending?"disabled":""}>Выбрать правду</button></div>`;}
 if(q.input==="bluff"&&state.phase==="reveal"){const r=me?.result??{};return `<div class="wait bluff-phone-result"><div class="eyebrow">Правда раскрыта</div><h1>${esc(q.truth)}</h1>${q.explanation?`<p>${esc(q.explanation)}</p>`:""}<p>${r.voteText===null||r.voteText===undefined?"Ты не проголосовал.":`Твой выбор: <b>${esc(r.voteText)}</b>`}</p><div class="bluff-phone-points"><div><span>За правду</span><strong>+${r.truthPoints??0}</strong></div><div><span>За обман</span><strong>+${r.bluffPoints??0}</strong><small>${r.fooled??0} ${r.fooled===1?"игрок поверил":"поверили"}</small></div></div><div class="phone-score">+${r.points??0}<small>Всего ${me?.score??0}</small></div></div>`;}
 if(q.input==="creative"&&state.phase==="creative-ready")return `<div class="wait creative-phone-ready"><div class="eyebrow">Творческий конкурс</div><h1>Ответы собраны</h1><p>${state.mine!==null?esc(state.mine):"Ты не успел отправить ответ."}</p><p>${state.players.length<3?"Вдвоём играем без голосования.":state.creative.submitted<2?"Для голосования нужны хотя бы два ответа.":"Сейчас проголосуем за самый понравившийся ответ."}</p></div>`;
 if(q.input==="creative"&&state.phase==="creative-vote"){const c=state.creative;if(c.mineVote)return `<div class="wait"><div class="locked">✓</div><h1>Голос принят</h1><p>Ждём остальных игроков.</p></div>`;
 return `<div class="phone-question creative-phone-vote" data-input="creative"><div class="eyebrow">Анонимное голосование</div><h1>Какой ответ лучше?</h1><p>Выбери понравившийся вариант, кроме своего.</p><div class="phone-ballot">${c.entries.map((e,i)=>`<button class="phone-option ${creativeVoteDraft===e.id?"chosen":""}" data-vote="${esc(e.id)}" aria-pressed="${creativeVoteDraft===e.id}" ${e.id===c.ownEntry||answerPending?"disabled":""}><span>${ballotLetter(i)}</span><b>${esc(e.text)}${e.id===c.ownEntry?"<small>Твой ответ</small>":""}</b></button>`).join("")}</div><button id="voteSubmit" class="primary" ${!creativeVoteDraft||answerPending?"disabled":""}>Голосовать</button></div>`;}
 if(q.input==="creative"&&state.phase==="reveal")return `<div class="wait"><div class="eyebrow">Голоса раскрыты</div><h1>${me?.result?.answer?esc(me.result.answer):"Итоги конкурса"}</h1><p>Голосов: ${me?.result?.votes??0}</p><div class="phone-score">+${me?.result?.points??0} <small>Всего ${me?.score??0}</small></div>${q.explanation?`<p>${esc(q.explanation)}</p>`:""}</div>`;
 if(state.phase==="reveal"&&socialInput(q)){
  const r=me?.result,group=state.social?.groups?.find(g=>g.authorIds.includes(state.you)),name=q.input==="player-poll"?socialName(r?.answer):r?.answer;
  return `<div class="wait social-phone-result"><div class="eyebrow">${socialTitle(q)}</div><h1>${r?.answer==null?"Ты не успел ответить":esc(name)}</h1>${r?.answer!=null?`<p>${q.input==="player-poll"?votesLabel(group?.count??0)+" за этот вариант":r.matches?countPeople(r.matches)+" ответили так же":"Твой ответ уникален!"}</p>`:""}${q.socialScoring!=="none"?`<div class="phone-score">+${r?.points??0}<small>Всего ${me?.score??0}</small></div>`:""}<p>Все ответы — на телевизоре.</p></div>`;
 }
 if(state.phase==="reveal"&&["poll","rating"].includes(q.input))return `<div class="wait"><div class="eyebrow">${q.input==="rating"?"Оценки собраны":"Опрос завершён"}</div><h1>Вот как решили!</h1>${optionsTV(q,true)}</div>`;
 if(state.phase==="reveal"&&q.input==="hotspot")return `<div class="wait"><div class="eyebrow">${me?.result?.correct?"В точку!":"Правильная область"}</div>${spotMap(q,{target:true,marks:me?.result?.answer?[{point:me.result.answer,label:"Я",correct:me.result.correct}]:[]})}<p>${esc(q.explanation)}</p><div class="phone-score">+${me?.result?.points??0} <small>Всего ${me?.score??0}</small></div></div>`;
 if(state.phase==="reveal"&&q.visualOptions)return `<div class="wait visual-phone-result"><div class="eyebrow">${me?.result?.correct?"Правильно!":me?.result?.partial?"Частично верно":"Ответ раскрыт"}</div>${visualPictureOptions(q,true,true)}${me?.result?.partialInfo?`<p>Верно ${me.result.partialInfo.hits} из ${me.result.partialInfo.total}${me.result.partialInfo.wrong?" · Лишних: "+me.result.partialInfo.wrong:""}</p>`:""}<p>${esc(q.explanation)}</p><div class="phone-score">+${me?.result?.points??0} <small>Всего ${me?.score??0}</small></div></div>`;
 if(state.phase==="reveal")return `<div class="wait"><div class="eyebrow">${me?.result?.correct?"Правильно!":me?.result?.partial?"Частично верно":"Ответ раскрыт"}</div><h1>${esc(correct(q))}</h1>${me?.result?.partialInfo?`<p>Верно ${me.result.partialInfo.hits} из ${me.result.partialInfo.total}${me.result.partialInfo.wrong?" · Лишних: "+me.result.partialInfo.wrong:""}</p>`:""}<p>${esc(q.explanation)}</p><div class="phone-score">+${me?.result?.points??0} <small>Всего ${me?.score??0}</small></div></div>`;
 if(state.mine!==null)return `<div class="wait"><div class="locked">✓</div><h1>Ответ принят</h1><p>${esc(personal(q,state.mine))}</p><p>Смотрим на телевизор!</p></div>`;
 let input="";
 if(q.input==="player-poll")input=`<p>Можно выбрать и себя. Голос раскроется после завершения.</p><div class="social-picker">${state.players.map(p=>`<button class="phone-option social-phone-choice ${draft===p.id?"chosen":""}" data-player-choice="${esc(p.id)}" aria-pressed="${draft===p.id}" ${answerPending?"disabled":""}>${socialAvatar(p)}<b>${esc(p.name)}${p.id===state.you?"<small>Это ты</small>":""}</b></button>`).join("")}</div><button id="submit" class="primary social-submit" ${!draft||answerPending?"disabled":""}>Подтвердить голос →</button>`;
 else if(q.input==="consensus")input=`<form id="answerForm"><label for="answer">Твоя ассоциация</label><input id="answer" maxlength="80" autocomplete="off" value="${esc(draft)}" required placeholder="Один короткий ответ"><button class="primary" ${answerPending?"disabled":""}>Отправить →</button></form>`;
 else if(q.input==="bluff")input=`<form id="answerForm"><label for="answer">Твоя правдоподобная версия</label><textarea id="answer" maxlength="80" autocomplete="off" required placeholder="Придумай ответ, которому поверят">${esc(draft)}</textarea><span class="creative-count" id="creativeCount" data-max="80">${draft.length} / 80</span><button class="primary" ${answerPending?"disabled":""}>Отправить версию →</button></form>`;
 else if(q.input==="creative")input=`<form id="answerForm"><label for="answer">Твой вариант</label><textarea id="answer" maxlength="140" autocomplete="off" required placeholder="Придумай свой ответ">${esc(draft)}</textarea><span class="creative-count" id="creativeCount">${draft.length} / 140</span><button class="primary" ${answerPending?"disabled":""}>Отправить ответ →</button></form>`;
 else if(q.input==="text"||q.input==="number")input=`<form id="answerForm"><label for="answer">${q.input==="text"?"Твой ответ":q.numberRule==="exact"?"Точное число":q.numberRule==="tolerance"?"Число с допуском":"Ближайшее число"}</label><input id="answer" ${q.input==="number"?'type="number" step="any" inputmode="decimal"':'maxlength="140" autocomplete="off"'} value="${esc(draft)}" required placeholder="${q.input==="number"?"Введите число":"Введите ответ"}"><button class="primary" ${answerPending?"disabled":""}>Ответить →</button></form>`;
 else if(q.input==="fill")input=`<form id="fillForm">${fillComposition(q)}${q.segments.slice(1).map((_,i)=>`<label class="fill-field">Пропуск ${i+1}<input data-gap="${i}" value="${esc(fillDraft[i]??"")}" maxlength="60" autocomplete="off" placeholder="Напиши слово или фразу" required></label>`).join("")}<button class="primary" ${answerPending?"disabled":""}>Ответить</button></form>`;
 else if(q.input==="hotspot")input=`<div class="phone-spot"><p>Коснись нужного места. Точку можно поправить до отправки.</p>${spotMap(q,{interactive:!answerPending,marks:hotspotDraft?[{point:hotspotDraft,label:"Я"}]:[]})}<details class="spot-adjust"><summary>Уточнить координаты</summary><p>0% — слева или сверху, 100% — справа или снизу.</p><label>По горизонтали <input id="spotX" type="number" step="1" min="0" max="100" inputmode="numeric" value="${hotspotDraft?Math.round(hotspotDraft.x*100):50}" ${answerPending?"disabled":""}> %</label><label>По вертикали <input id="spotY" type="number" step="1" min="0" max="100" inputmode="numeric" value="${hotspotDraft?Math.round(hotspotDraft.y*100):50}" ${answerPending?"disabled":""}> %</label><button id="spotSet" class="secondary" ${answerPending?"disabled":""}>Установить точку</button></details><button id="submit" class="primary" ${hotspotDraft&&!answerPending?"":"disabled"}>Ответить</button></div>`;
 else if(q.input==="rating")input=`<div class="phone-rating" aria-label="Оценка от 1 до 5">${Array.from({length:5},(_,i)=>`<button data-rating="${i+1}" aria-pressed="${ratingDraft===i+1}" class="${ratingDraft===i+1?"chosen":""}" ${answerPending?"disabled":""}>${i+1}<span class="rating-star" aria-hidden="true"></span></button>`).join("")}</div><div class="rating-labels"><span>Совсем нет</span><span>Максимально</span></div><button id="submit" class="primary" ${!ratingDraft||answerPending?"disabled":""}>Оценить</button>`;
 else if(q.input==="match")input=`<p>Выбери одно соответствие для каждого пункта.</p><div class="phone-match">${q.options.map((o,i)=>`<label class="pair-field"><b>${answerLetter(i)} · ${esc(o)}</b><select data-match="${i}" ${answerPending?"disabled":""}><option value="">Выбери пару</option>${q.matchOptions.map((v,j)=>`<option value="${j}" ${matches[i]===j?"selected":""} ${matches.includes(j)&&matches[i]!==j?"disabled":""}>${j+1} · ${esc(v)}</option>`).join("")}</select></label>`).join("")}</div><button class="primary" id="submit" ${answerPending||q.options.some((_,i)=>!Number.isInteger(matches[i]))?"disabled":""}>Ответить →</button>`;
 else if(q.visualOptions)input=visualPictureOptions(q,false,true)+(q.input==="order"||q.input==="multiple"?`<button class="primary" id="submit" ${answerPending||(q.input==="order"?order.length!==q.options.length:!selected.length)?"disabled":""}>Ответить →</button>`:"");
 else input=`<div class="phone-options ${q.input==="boolean"?"phone-truth":""}">${q.options.map((x,i)=>`<button class="phone-option ${order.includes(i)||selected.includes(i)?"chosen":""}" data-opt="${i}" ${!["choice","poll","boolean"].includes(q.input)?`aria-pressed="${order.includes(i)||selected.includes(i)}"`:""} ${answerPending?"disabled":""}><span>${q.input==="order"?(order.includes(i)?order.indexOf(i)+1:answerLetter(i)):answerLetter(i)}</span><b>${esc(x)}</b>${q.input==="multiple"?`<i class="choice-mark" aria-hidden="true">${selected.includes(i)?"✓":"○"}</i>`:""}</button>`).join("")}</div>${q.input==="order"||q.input==="multiple"?`<button class="primary" id="submit" ${answerPending||(q.input==="order"?order.length!==q.options.length:!selected.length)?"disabled":""}>Ответить →</button>`:""}`;
 return `<div class="phone-question" data-input="${q.input}"><div class="eyebrow">${q.input==="bluff"?"Блеф · Придумай версию":q.input==="creative"?"Творческий конкурс":socialInput(q)?socialTitle(q):esc(state.modeTitle)} · ${esc(globalThis.VideologicaScoring.rule(q,state.players.length).label)}</div><h1>${esc(q.prompt)}</h1><p class="scoring-hint">${esc(globalThis.VideologicaScoring.rule(q,state.players.length).detail)}</p>${q.rows.length&&q.input!=="hotspot"?`<button class="clue-toggle" id="toggleClues">${cluesShown?"Скрыть":"Показать"} подсказки</button>${cluesShown?clueRows(q):""}`:""}${q.input==="order"?"<p>Нажми варианты в правильном порядке.</p>":q.input==="multiple"?"<p>Отметь все подходящие варианты.</p>":""}${input}</div>`
}
let vipGames=[],vipSelected="",vipGamesLoading=false;
function sceneAction(target,page){
 if(previewMode||reconnecting||!state?.stage)return;
 const {phase,roundId,stage}=state;act({type:"scene",phase,roundId,seq:stage.seq,target,page});
}
function loadVipGames(){
 if(vipGamesLoading||!state?.vip||state.phase!=="lobby"||vipGames.length)return;
 vipGamesLoading=true;api("/api/games").then(r=>{vipGames=r.games;if(!vipGames.some(g=>g.id===vipSelected))vipSelected=vipGames[0]?.id??"";if(state?.vip&&state.phase==="lobby")patchVipDock()}).catch(()=>{}).finally(()=>vipGamesLoading=false);
}
function vipDock(){
 if(!state.vip||previewMode)return "";
 const {phase,stage}=state,q=state.question,ready=phase==="creative-ready";
 const next=phase==="intro"?"Начать раунд":phase==="media"?q.memory?"Скрыть и ответить":"К ответам":ready?q.input==="bluff"?(state.creative.canVote?"Голосование":"Раскрыть правду"):(state.players.length>=3&&state.creative.submitted>=2?"Голосование":"К итогам"):phase==="tie-ready"?"Начать тай-брейк":phase==="tie-reveal"?state.winnerId?"К финалу":"Ещё вопрос":phase==="reveal"?state.number===state.total?"К финалу":"Дальше":phase==="final"?"В меню":null;
 const page=stage?.results>1?{target:"result",i:stage.resultPage,n:stage.results,label:"Ответы"}:stage?.clues>1?{target:"clue",i:stage.cluePage,n:stage.clues,label:"Подсказки"}:null;
 const locked=reconnecting?"disabled":"";
 const pages=page?`<div class="vip-pages"><button type="button" data-scene-target="${page.target}" data-scene-page="${page.i-1}" aria-label="Предыдущая страница" ${page.i===0||reconnecting?"disabled":""}>←</button><span>${page.label}<b>${page.i+1} / ${page.n}</b></span><button type="button" data-scene-target="${page.target}" data-scene-page="${page.i+1}" aria-label="Следующая страница" ${page.i===page.n-1||reconnecting?"disabled":""}>→</button></div>`:"";
 const videoControls=phase==="media"&&q?.hasClip?`<button type="button" class="vip-secondary vip-icon" data-scene-target="video" data-scene-page="toggle" aria-label="Воспроизвести или поставить видео на паузу" ${locked}>${icon("play")}${icon("pause")}</button><button type="button" class="vip-secondary vip-icon" data-scene-target="video" data-scene-page="restart" aria-label="Видео с начала" ${locked}>${icon("arrows-clockwise")}</button>`:"";
 const detail=stage?.details?`<button type="button" class="vip-secondary" data-scene-target="detail" data-scene-page="${stage.revealPage==="details"?"answer":"details"}" ${locked}>${stage.revealPage==="details"?"К ответу":phase==="tie-reveal"?"Проверить":"Разбор"}</button>`:"";
 if(phase==="lobby")return `<footer class="vip-dock" aria-label="Управление телевизором"><div class="vip-caption">Ведущий · только у тебя</div><div class="vip-controls"><select aria-label="Игра для запуска" id="vipGame" ${locked}>${vipGames.length?vipGames.map(g=>`<option value="${esc(g.id)}" ${g.id===vipSelected?"selected":""}>${esc(g.title)}</option>`).join(""):"<option>Загружаем игры…</option>"}</select><button class="vip-primary" id="vipStart" ${reconnecting||state.players.length<2||!vipSelected?"disabled":""}>Начать</button></div></footer>`;
 const socialMore=phase==="reveal"&&socialInput(q)&&page?.target==="result"&&page.i<page.n-1;
 return `<footer class="vip-dock" aria-label="Управление телевизором"><div class="vip-caption">Ведущий · ТВ</div><div class="vip-controls">${pages}${detail}${videoControls}${next&&!socialMore?`<button class="vip-primary" id="next" ${locked}>${next} →</button>`:!page&&!detail?`<span class="vip-passive">${phase==="question"||phase==="tie-question"?"Игроки отвечают":phase==="creative-vote"?"Игроки голосуют":"Ждём завершения"}</span>`:""}</div></footer>`;
}
let vipDockObserver=null;
function wireVipDock(){
 vipDockObserver?.disconnect();vipDockObserver=null;
 if(!state.vip||previewMode){app.style.removeProperty("--vip-dock-height");return;}
 const footer=app.querySelector(".vip-dock");if(footer){const measure=()=>{if(footer.isConnected)app.style.setProperty("--vip-dock-height",Math.ceil(footer.getBoundingClientRect().height)+"px")};measure();if(typeof ResizeObserver!=="undefined"){vipDockObserver=new ResizeObserver(measure);vipDockObserver.observe(footer)}}
 for(const el of app.querySelectorAll("[data-scene-target]"))el.onclick=()=>sceneAction(el.dataset.sceneTarget,["detail","video"].includes(el.dataset.sceneTarget)?el.dataset.scenePage:Number(el.dataset.scenePage));
 if($("#vipGame"))$("#vipGame").onchange=e=>{vipSelected=e.target.value;patchVipDock()};
 if($("#vipStart"))$("#vipStart").onclick=()=>{if(vipSelected&&confirm("Начать выбранную игру на телевизоре?"))act({type:"start",packId:vipSelected,limit:99,lobbyEpoch:state.lobbyEpoch})};
 if($("#next"))$("#next").onclick=()=>{const {phase,roundId}=state;act({type:phase==="final"?"finish":"next",phase,roundId})};
}
function patchVipDock(){
 const footer=app.querySelector(".vip-dock");if(!footer)return;
 const template=document.createElement("template");template.innerHTML=vipDock();footer.replaceWith(template.content);wireVipDock();
}
function renderPhone(){
 const key=state.phase+":"+state.roundId+":"+(state.mine!==null?"accepted":"answer")+":"+(state.creative?.mineVote?"voted":"");
 app.dataset.motion=lastPhoneScene!==key?"scene":"update";lastPhoneScene=key;
 const prior=document.activeElement, focusKey=prior?.matches?.("[data-player-choice]")?["data-player-choice",prior.dataset.playerChoice]:prior?.matches?.("[data-vote]")?["data-vote",prior.dataset.vote]:prior?.matches?.("[data-opt]")?["data-opt",prior.dataset.opt]:prior?.matches?.("[data-rating]")?["data-rating",prior.dataset.rating]:prior?.matches?.("[data-match]")?["data-match",prior.dataset.match]:prior?.matches?.("[data-gap]")?["data-gap",prior.dataset.gap]:prior?.matches?.("#answer")?["id","answer"]:null;
 const caret=prior?.matches?.("input,textarea")&&typeof prior.selectionStart==="number"?[prior.selectionStart,prior.selectionEnd]:null;
 app.className="phone"+(state.vip&&!previewMode?" vip-phone":"");app.dataset.theme=state.theme??"studio";app.innerHTML=`<header class="phone-strip"><img src="./assets/logo.svg" alt=""><b>Видеологика</b><span>${["question","creative-vote","tie-question"].includes(state.phase)?`<span id="timer">${timerText()}</span>`:state.number?state.number+" / "+state.total:state.code}</span></header><section class="phone-body">${phoneContent()}${notice?`<div role="status" class="notice">${esc(notice)}</div>`:""}</section>${vipDock()}`;refreshRigs(app.dataset.motion==="scene");wireVipDock();loadVipGames();
 if($("#leaveRoom"))$("#leaveRoom").onclick=async()=>{if(reconnecting||leaving||!confirm("Выйти из комнаты? Можно подключиться заново."))return;leaving=true;$("#leaveRoom").disabled=true;try{await api("/api/action",{type:"leave"},token);if(state&&leaving)await returnToJoin("Вы вышли из комнаты.")}catch(e){if(state){leaving=false;notice=e.message;renderPhone()}}};
 if(previewMode&&$("#next"))$("#next").onclick=()=>{if(state.phase==="media")window.parent.postMessage({type:"vl:preview-clip-next"},location.origin)};
 if($("#toggleClues"))$("#toggleClues").onclick=()=>{cluesShown=!cluesShown;renderPhone()};
 if($("#answer"))$("#answer").oninput=e=>{draft=e.target.value;if($("#creativeCount"))$("#creativeCount").textContent=draft.length+" / "+($("#creativeCount").dataset.max??140)};
 for(const el of app.querySelectorAll("[data-vote]"))el.onclick=()=>{creativeVoteDraft=el.dataset.vote;renderPhone()};
 if($("#voteSubmit"))$("#voteSubmit").onclick=()=>sendVote(creativeVoteDraft);
 if($("#answerForm"))$("#answerForm").onsubmit=e=>{e.preventDefault();sendAnswer(state.phase==="tie-question"||state.question?.input==="number"?Number(draft):draft)};
 for(const b of app.querySelectorAll("[data-player-choice]"))b.onclick=()=>{draft=b.dataset.playerChoice;renderPhone()};
 for(const b of app.querySelectorAll("[data-opt]"))b.onclick=()=>{const i=Number(b.dataset.opt),kind=state.question.input;if(["choice","boolean","poll"].includes(kind))sendAnswer(i);else if(kind==="order"){order=order.includes(i)?order.filter(x=>x!==i):[...order,i];renderPhone()}else{selected=selected.includes(i)?selected.filter(x=>x!==i):[...selected,i];renderPhone()}};
 for(const el of app.querySelectorAll("[data-match]"))el.onchange=()=>{matches[Number(el.dataset.match)]=el.value===""?null:Number(el.value);renderPhone()};
 for(const el of app.querySelectorAll("[data-gap]"))el.oninput=()=>fillDraft[Number(el.dataset.gap)]=el.value;
 if($("#fillForm"))$("#fillForm").onsubmit=e=>{e.preventDefault();sendAnswer(state.question.segments.slice(1).map((_,i)=>fillDraft[i]??""))};
 for(const el of app.querySelectorAll("[data-rating]"))el.onclick=()=>{ratingDraft=Number(el.dataset.rating);renderPhone()};
 if($("#spotMap")){const map=$("#spotMap"),image=map.querySelector("img"),update=(p)=>{hotspotDraft={x:Math.min(1,Math.max(0,p.x)),y:Math.min(1,Math.max(0,p.y))};let mark=map.querySelector(".spot-marker");if(!mark){mark=document.createElement("span");mark.className="spot-marker";mark.textContent="Я";map.append(mark)}mark.style.setProperty("--x",hotspotDraft.x*100+"%");mark.style.setProperty("--y",hotspotDraft.y*100+"%");$("#spotX").value=Math.round(hotspotDraft.x*100);$("#spotY").value=Math.round(hotspotDraft.y*100);$("#submit").disabled=false};
 map.onclick=e=>{const r=image.getBoundingClientRect();if(r.width&&r.height&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)update({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height})};map.onkeydown=e=>{const d={ArrowLeft:[-.02,0],ArrowRight:[.02,0],ArrowUp:[0,-.02],ArrowDown:[0,.02]}[e.key];if(d){e.preventDefault();const p=hotspotDraft??{x:.5,y:.5};update({x:p.x+d[0],y:p.y+d[1]})}};
 $("#spotSet").onclick=()=>{const x=$("#spotX"),y=$("#spotY");if(x.value!==""&&y.value!==""&&x.checkValidity()&&y.checkValidity())update({x:Number(x.value)/100,y:Number(y.value)/100})};}
 if($("#submit"))$("#submit").onclick=()=>sendAnswer(state.question.input==="player-poll"?draft:state.question.input==="hotspot"?hotspotDraft:state.question.input==="rating"?ratingDraft:state.question.input==="match"?matches:state.question.input==="order"?order:selected);
 if(reconnecting)for(const button of app.querySelectorAll("#leaveRoom,#next,#submit,#voteSubmit,[data-opt],[data-player-choice],[data-vote],[data-rating],#answerForm button,#fillForm button,#spotSet"))button.disabled=true;
 if(focusKey){const next=[...app.querySelectorAll("["+focusKey[0]+"]")].find(el=>el.getAttribute(focusKey[0])===focusKey[1]);next?.focus({preventScroll:true});if(next&&caret&&typeof next.setSelectionRange==="function")try{next.setSelectionRange(...caret)}catch{}}
}
function sendAnswer(value){if(answerPending||reconnecting||!state)return;const round=state.roundId;answerPending=true;renderPhone();act({type:"answer",roundId:round,value}).catch(()=>{if(state?.roundId===round){answerPending=false;renderPhone()}})}
function sendVote(value){if(answerPending||reconnecting||!state||!value)return;const round=state.roundId;answerPending=true;renderPhone();act({type:"vote",roundId:round,value}).catch(()=>{if(state?.roundId===round){answerPending=false;renderPhone()}})}
async function act(a){if(previewMode)return;if(reconnecting){if(["answer","vote"].includes(a.type))throw Error("Связь прервалась");return}try{await api("/api/action",a,token);if(state&&(!a.roundId||a.roundId===state.roundId))notice=""}catch(e){if(state&&(!a.roundId||a.roundId===state.roundId)){notice=e.message;hostMode?renderHost():renderPhone()}if(["answer","vote"].includes(a.type))throw e}}
let baseNow=Date.now(),serverNow=Date.now();
async function returnToJoin(message){
 const invalid=token;source?.close();source=null;state=null;token=null;resumeInfo=null;forgetResume(invalid);reconnecting=false;answerPending=false;leaving=false;save("video-player","");notice=message;
 try{renderJoin(await api("/api/lobby"))}catch{renderJoin()}
}
async function checkSession(active){
 if(checkingSession||source!==active)return;checkingSession=true;
 try{
  await api("/api/session",null,token);
  if(source===active&&active.readyState===EventSource.CLOSED){setTimeout(()=>{if(source===active)connect()},1000)}
 }catch(e){if(source!==active)return;if(e.status===401){if(hostMode){location.reload()}else await returnToJoin("Вы больше не в комнате. Подключитесь снова.")}else if(active.readyState===EventSource.CLOSED){setTimeout(()=>{if(source===active)connect()},1500)}}finally{checkingSession=false}
}
function connect(){
 clearInterval(joinPoll);joinPoll=null;
 if(source)source.close();
 source=new EventSource("/api/events?token="+encodeURIComponent(token));const active=source;source.addEventListener("revoked",()=>{if(source===active&&!hostMode)returnToJoin(leaving?"Вы вышли из комнаты.":"Ведущий отключил вас от комнаты. Можно подключиться снова.")});source.onmessage=event=>{if(source!==active)return;const next=JSON.parse(event.data),changed=state?.roundId!==next.roundId||state?.phase!==next.phase;const old=state,recovered=reconnecting,sceneChanged=old?.stage?.key!==next.stage?.key||old?.stage?.seq!==next.stage?.seq;state=next;reconnecting=false;rememberPlayer(next);if(recovered||notice.startsWith("Связь прервалась"))notice="";baseNow=Date.now();serverNow=state.serverNow;if(changed){revealPage="answer";resultPage=0;cluePage=0;creativeVoteDraft=null;order=[];selected=[];matches=[];fillDraft=[];ratingDraft=0;hotspotDraft=null;draft="";cluesShown=false;answerPending=false;notice=""}if(next.stage){cluePage=next.stage.cluePage;resultPage=next.stage.resultPage;revealPage=next.stage.revealPage}if(hostMode){if(editorVisible()&&editorGameNotice)editorGameNotice.hidden=state.phase==="lobby";if(changed||!old)stageMusic.setScene(state.phase==="tie-ready"?"intro":state.phase==="tie-reveal"?"reveal":state.phase==="tie-question"?"question":state.phase);if(!recovered)stageAudio.play(cueFor(old,next));if(!changed&&!recovered&&sceneChanged&&state.phase==="media"&&next.stage?.videoCommand?.seq===next.stage?.seq&&$("#clipVideo")){applyRemoteClip(next.stage.videoCommand)}else if(changed||!old||recovered||sceneChanged){renderHost()}else if(state.phase==="lobby"){patchRoster();const count=$("#lobbyCount");if(count)count.textContent=state.players.length+" из 8 участников";const connected=$("#menuConnected");if(connected)connected.textContent=state.players.length?state.players.length+" из 8 игроков уже в комнате":"Игроки подключаются с телефонов";const start=$("#start");if(start){start.disabled=state.players.length<2;start.innerHTML=(state.players.length<2?"Ждём игроков":"Начать шоу")+' <svg class="vl-icon"><use href="./assets/icons.svg#i-play"/></svg>'}for(const b of app.querySelectorAll("[data-remove]"))b.onclick=()=>{if(confirm("Убрать игрока из комнаты?"))act({type:"remove",playerId:b.dataset.remove})};}else if(["question","creative-vote","tie-question"].includes(state.phase)){patchRoster();const count=$("#answerCount");if(count)count.textContent=state.phase==="tie-question"?state.tieBreak.answered+" / "+state.tieBreak.leaders.length+" лидеров ответили":state.players.filter(p=>p.done).length+" / "+state.players.length+(state.phase==="creative-vote"?" проголосовали":" ответили");}}else if(changed||!old||recovered||old.mine!==next.mine||old.creative?.mineVote!==next.creative?.mineVote||old.phase==="lobby"||old.phase==="reveal"||old.phase==="final"||old.vip!==next.vip){renderPhone()}else if(sceneChanged&&state.vip){patchVipDock()}if(hostMode&&state.phase==="lobby"&&old?.phase==="final")refreshPacks().then(renderHost);};
 source.onerror=()=>{if(source!==active)return;const first=!reconnecting;reconnecting=true;notice="Связь прервалась. Восстанавливаем…";if(state){if(first)hostMode?renderHost():renderPhone()}else{app.innerHTML='<div class="loading">Связь прервалась<span>Восстанавливаем подключение…</span></div>';}if(active.readyState===EventSource.CLOSED)checkSession(active)};
}
setInterval(()=>{if(previewMode)return;const el=$("#timer");if(el&&state?.deadline){let n=Math.max(0,Math.ceil((state.deadline-serverNow-(Date.now()-baseNow))/1000));el.textContent=String(n).padStart(2,"0");el.classList.toggle("urgent",n<=5);if(hostMode&&!reconnecting)stageAudio.countdown(state.roundId,state.phase==="tie-question"?"question":state.phase,n,state.phase==="tie-question"?state.tieBreak.answered<state.tieBreak.leaders.length:state.players.some(p=>!p.done));const bar=$("#countdownBar");if(bar&&(state.question||state.tieBreak)){bar.style.transform="scaleX("+Math.max(0,Math.min(1,(state.deadline-serverNow-(Date.now()-baseNow))/((state.phase==="tie-question"?state.tieBreak.seconds:state.phase==="creative-vote"?state.question.voteSeconds:state.question.seconds)*1000)))+")";bar.classList.toggle("urgent",n<=5)}}},100)
async function refreshPacks(){games=(await api("/api/games")).games;if(!games.some(x=>x.id===packId)){packId=games[0]?.id??"";roomTheme=readRoomTheme(packId)}}
async function fetchQR(ip){return api("/api/qr?token="+encodeURIComponent(token)+"&ip="+encodeURIComponent(ip||"127.0.0.1"))}
async function refreshNetwork(requested){
 if(networkBusy||state?.phase!=="lobby")return;
 networkBusy=true;networkNotice="";renderHost();
 try{
  const fresh=await api("/api/network",null,token);
  const preferred=requested==="127.0.0.1"||fresh.addresses.includes(requested)?requested:fresh.addresses.includes(interfaceIp)?interfaceIp:fresh.addresses[0]??"127.0.0.1";
  const next=await fetchQR(preferred);boot.addresses=fresh.addresses;boot.networks=fresh.networks;interfaceIp=preferred;qr=next;
 }catch(e){networkNotice="Не удалось обновить сеть. Повторите проверку."}
 finally{networkBusy=false;if(state?.phase==="lobby")renderHost()}
}
async function main(){
 if(hostMode){
  try{boot=await api("/api/bootstrap")}catch(e){if(e.status!==403)throw e;hostMode=false}
  if(hostMode){token=boot.hostToken;games=boot.games;packId=games[0]?.id??"";roomTheme=readRoomTheme(packId);interfaceIp=boot.addresses[0]??"127.0.0.1";try{qr=await fetchQR(interfaceIp)}catch{networkNotice="Не удалось получить QR. Проверьте сеть."}connect();return}
 }
 const info=await api("/api/lobby");if(info.testMode&&/^[1-5]$/.test(params.get("slot")??"")){storagePrefix="test-"+info.code+"-"+params.get("slot")+"-";RESUME_KEY=storagePrefix+RESUME_KEY}const previous=stored("video-player");const requested=params.get("room")?.toUpperCase();if(previous&&(!requested||requested===info.code)){token=previous;connect()}else{await findResume(info);renderJoin(info)}
}
function setupPreview(){
 if(window.parent===window)return;
 hostMode=params.get("device")!=="phone";
 window.addEventListener("message",e=>{
  if(e.source!==window.parent||e.origin!==location.origin||e.data?.type!=="vl:preview")return;
  const next=e.data.state;if(!next){state=null;app.className="";app.innerHTML='<div class="preview-placeholder">Добавьте задание, чтобы увидеть его здесь</div>';return}
  const changed=state?.roundId!==next.roundId;document.documentElement.dataset.previewMotion=changed?"phase":"still";
  state=next;baseNow=Date.now();serverNow=state.serverNow;
  if(changed){revealPage="answer";resultPage=0;cluePage=0;cluesShown=false;draft="";order=[];selected=[];matches=[];fillDraft=[];ratingDraft=0;hotspotDraft=null;creativeVoteDraft=null}
  hostMode?renderHost():renderPhone();
 });
 // A preview never controls the active room. Editing focus is a local parent message.
 app.addEventListener("click",e=>{
  if(e.target.closest("#prevClues,#nextClues,#revealDetails,#prevResults,#nextResults,#toggleClues,#clipPlay,#clipReplay,#clipOverlay,#clipSeek")||state?.phase==="media"&&e.target.closest("#next"))return;
  if(e.target.closest("button,a,form")){e.preventDefault();e.stopImmediatePropagation()}
  const prompt=e.target.closest(".challenge-scene h1,.question h1,.phone-question h1");
  const clue=e.target.closest("[data-clue-position]");
  const answer=e.target.closest(".answer-field,.challenge-body,.phone-options,.phone-match,.open-answer,.answer-hero");
  if(prompt||clue||answer)window.parent.postMessage({type:"vl:preview-focus",field:prompt?"prompt":clue?"row":"answer",row:clue?.dataset.cluePosition?.split(":")[0]},location.origin);
 },true);
 app.addEventListener("submit",e=>{e.preventDefault();e.stopImmediatePropagation()},true);
 window.parent.postMessage({type:"vl:preview-ready"},location.origin);
}
if(previewMode)setupPreview();else main().catch(e=>{app.innerHTML=`<div class="loading">${esc(e.message)}<button onclick="location.reload()">Повторить</button></div>`});
