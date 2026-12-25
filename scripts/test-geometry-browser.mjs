import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Game,validatePack} from '../src/engine.mjs';
import {starter} from '../src/packs.mjs';
import friends from '../packs/community/friends-night.json' with {type:'json'};
import demo from '../packs/community/studio-demo.json' with {type:'json'};

const data=await mkdtemp(path.join(tmpdir(),'vl-geometry-'));
const out=path.resolve('dist/geometry',process.env.VIDEOLOGICA_GEOMETRY_LABEL??'current');
await mkdir(out,{recursive:true});
const server=spawn(process.execPath,['src/server.mjs','--port=0','--no-open'],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:['ignore','pipe','pipe']});
const failures=[],warnings=[],metrics=[],errors=[];
const active=(field)=>field?.input??'choice';
const types=['choice','boolean','multiple','order','match','text','number','fill','poll','rating','hotspot','creative','bluff','player-poll','consensus'];
const questions=types.map(input=>{
 const raw=[...starter.items,...friends.items,...demo.items].find(q=>active(q)===input);
 assert(raw,input);return {...raw,input,id:'geometry-'+input};
});
// A second legal composition tests density with six choices and a long question.
const brief=questions.find(q=>q.input==='choice');
const long=(str,n)=>str.repeat(Math.ceil(n/str.length)).slice(0,n).trim();
const stress={...brief,id:'geometry-long-choice',prompt:long('Какой из этих вариантов лучше всего подходит для сегодняшнего праздника и почему именно он может оказаться правильным? ',220),rows:[],options:Array.from({length:6},(_,i)=>long((i+1)+'. Это длинный вариант ответа, который остаётся читаемым на телевизоре. ',108)),correct:2};
const visual={...brief,id:'geometry-visual-choice',rows:[],visualOptions:['@key','@book','@gift','@clock','@fire','@coin'],options:['Ключ','Книга','Подарок','Часы','Огонь','Монета'],correct:4};
const memory=starter.items.find(q=>q.memory);
const cases=[...questions,stress,visual,...(memory?[{...memory,id:'geometry-memory'}]:[])];

