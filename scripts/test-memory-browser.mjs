import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-memory-")),out="dist/memory";await mkdir(out,{recursive:true});
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf="";server.stdout.on("data",v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once("exit",reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body?"POST":"GET",headers:{...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});assert.ok(r.ok,url);return r.json()};
 const b=await api("/api/bootstrap"),pack={version:1,id:"memory-demo",title:"Вечер друзей",theme:"studio",items:[{id:"one",mode:"logic",input:"choice",scenario:"memory-choice",memory:true,prompt:"Чего не было среди предметов?",rows:[["@gift","@clock","@open-book","@key"]],options:["Книга","Ключ","Мандарин","Часы"],correct:2,seconds:60,points:100,explanation:"Мандарина не было."}]};
 await api("/api/logic-editor",pack,b.editorToken);browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--single-process","--disable-gpu"]}:{headless:true});const errors=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:"reduce"});p.on("pageerror",e=>errors.push(e.message));return p};
 const tv=await page(1920,1080),phone=await page(320,640);await tv.goto(base+"/?lobby=1");await tv.locator(".lobby").waitFor();
 const players=[];for(let i=0;i<5;i++)players.push(await api("/api/join",{code:b.code,name:"Игрок "+(i+1),avatar:i}));
 await phone.addInitScript(token=>sessionStorage.setItem("video-player",token),players[0].token);await phone.goto(base+"/join?room="+b.code);
 await api("/api/action",{type:"start",packId:pack.id},b.hostToken);await tv.locator(".intro").waitFor();await tv.locator("#next").click();await tv.locator(".memory-scene").waitFor();
 await phone.locator(".video-wait").waitFor();assert.equal(await tv.locator(".memory-art img").count(),4);assert(!await phone.locator(".phone-options").count());assert(!await tv.getByText(pack.items[0].prompt,{exact:true}).count());await tv.screenshot({path:out+"/01-observe.png"});await phone.screenshot({path:out+"/01-phone.png"});
 await tv.locator("#next").click();await tv.locator(".question:not(.reveal)").waitFor();await phone.locator(".phone-question").waitFor();assert.equal(await tv.locator(".challenge-art").count(),0);assert.equal(await phone.locator("#toggleClues").count(),0);assert(await tv.getByText(pack.items[0].prompt,{exact:true}).isVisible());await tv.screenshot({path:out+"/02-answer.png"});
 const view=await new Promise((resolve,reject)=>fetch(base+"/api/events?token="+b.hostToken).then(async r=>{const rd=r.body.getReader(),dec=new TextDecoder();let t="";while(!t.includes("\n\n"))t+=dec.decode((await rd.read()).value,{stream:true});await rd.cancel();resolve(JSON.parse(t.split("\n")[0].replace(/^data: /,"")))}).catch(reject));
 for(const p of players)await api("/api/action",{type:"answer",roundId:view.roundId,value:view.question.options.indexOf("Мандарин")},p.token);
 await tv.locator(".question.reveal").waitFor();assert.equal(await tv.locator(".challenge-art img").count(),4);assert.equal(await tv.locator(".player-answer.yes").count(),5);await tv.screenshot({path:out+"/03-reveal.png"});
 assert.deepEqual(errors,[]);console.log("Задание на память: показ → скрытие → ответ → возвращение подсказок, 5 игроков и пульт 320px.");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
