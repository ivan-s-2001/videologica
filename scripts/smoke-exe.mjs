import {spawn} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"video-smoke-"));const exe=path.resolve("dist",process.platform==="win32"?"Videologica.exe":"Videologica");
const proc=spawn(exe,["--port=8919","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:dir},stdio:["ignore","pipe","pipe"]});proc.stdout.pipe(process.stdout);proc.stderr.pipe(process.stderr);
try{
 let ready=false;for(let i=0;i<80;i++){try{const r=await fetch("http://127.0.0.1:8919/api/health");if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250))}
 if(!ready)throw Error("EXE server not ready");
 for(const u of ["/","/editor","/style.css","/api/games","/assets/characters/0-idle.svg","/festival/logic/catalog.json","/festival/logic/gem-stone.svg","/assets/type/onest-cyrillic-wght-normal.woff2"]){const res=await fetch("http://127.0.0.1:8919"+u);if(!res.ok||(await res.arrayBuffer()).byteLength===0)throw Error("Missing "+u)}
 for(const name of ["party-step-open.ogg","party-answer-reveal.ogg","party-buzzer.ogg","party-timer-warning.ogg","party-applause.ogg"]){const sound=await fetch("http://127.0.0.1:8919/assets/sfx/"+name);if(!sound.ok||!sound.headers.get("content-type").startsWith("audio/ogg")||Buffer.from(await sound.arrayBuffer()).subarray(0,4).toString()!=="OggS")throw Error("Bundled local sound failed: "+name)}
 if(!(await fetch("http://127.0.0.1:8919/assets/music.js")).ok)throw Error("Local scene music module missing");
 const portrait=await fetch("http://127.0.0.1:8919/api/avatar.svg?base=0&pose=cheer&head=longCurly&accessory=glasses&shirt=315b54&hair=c93305&skin=d08b5b&beard=none");
 if(!portrait.ok||!(await portrait.text()).startsWith("<svg"))throw Error("Offline avatar generator failed");
 const module=await fetch("http://127.0.0.1:8919/assets/avatar-options.js?v=019");if(!module.ok||module.headers.get("cache-control")!=="no-cache")throw Error("Stale module cache");
 const sprite=await fetch("http://127.0.0.1:8919/api/avatar-previews.svg",{headers:{"Accept-Encoding":"gzip"}});const spriteText=await sprite.text();if(!sprite.ok||!spriteText.includes('id="head-longCurly"')||(spriteText.match(/<symbol /g)||[]).length!==44)throw Error("Offline avatar carousel failed");
 const cap=await fetch("http://127.0.0.1:8919/api/avatar.svg?base=0&pose=idle&head=hatBeanie&accessory=none&shirt=e9b56b&hair=353442&skin=edb98a&beard=none&headwear=315b54&v=2");if(!cap.ok||!(await cap.text()).includes('fill="#315b54"'))throw Error("Headwear color failed");

 console.log("Executable starts its own server and serves bundled assets.");
}finally{proc.kill();await new Promise(r=>{if(proc.exitCode!==null)r();else proc.once("exit",r)});fs.rmSync(dir,{recursive:true,force:true})}
const standDir=fs.mkdtempSync(path.join(os.tmpdir(),"video-stand-exe-"));
const stand=spawn(exe,["--test-mode","--no-open"],{env:{...process.env,VIDEOLOGICA_DATA:standDir},stdio:["ignore","pipe","pipe"]});stand.stderr.pipe(process.stderr);
try{
 const base=await new Promise((resolve,reject)=>{let buf="";const timer=setTimeout(()=>reject(Error("Тестовый EXE не запустился")),20000);stand.stdout.on("data",d=>{buf+=d;const m=buf.match(/ТВ: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});stand.once("exit",()=>reject(Error("Тестовый EXE завершился")))});
 const lobby=await(await fetch(base+"/api/lobby")).json();
 if(!lobby.testMode||lobby.testPorts.length!==2||new Set(lobby.testPorts).size!==2)throw Error("Не запущены независимые пульты");
 for(const u of [base+"/test",base+"/test.js",base+"/test.css",...lobby.testPorts.map(p=>"http://127.0.0.1:"+p+"/join")])if(!(await fetch(u)).ok)throw Error("Нет ресурса стенда: "+u);
 if(fs.readdirSync(standDir).length)throw Error("Тестовый режим изменил данные");
 console.log("Тестовый EXE поднимает изолированную комнату, пять пультов и ТВ.");
}finally{stand.kill();await new Promise(r=>{if(stand.exitCode!==null)r();else stand.once("exit",r)});fs.rmSync(standDir,{recursive:true,force:true})}
