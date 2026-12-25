import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const data=await mkdtemp(path.join(tmpdir(),'vl-responsive-')),out='dist/responsive';
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():''}`);return r.json()};
 const b=await api('/api/bootstrap'),host=b.hostToken;
 const state=async()=>{const r=await fetch(base+'/api/events?token='+host),reader=r.body.getReader(),dec=new TextDecoder();let text='';try{while(!text.includes('\n\n')){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split('\n')[0].slice(6))}finally{await reader.cancel()}};
 const q={id:'long',mode:'logic',input:'choice',prompt:'Какой из этих вариантов лучше всего подходит для сегодняшнего праздника и почему именно он может оказаться правильным? Выбери один вариант и объясни свой выбор остальным участникам после раскрытия.',options:['Придумать конкурс, в котором все смогут одновременно участвовать и никто не останется без дела','Собрать друзей вокруг телевизора и устроить весёлую игру на телефонах, не торопя игроков','Предложить каждому человеку свою задачу, чтобы он мог справиться с нею самостоятельно','Включить любимый фильм и попробовать отгадать, какая сцена будет показана следующей','Подготовить домашний квест с интересными новыми заданиями и дополнительными загадками','Устроить настоящую импровизацию, где нет готового ответа и участники сочиняют всё сами'],correct:1,rows:[],seconds:180,points:100,explanation:'Поговорите о том, что особенно понравилось компании.'};
 await api('/api/logic-editor',{version:1,id:'responsive-demo',title:'Проверка большого экрана',theme:'studio',items:[q]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{headless:true});
 const tv=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'}),errors=[],metrics=[];tv.on('pageerror',e=>errors.push(e.message));await mkdir(out,{recursive:true});
 await tv.goto(base+'/?lobby=1');await tv.locator('.lobby').waitFor();
 const players=[];for(const [i,name] of ['Миша','Лера','Олег','Анна','Дима','Александр Александров','Длинное имя участника 7','Длинное имя участника 8'].entries())players.push(await api('/api/join',{code:b.code,name,avatar:i}));
 await tv.locator('.contestant').nth(7).waitFor();
 const formats=[[1920,1080],[1920,1200],[1440,900],[1280,800],[1024,768],[2560,1080],[800,600]];
 async function capture(label){
  for(const [w,h] of formats){
   await tv.setViewportSize({width:w,height:h});await tv.evaluate(()=>document.fonts.ready);await tv.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const m=await tv.evaluate(()=>{
    const stage=document.querySelector('.studio'),r=stage.getBoundingClientRect(),panel=stage.querySelector('.led'),p=panel.getBoundingClientRect();
    const roster=stage.querySelector('.roster'),rr=roster?.getBoundingClientRect(),rs=roster&&getComputedStyle(roster,'::before');
    const bad=[...stage.querySelectorAll('.question h1,.tv-option,.picture-option,.question-footer,.reveal-header .next,.contestant,.rank,#finish,.join-board,.lobby-copy')].flatMap(e=>{
     const x=e.getBoundingClientRect();return x.width&&x.height&&(x.x<r.x-2||x.y<r.y-2||x.right>r.right+2||x.bottom>r.bottom+2)?[{element:e.className||e.tagName,rect:x.toJSON()}]:[];
    });
    const corner=[[1,1],[innerWidth-2,1],[1,innerHeight-2],[innerWidth-2,innerHeight-2]].every(([x,y])=>stage.contains(document.elementFromPoint(x,y)));
    return {stage:r.toJSON(),panel:p.toJSON(),width:innerWidth,height:innerHeight,background:getComputedStyle(stage).backgroundColor,overflow:document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight,corner,bad,players:stage.querySelectorAll('.contestant').length,desk:rr&&rs?{left:rr.left+parseFloat(rs.left),right:rr.right-parseFloat(rs.right)}:null,safeGap:{left:p.left,right:innerWidth-p.right}};
   });
   assert(Math.abs(m.stage.x)<.75&&Math.abs(m.stage.y)<.75&&Math.abs(m.stage.width-w)<.75&&Math.abs(m.stage.height-h)<.75,`Сцена: ${w}×${h} ${JSON.stringify(m)}`);
   assert(!m.overflow&&m.corner&&!m.bad.length,`${label}: ${w}×${h} ${JSON.stringify(m)}`);
   assert(Math.abs(m.safeGap.left-m.safeGap.right)<2,'Безопасная область симметрична');
   if(w/h>16/9)assert(m.panel.width<=h*16/9+2,'Сверхширокое окно не растягивает контент');
   if(m.desk&&label!=='final')assert(Math.abs(m.desk.left)<3&&Math.abs(m.desk.right-w)<3,'Подложка игроков без бокового обрыва');
   const shot=await tv.screenshot({path:path.join(out,`${label}-${w}x${h}.png`),animations:'disabled'});
   // Проверка реальных пикселей на восьми крайних точках: все они принадлежат
   // светлому фону выбранной темы, а не внешней чёрной маркировке/letterbox.
   const pixels=await tv.evaluate(async dataUrl=>{
    const im=new Image();im.src=dataUrl;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
    const w=im.width,h=im.height,points=[[2,2],[w-3,2],[2,h-3],[w-3,h-3],[Math.floor(w/2),2],[Math.floor(w/2),h-3],[2,Math.floor(h/2)],[w-3,Math.floor(h/2)]];
    return points.map(([x,y])=>[...g.getImageData(x,y,1,1).data]);
   },'data:image/png;base64,'+shot.toString('base64'));
   assert(pixels.every(([r,g,b,a])=>a===255&&Math.max(r,g,b)>130),`Чёрная полоса ${w}×${h}: ${JSON.stringify(pixels)}`);
   metrics.push({phase:label,resolution:[w,h],...m,pixels});
  }
 }
 await capture('01-lobby');
 await api('/api/action',{type:'start',packId:'responsive-demo'},host);
 await tv.locator('.intro').waitFor();
 let s=await state();await api('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);await tv.locator('.question:not(.reveal)').waitFor();
 await capture('02-question');
 const normal=metrics.find(x=>x.phase==='02-question'&&x.resolution[0]===1920&&x.resolution[1]===1080),taller=metrics.find(x=>x.phase==='02-question'&&x.resolution[0]===1920&&x.resolution[1]===1200);
 assert(taller.panel.height-normal.panel.height>110,'16:10 обязан предоставить дополнительную высоту самой игре');
 s=await state();const right=s.question.options.indexOf(q.options[q.correct]);
 for(let i=0;i<players.length;i++)await api('/api/action',{type:'answer',roundId:s.roundId,value:i===0?right:(right+1)%q.options.length},players[i].token);
 await tv.locator('.question.reveal').waitFor();await capture('03-reveal');
 s=await state();await api('/api/action',{type:'next',roundId:s.roundId,phase:s.phase},host);await tv.locator('.final').waitFor();await capture('04-final');
 assert.deepEqual(errors,[]);
 await writeFile(path.join(out,'metrics.json'),JSON.stringify(metrics,null,2));
 console.log(`Полный экран: ${metrics.length} снимка, ${formats.length} размеров, 8 игроков; 16:10 даёт +${Math.round(taller.panel.height-normal.panel.height)} px рабочей высоты, чёрные поля отсутствуют.`);
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
