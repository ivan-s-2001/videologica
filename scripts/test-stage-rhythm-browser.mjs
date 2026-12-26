import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const out='dist/stage-rhythm',formats=[[1920,1080],[1920,1200],[1280,720],[800,600],[2560,1080]],report=[];
const names=['Миша','Лера','Олег','Анна','Дима','Александр Александров','Длинное имя участника 7','Длинное имя участника 8'];
const long=(str,n)=>str.repeat(Math.ceil(n/str.length)).slice(0,n).trim();
const sentence='Это длинный вариант ответа, который должен оставаться хорошо читаемым на телевизоре даже с дивана; ';
const make=(n,stress=false)=>({id:'rhythm-'+n+(stress?'-long':''),mode:'logic',input:'choice',prompt:stress?long('Какой из этих вариантов лучше всего подходит для сегодняшнего праздника и почему именно он может оказаться правильным? ',220):'Что из этого пригодится для весёлого праздника?',options:Array.from({length:n},(_,i)=>stress?long((i+1)+'. '+sentence,132):['Новые настольные игры','Вечер кино и разговоров','Музыкальная пауза','Большая общая викторина','Весёлые командные задания','Короткий домашний квест'][i]),correct:0,rows:[],seconds:180,points:100,explanation:'Обсудите ответ вместе.'});
await mkdir(out,{recursive:true});
let browser;
try {
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{headless:true});
 for(const count of [5,8]){
  const data=await mkdtemp(path.join(tmpdir(),'vl-rhythm-')),server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
  let tv;
  try{
   const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
   const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
   const b=await api('/api/bootstrap'),host=b.hostToken;
   const state=async()=>{const r=await fetch(base+'/api/events?token='+host),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
   const questions=[make(2),make(3),make(4),make(5),make(6,true)];
   await api('/api/logic-editor',{version:1,id:'rhythm-demo',title:'Проверка сценического ритма',theme:'studio',items:questions},b.editorToken);
   tv=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});const errors=[];tv.on('pageerror',e=>errors.push(e.message));
   await tv.goto(base+'/?lobby=1');await tv.locator('.lobby').waitFor();
   const players=[];for(let i=0;i<count;i++)players.push(await api('/api/join',{code:b.code,name:names[i],avatar:16+i}));
   await tv.locator('.contestant').nth(count-1).waitFor();
   await api('/api/action',{type:'start',packId:'rhythm-demo'},host);
   for(let k=0;k<questions.length;k++){
    let s=await state();
    if(s.phase==='intro'){await tv.locator('.intro').waitFor();await api('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);}
    await tv.locator('.question:not(.reveal)').waitFor();
    s=await state();const q=questions.find(x=>x.id===s.question.id);assert(q,'Неизвестный вопрос');
    async function capture(reveal){
     for(const [w,h] of formats){
      await tv.setViewportSize({width:w,height:h});await tv.waitForFunction(count=>document.querySelectorAll('.roster .paper-rig.rig-active').length===count,count);await tv.evaluate(()=>document.fonts.ready);await tv.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const m=await tv.evaluate(()=>{
       const sel=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],box=e=>e.getBoundingClientRect();
       const panel=box(sel('.led')),title=box(sel('.question h1')),field=box(sel('.answer-field')),foot=box(sel('.question-footer,.reveal-toggle:not(.result-pagination *)')),cards=all('.tv-option'),rects=cards.map(box);
       const overflow=cards.flatMap((e,i)=>{const k=e.querySelector('strong'),r=box(k),p=rects[i];return r.bottom>p.bottom+1||r.top<p.top-1||k.scrollWidth>k.clientWidth+3||k.scrollHeight>k.clientHeight+3?[{i,text:k.innerText,rect:r.toJSON(),parent:p.toJSON()}]:[]});
       const desks=all('.roster .contestant .desk').map(e=>{const r=box(e),b=box(e.querySelector('b')),n=box(e.querySelector('span'));return {name:e.innerText,rect:r.toJSON(),score:b.toJSON(),label:n.toJSON(),bottomGap:innerHeight-Math.max(r.bottom,b.bottom),innerGap:r.bottom-b.bottom}});
       return {panel:panel.toJSON(),question:title.toJSON(),field:field.toJSON(),foot:foot.toJSON(),rows:rects.map(r=>r.toJSON()),gap:rects[1].top-rects[0].bottom,density:(rects.at(-1).bottom-rects[0].top)/(foot.top-title.bottom),overflow,desks,font:getComputedStyle(cards[0].querySelector('strong')).fontFamily};
      });
      const label=`${count}-players-${q.options.length}-answers-${reveal?'reveal':'question'}-${w}x${h}`;
      const first=m.rows[0],last=m.rows.at(-1);
      report.push({label,...m});
      if([1920,800].includes(w)&&(q.options.length===6||q.options.length===2))await tv.screenshot({path:path.join(out,label+'.png'),animations:'disabled'});
      assert(m.rows.length===q.options.length,label+' Количество');
      assert(m.rows.every((r,i)=>r.top>=m.panel.top-2&&r.bottom<=m.panel.bottom+2&&r.left>=m.panel.left-2&&r.right<=m.panel.right+2&&(i===0||r.top>=m.rows[i-1].bottom-1)),label+' Выход вариантов за сцену '+JSON.stringify(m));
      assert(last.bottom<=m.foot.top+1,label+' Варианты перекрывают нижнюю подпись '+JSON.stringify(m));
      assert(!m.overflow.length,label+' Текст обрезан '+JSON.stringify(m.overflow));
      assert(m.desks.every(d=>d.bottomGap>=3&&d.innerGap>=1&&d.score.right<=d.rect.right+1&&d.score.left>=d.rect.left-1),label+' Подпись или очки вне поля '+JSON.stringify(m.desks));
      if(!reveal&&w>=1280&&h>=720){
       assert(first.height>=Math.min(w,h*16/9)*.026,label+' Тонкая полоса '+first.height);
       assert(m.gap>=7&&m.gap<=23,label+' Неверный ритм '+m.gap);
       if(q.options.length>=5)assert(m.density>=.57,label+' Слишком мало места использовано: '+m.density);
      }
      assert(/Golos Text Variable/.test(m.font),label+' Шрифт ответа');
      assert(await tv.evaluate(()=>document.fonts.check('700 18px "Golos Text Variable"','Съешь ещё этих мягких французских булок')),'Кириллица');
     }
    }
    await capture(false);
    s=await state();const right=s.question.options.indexOf(q.options[q.correct]);
    for(let i=0;i<players.length;i++)await api('/api/action',{type:'answer',roundId:s.roundId,value:i===0?right:(right+1)%q.options.length},players[i].token);
    await tv.locator('.question.reveal').waitFor();
    await capture(true);
    s=await state();await api('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);
   }
   assert.deepEqual(errors,[]);
  }finally{await tv?.close();server.kill();await rm(data,{recursive:true,force:true})}
 }
 console.log(`Ритм эфира: ${report.length} сцен, 2–6 вариантов, 5/8 участников, 5 разрешений; кириллица и поля проверены.`);
}finally{await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser?.close()}
