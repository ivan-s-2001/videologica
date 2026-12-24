// Визуальный дымовой тест — реальные страницы и игровой сервер, без утверждения эталонов.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
const out=path.resolve('dist/visual-audit');
const data=await mkdtemp(path.join(tmpdir(),'videologica-audit-'));
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
let browser;const failures=[];const shots=[];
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
  const q=s.question;if(firstQuestion){firstQuestion=false;await tv.locator('.question:not(.reveal)').waitFor();await phone.locator('.phone-question').waitFor();await shot(tv,'08-tv-question');await shot(phone,'09-phone-question');const overlap=await tv.evaluate(()=>{const bottom=document.querySelector('.led').getBoundingClientRect().bottom;return [...document.querySelectorAll('.contestant .puppet')].filter(x=>x.getBoundingClientRect().top<bottom-1).length;});assert.equal(overlap,0,'Персонажи перекрывают область задания');}
  const value=q.input==='choice'?0:q.input==='text'?'Ответ':q.input==='number'?1:q.input==='order'?q.options.map((_,i)=>i):[0];for(const p of players)await request('/api/action',{type:'answer',roundId:s.roundId,value},p.token);
 }
 await tv.locator('.final').waitFor();await shot(tv,'12-tv-final');await phone.locator('.wait').waitFor();await shot(phone,'13-phone-final');assert.deepEqual(failures,[],'Ошибки браузера');console.log(`Проверено экранов: ${shots.length}. Скриншоты: ${out}`);
}finally{await browser?.close();server.kill();if(server.exitCode===null)await once(server,'exit');await rm(data,{recursive:true,force:true});}
