import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-vip-")),out="dist/vip";let browser;
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});
try{
 const base=await new Promise((resolve,reject)=>{let buf="";server.stdout.on("data",v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once("exit",reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const req=(url,body,token)=>fetch(base+url,{method:body===undefined?"GET":"POST",headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...(token?{Authorization:"Bearer "+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const api=async(...args)=>{const r=await req(...args);assert(r.ok,args[0]+": "+r.status);return r.json()};
 const b=await api("/api/bootstrap"),host=b.hostToken;
 const state=async(token=host)=>{const r=await fetch(base+"/api/events?token="+token),reader=r.body.getReader(),dec=new TextDecoder();let text="";try{while(!text.includes("\n\n")){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split("\n")[0].slice(6))}finally{await reader.cancel()}};
 const item={id:"a",mode:"logic",input:"text",prompt:"Что было на экране?",rows:[Array.from({length:12},(_,i)=>"Длинная заметка номер "+i+" с подробностями")],memory:true,options:[],correct:0,acceptedTexts:["да"],seconds:180,points:100,explanation:"Пояснение"};
 await api("/api/logic-editor",{version:1,id:"vip-check",title:"Проверка ведущего",items:[item,{...item,id:"b",memory:false}]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--single-process","--disable-gpu"]}:{headless:true});
 await mkdir(out,{recursive:true});const issues=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:"reduce"});p.on("pageerror",e=>issues.push(e.message));return p};
 const tv=await page(1366,768),vip=await page(320,640),normal=await page(390,844);
 const join=async(p,id)=>{await p.goto(base+"/join");await p.evaluate(token=>sessionStorage.setItem("video-player",token),id.token);await p.reload();await p.locator(".wait").waitFor()};
 const players=[];for(let i=0;i<5;i++)players.push(await api("/api/join",{code:b.code,name:"Игрок "+(i+1),avatar:i}));
 await tv.goto(base+"/?lobby=1");await tv.locator(".lobby").waitFor();
 await join(vip,players[0]);await join(normal,players[1]);await vip.locator('#vipGame option[value="vip-check"]').waitFor({state:"attached"});assert.equal(await normal.locator(".vip-dock").count(),0);
 const pick=async()=>{await vip.locator("#vipGame").selectOption("vip-check");vip.once("dialog",d=>d.accept());await vip.locator("#vipStart").click();await tv.locator(".intro").waitFor()};
 const shot=async(name)=>{await vip.evaluate(()=>document.fonts.ready);await tv.evaluate(()=>document.fonts.ready);const bad=await vip.evaluate(()=>{const d=document.querySelector(".vip-dock").getBoundingClientRect();return d.bottom>innerHeight+1||d.left<0||d.right>innerWidth+1||document.documentElement.scrollWidth>innerWidth+1});assert(!bad,"Панель за границами");await vip.screenshot({path:out+"/"+name+"-phone.png"});await tv.screenshot({path:out+"/"+name+"-tv.png"})};
 await shot("01-lobby");
 async function run(n){
  await pick();await vip.locator("#next").click();await tv.locator(".memory-scene").waitFor();await vip.locator('[data-scene-target="clue"][data-scene-page="1"]').click();await tv.locator(".clue-navigation span").filter({hasText:"Подсказки 2 /"}).waitFor();
  let s=await state();const old={type:"scene",phase:s.phase,roundId:s.roundId,seq:s.stage.seq,target:"clue",page:0};
  assert(!(await req("/api/action",old,players[1].token)).ok);await vip.reload();await vip.locator(".vip-pages").getByText("2 /",{exact:false}).waitFor();await shot(n+"-02-memory");
  await tv.locator("#prevClues").click();await vip.locator(".vip-pages").getByText("1 /",{exact:false}).waitFor();
  await vip.locator("#next").click();await tv.locator(".question:not(.reveal)").waitFor();s=await state();assert(!(await req("/api/action",old,players[0].token)).ok);assert.equal((await state(players[0].token)).question.acceptedTexts,undefined);
  await vip.locator("#answer").fill("да");await shot(n+"-03-answer");
  await vip.locator("#answerForm button.primary").click();await vip.locator(".locked").waitFor();
  for(let i=1;i<n;i++)await api("/api/action",{type:"answer",roundId:s.roundId,value:"нет"},players[i].token);
  await tv.locator(".reveal").waitFor();await vip.locator('[data-scene-target="detail"]').click();await tv.locator(".reveal-details").waitFor();await shot(n+"-04-review");
  s=await state();if(n===8){await vip.locator('[data-scene-target="result"][data-scene-page="1"]').click();await tv.locator(".result-pagination span").filter({hasText:"2 / 2"}).waitFor();await shot(n+"-05-page");await tv.locator("#prevResults").click();await vip.locator(".vip-pages").getByText("1 /",{exact:false}).waitFor();}
  await vip.locator('[data-scene-target="detail"]').click();await tv.locator(".reveal-split").waitFor();
  const next={type:"next",phase:s.phase,roundId:s.roundId};await vip.locator("#next").click();await vip.locator("#answer").waitFor();assert(!(await req("/api/action",next,players[0].token)).ok);
  s=await state();assert.equal(s.players[0].score,100);
  await vip.locator("#answer").fill("да");await vip.locator('[data-scene-target="clue"][data-scene-page="1"]').click();await tv.locator(".clue-navigation span").filter({hasText:"Подсказки 2 /"}).waitFor();assert.equal(await vip.locator("#answer").inputValue(),"да");
  await vip.locator("#answerForm button.primary").click();for(let i=1;i<n;i++)await api("/api/action",{type:"answer",roundId:s.roundId,value:"нет"},players[i].token);
  await tv.locator(".reveal").waitFor();await vip.locator("#next").click();await tv.locator(".final").waitFor();await vip.locator("#next").click();await tv.locator(".lobby").waitFor();assert.equal(await normal.locator(".vip-dock").count(),0);
 }
 await run(5);for(let i=5;i<8;i++)players.push(await api("/api/join",{code:b.code,name:"Игрок "+(i+1),avatar:i}));await run(8);assert.deepEqual(issues,[]);console.log("Панель ведущего: 5/8 игроков, старт, кадры, разбор, повторный вход, защита от чужого/устаревшего действия, ответы и финал.");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