function answer(q,p,i,players){
 switch(q.input){
  case 'choice':case 'boolean':return q.correct;
  case 'multiple':return q.correctChoices;
  case 'order':return q.correctOrder;
  case 'match':return q.correctMatch;
  case 'text':return q.acceptedTexts[0];
  case 'number':return q.targetNumber+i;
  case 'fill':return q.gaps.map(g=>g[0]);
  case 'poll':return i%q.options.length;
  case 'rating':return i%5+1;
  case 'hotspot':return{x:q.hotspot.x,y:q.hotspot.y};
  case 'creative':return ['На другой стороне холодильника','Легенда о пропавших тапках','За дверью всегда праздник','Секретный агент в тапочках','Кто-то забыл пароль','Телевизор ушёл в отпуск','Самая странная инструкция','Бутерброд для космонавта'][i%8];
  case 'bluff':return ['В Северном городе','В городе на Волге','На острове','На границе страны','В старой столице','На берегу моря','В Восточном городе','В старом порту'][i%8];
  case 'player-poll':return players[i%3===0?0:1].id;
  case 'consensus':return ['Мандарин','мандарин','Мандарин','Салат','Салат'][i%5];
 }
}
function scenes(raw,count=5){
 const pack=validatePack({version:1,id:'geometry',title:'Проверка композиции',items:[raw]});
 const g=new Game({now:()=>1800000000000}),players=Array.from({length:count},(_,i)=>g.join(['Миша','Лера','Олег','Анна','Александр Александров','Длинное имя участника 6','Длинное имя участника 7','Длинное имя участника 8'][i],i));
 g.start(pack);const result=[];
 const snap=(name)=>result.push({name,host:g.view(g.host),phone:g.view(players[0].token)});
 const next=()=>g.action(g.host,{type:'next',phase:g.phase,roundId:g.roundId});
 next();if(g.phase==='media'){snap('media');next()}
 snap('question');const q=g.current();
 for(let i=0;i<players.length;i++)g.action(players[i].token,{type:'answer',roundId:g.roundId,value:answer(q,players[i],i,players)});
 if(g.phase==='creative-ready'){snap('ready');next();if(g.phase==='creative-vote'){snap('vote');for(const p of players){const c=g.view(p.token).creative;g.action(p.token,{type:'vote',roundId:g.roundId,value:c.entries.find(e=>e.id!==c.ownEntry).id})}}}
 assert.equal(g.phase,'reveal');snap('reveal');return result;
}
// Computed geometry only. Compare the boxes that actually paint, not guessed
// CSS values. An intended overlap of decorative paper edges is tolerated.
function measure(kind){
 const root=document.documentElement;
 const rect=e=>e?.getBoundingClientRect();
 const vis=e=>{const r=rect(e),closed=e?.closest('details:not([open])');return !!r&&r.width>0&&r.height>0&&(!closed||e===closed||e.closest('summary'))&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'};
 const first=sel=>[...document.querySelectorAll(sel)].find(vis);
 const all=sel=>[...document.querySelectorAll(sel)].filter(vis);
 const rr=r=>({x:r.x,y:r.y,w:r.width,h:r.height});
 const idOf=e=>String(e.className?.baseVal??e.className??e.tagName).trim().split(/\s+/).slice(0,3).join('.')||e.tagName;
 const details=[],bad=[],warn=[];
 const add=(code,e,extra={})=>bad.push({code,element:e?idOf(e):'',...extra});
 const n=x=>Math.round(x*10)/10;
 function detail(label,e){
  if(!vis(e))return null;
  const r=rect(e),s=getComputedStyle(e);
  const x={name:label,box:[n(r.x),n(r.y),n(r.width),n(r.height)],padding:[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft],margin:[s.marginTop,s.marginRight,s.marginBottom,s.marginLeft],gap:[s.rowGap,s.columnGap]};
  details.push(x);return x;
 }
 function textOverflow(e,t=3){
  if(!vis(e)||e.clientWidth===0||e.clientHeight===0)return;
  const s=getComputedStyle(e);
  // A scrollable editor/phone list is meant to scroll, not a crop defect.
  if(['scroll','auto'].includes(s.overflowX)||['scroll','auto'].includes(s.overflowY))return;
  const dx=e.scrollWidth-e.clientWidth,dy=e.scrollHeight-e.clientHeight;
  const glyphOverhang=e.tagName==='H1'&&s.overflowY==='visible'&&dy<=Math.max(14,e.clientHeight*.18);
  if(dx>t||dy>t&&!glyphOverhang)add('text-overflow',e,{dx,dy});
 }
 if(root.scrollWidth>innerWidth+2)add('page-horizontal-overflow',null,{scroll:root.scrollWidth,width:innerWidth});
 if(kind==='tv'){
  const stage=first('.studio'),panel=first('.led');if(!panel)return{bad:[{code:'missing-scene'}],warn,details};
  const b=rect(panel),sr=rect(stage),tol=Math.max(2,b.width*.0025);
  detail('stage',stage);detail('panel',panel);
  if(Math.abs(sr.x)>.75||Math.abs(sr.y)>.75||Math.abs(sr.width-innerWidth)>.75||Math.abs(sr.height-innerHeight)>.75)add('incomplete-viewport',stage,{box:rr(sr),viewport:{w:innerWidth,h:innerHeight}});
  const contentMargin=(b.left+innerWidth-b.right)/2;
  const maxSafeWidth=Math.min(innerWidth,innerHeight*16/9);
  details.push({name:'safe-area',panelWidth:n(b.width),panelHeight:n(b.height),left:n(b.left),right:n(innerWidth-b.right),viewportWidth:innerWidth,viewportHeight:innerHeight});
  if(b.width>maxSafeWidth+2||Math.abs(b.left-(innerWidth-b.right))>2||contentMargin<maxSafeWidth*.025)add('unsafe-content-width',panel,{box:rr(b),maxSafeWidth});
  // Corners must belong to this continuous stage, not the surrounding page.
  for(const [x,y] of [[1,1],[innerWidth-2,1],[1,innerHeight-2],[innerWidth-2,innerHeight-2]])if(!stage.contains(document.elementFromPoint(x,y)))add('unpainted-corner',stage,{x,y});
  const header=first('.question-top,.reveal-header,.video-heading'),title=first('.challenge-scene>h1,.creative-vote-main>h1,.reveal-header h1,.question h1'),body=first('.challenge-body,.creative-vote-main,.social-groups,.bluff-ballot,.creative-ballot,.video-frame'),foot=first('.question-footer,.social-foot,.creative-result-foot,.video-transport,.reveal-toggle:not(.result-pagination *)');
  for(const [label,e] of [['header',header],['title',title],['activity',body],['footer',foot]])detail(label,e);
  const boundsSel='.question h1,.question-top,.challenge-body,.tv-option,.picture-option,.match-column>div,.poll-line,.fill-stage,.spot-stage,.rating-stage,.open-answer,.answer-hero,.creative-write,.creative-note,.social-group,.social-candidate,.question-footer,.reveal-header .next,.creative-ready h1,.creative-ready .next,.explanation,.video-frame,.video-heading,.video-transport';
  const bounds=all(boundsSel);
  for(const el of bounds){const r=rect(el);if(r.left<b.left-tol||r.right>b.right+tol||r.top<b.top-tol||r.bottom>b.bottom+tol)add('outside-panel',el,{box:rr(r),panel:rr(b)});}
  for(const el of all('.question h1,.tv-option strong,.picture-option strong,.match-column>div span,.poll-line span,.creative-note p,.social-group header strong,.social-candidate strong,.question-footer,.reveal-header .next,.creative-ready h1,.explanation'))textOverflow(el,tol+2);
  const pairs=[['header/title',header,title],['title/activity',title,body],['activity/footer',body,foot]];
  for(const [label,a,c] of pairs){
   if(!a||!c||a===c||a.contains(c)||c.contains(a))continue;
   const ar=rect(a),cr=rect(c),gap=cr.top-ar.bottom;
   details.push({name:label,gap:n(gap)});
   if(Math.min(ar.right,cr.right)-Math.max(ar.left,cr.left)>tol&&gap< -tol)add('vertical-overlap',c,{pair:label,gap:n(gap)});
  }
  for(const [label,e] of [['title',first('.challenge-scene>h1')],['activity',first('.challenge-body.no-art')]]){
   if(!e)continue;const r=rect(e),offset=(r.left+r.right-b.left-b.right)/2;
   details.push({name:label+'-center',offset:n(offset)});
   if(Math.abs(offset)>b.width*.025)add('miscentered',e,{offset:n(offset)});
  }
  const sets=['.tv-option','.picture-option','.match-column>div','.poll-line','.creative-note','.social-group','.social-candidate'];
  for(const set of sets){
   const cards=all(set);if(!cards.length)continue;
   detail('card-example',cards[0]);
   const rs=cards.map(rect);
   for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
    if(cards[i].parentElement!==cards[j].parentElement)continue;
    const a=rs[i],c=rs[j],overX=Math.min(a.right,c.right)-Math.max(a.left,c.left),overY=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);
    if(overX>tol+2&&overY>tol+2&&overX*overY>Math.min(a.width*a.height,c.width*c.height)*.04)add('card-overlap',cards[j],{first:i,second:j,overX:n(overX),overY:n(overY)});
   }
   if(cards.length>=3&&body&&!first('.challenge-body.has-art')&&cards.every(e=>body.contains(e))){
    const extent=Math.max(...rs.map(r=>r.bottom))-Math.min(...rs.map(r=>r.top)),available=title&&foot?Math.max(0,rect(foot).top-rect(title).bottom):rect(body).height;
    if(available>100){const fill=extent/available;details.push({name:'activity-density',selector:set,ratio:n(fill*100)});if(fill<.35)warn.push({code:'low-density',element:set,percent:n(fill*100)});}
   }
  }
  // Scoreboard must remain outside the actual playable section, not decorative shadows.
  for(const e of all('.roster .contestant .puppet'))if(rect(e).top<b.bottom-tol)add('cast-overlap',e,{gap:n(rect(e).top-b.bottom)});
 }else if(kind==='phone'){
  const phone=first('#app.phone'),panel=first('.phone-body'),header=first('.phone-strip'),title=first('.phone-question h1,.wait h1'),form=first('.phone-options,.phone-ballot,.social-picker,.phone-match,#answerForm,#fillForm,.phone-spot,.phone-rating'),cta=first('.phone-question button.primary,.wait button.primary');
  for(const [label,e] of [['phone',phone],['header',header],['body',panel],['title',title],['form',form],['action',cta]])detail(label,e);
  if(phone){const r=rect(phone),left=r.left,right=innerWidth-r.right;details.push({name:'phone-centered',left:n(left),right:n(right)});if(Math.abs(left-right)>3)add('phone-miscentered',phone,{left,right});}
  if(header&&title&&rect(title).top<rect(header).bottom-2)add('header-overlap',title);
  for(const [label,a,c] of [['title/form',title,form],['form/action',form,cta]])if(a&&c&&!a.contains(c)){
   const gap=rect(c).top-rect(a).bottom;details.push({name:label,gap:n(gap)});
   if(gap<-3&&!['sticky','fixed'].includes(getComputedStyle(c).position))add('vertical-overlap',c,{pair:label,gap:n(gap)});
  }
  const controls=all('.phone-option,.phone-question button.primary,.phone-question input,.phone-question select,.phone-rating button,.phone-spot button,.wait button.primary').filter(e=>e.getAttribute('type')!=='hidden');
  for(const e of controls){
   const r=rect(e);
   if(r.left<-2||r.right>innerWidth+2)add('control-outside-width',e,{box:rr(r)});
   if(r.width<36||r.height<36)add('small-touch-target',e,{w:n(r.width),h:n(r.height)});
  }
  for(const e of all('.phone-question h1,.wait h1,.phone-option b,.phone-option strong,.phone-rating button,.phone-question button.primary,.wait button.primary'))textOverflow(e,4);
  if(controls.length)detail('first-control',controls[0]);
  const vote=first('#voteSubmit');if(vote&&getComputedStyle(vote).position==='fixed'){
   const last=all('.phone-ballot .phone-option').at(-1);const pos=scrollY;window.scrollTo(0,root.scrollHeight);if(last&&rect(last).bottom>rect(vote).top-3)add('action-obscures-last-option',last,{gap:n(rect(vote).top-rect(last).bottom)});window.scrollTo(0,pos);
   if(vote.disabled&&Number(getComputedStyle(vote).opacity)<.98)add('transparent-disabled-action',vote,{opacity:getComputedStyle(vote).opacity});
  }
 }else {
  const modal=first('dialog[open]');
  for(const e of all('header,main.workspace,.workspace-nav,.inspector-head,.field,.scenario-field,.studio-preview,.library-head,dialog[open]').slice(0,20))detail(idOf(e),e);
  if(modal){const r=rect(modal);if(r.left<-2||r.right>innerWidth+2||r.top<-2||r.bottom>innerHeight+2)add('dialog-outside-viewport',modal,{box:rr(r)});}
  for(const f of all('.field').filter(e=>!modal||modal.contains(e))){const label=[...f.children].find(e=>e.matches('label:not(.row),.field-label')&&vis(e));const control=[...f.children].find(e=>e.matches('input:not([type=checkbox]):not([type=radio]),select,textarea')&&vis(e));if(label&&control){const gap=rect(control).top-rect(label).bottom;details.push({name:'label-control-gap',gap:n(gap)});if(gap< -2)add('editor-label-overlap',control,{gap:n(gap)});}}
  // Only visible editor actions and controls; compact toolbar/icon buttons are
  // intentionally smaller than phone game answers, so minimum 24 at editor.
  for(const e of all('button,input,select,textarea').filter(e=>!e.closest('iframe,dialog:not([open])')&&e.type!=='hidden'&&e.type!=='file'&&e.type!=='checkbox'&&e.type!=='radio')){
   const r=rect(e);if(r.width<24||r.height<24)add('editor-target',e,{w:n(r.width),h:n(r.height)});
   // Offscreen vertical controls live in scroll panels. Flag only horizontal cropping.
   if(modal&&!modal.contains(e))continue;
   let horizontallyScrollable=false;for(let p=e.parentElement;p&&p!==root;p=p.parentElement){if(['auto','scroll'].includes(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth+2){horizontallyScrollable=true;break}}
   if(!horizontallyScrollable&&(r.left<-3||r.right>innerWidth+3))add('editor-control-outside-width',e,{box:rr(r)});
  }
 }
 return{bad,warn,details};
}
let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf='';server.stdout.on('data',v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once('exit',reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}:{headless:true});
 const setup=async(kind,w,h)=>{
  const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce'});p.on('pageerror',e=>errors.push({kind,message:e.message}));
  if(kind!=='editor'){
   await p.route(base+'/geometry-harness',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}</style><script>window.addEventListener("message",e=>{if(e.data?.type==="vl:preview-ready")window.ready=true})</script><iframe id="preview" title="Real runtime" src="/stage-preview.html?device=${kind}"></iframe>`}));
   await p.goto(base+'/geometry-harness');await p.waitForFunction(()=>window.ready===true);
   const frame=p.frames().find(f=>f.url().includes('stage-preview.html'));await frame.evaluate(()=>window.addEventListener('message',e=>{if(e.data?.type==='vl:preview')window.geometryRound=e.data.state.roundId+'|'+e.data.state.phase;}));return{p,frame};
  }
  await p.goto(base+'/editor');return{p,frame:p};
 };
 const runMeasure=async(page,frame,kind,label)=>{
  await frame.evaluate(()=>document.fonts.ready);await frame.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const res=await frame.evaluate(measure,kind);metrics.push({kind,label,details:res.details});
  if(res.warn.length)warnings.push({kind,label,issues:res.warn});
  if(res.bad.length){failures.push({kind,label,issues:res.bad});await page.screenshot({path:path.join(out,'defect-'+label+'.png'),animations:'disabled'});}
  else if((['geometry-choice-question','geometry-match-question','geometry-bluff-vote','geometry-player-poll-question','geometry-player-poll-reveal','geometry-text-question','geometry-order-question','geometry-hotspot-question','geometry-long-choice-question'].some(k=>label.includes(k))&&(label.includes('1280x720')||label.includes('geometry-long-choice-question')||label.includes('geometry-player-poll-question')))||(label.includes('320x640')&&['geometry-creative-vote','geometry-hotspot-question-adjust','geometry-multiple','geometry-visual-choice'].some(k=>label.includes(k))))await page.screenshot({path:path.join(out,'sample-'+label+'.png'),animations:'disabled'});
 };
 const quick=process.env.VIDEOLOGICA_GEOMETRY_QUICK==='1';
 const matrix=quick?{tv:[[1280,720]],phone:[[320,640]]}:{tv:[[1280,720],[1920,1080],[1920,1200],[1440,900],[1280,800],[1024,768],[2560,1080]],phone:[[320,640],[390,844],[430,932]]};
 const plan=cases.map(raw=>({raw,states:scenes(raw)}));
 for(const input of ['creative','bluff','player-poll','consensus','hotspot']){const raw={...questions.find(q=>q.input===input),id:'geometry-eight-'+input};plan.push({raw,states:scenes(raw,8)});}
 for(const kind of ['tv','phone']){
  for(const [w,h] of matrix[kind]){
   const {p,frame}=await setup(kind,w,h);
   for(const {raw,states} of plan)for(const {name,host,phone} of states){
    const value=kind==='tv'?host:phone;
    await p.evaluate(state=>document.querySelector('#preview').contentWindow.postMessage({type:'vl:preview',state},location.origin),value);
    await frame.waitForFunction(key=>window.geometryRound===key,value.roundId+'|'+value.phase);
    await frame.evaluate(()=>new Promise(r=>setTimeout(r,20)));
    const label=kind+'-'+w+'x'+h+'-'+raw.id+'-'+name;
    await runMeasure(p,frame,kind,label);
    if(kind==='phone'&&raw.input==='hotspot'&&name==='question'){await frame.locator('.spot-adjust').evaluate(e=>e.open=true);await runMeasure(p,frame,kind,label+'-adjust');if(w===320&&raw.id==='geometry-hotspot'){await frame.locator('#spotSet').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'sample-phone-320-hotspot-coordinate-action.png')});}}
   }
   await p.close();
  }
 }
 // Import the same valid questions into the actual editor. Mobile explicitly
 // switches back to the edit tab before all field controls are measured.
 const editorPack=validatePack({version:1,id:'geometry-editor',title:'Проверка редактора',items:cases});
 for(const [w,h] of (quick?[[320,640]]:[[1440,950],[320,640],[390,844],[430,932]])){
  const {p,frame}=await setup('editor',w,h);
  await p.locator('#fileImport').setInputFiles({name:'geometry.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(editorPack))});
  await p.locator('#list .item').first().waitFor({state:'attached'});
  if(w<768)await p.locator('[data-workview="library"]').click();
  await p.locator('#newBtn').click();await p.locator('#scenarioDialog[open]').waitFor();await runMeasure(p,frame,'editor','editor-'+w+'x'+h+'-scenario-dialog');await p.locator('#closeScenario').click();
  for(let i=0;i<cases.length;i++){
   if(w<768)await p.locator('[data-workview="library"]').click();
   await p.locator('#list .item').nth(i).click();
   if(w<768)await p.locator('[data-workview="edit"]').click();
   await p.locator('#prompt').waitFor();assert.equal(await p.locator('#inputType').inputValue(),active(cases[i]));
   await runMeasure(p,frame,'editor','editor-'+w+'x'+h+'-'+cases[i].id);
   if(w===320&&cases[i].visualOptions){const card=p.locator('.visual-edit-card').first();await card.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'sample-editor-320-visual-delete-action.png')});}
  }
  await p.close();
 }
 const report={checks:metrics.length,issues:failures,warnings,errors,measurements:metrics};
 await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({checks:metrics.length,issues:failures,warnings,errors},null,2));
 console.log('Геометрия: '+metrics.length+' состояний; '+failures.length+' дефектных кадров; '+warnings.length+' предупреждений.');
 if(process.env.VIDEOLOGICA_GEOMETRY_REPORT_ONLY!=='1'){assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);}
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
