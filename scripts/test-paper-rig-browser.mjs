import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm,rename} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-rig-")),out="dist/paper-rig";const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});let browser;
try{
 const base=await new Promise((ok,fail)=>{let buf="";server.stdout.on("data",x=>{buf+=x;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)ok(m[1])});server.once("exit",fail);setTimeout(()=>fail(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body===undefined?"GET":"POST",headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...(token?{Authorization:"Bearer "+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert(r.ok,`${url}: ${r.status} ${!r.ok?await r.text():""}`);return r.json()};
 const b=await api("/api/bootstrap"),host=b.hostToken;
 const state=async()=>{const r=await fetch(base+"/api/events?token="+host),reader=r.body.getReader(),dec=new TextDecoder();let t="";try{while(!t.includes("\n\n")){const {value}=await reader.read();t+=dec.decode(value,{stream:true})}return JSON.parse(t.split("\n")[0].slice(6))}finally{await reader.cancel()}};
 const q={id:"one",mode:"logic",input:"choice",prompt:"Что начинается после полуночи?",rows:[],options:["Новый день","Вчера"],correct:0,seconds:90,points:100,explanation:"Правильный ответ."};
 await api("/api/logic-editor",{version:1,id:"rig-demo",title:"Проверка кукольного театра",items:[q]},b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox"]}:{headless:true});await mkdir(out,{recursive:true});
 const failures=[];const recording=await browser.newContext({viewport:{width:1920,height:1080},reducedMotion:"no-preference",recordVideo:{dir:out,size:{width:1280,height:720}}});const tv=await recording.newPage();tv.on("pageerror",e=>failures.push(e.message));tv.on("response",r=>{if(r.status()>=400&&r.url().includes("/paper-rig/"))failures.push(r.url())});
 const phone=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"no-preference"});phone.on("pageerror",e=>failures.push(e.message));await tv.goto(base+"/?lobby=1");await tv.locator(".lobby").waitFor();
 await phone.goto(base+"/join?room="+b.code);await phone.locator("#joinForm").waitFor();await phone.locator("#name").fill("Ваня");await phone.locator("#joinForm button.primary").click();await phone.locator(".wait .paper-rig.rig-active").waitFor();const t1=await phone.evaluate(()=>sessionStorage.getItem("video-player"));
 const p2=await api("/api/join",{code:b.code,name:"Наташа",avatar:17});const joined=(await state()).players,id1=joined.find(x=>x.avatar===16).id,id2=joined.find(x=>x.avatar===17).id;
 const one=tv.locator(`[data-player="${id1}"] .paper-rig`),two=tv.locator(`[data-player="${id2}"] .paper-rig`);await one.locator(".rig-head").waitFor();await two.locator(".rig-head").waitFor();
 await tv.waitForFunction(()=>document.querySelectorAll(".roster .paper-rig.rig-active").length===2);await tv.screenshot({path:out+"/01-lobby.png"});
 // Observe actual changing SVG parts; a tick must not reinitialize another player.
 await tv.evaluate(()=>{window.rigEvents=[];new MutationObserver(records=>{for(const r of records){const el=r.target;if(el.matches?.(".paper-rig")&&r.type==="attributes")window.rigEvents.push({id:el.closest("[data-player]")?.dataset.player??"",key:r.attributeName,value:el.getAttribute(r.attributeName)});}}).observe(document.querySelector(".studio"),{attributes:true,subtree:true,attributeFilter:["data-rig-head","data-rig-body"]})});
 await tv.waitForFunction(id=>window.rigEvents.some(e=>e.id===id&&e.key==="data-rig-head"&&e.value==="blink"),id1,{timeout:10000});
 await api("/api/action",{type:"start",packId:"rig-demo"},host);let s=await state();await api("/api/action",{type:"next",phase:s.phase,roundId:s.roundId},host);
 await tv.waitForFunction(()=>document.querySelectorAll(".roster .paper-rig[data-rig-head=thinking]").length===2);await two.evaluate(el=>window.keepRig=el);
 s=await state();const right=s.question.options.indexOf("Новый день");
 await api("/api/action",{type:"answer",roundId:s.roundId,value:right},t1);
 await tv.locator(`[data-player="${id1}"] .paper-rig[data-rig-head=answered]`).waitFor();assert(await two.evaluate(el=>window.keepRig===el),"Ответ первого игрока не перезапускает второго");
 await tv.evaluate(()=>window.rigEvents=[]);
 await api("/api/action",{type:"answer",roundId:s.roundId,value:(right+1)%2},p2.token);
 await tv.locator(".question.reveal").waitFor();
 await tv.waitForFunction(id=>{const es=window.rigEvents.filter(e=>e.id===id&&e.key==="data-rig-body").map(e=>e.value).join(",");return es.includes("rest,lift,cheer,lift,rest")},id1);
 await tv.locator(`[data-player="${id1}"] .paper-rig[data-rig-head=happy][data-rig-body=rest]`).waitFor();await tv.locator(`[data-player="${id2}"] .paper-rig[data-rig-head=sad][data-rig-body=rest]`).waitFor();
 assert((await state()).phase==="reveal","Ведущий сам продолжает после реакции");
 await tv.screenshot({path:out+"/02-reveal-1920x1080.png"});await tv.setViewportSize({width:1920,height:1200});await tv.screenshot({path:out+"/03-reveal-1920x1200.png"});
 const reduced=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:"reduce"});await reduced.goto(base);await reduced.locator(".question.reveal").waitFor();await reduced.waitForFunction(()=>document.querySelectorAll(".roster .paper-rig.rig-active").length===2);assert.equal(await reduced.locator(".roster .paper-rig[data-rig-body=rest]").count(),2);await reduced.screenshot({path:out+"/04-reduced-motion.png"});
 await phone.screenshot({path:out+"/05-phone.png"});await tv.waitForTimeout(1200);const video=tv.video();await recording.close();if(video)await rename(await video.path(),out+"/reaction-session.webm");assert.deepEqual(failures,[]);console.log("Раздельные головы/тела, моргание, мысль, кивок, реакция, пять поз победителя, неизменный соседний герой, reduced motion и ручное продолжение — OK");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
