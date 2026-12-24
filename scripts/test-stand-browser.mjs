import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm,readdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
const data=await mkdtemp(path.join(tmpdir(),'videologica-stand-'));
const out=path.resolve('dist/stand');await mkdir(out,{recursive:true});
await writeFile(path.join(data,'games.json'),'НЕ ТРОГАТЬ');
const server=spawn(process.execPath,['src/server.mjs','--test-mode','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('Стенд не запустился')),10000);server.stdout.on('data',d=>{buf+=d;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});server.once('exit',code=>reject(Error('Сервер завершился: '+code)))});
 assert.equal(await new Promise((resolve,reject)=>http.get(base+'/test',{headers:{Host:'untrusted.example'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject)),403);
 const boot=await (await fetch(base+'/api/bootstrap')).json();assert.deepEqual(boot.addresses,[]);assert.equal((await (await fetch(base+'/api/lobby')).json()).testMode,true);
 const demo=await(await fetch(base+'/api/logic-editor?id=videologica-studio-demo',{headers:{Authorization:'Bearer '+boot.editorToken}})).json();
 const put=await fetch(base+'/api/logic-editor',{method:'POST',headers:{Authorization:'Bearer '+boot.editorToken,'Content-Type':'application/json'},body:JSON.stringify({...demo,id:'stand-copy',title:'Только в тесте'})});assert.equal(put.status,200);
 assert.deepEqual(await readdir(data),['games.json']);assert.equal(await readFile(path.join(data,'games.json'),'utf8'),'НЕ ТРОГАТЬ');
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/test');await page.locator('iframe').nth(5).waitFor();
 const tv=page.frameLocator('iframe').nth(0),phones=Array.from({length:5},(_,i)=>page.frameLocator('iframe').nth(i+1));
 await tv.locator('.lobby').waitFor();
 for(let i=0;i<5;i++){const f=phones[i];await f.locator('#joinForm').waitFor();await f.locator('#name').fill('Игрок '+(i+1));await f.locator('[data-avatar="'+i+'"]').click();await f.locator('#joinForm .primary').click();await f.locator('.wait').waitFor()}
 await tv.locator('.contestant').nth(4).waitFor();
 async function fit(){const sizes=await page.locator('iframe').evaluateAll(fs=>fs.map(f=>({width:Number(f.width),height:Number(f.height),rect:f.getBoundingClientRect().toJSON()})));for(let i=0;i<6;i++){const s=sizes[i],want=i===0?[1920,1080]:[390,844];assert.deepEqual(await [tv,...phones][i].locator("html").evaluate(()=>[innerWidth,innerHeight]),want);assert.deepEqual([s.width,s.height],want);assert(s.rect.width>100&&s.rect.height>100);assert(s.rect.x>=0&&s.rect.right<=await page.evaluate(()=>innerWidth)+1);assert(s.rect.bottom<=await page.evaluate(()=>innerHeight)+1)}assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 await fit();for(const f of [tv,...phones])await f.locator("img").evaluateAll(imgs=>Promise.all(imgs.map(x=>x.decode().catch(()=>{}))));await page.screenshot({path:path.join(out,'01-stand-lobby.png')});
 // Перезагрузка общего стенда не объединяет пять сессий.
 await page.reload({waitUntil:"domcontentloaded"});for(const f of phones)await f.locator('.wait').waitFor();await tv.locator('.contestant').nth(4).waitFor();assert.equal(await tv.locator('.contestant').count(),5);
 await tv.locator('#start').click();await tv.locator('.intro').waitFor();await tv.locator('#next').click();await tv.locator('.question:not(.reveal)').waitFor();
 for(const f of phones){await f.locator('[data-opt]').first().click();const confirm=f.locator('#submitAnswer');if(await confirm.count())await confirm.click();}
 await tv.locator('.reveal').waitFor({timeout:40000});await page.screenshot({path:path.join(out,'02-stand-reveal.png')});
 await page.setViewportSize({width:1366,height:768});await page.waitForTimeout(150);await fit();await page.screenshot({path:path.join(out,'03-stand-1366.png')});
 assert.deepEqual(errors,[]);console.log('Шесть настоящих окон, пять независимых игроков, безопасная перезагрузка, ответ и итог; 1920×1080 и 1366×768.');
}finally{await browser?.close();server.kill();await new Promise(r=>{if(server.exitCode!==null)r();else server.once('exit',r)});await rm(data,{recursive:true,force:true})}
