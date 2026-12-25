import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-scenarios-"));
const out=path.resolve("dist/scenarios");await mkdir(out,{recursive:true});
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});
let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf="";const timer=setTimeout(()=>reject(Error("Сервер не запустился")),10000);server.stdout.on("data",c=>{buf+=c;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});server.once("exit",()=>reject(Error("Сервер завершился")))});
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox"]}:{headless:true});
 const failures=[];
 const shot=async(p,n)=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:path.join(out,n+".png"),animations:"disabled"});const bounds=await p.evaluate(()=>{const d=document.querySelector("#scenarioDialog");return {overflow:document.documentElement.scrollWidth>innerWidth,dialog:d.open?{w:d.getBoundingClientRect().width,h:d.getBoundingClientRect().height,scroll:d.scrollWidth>d.clientWidth}:null}});assert(!bounds.overflow);if(bounds.dialog)assert(!bounds.dialog.scroll&&bounds.dialog.w<=p.viewportSize().width+.5&&bounds.dialog.h<=p.viewportSize().height+.5,JSON.stringify(bounds))};
 for(const [w,h] of [[1440,900],[390,844],[320,640]]){
  const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:"reduce"});p.on("pageerror",e=>failures.push(e.message));
  await p.goto(base+"/editor");await p.locator("#newBtn").click();await p.locator("#scenarioDialog[open]").waitFor();
  assert.equal(await p.locator("[data-scenario]").count(),37);await shot(p,"01-catalog-"+w);
  await p.locator('[data-group="party"]').click();assert.equal(await p.locator("[data-scenario]").count(),8);await shot(p,"02-party-"+w);
  await p.locator("#scenarioSearch").fill("фото");assert.ok(await p.locator('[data-scenario="caption"]').isVisible());
  await p.locator("#closeScenario").click();assert.equal(await p.locator("#list .item").count(),0);
  await p.locator("#newBtn").click();await p.locator("#scenarioSearch").fill("точное число");assert.equal(await p.locator("[data-scenario]").count(),1);
  await p.locator('[data-scenario="exact-number"]').click();assert.equal(await p.locator("#numberRule").inputValue(),"exact");assert.equal(await p.locator("#targetNumber").inputValue(),"");assert.match(await p.locator("#chooseScenario").innerText(),/Точное число/);assert.equal(await p.locator("#manualScenario").evaluate(e=>e.open),false);
  await p.locator("#prompt").fill("Сколько лап у кота?");await p.locator("#targetNumber").fill("4");await p.locator("#targetNumber").blur();await shot(p,"03-exact-editor-"+w);
  await p.locator("#chooseScenario").click();await p.locator('[data-scenario="approx-number"]').click();assert.equal(await p.locator("#prompt").inputValue(),"Сколько лап у кота?");assert.equal(await p.locator("#targetNumber").inputValue(),"4");assert.equal(await p.locator("#numberRule").inputValue(),"tolerance");assert.equal(await p.locator("#numberTolerance").inputValue(),"");
  await p.locator("#numberTolerance").fill("1");await p.locator("#numberTolerance").blur();assert.match(await p.locator("#validation").innerText(),/Задание готово/);
  await p.reload();assert.match(await p.locator("#chooseScenario").innerText(),/Число с допуском/);assert.equal(await p.locator("#numberTolerance").inputValue(),"1");await shot(p,"04-tolerance-editor-"+w);
  await p.locator("#chooseScenario").click();p.once("dialog",d=>d.dismiss());await p.locator('[data-scenario="funny"]').click();assert.ok(await p.locator("#scenarioDialog[open]").isVisible());await p.locator("#closeScenario").click();assert.equal(await p.locator("#numberRule").inputValue(),"tolerance");
  await p.close();
 }
 const all=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});all.on("pageerror",e=>failures.push(e.message));await all.goto(base+"/editor");
 const definitions=await all.evaluate(()=>globalThis.VideologicaScenarios.items);
 for(const p of definitions){await all.locator("#newBtn").click();await all.locator('[data-scenario="'+p.id+'"]').click();assert.equal(await all.locator("#inputType").inputValue(),p.input,p.id);assert.equal(await all.locator("#mode").inputValue(),p.mode,p.id);assert.ok((await all.locator("#chooseScenario").innerText()).includes(p.title),p.id);if(p.input==="number")assert.equal(await all.locator("#numberRule").inputValue(),p.numberRule);if(p.memory)assert(await all.locator("#memoryToggle").isChecked());assert.ok(await all.locator("#prompt").isVisible())}
 assert.equal(await all.locator("#list .item").count(),37);await all.close();
 assert.deepEqual(failures,[]);console.log("37 сценариев, 3 размера, поиск, фильтры, отмена, переключение и перезагрузка.");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
