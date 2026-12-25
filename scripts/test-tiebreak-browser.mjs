import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-tie-')),out='dist/tiebreak';let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()}};
 const req=async(url,body,token)=>{const r=await api(url,body,token);assert.equal(r.status,200,JSON.stringify(r.data));return r.data};
 const b=await req('/api/bootstrap'),host=b.hostToken;
 const state=async(token=host)=>{const r=await fetch(base+'/api/events?token='+token),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const q={id:'round',mode:'logic',input:'choice',prompt:'Какой из предметов используют для счёта времени?',rows:[],options:['Часы','Зонт'],correct:0,seconds:180,points:100,explanation:'Часы показывают время.'};
 await req('/api/logic-editor',{version:1,id:'tie-demo',title:'Решающий раунд',items:[q]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{headless:true});await mkdir(out,{recursive:true});
 const issues=[];const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>issues.push(e.message));return p};
 const tv=await page(1366,768),phone=await page(320,640),spectator=await page(390,844);
 await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 const players=[];const add=async i=>players.push(await req('/api/join',{code:b.code,name:['Миша','Лера','Олег','Анна','Дима','Александр Александров','Длинное имя участника 7','Длинное имя участника 8'][i],avatar:i}));
 for(let i=0;i<5;i++)await add(i);
 for(const [p,i] of [[phone,0],[spectator,4]]){await p.goto(base+'/join');await p.evaluate(token=>sessionStorage.setItem('video-player',token),players[i].token);await p.reload();await p.locator('.wait').waitFor()}
 const shot=async(name)=>{await tv.evaluate(()=>document.fonts.ready);await phone.evaluate(()=>document.fonts.ready);await tv.waitForTimeout(100);
  await tv.screenshot({path:out+'/'+name+'-tv.png'});await phone.screenshot({path:out+'/'+name+'-phone.png'});await spectator.screenshot({path:out+'/'+name+'-spectator.png'});
  const a=await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect();return [...document.querySelectorAll('.tie-ready h1,.tie-ready p,.tie-candidates,.tie-candidate,.tie-question h1,.tie-answer-invite,.tie-visual-stage,.tie-scatter,.tie-target-key,.tie-token,.tie-result-list,.tie-result,.tie-target,.tie-foot,.rank,#next,#finish')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&(r.top<panel.top-2||r.bottom>panel.bottom+2||r.left<panel.left-2||r.right>panel.right+2||e.scrollHeight>e.clientHeight+Math.ceil(innerWidth*.01)||e.scrollWidth>e.clientWidth+3)}).map(e=>({cls:String(e.className||e.tagName),r:e.getBoundingClientRect().toJSON(),client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight],panel:panel.toJSON()}))});
  assert.deepEqual(a,[],name+' границы');for(const p of [phone,spectator])assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' ширина телефона');
 };
 async function next(){const s=await state();await req('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);return state()}
 async function play(num,leaders){
  await req('/api/action',{type:'start',packId:'tie-demo'},host);await next();let s=await state(),normal=s.roundId;const truth=s.question.options.indexOf('Часы');
  for(let i=0;i<num;i++)await req('/api/action',{type:'answer',roundId:normal,value:i<leaders?truth:1-truth},players[i].token);
  await tv.locator('.reveal').waitFor();await next();await tv.locator('.tie-ready').waitFor();await phone.locator('.tie-phone').waitFor();await shot(num+'-01-ready');s=await state();assert.equal(s.tieBreak.leaders.length,leaders);assert.equal(s.tieBreak.target,undefined);
  await tv.locator('#next').click();await tv.locator('.tie-question').waitFor();await phone.locator('#answer').waitFor();s=await state();const rid=s.roundId;assert.equal(s.tieBreak.target,undefined);assert.equal(s.tieBreak.rows,undefined);assert.equal((await api('/api/action',{type:'answer',roundId:normal,value:0},players[0].token)).status,400);
  if(leaders<num){await spectator.getByRole('heading',{name:'Лидеры отвечают'}).waitFor();assert.equal((await api('/api/action',{type:'answer',roundId:rid,value:0},players[num-1].token)).status,400)}
  await shot(num+'-02-question');
  if(num===5){for(const [w,h] of [[1280,720],[1024,768],[1920,1200],[2560,1080]]){await tv.setViewportSize({width:w,height:h});await shot("geometry-"+w+"x"+h+"-tie");}await tv.setViewportSize({width:1366,height:768});}

  assert(s.tieBreak.visual&&s.tieBreak.board);assert.equal(s.tieBreak.board.objects.length,48);assert.equal((await state(players[0].token)).tieBreak.board,undefined);await tv.locator(".tie-scatter .tie-token").nth(47).waitFor();await tv.waitForFunction(()=>[...document.querySelectorAll(".tie-token img")].every(i=>i.complete&&i.naturalWidth));const target=s.tieBreak.board.objects.filter(x=>x.asset===s.tieBreak.board.goal).length,first=players[1];await req('/api/action',{type:'answer',roundId:rid,value:target+2},first.token);
  await phone.locator('#answer').fill(String(target-2));await phone.locator('#answerForm button.primary').click();await phone.locator('.locked').waitFor();
  await phone.reload();await phone.locator('.locked').waitFor();assert.equal((await state(players[0].token)).mine,target-2);assert.equal((await state(players[2].token)).mine,null);assert.equal((await api('/api/action',{type:'answer',roundId:rid,value:123},players[0].token)).status,400);
  for(let i=2;i<leaders;i++)await req('/api/action',{type:'answer',roundId:rid,value:target+100*(i+1)},players[i].token);
  await tv.locator('.tie-reveal').waitFor();await phone.getByText('Игровые очки не изменились.').waitFor();s=await state();assert.equal(s.winnerId,s.players[1].id);assert(s.tieBreak.rows[0].answer===target+2&&s.tieBreak.rows[0].order===1&&s.tieBreak.target===target);assert(s.players.filter(p=>p.score===100).length===leaders);await shot(num+'-03-reveal');await phone.locator('[data-scene-target="detail"][data-scene-page="details"]').click();await tv.locator(".tie-proof-scene").waitFor();assert.equal(await tv.locator(".tie-proof .is-target").count(),target);await shot(num+"-03-proof");await phone.locator('[data-scene-target="detail"][data-scene-page="answer"]').click();await tv.locator(".tie-reveal").waitFor();
  await tv.locator('#next').click();await tv.locator('.final').waitFor();s=await state();assert.equal(s.winnerId,s.players[1].id);assert.equal(s.winnerDecidedByTie,true);assert.equal(await tv.locator('.rank.winner').count(),1);assert.equal(await tv.locator('.rank.winner .rank-info b').textContent(),'Лера');await shot(num+'-04-final');
  await req('/api/action',{type:'finish'},host);await tv.locator('.lobby').waitFor();
 }
 await play(5,3);
 for(let i=5;i<8;i++)await add(i);
 await tv.setViewportSize({width:1920,height:1080});await play(8,8);
 assert.deepEqual(issues,[]);console.log('5 и 8 участников, равные очки и равная точность: реальный сервер, пульт лидера и наблюдателя, восстановление и единственный победитель.');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
