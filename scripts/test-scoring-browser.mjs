import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-partial-")),out="dist/scoring";await mkdir(out,{recursive:true});
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf="";server.stdout.on("data",v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once("exit",reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body?"POST":"GET",headers:{...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});assert.ok(r.ok,url);return r.json()};
 const b=await api("/api/bootstrap"),pack={version:1,id:"partial-demo",title:"Вечер друзей",theme:"studio",items:[{id:"one",mode:"logic",input:"multiple",partialCredit:true,prompt:"Какие из этих вещей измеряют время?",rows:[],options:["Будильник","Компас","Секундомер","Термометр"],correctChoices:[0,2],seconds:60,points:100,explanation:"Будильник и секундомер."}]};
 await api("/api/logic-editor",pack,b.editorToken);browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--single-process","--disable-gpu"]}:{headless:true});const errors=[];
 const page=async(w,h)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:"reduce"});p.on("pageerror",e=>errors.push(e.message));return p};
 const tv=await page(1920,1080),phone=await page(320,640);await tv.goto(base+"/?lobby=1");await tv.locator(".lobby").waitFor();
 const players=[];for(let i=0;i<5;i++)players.push(await api("/api/join",{code:b.code,name:"Игрок "+(i+1),avatar:i}));
 await phone.addInitScript(token=>sessionStorage.setItem("video-player",token),players[0].token);await phone.goto(base+"/join?room="+b.code);
 await api("/api/action",{type:"start",packId:pack.id},b.hostToken);await tv.locator(".intro").waitFor();await tv.locator("#next").click();await tv.locator(".question:not(.reveal)").waitFor();
 const view=await new Promise((resolve,reject)=>fetch(base+"/api/events?token="+b.hostToken).then(async r=>{const rd=r.body.getReader(),dec=new TextDecoder();let t="";while(!t.includes("\n\n"))t+=dec.decode((await rd.read()).value,{stream:true});await rd.cancel();resolve(JSON.parse(t.split("\n")[0].replace(/^data: /,"")))}).catch(reject));
 const idx=x=>view.question.options.indexOf(x),values=[[idx("Будильник")],[idx("Будильник"),idx("Секундомер")],[0,1,2,3],[idx("Компас")],[idx("Секундомер"),idx("Термометр")]];
 for(let i=0;i<players.length;i++)await api("/api/action",{type:"answer",roundId:view.roundId,value:values[i]},players[i].token);
 await tv.locator(".question.reveal").waitFor();assert.equal(await tv.locator(".player-answer.partial").count(),1);assert.equal(await tv.locator(".player-answer.partial .result-seal b").textContent(),"+50");assert.equal(await tv.locator(".player-answer.yes").count(),1);assert.equal(await tv.locator(".player-answer.no").count(),3);await phone.locator(".phone-score").waitFor();assert(await phone.getByText("Частично верно",{exact:true}).isVisible());await tv.screenshot({path:out+"/01-reveal.png"});await phone.screenshot({path:out+"/02-phone.png"});
 await tv.locator("#revealDetails").click();await tv.locator(".result-card.partial").waitFor();assert.equal(await tv.locator(".result-card.partial").count(),1);await tv.screenshot({path:out+"/03-details.png"});
 assert.deepEqual(errors,[]);console.log("Частичные баллы на ТВ и телефоне: +50, +100, 0 за лишние ответы.");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
