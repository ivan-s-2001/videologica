import fs from "node:fs";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {build} from "esbuild";
const out=path.resolve("dist");fs.mkdirSync(out,{recursive:true});
await build({entryPoints:["src/server.mjs"],outfile:path.join(out,"main.cjs"),bundle:true,platform:"node",target:"node24",format:"cjs",minify:true});
const assets={};
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else assets[path.relative("public",p).split(path.sep).join("/")]=path.resolve(p)}}
walk("public");
const config={main:path.join(out,"main.cjs"),output:path.join(out,"sea.blob"),disableExperimentalSEAWarning:true,useSnapshot:false,useCodeCache:false,assets};
fs.writeFileSync(path.join(out,"sea.json"),JSON.stringify(config));
const run=(bin,args)=>{const r=spawnSync(bin,args,{stdio:"inherit"});if(r.status!==0)throw Error(bin+" failed")};
run(process.execPath,["--experimental-sea-config",path.join(out,"sea.json")]);
const exe=path.join(out,process.platform==="win32"?"Videologica.exe":"Videologica");fs.copyFileSync(process.execPath,exe);
if(process.platform!=="win32")fs.chmodSync(exe,0o755);
if(process.platform==="win32"){ // PE signature must be removed before injection; unsigned builds remain unsigned.
 const sdk=process.env["ProgramFiles(x86)"];
 if(sdk){const bin=path.join(sdk,"Windows Kits","10","bin");
  try{const versions=fs.readdirSync(bin).filter(x=>/^10\./.test(x)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).reverse();const signtool=versions.map(v=>path.join(bin,v,"x64","signtool.exe")).find(f=>fs.existsSync(f));if(signtool){const r=spawnSync(signtool,["remove","/s",exe],{stdio:"inherit"});if(r.status!==0)console.log("No existing signature removed");}}catch(e){console.log("Signature removal tool unavailable",e.message)}
 }
}
const postject=path.resolve("node_modules/postject/dist/cli.js");
run(process.execPath,[postject,exe,"NODE_SEA_BLOB",path.join(out,"sea.blob"),"--sentinel-fuse","NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2"]);
console.log(exe);
