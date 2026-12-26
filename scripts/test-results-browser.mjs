import {finishTestTie} from "./test-tie-helper.mjs";
// Проверяем настоящую сцену разбора на ТВ: ответы, авторство и ручное продолжение.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-results-")),out="dist/results";await mkdir(out,{recursive:true});
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf="";server.stdout.on("data",v=>{buf+=v;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m)resolve(m[1])});server.once("exit",reject);setTimeout(()=>reject(Error("Нет сервера")),10000).unref()});
 const api=async(url,body,token)=>{const r=await fetch(base+url,{method:body?"POST":"GET",headers:{...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});assert.ok(r.ok,url);return r.json()};
 const b=await api("/api/bootstrap"),pack={version:1,id:"results-demo",title:"Вечер друзей",theme:"studio",items:[{id:"one",mode:"logic",input:"choice",prompt:"Что объединяет эти картинки?",rows:[["@gift","@clock"]],options:["Новый год","День рождения","Опоздание","Сюрприз"],correct:0,seconds:60,points:100,explanation:"Под бой курантов мы встречаем Новый год и дарим подарки."}]};
 await api("/api/logic-editor",pack,b.editorToken);
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--single-process","--disable-gpu"]}:{headless:true});
 const tv=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:"reduce"}),errors=[];tv.on("pageerror",e=>errors.push(e.message));
 await tv.goto(base+"/?lobby=1");await tv.locator(".lobby").waitFor();
 const people=["Игрок 1","Игрок 2","Игрок 3","Игрок 4","Игрок 5"],players=[];
 for(let i=0;i<people.length;i++)players.push(await api("/api/join",{code:b.code,name:people[i],avatar:i}));
 await api("/api/action",{type:"start",packId:pack.id},b.hostToken);await tv.locator(".intro").waitFor();await tv.locator("#next").click();await tv.locator(".question:not(.reveal)").waitFor();
 const view=await new Promise((resolve,reject)=>fetch(base+"/api/events?token="+b.hostToken).then(async r=>{const rd=r.body.getReader(),dec=new TextDecoder();let t="";while(!t.includes("\n\n"))t+=dec.decode((await rd.read()).value,{stream:true});await rd.cancel();resolve(JSON.parse(t.split("\n")[0].replace(/^data: /,"")))}).catch(reject));
 const values=["Новый год","Опоздание","Сюрприз","Новый год","День рождения"].map(x=>view.question.options.indexOf(x));for(let i=0;i<players.length;i++)await api("/api/action",{type:"answer",roundId:view.roundId,value:values[i]},players[i].token);
 await tv.locator(".answer-roster").waitFor();assert.equal(await tv.locator(".player-answer").count(),5);
 for(let i=0;i<5;i++){const c=tv.locator(".contestant").nth(i);assert.equal(await c.locator(".desk span").textContent(),people[i]);assert.equal(await c.locator(".player-answer span").textContent(),view.question.options[values[i]]);}
 assert.equal(await tv.locator(".player-answer.yes").count(),2);assert.equal(await tv.locator(".player-answer.no").count(),3);assert.equal(await tv.locator(".player-answer .result-seal.yes .seal-art").count(),2);assert.equal(await tv.locator(".player-answer .result-seal.no .seal-art").count(),3);assert.deepEqual(await tv.locator(".player-answer .result-seal.yes b").allTextContents(),["+100","+100"]);assert.deepEqual(await tv.locator(".player-answer .result-seal.no b").allTextContents(),["0","0","0"]);assert.equal(await tv.locator(".player-answer").first().evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(0, 0, 0, 0)");assert.match(await tv.locator(".player-answer").first().evaluate(e=>getComputedStyle(e,"::before").clipPath),/^polygon/);
 await tv.screenshot({path:out+"/01-reveal.png"});await tv.locator("#revealDetails").click();await tv.locator(".result-cards").waitFor();
 assert.equal(await tv.locator(".result-card").count(),5);assert.equal(await tv.locator(".result-card .result-seal").count(),5);for(const seal of await tv.locator(".result-card .result-seal").all()){assert.equal(await seal.evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(0, 0, 0, 0)");}assert.match(await tv.locator(".result-card").first().evaluate(e=>getComputedStyle(e,"::before").clipPath),/^polygon/);assert(!await tv.locator(".roster").isVisible());assert.equal(await tv.locator(".explanation").textContent(),pack.items[0].explanation);
 await tv.screenshot({path:out+"/02-answers.png"});
 await tv.locator("#revealDetails").click();await tv.locator(".answer-roster").waitFor();await tv.waitForTimeout(600);assert.equal(await tv.locator(".question.reveal").count(),1);await tv.locator("#next").click();await tv.locator(".tie-ready,.final").waitFor();await finishTestTie(base,b.hostToken,players);await tv.locator(".final").waitFor();
 assert.deepEqual(errors,[]);console.log("Пять игроков: правильные и ошибочные ответы, авторы, баллы, полный разбор и ручное продолжение — OK");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}

