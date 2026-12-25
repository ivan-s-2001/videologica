import {finishTestTie} from "./test-tie-helper.mjs";
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-mechanics-'));let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async()=>{const r=await fetch(base+'/api/events?token='+host),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const q=(input,over={})=>({id:'test-'+input,mode:'logic',input,prompt:'Новогодняя проверка',rows:[],options:['Первый вариант','Второй вариант','Третий вариант'],correct:1,explanation:'Обсудим после раскрытия.',seconds:180,points:100,...over});
 const pack={version:1,id:'mechanics',title:'Новые механики',theme:'studio',items:[q('boolean',{prompt:'Мандарины растут на деревьях?',correct:0}),q('match',{prompt:'Соедини праздничные традиции',options:['Россия','Япония','Испания','Дания','Италия','Греция'],matchOptions:['Ёлка','Колокольный звон','Виноград','Разбитая посуда','Чечевица','Гранат'],correctMatch:[0,1,2,3,4,5]}),q('poll',{prompt:'Что важнее всего в новогодней ночи?',options:['Хорошая компания','Вкусный стол','Подарки','Танцы','Кино','Поспать'],points:0}),q('fill',{prompt:'Восстанови новогоднюю фразу',options:[],correct:0,segments:['В лесу родилась ', ', в лесу она ', '.'],gaps:[['ёлочка','ёлка'],['росла']]}),q('rating',{prompt:'Насколько мы готовы к Новому году?',options:[],correct:0,points:0})]};
 await api('/api/logic-editor',pack,b.editorToken);
 browser=await chromium.launch({...(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true})});
 await mkdir('dist/mechanics',{recursive:true});
 const errors=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));return p};
 const tv=await page(1920,1080),phone=await page(360,800),editor=await page(1366,900);
 await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 const players=[];for(let i=0;i<5;i++)players.push(await api('/api/join',{code:b.code,name:['Ваня','Наташа','Саша','Полина','Серёжа'][i],avatar:i}));
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await phone.locator('.wait').waitFor();
 const shot=async(p,name)=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(380);await p.screenshot({path:'dist/mechanics/'+name+'.png'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' ширина')};
 await tv.emulateMedia({reducedMotion:'no-preference'});await api('/api/action',{type:'start',packId:pack.id},host);
 for(const original of pack.items){let s=await state();if(s.phase==='intro'){await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);s=await state()}const q=s.question;
 await tv.locator('.question:not(.reveal)[data-input="'+q.input+'"]').waitFor();await phone.locator('.phone-question[data-input="'+q.input+'"]').waitFor();
 if(q.input==='boolean'){assert.equal(await tv.locator('.challenge-scene>h1').evaluate(e=>getComputedStyle(e).animationName),'vl-title-in');await tv.emulateMedia({reducedMotion:'reduce'});assert.equal(await tv.locator('.challenge-scene>h1').evaluate(e=>getComputedStyle(e).animationDuration),'0s');}
 await shot(tv,q.input+'-tv');await shot(phone,q.input+'-phone');const sceneBefore=await tv.locator('.studio').elementHandle(),rosterBefore=await tv.locator('.roster').elementHandle(),unansweredBefore=await tv.locator('.contestant').nth(4).elementHandle();
 assert.deepEqual(await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect();return [...document.querySelectorAll('.truth-stage,.match-stage,.poll-stage,.fill-stage,.rating-stage,.question h1,.question-footer')].filter(e=>{const r=e.getBoundingClientRect();return r.top<panel.top-2||r.bottom>panel.bottom+2||r.left<panel.left-2||r.right>panel.right+2}).map(e=>e.className)}),[]);
 const sceneLayers=await tv.evaluate(()=>{const h=document.querySelector('.challenge-scene>h1')?.getBoundingClientRect(),body=document.querySelector('.challenge-body')?.getBoundingClientRect(),footer=document.querySelector('.question-footer')?.getBoundingClientRect();return !!(h&&body&&footer&&(h.bottom>body.top+2||body.bottom>footer.top+2))});assert(!sceneLayers,'Слои вопроса и статуса не перекрываются: '+q.input);
 let answer=q.input==='match'?original.correctMatch.map(i=>q.matchOptions.indexOf(original.matchOptions[i])):q.input==='fill'?original.gaps.map(g=>g[0]):q.input==='rating'?4:0;
 if(q.input==='match'){for(let i=0;i<answer.length;i++)await phone.locator('[data-match="'+i+'"]').selectOption(String(answer[i]));await phone.locator('#submit').click()}else if(q.input==='fill'){for(let i=0;i<answer.length;i++)await phone.locator('[data-gap="'+i+'"]').fill(answer[i]);await phone.locator('#fillForm button.primary').click()}else if(q.input==='rating'){await phone.locator('[data-rating="4"]').click();await phone.locator('#submit').click()}else await phone.locator('[data-opt="0"]').click();
 await phone.locator('.locked').waitFor();await tv.locator('.contestant.is-done').first().waitFor();assert(await sceneBefore.evaluate(e=>e.isConnected),'Сцена сохраняется');assert(await rosterBefore.evaluate(e=>e.isConnected),'Ряд игроков сохраняется');assert(await unansweredBefore.evaluate(e=>e.isConnected),'Неответивший игрок не должен перезапускать анимацию');await phone.reload();await phone.locator('.locked').waitFor();
 for(const [i,p] of players.slice(1).entries())await api('/api/action',{type:'answer',roundId:s.roundId,value:q.input==='poll'?i%3:q.input==='rating'?i+1:answer},p.token);
 await tv.locator('.question.reveal').waitFor();await shot(tv,q.input+'-reveal');await shot(phone,q.input+'-phone-reveal');
 s=await state();assert.equal(s.phase,'reveal');await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);
 }
 // Проверяем второй эфир без старых очков, отключение реального телефона и повторный вход.
 await tv.locator('.tie-ready,.final').waitFor();await finishTestTie(base,host,players);await tv.locator('.final').waitFor();
 await tv.locator('#finish').click();await tv.locator('.lobby').waitFor();await phone.getByRole('heading',{name:'Ты в игре!'}).waitFor();
 const lobby=await state();assert.equal(lobby.number,0);assert(lobby.players.every(p=>!p.done&&p.score===0));
 await api('/api/action',{type:'remove',playerId:players[0].id},host);
 await phone.locator('#joinForm').waitFor();assert.match(await phone.locator('#joinError').textContent(),/отключил|не в комнате/);
 assert.equal(await phone.evaluate(()=>sessionStorage.getItem('video-player')),'');
 await phone.locator('#code').fill(b.code);await phone.locator('#name').fill('Ваня снова');await phone.locator('[data-avatar="0"]').click();await phone.locator('#joinForm button.primary').click();await phone.locator('.wait').waitFor();
 assert.equal((await state()).players.length,5);
 await phone.reload();await phone.locator('.wait').waitFor();
 await editor.goto(base+'/editor');await editor.locator('#librarySelect').waitFor();await editor.locator('#fileImport').setInputFiles({name:'mechanics.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await editor.locator('#inputType').waitFor({state:'attached'});await editor.locator('[data-id="test-match"]').click();await editor.locator('.match-opt').nth(5).waitFor();await shot(editor,'editor-match');await editor.locator('[data-rmopt="5"]').click();assert.equal(await editor.locator('.match-opt').count(),5);await editor.locator('#addOpt').click();await editor.locator('.match-opt').nth(5).fill('Гранат');await editor.locator('.opt').nth(5).fill('Греция');await editor.reload();assert.equal(await editor.locator('.match-opt').count(),6);
 await editor.locator('[data-id="test-fill"]').click();await editor.locator('[data-gap]').nth(1).waitFor();await editor.locator('#addGap').click();await editor.locator('[data-gap="2"]').fill('зима');await editor.locator('[data-segment="3"]').fill('!');await shot(editor,'editor-fill');await editor.reload();assert.equal(await editor.locator('[data-gap]').count(),3);await editor.locator('[data-rmgap="2"]').click();assert.equal(await editor.locator('[data-gap]').count(),2);await editor.locator('[data-id="test-rating"]').click();await shot(editor,'editor-rating');
 const dl=editor.waitForEvent('download');await editor.locator('#exportBtn').click();const download=await dl;assert(download.suggestedFilename().endsWith('.json'));
 // Создание каждого нового типа с нуля, а не только импорт.
 await editor.locator('#newGame').click();await editor.locator('#packTitle').fill('Набор с нуля');
 for(const kind of ['boolean','match','poll','fill','rating']){
  await editor.locator('#newBtn').click();await editor.locator('[data-scenario="rebus-choice"]').click();await editor.locator('#prompt').fill('Новый вопрос '+kind);await editor.locator('#manualScenario').evaluate(el=>el.open=true);await editor.locator('#mode').selectOption('logic');await editor.locator('#manualScenario').evaluate(el=>el.open=true);await editor.locator('#inputType').selectOption(kind);
  if(['boolean','match','fill'].includes(kind))await editor.locator('#explanation').fill('Объяснение');
  if(['match','poll'].includes(kind)){for(let i=0;i<4;i++){await editor.locator('.opt').nth(i).fill('Левый '+i);if(kind==='match')await editor.locator('.match-opt').nth(i).fill('Правый '+i)}}
  if(kind==='fill'){await editor.locator('[data-segment="0"]').fill('Первый ');await editor.locator('[data-segment="1"]').fill('!');await editor.locator('[data-gap="0"]').fill('ответ');}
  assert.equal(await editor.locator('#validation').textContent(),'✓ Задание готово',kind);
  await editor.reload();assert.equal(await editor.locator('#inputType').inputValue(),kind);
 }
 const newDl=editor.waitForEvent('download');await editor.locator('#exportBtn').click();const saved=await newDl;const exported=JSON.parse(await readFile(await saved.path(),'utf8'));assert.deepEqual(exported.items.map(q=>q.input),['boolean','match','poll','fill','rating']);await api('/api/logic-editor',exported,b.editorToken);const fetched=await api('/api/logic-editor?id='+exported.id,undefined,b.editorToken);assert.deepEqual(fetched.items.map(x=>x.input),exported.items.map(x=>x.input));
 // Открытие нужного набора напрямую из библиотеки с пустого черновика.
 await editor.locator('#newGame').click();await editor.locator('#gameLoad').click();
 await editor.locator('#gamesDialog').waitFor();await editor.locator('#serverPack').selectOption({value:'videologica-studio-demo'});
 await editor.locator('#gamesDialog button[value="ok"]').click();
 await editor.waitForFunction(()=>document.querySelector('#packTitle').value.includes('(копия)'));
 assert.match(await editor.locator('#packTitle').inputValue(),/Пробный эфир/);
 await editor.locator('#gameSave').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Набор сохранён в игре',null,{timeout:10000}).catch(async e=>{throw Error('Сохранение: '+await editor.locator('#toast').textContent()+'; '+await editor.locator('#validation').textContent()+'; '+e.message)});
 const savedList=await api('/api/logic-editor?list=1',undefined,b.editorToken);assert(savedList.games.some(g=>!g.builtin&&g.title.includes('Пробный эфир')&&g.count===15));
 const damaged='{"library":[{"version":1,"id":"old-draft","items":[{"id":"invalid"}]}],"activeId":"old-draft"}';
 await editor.evaluate(raw=>localStorage.setItem('videologica-editor-v1',raw),damaged);
 await editor.reload();await editor.locator('#recoverDraft').waitFor();
 assert.equal(await editor.evaluate(()=>localStorage.getItem('videologica-editor-v1-recovery')),damaged);
 const recoveryDl=editor.waitForEvent('download');await editor.locator('#recoverDraft').click();const recovered=await recoveryDl;assert.equal(await readFile(await recovered.path(),'utf8'),damaged);
 assert.deepEqual(errors,[]);console.log('Новые механики: реальные ТВ, телефоны, редактор, импорт, экспорт и повторное подключение проверены.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
