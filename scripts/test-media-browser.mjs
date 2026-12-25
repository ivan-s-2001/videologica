import {finishTestTie} from "./test-tie-helper.mjs";
import {chromium} from 'playwright';
import {spawn,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-media-'));let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async(token=host)=>{const r=await fetch(base+'/api/events?token='+token),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const q={id:'video-choice',mode:'logic',input:'choice',prompt:'Какой цвет был в самом начале?',rows:[[]],options:['Красный','Зелёный','Синий'],correct:0,explanation:'Обсудим после раскрытия.',seconds:60,points:100};
 const pack={version:1,id:'media-test',title:'Медиа-эфир',theme:'studio',items:[q,{...q,id:'photo-text',input:'text',prompt:'Что было на фотографиях?',options:[],acceptedTexts:['Фигуры']}]};
 // The visual-only test source is generated locally: no recordings or copyrighted assets.
 const filename=path.join(data,'Фрагмент.webm');
 const f=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-f','lavfi','-i','testsrc2=size=1280x720:rate=24','-t','5','-c:v','libvpx','-deadline','realtime','-cpu-used','7','-b:v','3M','-an',filename],{encoding:'utf8'});assert.equal(f.status,0,f.stderr);
 const clipFile=await readFile(filename);assert(clipFile.length>1500000&&clipFile.length<8*1024*1024,`Проверка больших черновиков: ${clipFile.length}`);
 browser=await chromium.launch({...(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--autoplay-policy=no-user-gesture-required','--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true,args:['--autoplay-policy=no-user-gesture-required']})});
 await mkdir('dist/media',{recursive:true});const errors=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));return p};
 const tv=await page(1920,1080),phone=await page(320,640),editor=await page(1440,900);
 await editor.goto(base+'/editor');await editor.locator('#fileImport').setInputFiles({name:'media.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await editor.locator('#prompt').waitFor();
 await editor.locator('#videoInput').setInputFiles(filename);
 await editor.locator('#clipStart').waitFor({timeout:20000});await editor.locator('#clipStart').fill('0.5');await editor.locator('#clipEnd').fill('2');
 await editor.locator('#clipEnd').blur(); // change commits valid trim values
 // Native input onchange renders form, so set the second field after the first commit.
 await editor.locator('#clipEnd').fill('2');await editor.locator('#clipEnd').press('Tab');
 const frame=editor.frameLocator('iframe[title="ТВ — настоящий игровой экран"]');await frame.locator('#clipPlay').waitFor();await frame.locator('#clipPlay').click();await frame.locator('#clipVideo').evaluate(v=>v.pause());
 await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Черновик сохранён');
 assert.deepEqual(JSON.parse(await editor.evaluate(()=>localStorage.getItem('videologica-editor-v1'))),{idb:true});
 await editor.reload();await editor.locator('#clipStart').waitFor();assert.equal(await editor.locator('#clipStart').inputValue(),'0.5');assert.equal(await editor.locator('#clipEnd').inputValue(),'2');
 await editor.screenshot({path:'dist/media/editor-video.png'});
 await editor.locator('[data-id="photo-text"]').click();
 const photos=await editor.evaluate(async()=>{let arr=[];for(let i=0;i<8;i++){const c=document.createElement('canvas');c.width=640;c.height=480;const ctx=c.getContext('2d');ctx.fillStyle=['#ee964b','#62a77d','#557fa9','#d6bf70'][i%4];ctx.fillRect(0,0,640,480);ctx.fillStyle='#fff9e8';ctx.beginPath();ctx.arc(320,230,110+i*4,0,2*Math.PI);ctx.fill();ctx.fillStyle='#203c3b';ctx.font='100px sans-serif';ctx.fillText(String(i+1),290,270);arr.push(c.toDataURL('image/png').split(',')[1])}return arr});
 await editor.locator('#photoInput').setInputFiles(photos.map((p,i)=>({name:`Фото ${i+1}.png`,mimeType:'image/png',buffer:Buffer.from(p,'base64')})));
 await editor.waitForFunction(()=>document.querySelectorAll('#hintRows .token img').length===8);
 assert(await editor.locator('#batchPhotos').isDisabled());await editor.screenshot({path:'dist/media/editor-photos.png'});
 await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Черновик сохранён');
 const download=editor.waitForEvent('download');await editor.locator('#exportBtn').click();const saved=await download;const exported=JSON.parse(await readFile(await saved.path(),'utf8'));
 assert.equal(exported.items[0].clip.start,.5);assert.equal(exported.items[0].clip.end,2);assert.equal(exported.items[1].rows.flat().filter(x=>x.startsWith('data:image/webp')).length,8);
 const imported=await page(1400,900);await imported.goto(base+'/editor');await imported.locator('#fileImport').setInputFiles({name:'from-export.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});await imported.locator('#clipStart').waitFor();assert.equal(await imported.locator('#clipEnd').inputValue(),'2');await imported.locator('[data-id="photo-text"]').click();assert.equal(await imported.locator('#hintRows .token img').count(),8);
 await editor.locator('#gameSave').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Набор сохранён в игре');
 const readback=await api('/api/logic-editor?id=media-test',undefined,b.editorToken);assert.deepEqual(readback.items[0].clip,exported.items[0].clip);assert.deepEqual(readback.items[1].rows,exported.items[1].rows.filter(r=>r.length));
 await tv.goto(base+'/?lobby=1');await tv.locator('.lobby').waitFor();
 const players=[];for(let i=0;i<8;i++)players.push(await api('/api/join',{code:b.code,name:'Игрок '+(i+1),avatar:i}));
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();
 await api('/api/action',{type:'start',packId:'media-test'},host);let s=await state();
 await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);await tv.locator('#clipVideo').waitFor();await phone.locator('.video-wait').waitFor();
 s=await state();assert.equal(s.phase,'media');assert.equal(s.deadline,null);assert.equal(s.question.correct,undefined);assert.equal(s.question.clip.data,undefined);assert.equal((await state(players[0].token)).question.clip,undefined);
 const denied=await fetch(base+'/api/action',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+players[0].token},body:JSON.stringify({type:'answer',roundId:s.roundId,value:0})});assert(!denied.ok);
 const clipURL=base+'/api/media/clip?round='+s.roundId+'&token=';
 assert.equal((await fetch(clipURL+players[0].token)).status,403);
 assert.equal((await fetch(clipURL+host,{headers:{Range:'bytes=0-31'}})).status,206);
 const elementBefore=await tv.locator('#clipVideo').elementHandle();await phone.locator('[data-scene-target="video"][data-scene-page="toggle"]').click();await tv.waitForFunction(()=>document.querySelector('#clipVideo').currentTime>.65);
 assert(await tv.evaluate(el=>document.querySelector('#clipVideo')===el,elementBefore),'Пульт не пересоздаёт проигрыватель');
 await phone.locator('[data-scene-target="video"][data-scene-page="toggle"]').click();await tv.waitForFunction(()=>document.querySelector('#clipVideo').paused);
 await phone.locator('[data-scene-target="video"][data-scene-page="restart"]').click();await tv.waitForFunction(()=>{const v=document.querySelector('#clipVideo');return !v.paused&&v.currentTime<1.6});
 await tv.waitForFunction(()=>{const v=document.querySelector('#clipVideo');return v.paused&&v.currentTime>=1.9&&v.currentTime<=2.1});
 await tv.screenshot({path:'dist/media/tv-video.png'});await phone.screenshot({path:'dist/media/phone-video-wait.png'});
 await tv.locator('#next').click();await phone.locator('.phone-question').waitFor();s=await state();assert.equal(s.phase,'question');assert(s.deadline-s.serverNow>57000);assert.equal(s.question.correct,undefined);
 for(const p of players)await api('/api/action',{type:'answer',roundId:s.roundId,value:s.question.options.indexOf('Красный')},p.token);
 await tv.locator('.question.reveal').waitFor();s=await state();assert.equal(s.players.every(p=>p.score===100),true);
 await tv.locator('#next').click();await tv.locator('.question:not(.reveal)').waitFor();s=await state();assert.equal(s.question.rows.flat().filter(x=>x.startsWith('!photo:')).length,8);
 assert.equal(JSON.stringify(s).includes('data:image/webp'),false);await tv.locator('.user-photo').first().waitFor();
 await tv.waitForFunction(()=>[...document.querySelectorAll('.user-photo')].every(x=>x.complete&&x.naturalWidth));await tv.screenshot({path:'dist/media/tv-photos.png'});
 await phone.locator('#toggleClues').click();assert.equal(await phone.locator('.user-photo').count(),8);await phone.waitForFunction(()=>[...document.querySelectorAll('.user-photo')].every(x=>x.complete&&x.naturalWidth));
 assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await phone.screenshot({path:'dist/media/phone-photos.png'});
 // Complete the second question with eight participants using text answers.
 for(const p of players)await api('/api/action',{type:'answer',roundId:s.roundId,value:'Фигуры'},p.token);
 s=await state();assert.equal(s.phase,'reveal');assert(s.players.every(p=>p.score===200));
 // Re-run the exact same media question with five participants and skip playback at the host's decision.
 await tv.locator('#next').click();await tv.locator('.tie-ready,.final').waitFor();await finishTestTie(base,host,players);await tv.locator('.final').waitFor();await tv.locator('#finish').click();await tv.locator('.lobby').waitFor();
 for(const p of players.slice(5))await api('/api/action',{type:'remove',playerId:p.id},host);
 await api('/api/action',{type:'start',packId:'media-test'},host);s=await state();await api('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);await tv.locator('#clipVideo').waitFor();s=await state();assert.equal(s.players.length,5);const forbidden=await fetch(base+'/api/action',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+players[1].token},body:JSON.stringify({type:'next',phase:s.phase,roundId:s.roundId})});assert(!forbidden.ok);await tv.locator('#next').click();await tv.locator('.question:not(.reveal)').waitFor();s=await state();for(const p of players.slice(0,5))await api('/api/action',{type:'answer',roundId:s.roundId,value:s.question.options.indexOf('Красный')},p.token);assert.equal((await state()).phase,'reveal');
 assert.deepEqual(errors,[]);console.log('Видео, фото, 8 игроков, черновик IndexedDB, локальный экспорт/импорт и диапазоны видео проверены.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
