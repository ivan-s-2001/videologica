// Проверка телевизоров и телефонов на максимально длинных допустимых строках.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const data=await mkdtemp(path.join(tmpdir(),'vl-clues-')), out='dist/clues';let browser;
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
 const images=Array.from({length:6},()=>Array.from({length:12},(_,i)=>i%2?'@open-book':'@gem-stone'));
 const texts=Array.from({length:6},(_,r)=>Array.from({length:12},(_,i)=>i%2?'@key':long('Подсказка '+r+'-'+i+': длинный русский текст, который необходимо полностью прочитать. ',100)));
 const pack={version:1,id:'stress',title:'Проверка плотности материала',description:'Двенадцать подсказок на строку',theme:'studio',items:[q('choice',{id:'images',rows:images}),q('text',{id:'texts',options:[],correct:0,rows:texts,acceptedTexts:['ответ']}),q('multiple',{id:'long-mixed',rows:[texts[0]],correctChoices:[0,1]})]};
 await api('/api/logic-editor',pack,b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--single-process','--disable-gpu']}:{headless:true});await mkdir(out,{recursive:true});
 const errors=[],issues=[];const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(e.message));return p};
 const tv=await page(1366,768),phone=await page(320,640);await tv.goto(base+"/?lobby=1");await tv.locator('.lobby').waitFor();
 const players=[];for(let i=0;i<8;i++){players.push(await api('/api/join',{code:b.code,name:long('Александровна Константина ',22)+i,avatar:i}));}
 await phone.goto(base+'/join');await phone.evaluate(token=>sessionStorage.setItem('video-player',token),players[0].token);await phone.reload();await phone.locator('.wait').waitFor();
 async function inspect(label){
  await tv.evaluate(()=>document.fonts.ready);await phone.evaluate(()=>document.fonts.ready);await tv.waitForTimeout(100);
  const a=await tv.evaluate(()=>{const panel=document.querySelector('.led').getBoundingClientRect(),r=x=>x.getBoundingClientRect();return [...document.querySelectorAll('.question h1,.challenge-art,.clue-line,.clue-token,.clue-navigation,.challenge-body,.answer-field,.tv-option,.match-column,.poll-line,.fill-stage,.spot-stage,.rating-stage,.open-answer,.answer-hero,.explanation, .reveal-answer-row,.question-footer,.reveal-header .next,.reveal-toggle,.detail-body,.reveal-answer-row>div,.fill-stage,.answer-hero>strong,.match-column>div')].filter(el=>{const z=r(el);return z.width&&z.height&&(z.top<panel.top-2||z.bottom>panel.bottom+2||z.left<panel.left-2||z.right>panel.right+2||el.scrollWidth>el.clientWidth+3||el.scrollHeight>el.clientHeight+5)}).map(el=>({cls:el.className||el.tagName,rect:[Math.round(r(el).top-panel.top),Math.round(r(el).bottom-panel.top)],height:Math.round(panel.height),scroll:[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]}))});
  const layers=await tv.evaluate(()=>{const bounds=s=>document.querySelector(s)?.getBoundingClientRect();const h=bounds('.question h1'),art=bounds('.challenge-art'),answer=bounds('.answer-field,.open-answer,.answer-hero'),footer=bounds('.question-footer'),body=bounds('.challenge-body');let bad=[];if(h&&art&&h.bottom>art.top+2)bad.push('заголовок/подсказки');if(art&&answer&&art.bottom>answer.top+2&&art.right>answer.left+2&&answer.right>art.left+2&&answer.bottom>art.top+2)bad.push('подсказки/ответ');if(body&&footer&&body.bottom>footer.top+2)bad.push('ответ/статус');return bad});
  const p=await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(a.length||p||layers.length)issues.push({label,tv:a,phone:p,layers});await tv.screenshot({path:out+'/'+label+'-tv.png'});await phone.screenshot({path:out+'/'+label+'-phone.png'});
 }
 await api('/api/action',{type:'start',packId:pack.id},host);
 for(const original of pack.items){let s=await state();if(s.phase==='intro'){await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);s=await state()}const q=s.question;await tv.locator('.question:not(.reveal)[data-input="'+q.input+'"]').waitFor();await phone.locator('.phone-question[data-input="'+q.input+'"]').waitFor();
 await phone.locator('#toggleClues').click();assert.equal(await phone.locator('.phone .clue-token').count(),original.rows.flat().length);
 const seen=[];for(let i=0;i<100;i++){
  const positions=await tv.locator('.challenge-art .clue-token').evaluateAll(nodes=>nodes.map(el=>el.dataset.cluePosition));seen.push(...positions);
  await inspect(original.id+'-page-'+i);
  if(await tv.locator('#nextClues').isDisabled())break;
  const before=await tv.locator('.clue-navigation span').textContent();await tv.locator('#nextClues').click();await tv.waitForFunction(old=>document.querySelector('.clue-navigation span')?.textContent!==old,before);
 }
 assert.deepEqual(seen,original.rows.flatMap((r,i)=>r.map((_,j)=>i+':'+j)));
 while(!(await tv.locator('#prevClues').isDisabled())){const before=await tv.locator('.clue-navigation span').textContent();await tv.locator('#prevClues').click();await tv.waitForFunction(old=>document.querySelector('.clue-navigation span')?.textContent!==old,before);}
 await phone.locator('#toggleClues').click();
 const value=q.input==='text'?'ответ':q.input==='multiple'?[0,1]:0;for(const p of players)await api('/api/action',{type:'answer',roundId:s.roundId,value},p.token);await tv.locator('.question.reveal').waitFor();
 await inspect(original.id+'-reveal');s=await state();await api('/api/action',{type:'next',phase:s.phase,roundId:s.roundId},host);
 }

 const editor=await page(1440,950);await editor.goto(base+'/editor');await editor.locator('#librarySelect').waitFor();
 await editor.locator('#fileImport').setInputFiles({name:'clues.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await api('/api/logic-editor?id=stress',undefined,b.editorToken)))});
 const preview=editor.frameLocator('#stage iframe');await preview.locator('.clue-navigation').waitFor({timeout:10000}).catch(async e=>{throw Error('Предпросмотр: '+await editor.locator('#toast').textContent()+'; '+e.message)});const before=await preview.locator('.clue-navigation span').textContent();
 await preview.locator('#nextClues').click();const after=await preview.locator('.clue-navigation span').textContent();assert.notEqual(before,after);
 await preview.locator('#prevClues').click();assert.equal(await preview.locator('.clue-navigation span').textContent(),before);
 await editor.screenshot({path:out+'/editor-dense-preview.png'});
 console.log(JSON.stringify({issues,errors},null,2));assert.deepEqual(errors,[]);if(issues.length)process.exitCode=1;else console.log('Многорядные подсказки: полный порядок, все кадры ТВ и все подсказки на телефоне');
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
