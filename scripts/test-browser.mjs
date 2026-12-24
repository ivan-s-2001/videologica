// Визуальный дымовой тест — реальные страницы и игровой сервер, без утверждения эталонов.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
const out=path.resolve('dist/visual-audit');
const data=await mkdtemp(path.join(tmpdir(),'videologica-audit-'));
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
let browser,catalogServer;const failures=[];const shots=[];
try {
 const base=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(new Error('Локальный сервер не запустился')),10000);server.stdout.on('data',chunk=>{buf+=chunk;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});server.once('error',reject);server.once('exit',code=>reject(new Error('Сервер завершился: '+code)));});
 async function request(url,body,token){const res=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(res.ok,`${url}: ${res.status}`);return res.json();}
 const boot=await request('/api/bootstrap');const host=boot.hostToken;
 async function state(){const res=await fetch(base+'/api/events?token='+encodeURIComponent(host));assert(res.ok);const reader=res.body.getReader(),dec=new TextDecoder();let buf='';try{while(!buf.includes('\n\n')){const {value,done}=await reader.read();assert(!done);buf+=dec.decode(value,{stream:true});}return JSON.parse(buf.split('\n')[0].replace(/^data: /,''));}finally{await reader.cancel();}}
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox']}:{headless:true});
 async function page(width,height){const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});p.on('pageerror',e=>failures.push(e.message));p.on('response',r=>{if(r.status()>=400)failures.push(`${r.status()} ${r.url()}`)});return p;}
 async function shot(p,name){await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(100);const metrics=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,broken:[...document.images].filter(x=>!x.complete||!x.naturalWidth).length}));assert(!metrics.overflow,`${name}: горизонтальное переполнение`);assert.equal(metrics.broken,0,`${name}: не загружены картинки`);await p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});shots.push(name);}
 const tv=await page(1920,1080);await tv.goto(base);await tv.locator('.lobby').waitFor();await shot(tv,'01-tv-lobby-empty');
 const phone=await page(360,800);await phone.goto(base+'/join?room='+boot.code);await phone.locator('#joinForm').waitFor();assert.equal(await phone.locator('[data-avatar]').count(),16);await phone.locator('[data-avatar="1"]').click();assert.equal(await phone.locator('[data-avatar="1"]').getAttribute('aria-pressed'),'true');await shot(phone,'02-phone-join');
 // Восемь участников и длинные русские имена; 5 — типичная домашняя компания.
 const players=[];for(const [i,name] of ['Ваня','Наташа','Саша','Полина','Серёжа','Александр Александрович','Екатерина Константиновна','Гость'].entries()){players.push(await request('/api/join',{code:boot.code,name,avatar:i}));if(i===4) {await tv.locator('.contestant').nth(4).waitFor();await shot(tv,'03-tv-lobby-five');}}
 await tv.locator('.contestant').nth(7).waitFor();await shot(tv,'04-tv-lobby-eight');
 await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await phone.locator('.wait').waitFor();await shot(phone,'05-phone-wait');
 for(const [w,h] of [[1440,950],[360,800],[390,844]]){const editor=await page(w,h);await editor.goto(base+'/editor');await editor.locator('#librarySelect').waitFor();await shot(editor,`06-editor-${w}`);await editor.locator('#newBtn').click();await editor.locator('#prompt').waitFor();await editor.locator('#prompt').fill('Какой известный фильм зашифрован на картинках?');await shot(editor,`06-editor-filled-${w}`);if(w<760){await editor.locator('[data-workview=preview]').click();await shot(editor,`06-preview-${w}`);}await editor.close();}
 await request('/api/action',{type:'start',packId:'newyear-2027',limit:2},host);await tv.locator('.intro').waitFor();await shot(tv,'07-tv-intro');
 let firstQuestion=true,firstReveal=true;for(let steps=0;steps<40;steps++){const s=await state();if(s.phase==='final')break;if(s.phase==='intro'||s.phase==='reveal'){if(s.phase==='reveal'&&firstReveal){firstReveal=false;await tv.locator('.reveal').waitFor();await shot(tv,'10-tv-reveal');await phone.locator('.phone-score').waitFor();await shot(phone,'11-phone-reveal');}await request('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);continue;}
  const q=s.question;if(firstQuestion){firstQuestion=false;await tv.locator('.question:not(.reveal)').waitFor();await phone.locator('.phone-question').waitFor();await shot(tv,'08-tv-question');await shot(phone,'09-phone-question');const overlap=await tv.evaluate(()=>{const bottom=document.querySelector('.led').getBoundingClientRect().bottom;return [...document.querySelectorAll('.contestant .puppet')].filter(x=>x.getBoundingClientRect().top<bottom-1).length;});assert.equal(overlap,0,'Персонажи перекрывают область задания');const frameLooks=await tv.evaluate(()=>{const led=document.querySelector('.led'),style=getComputedStyle(led);return {background:style.backgroundColor,border:style.borderTopWidth,progressGrouped:document.querySelector('.broadcast-counter #countdownBar')!==null};});assert.equal(frameLooks.background,'rgba(0, 0, 0, 0)','Вопрос не должен иметь отдельный фон');assert.equal(frameLooks.border,'0px','У вопроса не должно быть рамки');assert(frameLooks.progressGrouped,'Прогресс должен быть частью таймера');}
  const value=q.input==='choice'?0:q.input==='text'?'Ответ':q.input==='number'?1:q.input==='order'?q.options.map((_,i)=>i):[0];for(const p of players)await request('/api/action',{type:'answer',roundId:s.roundId,value},p.token);
 }
 await tv.locator('.final').waitFor();
 const checkFinal=async()=>{const bad=await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect();const ranks=[...document.querySelectorAll('.rank')];let problems=[];for(const r of ranks){const img=r.querySelector('.puppet').getBoundingClientRect(),portrait=r.querySelector('.rank-portrait').getBoundingClientRect(),info=r.querySelector('.rank-info').getBoundingClientRect();if(img.bottom>portrait.bottom+1||img.top<portrait.top-1||img.bottom>info.top+1&&img.right>info.left+1&&img.left<info.right-1)problems.push('портрет');if(r.getBoundingClientRect().bottom>panel.bottom+1)problems.push('рейтинг за границей');}const b=document.querySelector('#finish').getBoundingClientRect();if(b.bottom>panel.bottom+1||b.top<panel.top-1)problems.push('кнопка за границей');return problems;});assert.deepEqual(bad,[],'Наложение элементов финала');};
 await checkFinal();await shot(tv,'12-tv-final');await phone.locator('.wait').waitFor();await shot(phone,'13-phone-final');
 // Отдельно проверяем финал с одним победителем, чтобы отличающиеся пропорции не ломали сетку.
 const {starter}=await import('../src/packs.mjs');await request('/api/action',{type:'finish'},host);await tv.locator('.lobby').waitFor();await request('/api/action',{type:'start',packId:'newyear-2027',limit:2},host);
 for(let steps=0;steps<40;steps++){const s=await state();if(s.phase==='final')break;if(s.phase==='intro'||s.phase==='reveal'){await request('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);continue;}
 const q=s.question,original=starter.items.find(x=>x.id===q.id);let right,wrong;
 if(q.input==='choice'){right=q.options.indexOf(original.options[original.correct]);wrong=(right+1)%q.options.length;}else if(q.input==='text'){right=original.acceptedTexts[0];wrong='неверный ответ';}else if(q.input==='number'){right=original.targetNumber;wrong=right+1;}else if(q.input==='order'){right=original.correctOrder;wrong=[...right].reverse();}else{right=original.correctChoices;wrong=right.length===q.options.length?[right[0]]:q.options.map((_,i)=>i).filter(i=>!right.includes(i));}
 for(const [i,p] of players.entries())await request('/api/action',{type:'answer',roundId:s.roundId,value:i===0?right:wrong},p.token);
 }
 await tv.locator('.single-winner').waitFor();await checkFinal();await shot(tv,'14-tv-single-winner');
 // Все типы заданий, в том числе без иллюстраций; отдельные кадры до и после раскрытия.
 await request('/api/action',{type:'finish'},host);await tv.locator('.lobby').waitFor();
 const sampleIds=['film-2','odd-1','logic-1','logic-4','logic-5','logic-7'];
 const sampleItems=starter.items.filter(x=>sampleIds.includes(x.id)).map(x=>({...x,seconds:180}));
 sampleItems.push({...sampleItems[0],id:'plain-quiz',mode:'logic',rows:[],prompt:'Что из перечисленного можно увидеть в музее?',options:['Старинная картина','Космическая станция на орбите','Ветер','Будущее'],correct:0});
 sampleItems.push({...sampleItems[0],id:'long-quiz',mode:'logic',rows:[["@open-book","@key"]],prompt:"Какой вариант в этом примере наиболее полно описывает предложенное задание и помогает участникам справиться с длинным русскоязычным вопросом, который необходимо прочитать на телевизоре?",options:Array.from({length:6},(_,i)=>(i+1)+". Это длинный вариант ответа, который должен быть полностью прочитан на общем экране даже при наличии иллюстрации и других вариантов."),correct:3,explanation:"Пояснение к выбору ответа должно оставаться полностью видимым и не закрывать участников. ".repeat(4).trim()});
 await request('/api/logic-editor',{version:1,id:'visual-audit',title:'Проверка композиций',description:'Проверка пяти типов',theme:'studio',items:sampleItems},boot.editorToken);
 await request('/api/action',{type:'start',packId:'visual-audit',limit:99},host);
 const seenInputs=new Set();
 const bounds=async(label)=>{let issues=await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect();return [...document.querySelectorAll('.question h1,.challenge-body,.answer-field,.tv-option,.picture-option,.open-answer,.answer-hero,.explanation,.reveal-answer-row,.question-footer,.reveal-header .next')].filter(el=>{const r=el.getBoundingClientRect();return r.top<panel.top-2||r.bottom>panel.bottom+2||r.left<panel.left-2||r.right>panel.right+2||el.scrollWidth>el.clientWidth+3||el.scrollHeight>el.clientHeight+Math.ceil(innerWidth*.007)}).map(el=>({class:el.className||el.tagName,rect:el.getBoundingClientRect().toJSON(),client:[el.clientWidth,el.clientHeight],scroll:[el.scrollWidth,el.scrollHeight],panel:panel.toJSON()}))});if(issues.length){await shot(tv,'debug-'+label.replaceAll(' ','-'));console.log(JSON.stringify(issues));}assert.deepEqual(issues,[],label+' — выход за границы');};
 for(let steps=0;steps<40;steps++){const s=await state();if(s.phase==='final')break;if(s.phase==='intro'){await request('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);continue;}
 const q=s.question,label=q.id==='odd-1'?'pictures':q.id==='plain-quiz'?'choice-plain':q.id==='long-quiz'?'choice-long':q.input;
 if(s.phase==='reveal'){await tv.locator('.question.reveal').waitFor();await bounds(label+' reveal');await shot(tv,'challenge-'+label+'-reveal');await request('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);continue;}
 seenInputs.add(label);await tv.locator('.question:not(.reveal)').waitFor();await bounds(label+' question');await shot(tv,'challenge-'+label);
 await phone.locator('.phone-question').waitFor();await shot(phone,'challenge-phone-'+label);
 const value=q.input==='choice'?0:q.input==='text'?'Ответ':q.input==='number'?1:q.input==='order'?q.options.map((_,i)=>i):[0];for(const p of players)await request('/api/action',{type:'answer',roundId:s.roundId,value},p.token);
 }
 assert.equal(seenInputs.size,8,'Проверены все механики и композиции');
 // Реальная сборка публичной библиотеки: те же ассеты, шрифты и адаптивность.
 await import('./build-pages.mjs');const catalogRoot=path.resolve('site');const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
 catalogServer=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),file=path.resolve(catalogRoot,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(catalogRoot+path.sep))throw Error('path');const bytes=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404);res.end();}});catalogServer.listen(0,'127.0.0.1');await once(catalogServer,'listening');const catalogUrl='http://127.0.0.1:'+catalogServer.address().port;
 for(const [w,h] of [[1440,950],[360,800]]){const catalog=await page(w,h);await catalog.goto(catalogUrl);await catalog.locator('.pack').waitFor();await shot(catalog,`15-catalog-${w}`);await catalog.close();}
 assert.deepEqual(failures,[],'Ошибки браузера');console.log(`Проверено экранов: ${shots.length}. Скриншоты: ${out}`);
}finally{await browser?.close();if(catalogServer)catalogServer.close();server.kill();if(server.exitCode===null)await once(server,'exit');await rm(data,{recursive:true,force:true});}
