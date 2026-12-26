import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
const data=await mkdtemp(path.join(tmpdir(),"vl-themes-")),out=path.resolve("dist/themes");await mkdir(out,{recursive:true});
const server=spawn(process.execPath,["src/server.mjs","--port=0","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"]});
let browser;
try{
 const base=await new Promise((resolve,reject)=>{let buf="";const timer=setTimeout(()=>reject(Error("Сервер не запустился")),10000);server.stdout.on("data",c=>{buf+=c;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});server.once("exit",()=>reject(Error("Сервер завершился")))});
 browser=await chromium.launch(process.env.VIDEOLOGICA_CHROMIUM?{executablePath:process.env.VIDEOLOGICA_CHROMIUM,args:["--no-sandbox"]}:{headless:true});
 const failures=[],requests=[];const editor=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"no-preference"});editor.on("pageerror",e=>failures.push(e.message));editor.on("request",r=>{if(r.frame()?.url().includes("stage-preview")&&r.url().includes("/api/"))requests.push(r.url())});
 const b=await (await fetch(base+"/api/bootstrap")).json();const deck=await (await fetch(base+"/api/logic-editor?id=videologica-studio-demo",{headers:{Authorization:"Bearer "+b.editorToken}})).json();
 await editor.goto(base+"/editor");await editor.locator("#librarySelect").waitFor();await editor.locator("#fileImport").setInputFiles({name:"demo.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(deck))});await editor.locator("#prompt").waitFor({timeout:8000}).catch(async e=>{console.error("IMPORT",await editor.locator("#toast").textContent(),failures);throw e});
 const tf=editor.frameLocator("#stage iframe"),pf=editor.frameLocator("#phone iframe");
 const colors=new Set(),themes=await editor.locator("#packTheme option").evaluateAll(els=>els.map(e=>e.value));assert.equal(themes.length,10);
 for(const id of themes){
  await editor.locator("#packTheme").selectOption(id);
  await tf.locator('.studio[data-theme="'+id+'"]').waitFor();await tf.locator(".question").waitFor();
  colors.add(await tf.locator(".studio").evaluate(el=>getComputedStyle(el).backgroundColor));
  // Реальные декорации должны быть загружены и не создавать интерактивного слоя.
  const scenery=await tf.locator(".studio").evaluate(async el=>{
   const decor=el.querySelector(".theme-decor"),motifs=[...decor.querySelectorAll("i")];
   const resolved=[getComputedStyle(el).backgroundImage,...motifs.map(m=>getComputedStyle(m).backgroundImage)];
   const urls=resolved.map(x=>x.match(/url\(["']?(.*?)["']?\)/)?.[1]);
   const dims=await Promise.all(urls.map(async u=>{if(!u)return null;const img=new Image();img.src=u;await img.decode();return [img.naturalWidth,img.naturalHeight]}));
   return {urls,dims,events:getComputedStyle(decor).pointerEvents,hidden:decor.getAttribute("aria-hidden")};
  });
  assert.equal(scenery.events,"none");assert.equal(scenery.hidden,"true");
  assert(scenery.urls[0]?.endsWith("/assets/scenery/"+id+"-stage.svg"));for(const i of [1,2])assert(scenery.urls[i]?.includes("/assets/paper-objects/themes/")&&scenery.urls[i]?.endsWith(".webp"),"Не та декорация: "+id);
  assert.deepEqual(scenery.dims[0],[1920,1080]);assert(scenery.dims.slice(1).every(d=>d[0]>100&&d[1]>100));

  await tf.locator(".studio").evaluate(async el=>{await document.fonts.ready;await Promise.all([...el.querySelectorAll("img")].map(x=>x.decode().catch(()=>{})))});
  const metrics=await tf.locator(".studio").evaluate(el=>{const r=el.getBoundingClientRect();return {w:r.width,h:r.height,players:el.querySelectorAll(".contestant").length,broken:[...el.querySelectorAll("img")].filter(x=>!x.complete||!x.naturalWidth).length}});
  assert.equal(metrics.players,5);assert.equal(metrics.broken,0);const seatColors=await tf.locator(".roster").evaluate(el=>({back:getComputedStyle(el,"::before").backgroundColor,colors:[...el.querySelectorAll(".contestant")].map(c=>getComputedStyle(c,"::before").backgroundColor)}));const rgb=v=>{if(v.startsWith("color(srgb"))return v.match(/[-\d.]+/g).slice(0,3).map(Number);return v.match(/[-\d.]+/g).slice(0,3).map(x=>Number(x)/255)};const lum=v=>rgb(v).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);const back=lum(seatColors.back);assert.equal(new Set(seatColors.colors).size,5);for(const seat of seatColors.colors){const light=lum(seat);assert((Math.max(back,light)+.05)/(Math.min(back,light)+.05)>1.35,"Цвет персонажа сливается с общей подложкой: "+id+" "+seat)};assert(Math.abs(metrics.w/metrics.h-16/9)<.01);
  await tf.locator(".studio").screenshot({path:path.join(out,id+"-tv.png"),animations:"disabled"});
 }
 assert.equal(colors.size,10);
 // Generated illustration picker uses actual local WebP and embeds a portable image.
 await editor.locator("[data-picker]").first().click();
 await editor.locator("[data-paper-asset]").first().waitFor();
 assert.equal(await editor.locator("[data-paper-asset]").count(),48);
 await editor.locator("#assetSearch").fill("correct-check");
 const paper=editor.locator('[data-paper-asset="game/correct-check.webp"]');
 await paper.waitFor();assert(await paper.locator("img").evaluate(async i=>{await i.decode();return i.naturalWidth>0}));
 await paper.click();await editor.locator("#pickerDialog").waitFor({state:"hidden"});
 assert(await editor.locator("#hintRows img[src^='data:image/webp']").count()>0);
 // Restore the original deck so coverage of existing modes is unchanged.
 await editor.locator("#fileImport").setInputFiles({name:"demo.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(deck))});
 await editor.locator("#prompt").waitFor();

 await editor.locator('#packTheme').selectOption("birthday");
 await tf.locator('.studio[data-theme=birthday]').waitFor();await editor.screenshot({path:path.join(out,"editor-birthday.png"),animations:"disabled"});
 // Every supported answer mechanism uses the live TV and phone renderer, including reveal.
 for(const q of deck.items){
  await editor.locator('[data-id="'+q.id+'"]').click();await tf.locator('.question[data-input="'+q.input+'"]').waitFor();
  assert.equal(await tf.locator(".contestant").count(),5);
  await editor.locator('button[data-device="phone"]').click();
  await pf.locator('.phone-question[data-input="'+q.input+'"]').waitFor();
  await editor.locator('button[data-device="tv"]').click();
  await editor.locator("#revealToggle").click();
  if(["creative","bluff"].includes(q.input)){await tf.locator(".creative-vote").waitFor();await editor.locator("#revealToggle").click()}
  await tf.locator(".question.reveal").waitFor();
  await tf.locator(".studio").screenshot({path:path.join(out,"reveal-"+q.input+".png"),animations:"disabled"});
 }
 // During editing, players never restart animation. A phase change animates the actual scene.
 await editor.locator('[data-id="'+deck.items[0].id+'"]').click();await tf.locator(".question:not(.reveal)").waitFor();
 await tf.locator(".contestant").first().evaluate(el=>window.__firstContestant=el);
 await editor.locator("#prompt").fill("Проверка композиции");
 await tf.locator(".question h1").filter({hasText:"Проверка композиции"}).waitFor();
 assert.equal(await tf.locator(".contestant").first().evaluate(el=>window.__firstContestant===el),true);
 assert.equal(await tf.locator("html").getAttribute("data-preview-motion"),"still");
 await editor.locator("#revealToggle").click();await tf.locator(".question.reveal").waitFor();assert.equal(await tf.locator("html").getAttribute("data-preview-motion"),"phase");
 await editor.locator("#packTheme").selectOption("wedding");await editor.reload();assert.equal(await editor.locator("#packTheme").inputValue(),"wedding");
 assert.deepEqual(requests,[],"Предпросмотр не должен обращаться к API комнаты");
 // Actual game theme selection is independent of the saved theme.
 const tv=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:"reduce"});tv.on("pageerror",e=>failures.push(e.message));await tv.goto(base);await tv.locator("#menuPlay").waitFor();assert.equal(await tv.locator(".join-board").count(),0);assert.ok(await tv.locator("#menuExit").isVisible());for(const [w,h] of [[1280,720],[1024,768],[2560,1080],[800,600],[3840,2160]]){await tv.setViewportSize({width:w,height:h});const bad=await tv.locator(".studio").evaluate(el=>{const r=el.getBoundingClientRect();return [...el.querySelectorAll(".home-copy h1,.home-actions button,.home-actions a,.home-connected,.home-stage")].filter(x=>{const b=x.getBoundingClientRect();return b.x<r.x-1||b.right>r.right+1||b.y<r.y-1||b.bottom>r.bottom+1}).length});assert.equal(bad,0,`Меню ${w}×${h}`)}await tv.setViewportSize({width:1920,height:1080});await tv.screenshot({path:path.join(out,"main-menu.png"),animations:"disabled"});await tv.locator("#menuSettings").click();await tv.locator(".launch-settings").waitFor();assert.equal(await tv.locator("[data-theme-option]").count(),10);await tv.locator('[data-theme-option="newyear"]').click();await tv.locator('.studio[data-theme=newyear]').waitFor();await tv.screenshot({path:path.join(out,"settings-newyear.png"),animations:"disabled"});await tv.locator("#menuBack").click();await tv.locator("#menuPlay").click();assert.equal(await tv.locator(".join-board").count(),0);await tv.screenshot({path:path.join(out,"choose-game.png"),animations:"disabled"});await tv.locator("#openLobby").click();await tv.locator(".join-board").waitFor();await tv.locator('.studio[data-theme=newyear]').waitFor();await tv.screenshot({path:path.join(out,"lobby-newyear.png"),animations:"disabled"});
 const boot=await (await fetch(base+"/api/bootstrap")).json();for(let i=0;i<2;i++)await fetch(base+"/api/join",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:boot.code,name:"Игрок "+i,avatar:i})});
 await tv.locator("#start").click();await tv.locator('.studio[data-phase=intro][data-theme=newyear]').waitFor();await tv.screenshot({path:path.join(out,"intro-newyear.png"),animations:"disabled"});
 assert.deepEqual(failures,[]);console.log("10 оформлений, все форматы ТВ и пульта, раскрытие, неподвижные игроки, настройки комнаты и редактора — проверены.");
}finally{await browser?.close();server.kill();await rm(data,{recursive:true,force:true})}
