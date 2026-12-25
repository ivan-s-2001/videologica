import {spawn} from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
const exe=path.resolve("dist/desktop/Videologica.exe");
for(const testMode of [false,true]){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"videologica-desktop-"));
 const report=path.join(dir,"report.json"),data=path.join(dir,"data");
 const args=["--desktop-smoke","--disable-gpu","--port=0",...(testMode?["--test-mode"]:[])];
 const child=spawn(exe,args,{env:{...process.env,VIDEOLOGICA_DESKTOP_SMOKE:report,VIDEOLOGICA_DATA:data},stdio:["ignore","pipe","pipe"],windowsHide:true});
 child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);
 try{
  const result=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error("Нативное окно не завершило проверку")),180000);
   child.once("error",e=>{clearTimeout(timeout);reject(e)});
   child.once("exit",async code=>{clearTimeout(timeout);try{const r=JSON.parse(await fs.readFile(report,"utf8"));if(code!==0||r.error)reject(Error(r.error??"Код завершения "+code));else resolve(r)}catch(e){reject(e)}});
  });
  assert.ok(result.electron);assert.equal(result.windowCount,1);
  assert.match(result.url,new RegExp("http://127\\.0\\.0\\.1:\\d+"+(testMode?"/test":"/")+"$"));
  if(testMode)assert.equal(result.frames,6);else{assert.equal(result.sizes.length,4);assert.equal(result.fullscreenAfter,true);assert.match(result.editorWindow,/\/editor\?embedded=1$/);assert.deepEqual(result.embedded,{opened:true,reopenedWithShortcut:true,returned:true,draftPreserved:true,playersPreserved:2,windowCount:1})}
  console.log("Нативное окно:",result);
 }finally{if(child.exitCode===null)child.kill();await fs.rm(dir,{recursive:true,force:true})}
}
