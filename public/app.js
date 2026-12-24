const $=s=>document.querySelector(s), app=$("#app");
const esc=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const names=["Олень","Снеговик","Пингвин","Пряник","Эльф","Медведь","Дед Мороз","Ёлочка","Кот","Пёс","Лиса","Панда","Кролик","Сова","Ёжик","Коала"];
const animals=["cat","dog","fox","panda","rabbit","owl","hedgehog","koala"];
let token=null,state=null,boot=null,qr=null,packId="",limit=3,interfaceIp="",order=[],selected=[],draft="",cluesShown=false,answerPending=false,notice="",source=null,joinAvatar=0,games=[];
const params=new URLSearchParams(location.search), joinPage=location.pathname==="/join";
let hostMode=!joinPage;
const stored=key=>{try{return sessionStorage.getItem(key)}catch{return null}};
const save=(key,v)=>{try{sessionStorage.setItem(key,v)}catch{}};
async function api(url,body=null,credential=null){
 const options={cache:"no-store",headers:{...(credential?{Authorization:"Bearer "+credential}:{}),...(body!==null?{"Content-Type":"application/json"}:{})},...(body!==null?{method:"POST",body:JSON.stringify(body)}:{})};
 const r=await fetch(url,options),data=await r.json();if(!r.ok)throw Error(data.error||"Ошибка сервера");return data;
}
function puppet(n,action="",label=""){if(n>=8)return `<span aria-label="${esc(label)}" class="puppet neutral ${action?"animate":""}" style="--sprite:url('/assets/logic/${animals[n-8]}.webp')"></span>`;return `<span aria-label="${esc(label)}" class="puppet ${action?"animate":""}" style="--sprite:url('/assets/puppets/${n}${action?"-"+action:""}.webp')"></span>`}
function img(token){if(token.startsWith("@"))return `<img alt="${esc(token.slice(1).replaceAll("-"," "))}" src="/assets/logic/${esc(token.slice(1))}.webp" draggable="false">`;if(token.startsWith("data:image/webp;base64,"))return `<img alt="Фото загадки" src="${esc(token)}" draggable="false">`;return `<span class="clue-symbol">${esc(token)}</span>`}
function clueRows(q){return `<div class="clues ${q.rows.length>1?"multi-row":""} ${q.mode==="odd"?"odd":""}">${q.rows.map((row,ri)=>`<div class="clue-line">${row.map((t,i)=>`<div class="clue-token">${img(t)}${q.mode==="odd"?`<small>${i+1}</small>`:""}</div>`).join("")}</div>`).join("")}</div>`}
const correct=q=>q.input==="text"?q.acceptedTexts.join(" / "):q.input==="number"?String(q.targetNumber):q.input==="order"?q.correctOrder.map(x=>q.options[x]).join(" → "):q.input==="multiple"?q.correctChoices.map(x=>q.options[x]).join(" · "):q.options[q.correct];
const personal=(q,v)=>v===null||v===undefined?"Нет ответа":q.input==="choice"?q.options[v]:q.input==="order"||q.input==="multiple"?v.map(x=>q.options[x]).join(q.input==="order"?" → ":" · "):String(v);
function optionsTV(q,reveal=false){if(q.input==="text"||q.input==="number")return reveal?`<div class="big-answer">${esc(correct(q))}</div>`:`<div class="open-answer">${q.input==="text"?"Напишите ответ на телефоне":"Введите число на телефоне"}</div>`;
 const indices=q.input==="order"&&reveal?q.correctOrder:q.options.map((_,i)=>i);
 return `<div class="tv-options ${q.options.length>4?"many":""}">${indices.map((i,n)=>{const yes=reveal&&(q.input==="choice"?q.correct===i:q.input==="multiple"?q.correctChoices.includes(i):true);return `<div class="tv-option ${yes?"correct":""}"><span>${q.input==="order"&&reveal?n+1:String.fromCharCode(65+i)}</span><strong>${esc(q.options[i])}</strong>${yes?"<i>✓</i>":""}</div>`}).join("")}</div>`}
