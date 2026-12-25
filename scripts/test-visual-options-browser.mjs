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

 const q={id:'picture-few',mode:'logic',input:'choice',prompt:'Какой из этих кадров нужен?',rows:[[]],options:['Кадр 1','Кадр 2'],visualOptions:[null,null],correct:0,explanation:'Объяснение',seconds:60,points:100};
 const pack={version:1,id:'visual-test',title:'Изображения в ответах',theme:'studio',items:[q,{...q,id:'picture-many',input:'multiple',correctChoices:[0]},{...q,id:'picture-order',input:'order',correctOrder:[0,1]},{...q,id:'picture-four'},{...q,id:'picture-five'}]};
 browser=await chromium.launch({...(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true})});
 await mkdir('dist/visual-options',{recursive:true});const errors=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));return p};
 const tv=await page(1920,1080),phone=await page(320,640),editor=await page(1440,900);
 await editor.goto(base+'/editor');await editor.locator('#fileImport').setInputFiles({name:'visual.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await editor.locator('#visualUpload').waitFor();
 const photos=await editor.evaluate(()=>Array.from({length:6},(_,i)=>{const c=document.createElement('canvas');c.width=640;c.height=480;const ctx=c.getContext('2d');ctx.fillStyle=['#ee964b','#62a77d','#557fa9','#d6bf70'][i%4];ctx.fillRect(0,0,640,480);ctx.fillStyle='#fff9e8';ctx.beginPath();ctx.arc(320,230,110+i*4,0,2*Math.PI);ctx.fill();ctx.fillStyle='#203c3b';ctx.font='100px sans-serif';ctx.fillText(String(i+1),290,270);return c.toDataURL('image/png').split(',')[1]}));
 for(const [id,n] of [['picture-few',2],['picture-many',6],['picture-order',3],['picture-four',4],['picture-five',5]]){
  await editor.locator('[data-id="'+id+'"]').click();await editor.locator('#visualUpload').click();await editor.locator('#photoInput').setInputFiles(photos.slice(0,n).map((p,i)=>({name:'Фото '+i+'.png',mimeType:'image/png',buffer:Buffer.from(p,'base64')})));
  await editor.waitForFunction(count=>document.querySelectorAll('.visual-edit-art img').length===count,n);
  if(id==='picture-many'){await editor.locator('[name=correct][value="2"]').check();await editor.locator('[data-vremove="1"]').click();assert.equal(await editor.locator('[name=correct][value="1"]').isChecked(),true);await editor.locator('#visualUpload').click();await editor.locator('#photoInput').setInputFiles({name:'Фото 6.png',mimeType:'image/png',buffer:Buffer.from(photos[5],'base64')});await editor.waitForFunction(()=>document.querySelectorAll('.visual-edit-art img').length===6);}
  if(id==='picture-order'){await editor.locator('[data-order="2,-1"]').click();await editor.locator('[data-order="1,-1"]').click();}
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Черновик сохранён');
  await editor.screenshot({path:'dist/visual-options/editor-'+id+'.png'});
 }
 const frame=editor.frameLocator('iframe[title="ТВ — настоящий игровой экран"]');await frame.locator('.visual-options .picture-option').first().waitFor();
 await editor.reload();await editor.locator('.visual-edit-art img').first().waitFor();assert.equal(await editor.locator('.visual-edit-art img').count(),5);
 const download=editor.waitForEvent('download');await editor.locator('#exportBtn').click();const saved=await download;const exported=JSON.parse(await readFile(await saved.path(),'utf8'));
 assert.equal(exported.items[0].visualOptions.length,2);assert.equal(exported.items[1].visualOptions.length,6);assert.deepEqual(exported.items[2].correctOrder,[2,0,1]);
 await editor.locator('#gameSave').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Набор сохранён в игре');
 const readback=await api('/api/logic-editor?id=visual-test',undefined,b.editorToken);assert.deepEqual(readback.items.map(x=>x.visualOptions),exported.items.map(x=>x.visualOptions));
 await tv.goto(base+'/?lobby=1');await tv.locator('.lobby').waitFor();const players=[];for(let i=0;i<8;i++)players.push(await api('/api/join',{code:b.code,name:'Игрок '+(i+1),avatar:i}));
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await api('/api/action',{type:'start',packId:'visual-test'},host);let s=await state();
 await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);
 for(let i=0;i<5;i++){
  await phone.locator('.phone-question .visual-options button').first().waitFor();await tv.locator('.question:not(.reveal) .visual-options .picture-option').first().waitFor();await tv.locator('.question:not(.reveal) .question-footer').waitFor();
  s=await state();const orig=exported.items.find(x=>x.id===s.question.id),q=s.question;
  assert.equal(q.visualOptions.length,orig.visualOptions.length);assert.equal(q.correct,undefined);assert(!JSON.stringify(s).includes('data:image/webp'));
  await tv.waitForFunction(()=>[...document.querySelectorAll('.visual-options img')].every(x=>x.complete&&x.naturalWidth));
  await phone.waitForFunction(()=>[...document.querySelectorAll('.visual-options img')].every(x=>x.complete&&x.naturalWidth));
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert(await tv.evaluate(()=>{const q=document.querySelector('.question h1').getBoundingClientRect(),footer=document.querySelector('.question-footer').getBoundingClientRect();return [...document.querySelectorAll('.visual-options .picture-option')].every(e=>{const r=e.getBoundingClientRect();return r.top>=q.bottom-2&&r.bottom<=footer.top+2;})}),'TV picture options overlap title or footer');
  if([4,5].includes(q.options.length)){
   assert(await tv.evaluate(()=>{const grid=document.querySelector('.visual-options').getBoundingClientRect(),cards=[...document.querySelectorAll('.visual-options .picture-option')].map(e=>e.getBoundingClientRect()),first=cards.filter(r=>Math.abs(r.top-cards[0].top)<8),last=cards.filter(r=>Math.abs(r.top-cards.at(-1).top)<8);return first.length===(cards.length===4?2:3)&&last.length===2&&Math.abs((last[0].left+last.at(-1).right)/2-(grid.left+grid.right)/2)<5}),'4/5: ряды визуальных ответов не сбалансированы');
  }
  await tv.screenshot({path:'dist/visual-options/tv-'+q.id+'.png'});await phone.screenshot({path:'dist/visual-options/phone-'+q.input+'.png'});
  for(let n=0;n<q.options.length;n++){const resp=await fetch(base+'/api/media/photo?round='+s.roundId+'&row=6&col='+n+'&token='+players[0].token);assert(resp.ok);assert.equal(Buffer.from(await resp.arrayBuffer()).toString('base64'),orig.visualOptions[orig.options.indexOf(q.options[n])].split(',')[1]);}
  const indices=q.input==='choice'?[orig.correct]:q.input==='multiple'?orig.correctChoices:orig.correctOrder;const actual=indices.map(v=>q.options.indexOf(orig.options[v]));
  for(const idx of actual)await phone.locator('[data-opt="'+idx+'"]').click();if(q.input!=='choice')await phone.locator('#submit').click();
  for(const p of players.slice(1))await api('/api/action',{type:'answer',roundId:s.roundId,value:q.input==='choice'?actual[0]:actual},p.token);
  await tv.locator('.question.reveal').waitFor();s=await state();assert.equal(s.players.every(p=>p.result.correct),true);
  if(q.input==='order')assert.deepEqual((await tv.locator('.visual-options .picture-option strong').allTextContents()).map(x=>x.split(' · ').at(-1)),actual.map(idx=>/^Кадр [1-9]\d*$/.test(q.options[idx])?"Кадр":q.options[idx]));
  await tv.screenshot({path:'dist/visual-options/reveal-'+q.input+'.png'});
  const previous=s.roundId;await tv.locator('#next').click();
  await tv.waitForFunction(()=>!document.querySelector('.question.reveal'),undefined,{timeout:8000});
  const advanced=await state();assert.notEqual(advanced.roundId,previous,'Следующий раунд имеет новый ID');
 }
 assert.deepEqual(errors,[]);console.log('Визуальный выбор 2–6 изображений, порядок, 8 игроков, удаление, экспорт и пульт 320px проверены.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
