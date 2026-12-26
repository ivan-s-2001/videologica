import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-avatar-')),out='dist/avatar';let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async()=>{const r=await fetch(base+'/api/events?token='+host),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const q={id:'one',mode:'logic',input:'choice',prompt:'Какой цвет у этого неба?',rows:[],options:['Синий','Зелёный'],correct:0,seconds:120,points:100,explanation:'Обычный ясный день.'};
 await api('/api/logic-editor',{version:1,id:'avatar-demo',title:'Проверка персонажа',items:[q]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true});await mkdir(out,{recursive:true});
 const issues=[];const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>issues.push(e.message));return p};
 const phone=await page(320,640),tv=await page(1366,768);await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 await phone.goto(base+'/join?room='+b.code);await phone.locator('#joinForm').waitFor();assert.equal(await phone.locator('[data-avatar="16"]').getAttribute('aria-pressed'),'true');assert.equal(await phone.locator('.avatar-choice:has(.paper-puppet)').count(),12);await phone.screenshot({path:out+'/00-paper-presets-320.png'});await phone.locator('[data-avatar="0"]').click();await phone.locator('#customizeAvatar').click();
 await phone.locator('#avatarDialog[open]').waitFor();assert.equal(await phone.locator('#avatarDialog select').count(),0);assert.equal(await phone.locator('[data-feature]').count(),44);await phone.waitForFunction(()=>document.querySelector('[data-feature=head] use')?.getBBox().width>0);await phone.locator('[data-feature=head][data-value=longCurly]').click();await phone.locator('[data-feature=accessory][data-value=glasses4]').click();await phone.locator('[data-feature=beard][data-value=full]').click();
 await phone.locator('[data-color=skin][data-value=d08b5b]').click();await phone.locator('[data-color=hair][data-value=c93305]').click();await phone.locator('[data-color=shirt][data-value="315b54"]').click();
 await phone.waitForFunction(()=>document.querySelector('#avatarPreview img')?.getAttribute('src')?.includes('hair=c93305')&&document.querySelector('#avatarPreview img')?.getAttribute('src')?.includes('shirt=315b54'));
 const expectLook={head:'longCurly',accessory:'glasses4',beard:'full',skin:'d08b5b',hair:'c93305',shirt:'315b54'};
 // Размеры реального диалога, прокрутка и закреплённые действия.
 const previewTop=await phone.locator('.avatar-preview').boundingBox();
 await phone.locator('.avatar-fields').evaluate(e=>e.scrollTop=e.scrollHeight);
 await phone.waitForTimeout(100);
 const previewBottom=await phone.locator('.avatar-preview').boundingBox();assert.equal(previewTop.y,previewBottom.y,'Предпросмотр должен оставаться видимым при выборе цветов');
 await phone.screenshot({path:out+'/01b-constructor-colors-320.png'});
 await phone.locator('.avatar-fields').evaluate(e=>e.scrollTop=0);await phone.waitForTimeout(150);
 assert(await phone.evaluate(()=>{const e=document.querySelector('#avatarDialog');return e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().width<=innerWidth&&e.getBoundingClientRect().height<=innerHeight}));
 await phone.screenshot({path:out+'/01-constructor-320.png'});
 await phone.locator('#avatarApply').click();await phone.locator('#avatarDialog').waitFor({state:'hidden'});
 assert.deepEqual(await phone.evaluate(()=>JSON.parse(sessionStorage.getItem('video-avatar-draft')).look),expectLook);
 await phone.reload();await phone.locator('#joinForm').waitFor();
 const avatarSrc=await phone.locator('[data-avatar="0"] img').getAttribute('src');assert(avatarSrc.includes('/api/avatar.svg?'));assert(avatarSrc.includes('head=longCurly'));
 await phone.locator('#customizeAvatar').click();assert.equal(await phone.locator('[data-feature=head][aria-pressed=true]').getAttribute('data-value'),'longCurly');await phone.locator('#avatarReset').click();assert.equal(await phone.locator('[data-feature=head][aria-pressed=true]').getAttribute('data-value'),'short1');await phone.locator('[data-feature=head][data-value=hatBeanie]').click();await phone.locator('[data-color=headwear][data-value="7d6598"]').click();await phone.waitForFunction(()=>document.querySelector('#avatarPreview img')?.getAttribute('src')?.includes('headwear=7d6598'));assert.match(await phone.locator('#avatarPreview img').getAttribute('src'),/head=hatBeanie/);await phone.locator('[data-feature=head][data-value=short2]').click();await phone.locator('[data-feature=head][data-value=longCurly]').click();await phone.waitForFunction(()=>document.querySelector('#avatarPreview img')?.getAttribute('src')?.includes('head=longCurly'));await phone.locator('#avatarCancel').click();assert.equal(await phone.locator('[data-avatar="0"] img').getAttribute('src'),avatarSrc);
 await phone.locator('#name').fill('Ваня');await phone.locator('#joinForm button.primary').click();await phone.locator('.wait').waitFor();let s=await state();const id=s.players[0].id,token=await phone.evaluate(()=>sessionStorage.getItem('video-player'));assert.deepEqual(s.players[0].look,expectLook);
 const paperPhone=await page(390,844);await paperPhone.goto(base+'/join?room='+b.code);await paperPhone.locator('#joinForm').waitFor();await paperPhone.locator('#name').fill('Бумажный герой');await paperPhone.locator('#joinForm button.primary').click();await paperPhone.locator('.wait .paper-puppet[src*=happy]').waitFor();const paperToken=await paperPhone.evaluate(()=>sessionStorage.getItem('video-player'));const paperPlayer=(await state()).players.find(p=>p.avatar===16);assert(paperPlayer);await paperPhone.screenshot({path:out+'/01c-paper-hero.png'});
 const waiting=await page(390,844);await waiting.goto(base+'/join?room='+b.code);await waiting.locator('#joinForm').waitFor({state:'attached'});if(await waiting.locator('#dismissResume').count())await waiting.locator('#dismissResume').click();await waiting.locator('#joinForm').waitFor();await waiting.locator('[data-avatar="1"]').click();
 const players=[];players.push(await api('/api/join',{code:b.code,name:'Игрок 1',avatar:1}));
 await waiting.waitForFunction(()=>document.querySelector('[data-avatar="1"]').disabled&&document.querySelector('#joinAvailability').textContent.includes('занят'));
 assert(await waiting.locator('#joinForm button.primary').isDisabled());await waiting.locator('[data-avatar="2"]').click();assert(!(await waiting.locator('#joinForm button.primary').isDisabled()));
 for(let i=2;i<7;i++)players.push(await api('/api/join',{code:b.code,name:'Игрок '+i,avatar:i}));
 await waiting.waitForFunction(()=>document.querySelector('#joinAvailability').textContent.includes('заполнена'));

 await tv.locator('.contestant').nth(7).waitFor();
 const current=()=>tv.locator(`[data-player="${id}"] img.puppet`),pose=async(p)=>{await current().waitFor();await tv.waitForFunction(([id,p])=>{const el=document.querySelector('[data-player="'+id+'"] img.puppet');return el?.getAttribute('src')?.includes('pose='+p)&&el.complete&&el.naturalWidth>0},[id,p]);const u=new URL(await current().getAttribute('src'),base);for(const [k,v] of Object.entries(expectLook))assert.equal(u.searchParams.get(k),v);};
 const paperPose=async p=>{await tv.waitForFunction(([id,p])=>{const el=document.querySelector('[data-player="'+id+'"] img.paper-puppet');return el?.getAttribute('src')?.endsWith('-'+p+'.webp')&&el.complete&&el.naturalWidth>0},[paperPlayer.id,p])};await paperPose('calm');await pose('idle');await tv.screenshot({path:out+'/02-lobby-8.png'});
 await api('/api/action',{type:'start',packId:'avatar-demo'},host);await waiting.waitForFunction(()=>document.querySelector('#joinAvailability').textContent.includes('началась'));s=await state();await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);await pose('think');await paperPose('thinking');s=await state();const right=s.question.options.indexOf('Синий');await api('/api/action',{type:'answer',roundId:s.roundId,value:right},token);await pose('ready');await api('/api/action',{type:'answer',roundId:s.roundId,value:(right+1)%2},paperToken);await paperPose('answered');
 for(const p of players)await api('/api/action',{type:'answer',roundId:s.roundId,value:(right+1)%2},p.token);await pose('cheer');await paperPose('sad');
 await tv.screenshot({path:out+'/03-reveal-hero.png'});await tv.setViewportSize({width:1920,height:1200});await tv.screenshot({path:out+'/03b-reveal-16-10.png'});await phone.reload();await phone.locator('.phone-score').waitFor();s=await state();assert.deepEqual(s.players[0].look,expectLook);await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);
 await tv.locator('.final').waitFor();await tv.locator('.rank .puppet[src*="head=longCurly"]').waitFor();await tv.screenshot({path:out+'/04-final-hero.png'});
 await api('/api/action',{type:'finish'},host);await pose('idle');assert.deepEqual((await state()).players[0].look,expectLook);
 // Недостоверные данные и лишние параметры не проходят на рендерер.
 const fake=await fetch(base+avatarSrc.replace('head=longCurly','head=%3Cscript%3E'));assert.equal(fake.status,400);
 assert.deepEqual(issues,[]);console.log('Конструктор 320px, предварительный просмотр, отмена, перезагрузка, 8 игроков и эмоциональные состояния пройдены.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
