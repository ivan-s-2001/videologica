// Проверка телевизоров и телефонов на максимально длинных допустимых строках.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-stress-')), out='dist/stress';let browser;
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
try {
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async()=>{const r=await fetch(base+'/api/events?token='+host),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const long=(s,n)=>Array.from({length:Math.ceil(n/s.length)},()=>s).join('').slice(0,n).trim();
 const prompt=long('Какой из представленных вариантов наиболее точно описывает эту необычную ситуацию и помогает участникам найти правильное решение? ',240);
 const desc=long('После раскрытия обсуждаем ответ, слушаем мнения всех участников и читаем объяснение. ',500);
 const opts=Array.from({length:6},(_,i)=>long((i+1)+'. Очень длинный русский вариант ответа, который должен оставаться видимым полностью и не перекрывать соседние элементы. ',140));
 const common={mode:'logic',prompt,rows:[],options:opts,correct:1,explanation:desc,seconds:180,points:100};
 const q=(input,over={})=>({...common,id:'stress-'+input,input,...over});
 const pack={version:1,id:'stress',title:long('Большой эфир для отличной компании ',100),description:long('Содержательная игра с необычными загадками, сложными вопросами и длинным описанием. ',1000),theme:'studio',items:[
 q('choice',{rows:[['@open-book','@key']]}),q('multiple',{correctChoices:[0,1,2,3,4,5]}),q('order',{correctOrder:[5,4,3,2,1,0]}),q('match',{matchOptions:opts.map(x=>x.replace('вариант','элемент')),correctMatch:[0,1,2,3,4,5]}),q('poll',{points:0}),q('text',{options:[],acceptedTexts:[long('Очень длинный правильный ответ на этот вопрос. ',140)]}),q('number',{options:[],targetNumber:-999999999}),q('fill',{options:[],segments:Array.from({length:4},()=>long('Очень длинная часть предложения, которую придётся внимательно прочитать. ',160)),gaps:Array.from({length:3},()=>[long('правильная фраза ',60)])}),q('rating',{options:[],points:0}),q('hotspot',{options:[],rows:[['@open-book']],hotspot:{x:.5,y:.5,rx:.1,ry:.1}}),q('boolean',{options:['Верно','Неверно']})]};
 await api('/api/logic-editor',pack,b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true});await mkdir(out,{recursive:true});
 const errors=[],issues=[];const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));return p};
 const tv=await page(1366,768),phone=await page(320,640);await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 const players=[];for(let i=0;i<8;i++){players.push(await api('/api/join',{code:b.code,name:long('Александровна Константина ',22)+i,avatar:i}));}
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await phone.locator('.wait').waitFor();
 async function inspect(label){
  await tv.evaluate(()=>document.fonts.ready);await phone.evaluate(()=>document.fonts.ready);await tv.waitForTimeout(100);
  const a=await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect(),r=x=>x.getBoundingClientRect();return [...document.querySelectorAll('.question h1,.challenge-body,.answer-field,.tv-option,.match-column,.poll-line,.fill-stage,.spot-stage,.rating-stage,.open-answer,.answer-hero,.explanation, .reveal-answer-row,.question-footer,.reveal-header .next,.reveal-toggle,.detail-body,.reveal-answer-row>div,.fill-stage,.answer-hero>strong,.match-column>div')].filter(el=>{const z=r(el);return z.width&&z.height&&(z.top<panel.top-2||z.bottom>panel.bottom+2||z.left<panel.left-2||z.right>panel.right+2||el.scrollWidth>el.clientWidth+3||el.scrollHeight>el.clientHeight+5)}).map(el=>({cls:el.className||el.tagName,rect:[Math.round(r(el).top-panel.top),Math.round(r(el).bottom-panel.top)],height:Math.round(panel.height),scroll:[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]}))});
  const overlaps=await tv.evaluate(()=>[...document.querySelectorAll('.player-answer')].filter(el=>{const a=el.querySelector('span'),b=el.querySelector('.result-seal')??el.querySelector('small');return a.offsetTop+a.offsetHeight>b.offsetTop+1}).map(el=>el.textContent));if(overlaps.length)issues.push({label,overlaps});
  const badRoster=await tv.evaluate(()=>[...document.querySelectorAll('.answer-roster .contestant')].flatMap(c=>{const box=c.getBoundingClientRect(),r=c.querySelector('.desk').getBoundingClientRect(),note=c.querySelector('.player-answer').getBoundingClientRect(),tolerance=innerWidth*.008;return [r,note].filter(x=>x.left<box.left-tolerance||x.right>box.right+tolerance).map(x=>({name:c.querySelector('.desk span').textContent,delta:[x.left-box.left,x.right-box.right]}))}));if(badRoster.length)issues.push({label,badRoster});
  const p=await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(a.length||p)issues.push({label,tv:a,phone:p});await tv.screenshot({path:out+'/'+label+'-tv.png'});await phone.screenshot({path:out+'/'+label+'-phone.png'});
 }
 await api('/api/action',{type:'start',packId:pack.id},host);
 for(const original of pack.items){let s=await state();if(s.phase==='intro'){await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);s=await state()}const q=s.question;await tv.locator('.question:not(.reveal)[data-input="'+q.input+'"]').waitFor();await phone.locator('.phone-question[data-input="'+q.input+'"]').waitFor();await inspect(q.input+'-question');
 const value=q.input==='match'?original.correctMatch.map(i=>q.matchOptions.indexOf(original.matchOptions[i])):q.input==='fill'?original.gaps.map(g=>g[0]):q.input==='rating'?4:q.input==='text'?original.acceptedTexts[0]:q.input==='number'?-999999999:q.input==='hotspot'?{x:.5,y:.5}:q.input==='order'?original.correctOrder.map(i=>q.options.indexOf(original.options[i])):q.input==='multiple'?original.correctChoices.map(i=>q.options.indexOf(original.options[i])):0;
 for(const p of players)await api('/api/action',{type:'answer',roundId:s.roundId,value},p.token);await tv.locator('.question.reveal').waitFor();await inspect(q.input+'-reveal');if(await tv.locator('#revealDetails').count()){
  await tv.locator('#revealDetails').click();await tv.locator('.reveal-details').waitFor();
  await inspect(q.input+'-details');assert.equal(await tv.locator('.explanation').textContent(),original.explanation);
  if(q.input!=='hotspot'){
   const names=new Set();
   for(let page=0;page<8;page++){
    for(const card of await tv.locator('.result-card').all()){
     const name=await card.locator('.result-copy header b').textContent();
     assert(!names.has(name),'Игрок не должен дублироваться между страницами');names.add(name);
     const answer=await card.locator('.result-copy>span').textContent();
     assert(answer.length>0,'Полный ответ присутствует');
     if(q.input==='text')assert.equal(answer,original.acceptedTexts[0]);
     if(q.input==='order')assert.equal(answer,original.correctOrder.map(i=>original.options[i]).join(' → '));
    }
    const next=tv.locator('#nextResults');
    if(!await next.count()||await next.isDisabled())break;
    await next.click();await inspect(q.input+'-details-page-'+(page+2));
   }assert.equal(names.size,8,'Все восемь ответов доступны');
  }
  await tv.locator('#revealDetails').click();await tv.locator('.reveal-split').waitFor();
 }s=await state();await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);
 }
 console.log(JSON.stringify({issues,errors},null,2));assert.deepEqual(errors,[]);if(issues.length)process.exitCode=1;else console.log('Стресс-состояния всех 11 механизмов и дополнительных кадров разбора пройдены');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