function scoreboard(reveal=false){return `<div class="roster" style="--count:${Math.max(state.players.length,2)}">${state.players.map(p=>`<div class="contestant ${p.done?"is-done":""} ${p.result?.correct?"is-correct":""}">${puppet(p.avatar,p.result?.correct?"cheer":state.phase==="question"&&!p.done?"think":"",p.name)}<div class="desk"><span>${esc(p.name)}</span><b>${p.score}${reveal&&p.result?.points?`<small>+${p.result.points}</small>`:""}</b></div>${state.phase==="question"?`<div class="status-light ${p.done?"ready":""}"></div>`:state.phase==="lobby"?`<button class="remove-player" data-remove="${esc(p.id)}" aria-label="Убрать ${esc(p.name)}">×</button>`:""}</div>`).join("")}</div>`}
function nextButton(label){return `<button class="primary next" id="next">${label} <span>→</span></button>`}
function hostLobby(){
 return `<section class="lobby"><div class="lobby-copy"><div class="eyebrow"><span class="live-dot"></span> Локальное телешоу</div><h1>Видео<span>логика</span></h1><p>Соберите компанию, включите телевизор и подключите телефоны.</p><div class="control"><label for="pack">Игра</label><select id="pack">${games.map(g=>`<option value="${esc(g.id)}" ${g.id===packId?"selected":""}>${esc(g.title)} · ${g.count} заданий</option>`).join("")}</select><label for="length">Длина раунда</label><select id="length"><option value="2">Коротко · 2 на категорию</option><option value="3" selected>Стандарт · 3 на категорию</option><option value="4">Подольше · 4 на категорию</option><option value="99">Все задания</option></select><button class="primary" id="start" ${state.players.length<2?"disabled":""}>Начать игру <span>→</span></button><div class="links"><a href="/editor" target="_blank" rel="noopener">Кабинет игр ↗</a><button id="refreshGames">Обновить список</button></div><details><summary>Пароль кабинета</summary><code>${esc(boot.editorToken)}</code></details></div></div><div class="join-board"><div class="eyebrow">Присоединяйся</div>${qr?`<img class="qr" src="${qr.qr}" alt="QR код подключения"><p class="join-url">${esc(qr.join)}</p>`:"<p>Готовим QR-код…</p>"}<div class="roomcode">${state.code}</div><p>Одна сеть Wi-Fi · ${state.players.length} из 8</p>${boot.addresses.length>1?`<select id="interface">${boot.addresses.map(ip=>`<option ${ip===interfaceIp?"selected":""}>${esc(ip)}</option>`).join("")}</select>`:""}</div></section>`
}
function hostContent(){
 if(state.phase==="lobby")return hostLobby();
 if(state.phase==="intro")return `<section class="intro"><div class="eyebrow">Раунд · ${state.number} / ${state.total}</div><h1>${esc(state.modeTitle)}</h1><div class="intro-mark">?</div><p>Смотрите на большой экран. Ответы отправляйте с телефона.</p>${nextButton("Начать раунд")}</section>`;
 if(state.phase==="final"){let ranks=[...state.players].sort((a,b)=>b.score-a.score);return `<section class="final"><div class="eyebrow">Финал игры</div><h1>${ranks[0]&&ranks.filter(x=>x.score===ranks[0].score).length>1?"У нас несколько победителей!":"Аплодисменты!"}</h1><div class="podium">${ranks.map((p,i)=>`<div class="rank"><strong>${i===0?1:ranks[i-1].score===p.score?"=":i+1}</strong>${puppet(p.avatar,"cheer",p.name)}<b>${esc(p.name)}</b><span>${p.score} очков</span></div>`).join("")}</div><button class="primary" id="finish">В меню</button></section>`}
 const q=state.question;if(!q)return "<p>Загрузка…</p>";
 if(state.phase==="reveal")return `<section class="question reveal"><div class="question-top"><span class="eyebrow">Правильный ответ</span><strong>${state.number} / ${state.total}</strong></div><h1 class="solution">${esc(correct(q))}</h1>${q.rows.length?clueRows(q):""}<p class="explanation">${esc(q.explanation)}</p><div class="reveal-answer-row">${state.players.map(p=>`<div class="${p.result?.correct?"yes":"no"}"><b>${esc(p.name)}</b><span>${esc(personal(q,p.result?.answer))}</span>${p.result?.correct?"<i>✓</i>":""}</div>`).join("")}</div>${nextButton(state.number===state.total?"К финалу":"Дальше")}</section>`;
 return `<section class="question"><div class="question-top"><span class="eyebrow">${esc(state.modeTitle)} <span class="dot">·</span> ${q.points} очков</span><span class="timer" id="timer">00</span></div><h1>${esc(q.prompt)}</h1>${q.rows.length?clueRows(q):""}${optionsTV(q)}<div class="question-footer">${state.players.filter(p=>p.done).length} / ${state.players.length} ответили</div></section>`
}
function renderHost(){
 app.className="tv";app.innerHTML=`<div class="studio" data-theme="${state.phase==="lobby"?esc(games.find(g=>g.id===packId)?.theme??"studio"):esc(state.theme)}"><header class="show-header"><div class="brand"><img src="/assets/logo.svg" alt=""><b>ВИДЕОЛОГИКА</b></div><div class="show-title">${state.phase!=="lobby"?esc(state.title):""}</div><div class="header-end"><span>${state.code}</span>${state.phase!=="lobby"&&state.phase!=="final"?'<button aria-label="Остановить игру" id="abort">×</button>':""}<button aria-label="На весь экран" id="full">⛶</button></div></header><div class="led">${hostContent()}</div>${state.phase!=="final"?scoreboard(state.phase==="reveal"):""}${notice?`<div class="toast">${esc(notice)}</div>`:""}</div>`;
 $("#full").onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.().catch(()=>{});
 if($("#pack"))$("#pack").onchange=e=>{packId=e.target.value;limit=games.find(g=>g.id===packId)?.builtin?3:99;renderHost()};
 if($("#length")){$("#length").value=String(limit);$("#length").onchange=e=>limit=Number(e.target.value)}
 if($("#start"))$("#start").onclick=()=>act({type:"start",packId,limit});
 if($("#refreshGames"))$("#refreshGames").onclick=async()=>{await refreshPacks();renderHost()};
 if($("#interface"))$("#interface").onchange=async e=>{interfaceIp=e.target.value;await refreshQR();renderHost()};
 if($("#next"))$("#next").onclick=()=>act({type:"next",phase:state.phase,roundId:state.roundId});
 if($("#finish"))$("#finish").onclick=()=>act({type:"finish"});
 if($("#abort"))$("#abort").onclick=()=>{if(confirm("Остановить игру и вернуться в меню?"))act({type:"abort"})};
 for(const b of app.querySelectorAll("[data-remove]"))b.onclick=()=>{if(confirm("Убрать игрока из комнаты?"))act({type:"remove",playerId:b.dataset.remove})};
}
function renderJoin(info={avatars:[],code:""}){
 app.className="phone";const code=params.get("room")??"",taken=info.avatars??[];
 if(taken.includes(joinAvatar))joinAvatar=Array.from({length:names.length},(_,i)=>i).find(i=>!taken.includes(i))??0;
 app.innerHTML=`<section class="join-phone"><div class="phone-brand"><img src="/assets/logo.svg" alt=""><b>Видеологика</b></div><h1>В игру!</h1><p>Введите код с телевизора и выберите героя.</p><form id="joinForm"><label for="code">Код комнаты</label><input id="code" maxlength="6" value="${esc(code)}" placeholder="ABC123" autocapitalize="characters" autocomplete="off" required><label for="name">Твоё имя</label><input id="name" maxlength="24" placeholder="Введите имя" autocomplete="nickname" required><label>Персонаж</label><div class="avatars">${names.map((name,i)=>`<button type="button" class="avatar-choice ${joinAvatar===i?"picked":""}" data-avatar="${i}" ${taken.includes(i)?"disabled":""}>${puppet(i,"",name)}<span>${esc(name)}</span></button>`).join("")}</div><button class="primary">Подключиться →</button><div id="joinError" role="status">${esc(notice)}</div></form></section>`;
 app.querySelectorAll("[data-avatar]").forEach(b=>b.onclick=()=>{joinAvatar=Number(b.dataset.avatar);app.querySelectorAll("[data-avatar]").forEach(x=>x.classList.toggle("picked",x===b))});
 $("#joinForm").onsubmit=async e=>{e.preventDefault();try{const result=await api("/api/join",{code:$("#code").value,name:$("#name").value,avatar:joinAvatar});token=result.token;save("video-player",token);notice="";connect();}catch(e){$("#joinError").textContent=e.message;try{const info=await api("/api/lobby");for(const b of app.querySelectorAll("[data-avatar]"))b.disabled=info.avatars.includes(Number(b.dataset.avatar));}catch{}}};
}
function phoneContent(){
 const me=state.players.find(x=>x.id===state.you);
 if(state.phase==="lobby")return `<div class="wait">${puppet(me?.avatar??0,"cheer")}<h1>Ты в игре!</h1><p>${esc(me?.name)} · ${esc(state.code)}</p><p>Ждём начала на телевизоре.</p></div>`;
 if(state.phase==="intro")return `<div class="wait"><div class="eyebrow">Раунд</div><h1>${esc(state.modeTitle)}</h1><p>Смотри на ТВ.</p>${state.vip?nextButton("Начать"):''}</div>`;
 if(state.phase==="final")return `<div class="wait">${puppet(me?.avatar??0,"cheer")}<h1>${me?.score??0}</h1><p>Твои очки</p><p>Итоги на телевизоре.</p></div>`;
 const q=state.question;
 if(state.phase==="reveal")return `<div class="wait"><div class="eyebrow">${me?.result?.correct?"Правильно!":"Ответ раскрыт"}</div><h1>${esc(correct(q))}</h1><p>${esc(q.explanation)}</p><div class="phone-score">+${me?.result?.points??0} <small>Всего ${me?.score??0}</small></div>${state.vip?nextButton("Дальше"):"<p>Ждём продолжения</p>"}</div>`;
 if(state.mine!==null)return `<div class="wait"><div class="locked">✓</div><h1>Ответ принят</h1><p>${esc(personal(q,state.mine))}</p><p>Смотрим на телевизор!</p></div>`;
 let input="";
 if(q.input==="text"||q.input==="number")input=`<form id="answerForm"><label for="answer">${q.input==="text"?"Твой ответ":"Твоё число"}</label><input id="answer" ${q.input==="number"?'type="number" step="any" inputmode="decimal"':'maxlength="140" autocomplete="off"'} value="${esc(draft)}" required placeholder="${q.input==="number"?"0":"Введите ответ"}"><button class="primary" ${answerPending?"disabled":""}>Ответить →</button></form>`;
 else input=`<div class="phone-options">${q.options.map((x,i)=>`<button class="phone-option ${order.includes(i)||selected.includes(i)?"chosen":""}" data-opt="${i}" ${answerPending?"disabled":""}><span>${q.input==="order"?(order.includes(i)?order.indexOf(i)+1:"·"):q.input==="multiple"?(selected.includes(i)?"✓":"○"):String.fromCharCode(65+i)}</span><b>${esc(x)}</b></button>`).join("")}</div>${q.input==="order"||q.input==="multiple"?`<button class="primary" id="submit" ${answerPending||(q.input==="order"?order.length!==q.options.length:!selected.length)?"disabled":""}>Ответить →</button>`:""}`;
 return `<div class="phone-question"><div class="eyebrow">${esc(state.modeTitle)} · ${q.points} очков</div><h1>${esc(q.prompt)}</h1>${q.rows.length?`<button class="clue-toggle" id="toggleClues">${cluesShown?"Скрыть":"Показать"} картинки</button>${cluesShown?clueRows(q):""}`:""}${q.input==="order"?"<p>Нажми варианты в правильном порядке.</p>":q.input==="multiple"?"<p>Отметь все подходящие варианты.</p>":""}${input}</div>`
}
function renderPhone(){
 app.className="phone";app.innerHTML=`<header class="phone-strip"><img src="/assets/logo.svg" alt=""><b>Видеологика</b><span>${state.phase==="question"?'<span id="timer">00</span>':state.number?state.number+" / "+state.total:state.code}</span></header><section class="phone-body">${phoneContent()}${notice?`<div role="status" class="notice">${esc(notice)}</div>`:""}</section>`;
 if($("#next"))$("#next").onclick=()=>act({type:"next",phase:state.phase,roundId:state.roundId});
 if($("#toggleClues"))$("#toggleClues").onclick=()=>{cluesShown=!cluesShown;renderPhone()};
 if($("#answer"))$("#answer").oninput=e=>draft=e.target.value;
 if($("#answerForm"))$("#answerForm").onsubmit=e=>{e.preventDefault();sendAnswer(state.question.input==="number"?Number(draft):draft)};
 for(const b of app.querySelectorAll("[data-opt]"))b.onclick=()=>{const i=Number(b.dataset.opt),kind=state.question.input;if(kind==="choice")sendAnswer(i);else if(kind==="order"){order=order.includes(i)?order.filter(x=>x!==i):[...order,i];renderPhone()}else{selected=selected.includes(i)?selected.filter(x=>x!==i):[...selected,i];renderPhone()}};
 if($("#submit"))$("#submit").onclick=()=>sendAnswer(state.question.input==="order"?order:selected);
}
function sendAnswer(value){if(answerPending)return;answerPending=true;renderPhone();act({type:"answer",roundId:state.roundId,value}).catch(()=>{answerPending=false;renderPhone()})}
async function act(a){try{await api("/api/action",a,token);notice=""}catch(e){notice=e.message;hostMode?renderHost():renderPhone();if(a.type==="answer")throw e}}
let baseNow=Date.now(),serverNow=Date.now();
function connect(){
 if(source)source.close();
 source=new EventSource("/api/events?token="+encodeURIComponent(token));source.onmessage=event=>{const next=JSON.parse(event.data),changed=state?.roundId!==next.roundId||state?.phase!==next.phase;const old=state;state=next;if(notice.startsWith("Связь прервалась"))notice="";baseNow=Date.now();serverNow=state.serverNow;if(changed){order=[];selected=[];draft="";cluesShown=false;answerPending=false;notice=""}if(hostMode||changed||!old||old.mine!==next.mine||old.phase==="lobby"||old.phase==="reveal"||old.phase==="final"){hostMode?renderHost():renderPhone()}if(hostMode&&state.phase==="lobby"&&old?.phase==="final")refreshPacks().then(renderHost);};
 source.onerror=()=>{if(!state){notice="Не удалось подключиться. Введите код заново.";if(!hostMode){source.close();save("video-player","");api("/api/lobby").then(renderJoin).catch(()=>renderJoin());}}else if(!notice){notice="Связь прервалась. Восстанавливаем…";hostMode?renderHost():renderPhone()}};
}
setInterval(()=>{const el=$("#timer");if(el&&state?.deadline){let n=Math.max(0,Math.ceil((state.deadline-serverNow-(Date.now()-baseNow))/1000));el.textContent=String(n).padStart(2,"0");el.classList.toggle("urgent",n<=5)}},100)
async function refreshPacks(){games=(await api("/api/games")).games;if(!games.some(x=>x.id===packId))packId=games[0]?.id??""}
async function refreshQR(){qr=await api("/api/qr?token="+encodeURIComponent(token)+"&ip="+encodeURIComponent(interfaceIp||"127.0.0.1"))}
async function main(){
 if(hostMode){try{boot=await api("/api/bootstrap");token=boot.hostToken;games=boot.games;packId=games[0]?.id??"";interfaceIp=boot.addresses[0]??"127.0.0.1";await refreshQR();connect();return}catch{hostMode=false;}}
 const info=await api("/api/lobby");const previous=stored("video-player");if(previous){token=previous;connect()}else renderJoin(info)
}
main().catch(e=>{app.innerHTML=`<div class="loading">${esc(e.message)}<button onclick="location.reload()">Повторить</button></div>`});
