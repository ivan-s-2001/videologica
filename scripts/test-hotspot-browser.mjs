import {finishTestTie} from "./test-tie-helper.mjs";
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-hotspot-'));let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async(token=host)=>{const r=await fetch(base+'/api/events?token='+token),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true});
 const errors=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:w<400,reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));return p};
 const tv=await page(1920,1080),phone=await page(320,700),editor=await page(1366,900);await mkdir('dist/hotspot',{recursive:true});
 const shot=async(p,name)=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:'dist/hotspot/'+name+'.png'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' ширина')};
 const fractionalClick=async(p,selector,x,y)=>{const el=p.locator(selector);await el.scrollIntoViewIfNeeded();const r=await el.boundingBox();assert(r.width>0&&r.height>0);if(await p.evaluate(()=>navigator.maxTouchPoints)>0)await p.touchscreen.tap(r.x+r.width*x,r.y+r.height*y);else await p.mouse.click(r.x+r.width*x,r.y+r.height*y)};
 await editor.goto(base+'/editor');await editor.locator('#packTitle').fill('Найди деталь');
 // Создание с нуля: встроенная иллюстрация и клавиатура в редакторе.
 await editor.locator('#newBtn').click();await editor.locator('[data-scenario="rebus-choice"]').click();await editor.locator('#prompt').fill('Где находится верхушка ёлки?');await editor.locator('#manualScenario').evaluate(el=>el.open=true);await editor.locator('#inputType').selectOption('hotspot');await editor.locator('#explanation').fill('Отмечена верхушка.');
 await editor.locator('#spotAsset').click();await editor.locator('#assetSearch').fill('ёлка');await editor.locator('[data-asset="christmas-tree"]').click();await editor.locator('#editSpotMap img').waitFor();
 await fractionalClick(editor,'#editSpotMap img',.5,.1);await editor.locator('#editSpotMap').press('ArrowDown');assert(Math.abs(Number(await editor.locator('#spot-y').inputValue())-12)<1);
 await editor.locator('#spot-rx').fill('12');await editor.locator('#spot-ry').fill('10');await editor.locator('#spotApply').click();assert.equal(await editor.locator('#validation').textContent(),'✓ Задание готово');
 await shot(editor,'editor-illustration');
 // Второе задание: собственное широкое тестовое фото с разными областями и соотношением 2:1.
 await editor.locator('#newBtn').click();await editor.locator('[data-scenario="rebus-choice"]').click();await editor.locator('#prompt').fill('Где зелёный прямоугольник?');await editor.locator('#manualScenario').evaluate(el=>el.open=true);await editor.locator('#inputType').selectOption('hotspot');await editor.locator('#explanation').fill('Зелёный прямоугольник в нижней правой части.');
 const base64=await editor.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=320;const ctx=c.getContext('2d');ctx.fillStyle='#efe4cd';ctx.fillRect(0,0,640,320);ctx.fillStyle='#b64139';ctx.fillRect(40,40,120,100);ctx.fillStyle='#33715c';ctx.fillRect(400,180,160,100);ctx.fillStyle='#bda171';ctx.fillRect(260,30,120,60);return c.toDataURL('image/png').split(',')[1]});
 await editor.locator('#photoInput').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')});await editor.locator('#editSpotMap img').waitFor();
 await fractionalClick(editor,'#editSpotMap img',.75,.72);await editor.locator('#spot-rx').fill('12');await editor.locator('#spot-ry').fill('15');await editor.locator('#spotApply').click();assert.equal(await editor.locator('#validation').textContent(),'✓ Задание готово');await shot(editor,'editor-photo');
 await editor.reload();assert.equal(await editor.locator('#inputType').inputValue(),'hotspot');assert.equal(await editor.locator('#validation').textContent(),'✓ Задание готово');
 const dl=editor.waitForEvent('download');await editor.locator('#exportBtn').click();const saved=await dl;const pack=JSON.parse(await readFile(await saved.path(),'utf8'));assert.equal(pack.items.length,2);assert.equal(pack.items[0].rows[0][0],'@christmas-tree');assert(pack.items[1].rows[0][0].startsWith('data:image/webp;base64,'));assert(Math.abs(pack.items[1].hotspot.x-.75)<.02);assert(Math.abs(pack.items[1].hotspot.y-.72)<.02);
 await api('/api/logic-editor',pack,b.editorToken);const fetched=await api('/api/logic-editor?id='+pack.id,undefined,b.editorToken);assert.deepEqual(fetched.items.map(x=>x.hotspot),pack.items.map(x=>x.hotspot));
 await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 const players=[];for(let i=0;i<8;i++)players.push(await api('/api/join',{code:b.code,name:['Ваня','Наташа','Саша','Полина','Серёжа','Александр Александрович','Екатерина','Гость'][i],avatar:i}));
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await phone.locator('.wait').waitFor();
 await api('/api/action',{type:'start',packId:pack.id},host);
 for(const [i,original] of pack.items.entries()){let s=await state();if(s.phase==='intro'){await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);s=await state()}
 assert.equal(s.question.hotspot,undefined);await tv.locator('.question:not(.reveal)[data-input="hotspot"]').waitFor();await phone.locator('#spotMap img').waitFor();
 assert.equal(await tv.locator('.spot-target').count(),0);assert.equal(await phone.locator('.spot-target').count(),0);await shot(tv,'question-'+i);
 const ar=await phone.locator('#spotMap img').evaluate(img=>{const r=img.getBoundingClientRect(),p=img.parentElement.getBoundingClientRect();return {ratio:img.naturalWidth/img.naturalHeight,render:r.width/r.height,wrap:[Math.abs(p.width-r.width),Math.abs(p.height-r.height)]}});assert(Math.abs(ar.ratio-ar.render)<.02);assert(ar.wrap.every(x=>x<1));
 if(i===0){await phone.locator('#spotMap').press('ArrowUp');await phone.locator('.spot-adjust summary').click();await phone.locator('#spotX').fill(String(Math.round(original.hotspot.x*100)));await phone.locator('#spotY').fill(String(Math.round(original.hotspot.y*100)));await phone.locator('#spotSet').click()}else await fractionalClick(phone,'#spotMap img',original.hotspot.x,original.hotspot.y);
 await shot(phone,'phone-selected-'+i);await phone.locator('#submit').click();await phone.locator('.locked').waitFor();const mine=(await state(players[0].token)).mine;assert(Math.abs(mine.x-original.hotspot.x)<.02&&Math.abs(mine.y-original.hotspot.y)<.02);
 await phone.reload();await phone.locator('.locked').waitFor();for(const [j,p] of players.slice(1).entries())await api('/api/action',{type:'answer',roundId:s.roundId,value:j%2?{x:0,y:0}:original.hotspot},p.token);
 await tv.locator('.question.reveal').waitFor();await phone.locator('.spot-target').waitFor();await shot(tv,'reveal-'+i);await shot(phone,'phone-reveal-'+i);s=await state();assert.equal(s.players[0].result.correct,true);assert.equal(s.players[2].result.correct,false);assert.equal(s.question.hotspot.x,original.hotspot.x);
 assert.deepEqual(await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect();return [...document.querySelectorAll('.spot-stage,.spot-legend,.hotspot-map,.question h1,.explanation')].filter(e=>{const r=e.getBoundingClientRect();return r.top<panel.top-2||r.bottom>panel.bottom+2||r.left<panel.left-2||r.right>panel.right+2}).map(e=>e.className)}),[]);
 await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);
 }
 // Повторяем реальную домашнюю конфигурацию из пяти участников.
 await finishTestTie(base,host,players);await api('/api/action',{type:'finish'},host);await tv.locator('.lobby').waitFor();
 for(const p of (await state()).players.slice(5))await api('/api/action',{type:'remove',playerId:p.id},host);
 await api('/api/logic-editor',{...pack,id:'hotspot-five',items:[pack.items[1]]},b.editorToken);
 await api('/api/action',{type:'start',packId:'hotspot-five'},host);let five=await state();await api('/api/action',{type:'next',phase:five.phase,roundId:five.roundId},host);five=await state();
 await tv.locator('.question:not(.reveal)[data-input="hotspot"]').waitFor();await shot(tv,'question-five');
 for(const p of players.slice(0,5))await api('/api/action',{type:'answer',roundId:five.roundId,value:pack.items[1].hotspot},p.token);
 await tv.locator('.question.reveal').waitFor();await shot(tv,'reveal-five');assert.equal((await state()).players.length,5);
 await editor.locator('#newGame').click();await editor.locator('#fileImport').setInputFiles({name:'spot.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await editor.locator('#editSpotMap img').waitFor();assert.equal(await editor.locator('#validation').textContent(),'✓ Задание готово');
 assert.deepEqual(errors,[]);console.log('Hotspot: две формы изображения, 5 и 8 игроков, клавиатура, координаты, тайное раскрытие, повторный вход, редактор и JSON — проверено.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
