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
 const sound=await fetch("http://127.0.0.1:8919/assets/sfx/switch1.ogg");if(!sound.ok||!sound.headers.get("content-type").startsWith("audio/ogg")||Buffer.from(await sound.arrayBuffer()).subarray(0,4).toString()!=="OggS")throw Error("Bundled local sound failed");
 const portrait=await fetch("http://127.0.0.1:8919/api/avatar.svg?base=0&pose=cheer&head=longCurly&accessory=glasses&shirt=315b54&hair=c93305&skin=d08b5b&beard=none");
 if(!portrait.ok||!(await portrait.text()).startsWith("<svg"))throw Error("Offline avatar generator failed");
 console.log("Executable starts its own server and serves bundled assets.");
}finally{proc.kill();await new Promise(r=>{if(proc.exitCode!==null)r();else proc.once("exit",r)});fs.rmSync(dir,{recursive:true,force:true})}
