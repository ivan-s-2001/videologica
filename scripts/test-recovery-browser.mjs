import {finishTestTie} from "./test-tie-helper.mjs";
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-recovery-')),out='dist/recovery';let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async()=>{const r=await fetch(base+'/api/events?token='+host),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const q={id:'one',mode:'logic',input:'text',prompt:'Как называется столица России?',rows:[],options:[],correct:0,acceptedTexts:['Москва'],seconds:180,points:100,explanation:'Москва — столица России.'};
 await api('/api/logic-editor',{version:1,id:'recovery-demo',title:'Проверка восстановления',items:[q]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true});await mkdir(out,{recursive:true});
 const issues=[];const context=await browser.newContext({viewport:{width:320,height:640},reducedMotion:'reduce'});const page=async()=>{const p=await context.newPage();p.on('pageerror',e=>issues.push(e.message));return p};
 const phone=await page();await phone.goto(base+'/join?room='+b.code);await phone.locator('#joinForm').waitFor();
 await phone.locator('#name').fill('Ваня');await phone.locator('[data-avatar="0"]').click();await phone.locator('#joinForm button.primary').click();await phone.locator('.wait').waitFor();
 const token=await phone.evaluate(()=>sessionStorage.getItem('video-player')),record=await phone.evaluate(()=>localStorage.getItem('video-player-resume-v1'));assert(record);const me=JSON.parse(record);
 const peers=[];for(let i=1;i<5;i++)peers.push(await api('/api/join',{code:b.code,name:'Игрок '+i,avatar:i}));
 await api('/api/action',{type:'start',packId:'recovery-demo'},host);let s=await state();await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);await phone.locator('#answer').waitFor();await phone.locator('#answer').fill('Москва');
 await phone.route('**/api/action',route=>route.abort('failed'));await phone.locator('#answerForm button.primary').click();await phone.locator('.notice').waitFor();assert.equal(await phone.locator('#answer').inputValue(),'Москва');assert.match(await phone.locator('.notice').textContent(),/Нет связи/);await phone.unroute('**/api/action');
 await phone.locator('#answerForm button.primary').click();await phone.locator('.locked').waitFor();
 // Закрытие страницы не обнуляет серверный ответ. Новая вкладка не подключается автоматически.
 await phone.goto('about:blank');const reopened=await page();await reopened.goto(base+'/join?room='+b.code);await reopened.locator('#resumeCard').waitFor();assert.equal(await reopened.evaluate(()=>sessionStorage.getItem('video-player')),null);assert.match(await reopened.locator('#resumeCard strong').textContent(),/Ваня/);
 await reopened.screenshot({path:out+'/01-return-card.png'});assert(await reopened.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // SSE временно недоступен: серверная проверка сессии работает, пульт не создаёт второго игрока.
 await reopened.route('**/api/events?*',r=>r.abort('failed'));await reopened.locator('#resumePlayer').click();await reopened.locator('.loading').waitFor();await reopened.unroute('**/api/events?*');await reopened.locator('.locked').waitFor({timeout:20000});
 assert.equal(await reopened.evaluate(()=>sessionStorage.getItem('video-player')),token);s=await state();assert.equal(s.players.length,5);assert(s.players.find(p=>p.id===me.id).done);
 await reopened.screenshot({path:out+'/02-return-to-answer.png'});
 for(const p of peers)await api('/api/action',{type:'answer',roundId:s.roundId,value:'Москва'},p.token);await reopened.locator('.phone-score').waitFor();s=await state();assert.equal(s.players.find(p=>p.id===me.id).score,100);
 // Чужой QR-код не предлагает восстановить локального участника.
 const staleQr=await page();await staleQr.goto(base+'/join?room=ABCDEF');await staleQr.locator('#joinForm').waitFor();assert.equal(await staleQr.locator('#resumeCard').count(),0);
 s=await state();await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);await finishTestTie(base,host,[{id:me.id,token},...peers]);await api('/api/action',{type:'finish'},host);
 await api('/api/action',{type:'remove',playerId:me.id},host);await reopened.locator('#joinForm').waitFor();assert.equal(await reopened.evaluate(()=>localStorage.getItem('video-player-resume-v1')),null);
 // Даже если браузер сохранил старую запись при закрытом экране, сервер не подтверждает её.
 await staleQr.evaluate(record=>localStorage.setItem('video-player-resume-v1',record),record);await staleQr.goto(base+'/join?room='+b.code);await staleQr.locator('#joinForm').waitFor();assert.equal(await staleQr.locator('#resumeCard').count(),0);assert.equal(await staleQr.evaluate(()=>localStorage.getItem('video-player-resume-v1')),null);
 await staleQr.locator('#name').fill('Новый игрок');await staleQr.locator('#joinForm button.primary').click();await staleQr.locator('.wait').waitFor();
 staleQr.once('dialog',d=>d.accept());await staleQr.locator('#leaveRoom').click();await staleQr.locator('#joinForm').waitFor();assert.match(await staleQr.locator('#joinError').textContent(),/вышли/);assert.equal(await staleQr.evaluate(()=>localStorage.getItem('video-player-resume-v1')),null);assert.equal((await state()).players.length,4);assert.equal(await staleQr.locator('#name').inputValue(),'Новый игрок');
 assert.deepEqual(issues,[]);console.log('Повторное открытие, явное восстановление, потеря SSE, ответ и итог, чужой QR и устаревшие токены проверены.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
