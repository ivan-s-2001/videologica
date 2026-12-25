import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-embedded-")),out="dist/embedded-editor";let browser;
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});
try{
 const base=await new Promise((resolve,reject)=>{let buf="";server.stdout.on("data",v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once("exit",reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?"GET":"POST",headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...(token?{Authorization:"Bearer "+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,url+": "+r.status);return r.json()};
 const b=await api("/api/bootstrap"),host=b.hostToken;
 const state=async(token=host)=>{const r=await fetch(base+"/api/events?token="+token),reader=r.body.getReader(),dec=new TextDecoder();let text="";try{while(!text.includes("\n\n")){const {value}=await reader.read();text+=dec.decode(value,{stream:true})}return JSON.parse(text.split("\n")[0].slice(6))}finally{await reader.cancel()}};
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--single-process","--disable-gpu"]}:{headless:true});await mkdir(out,{recursive:true});
 const issues=[],tv=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"}),phone=await browser.newPage({viewport:{width:320,height:640},reducedMotion:"reduce"});for(const p of [tv,phone])p.on("pageerror",e=>issues.push(e.message));
 const players=[];for(let i=0;i<5;i++)players.push(await api("/api/join",{code:b.code,name:"Игрок "+(i+1),avatar:i}));
 await tv.goto(base+"/");await tv.locator("#menuEditor").waitFor();
 await phone.goto(base+"/join");await phone.evaluate(token=>sessionStorage.setItem("video-player",token),players[0].token);await phone.reload();await phone.locator(".vip-dock").waitFor();
 const before=new Set((await state()).players.map(x=>x.id));let popups=0;tv.on("popup",()=>popups++);
 const frame=tv.frameLocator("#embeddedEditorFrame");const visible=()=>tv.locator("#embeddedEditor:not([hidden])").waitFor();
 const hidden=()=>tv.locator("#embeddedEditor[hidden]").waitFor({state:"attached"});
 const shot=async n=>{await tv.evaluate(()=>document.fonts.ready);await tv.screenshot({path:out+"/"+n+".png"});assert(await tv.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))};
 await tv.locator("#menuEditor").click();await visible();await frame.locator("#editorBack").waitFor();await frame.locator("#newBtn").click();await frame.locator('[data-scenario="riddle"]').click();
 await frame.locator("#prompt").fill("Что можно открыть, но нельзя закрыть обратно?");await frame.locator("#acceptedTexts").fill("Прошлое");await frame.locator("#packTitle").fill("Игра из встроенного редактора");
 await frame.locator("#gameSave").click();await frame.locator("#saveStatus").getByText("Набор сохранён в игре").waitFor();const saved=(await api("/api/games")).games.find(g=>g.title==="Игра из встроенного редактора");assert(saved);
 await shot("01-editor");
 await frame.locator("#editorBack").click();await hidden();assert.equal(tv.url(),base+"/");assert.equal(await tv.locator("#app").evaluate(e=>e.inert),false);
 assert.deepEqual(new Set((await state()).players.map(x=>x.id)),before);
 await tv.keyboard.press("Control+e");await visible();assert.equal(await frame.locator("#prompt").inputValue(),"Что можно открыть, но нельзя закрыть обратно?");
 // A fresh unsaved edit must survive a remote phone start, even with live room active.
 await frame.locator("#prompt").fill("Новый черновик, не сохранённый в игру");
 await phone.reload();await phone.locator('#vipGame option[value="'+saved.id+'"]').waitFor({state:"attached"});await phone.locator("#vipGame").selectOption(saved.id);phone.once("dialog",d=>d.accept());await phone.locator("#vipStart").click();
 await tv.locator("#editorGameNotice:not([hidden])").waitFor();await visible();assert.equal((await state()).phase,"intro");assert.equal(await frame.locator("#prompt").inputValue(),"Новый черновик, не сохранённый в игру");await shot("02-remote-start-notice");
 await tv.locator("#returnToLiveGame").click();await hidden();await tv.locator(".intro").waitFor();assert.equal((await state()).phase,"intro");assert.deepEqual(new Set((await state()).players.map(x=>x.id)),before);await shot("03-live-room");
 await tv.keyboard.press("Control+e");assert(await tv.locator("#embeddedEditor").evaluate(e=>e.hidden));await tv.getByText("Редактор доступен после завершения игры.",{exact:false}).waitFor();assert.equal((await state()).phase,"intro");
 await tv.locator("#next").click();await tv.locator(".question:not(.reveal)").waitFor();const s=await state();for(let i=0;i<5;i++)await api("/api/action",{type:"answer",roundId:s.roundId,value:i===0?"Прошлое":"Нет"},players[i].token);
 await tv.locator(".question.reveal").waitFor();await tv.locator("#next").click();await tv.locator(".final").waitFor();
 await tv.locator("#finish").click();await tv.locator("#menuEditor").waitFor();
 await tv.locator("#menuEditor").click();await visible();assert.equal(await frame.locator("#prompt").inputValue(),"Новый черновик, не сохранённый в игру");
 await frame.locator("#editorBack").click();await hidden();assert.equal(popups,0);assert.equal(await tv.locator("#embeddedEditorFrame").count(),1);
 // Local standalone editor and public Pages keep their own ordinary navigation.
 const catalog=await browser.newPage();await catalog.goto(base+"/logic-editor.html");assert(await catalog.locator("#editorBack").evaluate(e=>e.hidden));assert(await catalog.locator("#gameSave").evaluate(e=>e.hidden));await catalog.close();
 assert.deepEqual(issues,[]);console.log("Редактор в одном окне: черновик, сохранённый набор, Ctrl+E, пять подключённых игроков, запуск с телефона, возврат к активной игре и защита от входа во время игры.");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
