import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-creative-')),out='dist/creative';let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async(token=host)=>{const r=await fetch(base+'/api/events?token='+token),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const repeat=(v,n)=>v.repeat(Math.ceil(n/v.length)).slice(0,n).trim();
 const prompt='Придумай самый нелепый способ объяснить опоздание на семейный ужин.';
 const q={id:'one',mode:'logic',input:'creative',prompt,rows:[],options:[],correct:0,seconds:180,voteSeconds:180,points:100,explanation:'Выбираем ответ, который больше всего понравился компании.'};
 const longQ={...q,id:'two',prompt:repeat('Представь самую необычную ситуацию на семейном празднике и придумай максимально смешное объяснение происходящему. ',240),explanation:repeat('После обсуждения сравните ответы, улыбнитесь и решите, какие ещё варианты могли бы быть интересны. ',500)};
 for(const [id,item] of [['creative-demo',q],['creative-long',longQ]])await api('/api/logic-editor',{version:1,id,title:'Творческий конкурс',items:[item]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true});await mkdir(out,{recursive:true});
 const issues=[];const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>issues.push(e.message));return p};
 const tv=await page(1366,768),phone=await page(320,640),editor=await page(1440,950);
 await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 const players=[];for(let i=0;i<5;i++)players.push(await api('/api/join',{code:b.code,name:['Ваня','Наташа','Саша','Полина','Серёжа'][i],avatar:i}));
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await phone.locator('.wait').waitFor();
 const shot=async(name)=>{await tv.evaluate(()=>document.fonts.ready);await phone.evaluate(()=>document.fonts.ready);await tv.waitForTimeout(100);
  const a=await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect();const list=[...document.querySelectorAll('.question h1,.creative-vote-main,.creative-ballot,.creative-note,.creative-note-body,.creative-note p,.creative-result-foot,.question-footer,.reveal-header .next,.creative-ready h1,.creative-ready .next')];const bad=list.filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&(r.top<panel.top-2||r.bottom>panel.bottom+2||r.left<panel.left-2||r.right>panel.right+2||e.scrollHeight>e.clientHeight+Math.ceil(innerWidth*.007)||e.scrollWidth>e.clientWidth+3)}).map(e=>({cls:String(e.className||e.tagName),r:e.getBoundingClientRect().toJSON(),client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight],panel:panel.toJSON()}));const title=document.querySelector('.creative-vote-main h1,.creative-reveal .reveal-header h1'),grid=document.querySelector('.creative-ballot'),foot=document.querySelector('.creative-result-foot,.question-footer');if(title&&grid&&title.getBoundingClientRect().bottom>grid.getBoundingClientRect().top+2)bad.push('заголовок/ответы');if(foot&&grid&&grid.getBoundingClientRect().bottom>foot.getBoundingClientRect().top+2)bad.push('ответы/подвал');return bad});
  await tv.screenshot({path:out+'/'+name+'-tv.png'});await phone.screenshot({path:out+'/'+name+'-phone.png'});assert.deepEqual(a,[],name+' границы');assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' ширина телефона');
 };
 async function run(id,long=false){
  await api('/api/action',{type:'start',packId:id},host);let s=await state();await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);s=await state();
  await tv.locator('.creative-write').waitFor();await phone.locator('#answer').waitFor();await shot(id+'-write');
  const answers=players.map((_,i)=>long?repeat('Вариант '+i+': очень смешная и длинная история про то, как совершенно неожиданно изменились планы на вечер. ',140):['Мой кот спрятал часы в холодильнике.','Я ждал, пока чайник скажет тост.','Навигатор отвёз меня к Деду Морозу.','Меня задержали на дегустации пирогов.','Потерял ключи в салате.'][i]);
  await phone.locator('#answer').fill(answers[0]);await phone.locator('#answerForm button.primary').click();await phone.locator('.locked').waitFor();
  for(let i=1;i<players.length;i++)await api('/api/action',{type:'answer',roundId:s.roundId,value:answers[i]},players[i].token);
  await tv.locator('.creative-ready').waitFor();await phone.locator('.creative-phone-ready').waitFor();assert.equal((await state()).phase,'creative-ready');assert.equal((await state()).creative.entries,undefined);await shot(id+'-ready');
  await phone.locator('#next').click();await tv.locator('.creative-vote').waitFor();await phone.locator('.creative-phone-vote').waitFor();s=await state();assert.equal(s.creative.entries.length,players.length);
  assert(s.creative.entries.every(e=>Object.keys(e).sort().join(',')==='id,text'));assert.equal(await tv.locator('.creative-author').count(),0);
  const mine=await state(players[0].token);assert(await phone.locator(`[data-vote="${mine.creative.ownEntry}"]`).isDisabled());
  const firstChoice=s.creative.entries.find(e=>e.id!==mine.creative.ownEntry).id;await phone.locator(`[data-vote="${firstChoice}"]`).click();await shot(id+'-vote');assert(await phone.locator('#voteSubmit').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1}),'Голосовать доступно без прокрутки к концу списка');
  assert.equal((await state(players[0].token)).creative.mineVote,null);await phone.locator('#voteSubmit').click();await phone.getByRole('heading',{name:'Голос принят'}).waitFor();
  await phone.reload();await phone.getByRole('heading',{name:'Голос принят'}).waitFor();
  for(let i=1;i<players.length;i++){const own=(await state(players[i].token)).creative.ownEntry;await api('/api/action',{type:'vote',roundId:s.roundId,value:mine.creative.ownEntry===own?firstChoice:mine.creative.ownEntry},players[i].token)}
  await tv.locator('.creative-reveal').waitFor();await phone.locator('.phone-score').waitFor();s=await state();assert.equal(s.creative.entries.length,players.length);assert.equal(s.creative.voted,players.length);assert.equal(s.players[0].score,(players.length-1)*100);assert.equal(await tv.locator('.creative-author').count(),players.length);await shot(id+'-reveal');
  if(long){await tv.locator('#revealDetails').click();await tv.locator('.reveal-details').waitFor();assert.equal(await tv.locator('.explanation').textContent(),longQ.explanation);await shot(id+'-details');await tv.locator('#revealDetails').click()}
  await tv.locator('#next').click();await tv.locator('.final').waitFor();await api('/api/action',{type:'finish'},host);await tv.locator('.lobby').waitFor();
 }
 await run('creative-demo');
 for(let i=5;i<8;i++)players.push(await api('/api/join',{code:b.code,name:repeat('Очень длинное имя игрока ',22)+i,avatar:i}));
 await run('creative-long',true);
 // Редактор: создание с нуля, все три режима предпросмотра, JSON, реальное сохранение в игру.
 await editor.goto(base+'/editor');await editor.locator('#librarySelect').waitFor();await editor.locator('#newBtn').click();await editor.locator('[data-scenario="rebus-choice"]').click();await editor.locator('#prompt').fill('Придумай невероятный повод устроить праздник.');await editor.locator('#manualScenario').evaluate(el=>el.open=true);await editor.locator('#mode').selectOption('logic');await editor.locator('#manualScenario').evaluate(el=>el.open=true);await editor.locator('#inputType').selectOption('creative');await editor.locator('#voteSeconds').fill('45');await editor.locator('#voteSeconds').blur();await editor.locator('#packTitle').fill('Новый творческий конкурс');
 assert.equal(await editor.locator('#validation').textContent(),'✓ Задание готово');await editor.locator('#revealToggle').click();await editor.frameLocator('#stage iframe').locator('.creative-ballot').waitFor();assert.match(await editor.frameLocator('#stage iframe').locator('.creative-ballot').textContent(),/Первый придуманный ответ/);await editor.screenshot({path:out+'/editor-vote.png'});await editor.locator('#revealToggle').click();await editor.frameLocator('#stage iframe').locator('.creative-reveal').waitFor();assert.match(await editor.frameLocator('#stage iframe').locator('.creative-ballot').textContent(),/Игрок 1/);await editor.screenshot({path:out+'/editor-result.png'});
 const dl=editor.waitForEvent('download');await editor.locator('#exportBtn').click();const saved=await dl;const exported=JSON.parse(await readFile(await saved.path(),'utf8'));assert.equal(exported.items[0].input,'creative');assert.equal(exported.items[0].voteSeconds,45);
 await editor.locator('#gameSave').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Набор сохранён в игре');const fetched=await api('/api/logic-editor?id='+exported.id,undefined,b.editorToken);assert.equal(fetched.items[0].voteSeconds,45);assert.deepEqual(fetched.items[0].options,[]);
 await editor.reload();assert.equal(await editor.locator('#inputType').inputValue(),'creative');assert.equal(await editor.locator('#voteSeconds').inputValue(),'45');
 assert.deepEqual(issues,[]);console.log('Творческий конкурс: 5/8 игроков, анонимность, ручное продолжение, защита голоса, длинные ответы, редактор и повторный вход — пройдено.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
