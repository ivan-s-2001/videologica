import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {spawn} from "node:child_process";
import {randomBytes,timingSafeEqual} from "node:crypto";
import {gzipSync} from "node:zlib";
import QRCode from "qrcode";
import {networkInfo} from "./network.mjs";
import {renderAvatar,renderAvatarPreviewSprite} from './avatar.mjs';
import {Game,validatePack} from "./engine.mjs";
import {MEDIA,decodeData} from "./media.mjs";
import {starter} from "./packs.mjs";
import studioDemo from "../packs/community/studio-demo.json" with {type:"json"};
import friendsNight from "../packs/community/friends-night.json" with {type:"json"};
const args=process.argv.slice(2),testMode=args.includes("--test-mode");
const dataDir=path.resolve(process.env.VIDEOLOGICA_DATA??(process.platform==="win32"?path.join(process.env.LOCALAPPDATA??os.homedir(),"Videologica"):path.join(os.homedir(),".local","share","videologica")));
const publicDir=path.resolve(process.env.VIDEOLOGICA_PUBLIC_DIR??"public");
const sea=process.versions.electron?null:process.getBuiltinModule("node:sea");
const embedded=sea?.isSea()?new Set(sea.getAssetKeys()):null;
const asset=(key)=>{
 if(!/^[a-zA-Z0-9_./-]+$/.test(key)||key.includes(".."))return null;
 if(embedded)return embedded.has(key)?Buffer.from(sea.getAsset(key)):null;
 const file=path.resolve(publicDir,key);if(!file.startsWith(publicDir+path.sep))return null;
 try{return fs.statSync(file).isFile()?fs.readFileSync(file):null}catch{return null}
};
const catalog=JSON.parse(asset("assets/logic/catalog.json").toString("utf8"));
const knownAssets=new Set(catalog.map(x=>x.slug));
const game=new Game(), builtin=validatePack(starter,{assets:knownAssets}),demo=validatePack(studioDemo,{assets:knownAssets});
const builtins=[demo,validatePack(friendsNight,{assets:knownAssets}),builtin],builtinIds=new Set(builtins.map(p=>p.id));
if(!testMode)fs.mkdirSync(dataDir,{recursive:true});
const editorTokenFile=path.join(dataDir,"editor-token");
let editorToken;
if(testMode)editorToken=randomBytes(12).toString("hex");else try{editorToken=fs.readFileSync(editorTokenFile,"utf8").trim();if(!/^[a-f0-9]{24}$/.test(editorToken))throw Error()}catch{editorToken=randomBytes(12).toString("hex");fs.writeFileSync(editorTokenFile,editorToken,{mode:0o600})}
const gamesFile=path.join(dataDir,"games.json");
let library=[];
try{if(!testMode&&fs.existsSync(gamesFile)){const raw=JSON.parse(fs.readFileSync(gamesFile,"utf8"));library=raw.map(p=>validatePack(p,{assets:knownAssets}));}}catch(e){console.error("Не удалось прочитать библиотеку, исходный файл сохранён:",e.message);if(process.versions.electron)throw Error("Не удалось прочитать библиотеку. Исходный файл сохранён.");process.exit(1)}
const allGames=()=>[...builtins,...library.filter(p=>!builtinIds.has(p.id))];
const meta=()=>allGames().map(p=>({id:p.id,title:p.title,description:p.description,theme:p.theme,count:p.items.length,builtin:builtinIds.has(p.id)}));
const getPack=id=>allGames().find(p=>p.id===id);
const clients=new Set();
let lastRev=game.revision;
const json=(res,status,value)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(value))};
function broadcast(){
 if(game.revision===lastRev)return;lastRev=game.revision;
 for(const c of clients){const {res,token}=c;try{
  if(!game.role(token)){clients.delete(c);res.end("event: revoked\ndata: {}\n\n");continue}
  res.write("data: "+JSON.stringify(game.view(token))+"\n\n")
 }catch{clients.delete(c);res.end()}}
}
function loopback(req){
 if(!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress))return false;
 // Не выдаём секреты при DNS-rebinding: адрес клиента и имя сайта должны быть локальными.
 try{return ["127.0.0.1","localhost","[::1]"].includes(new URL("http://"+req.headers.host).hostname)}catch{return false}
}
const bearer=req=>String(req.headers.authorization??"").replace(/^Bearer /,"");
function editorAuthorized(req){const a=Buffer.from(bearer(req)),b=Buffer.from(editorToken);return a.length===b.length&&timingSafeEqual(a,b)}
async function body(req,limit=16384){const parts=[];let size=0;for await(const part of req){size+=part.length;if(size>limit)throw Error("Слишком большой файл");parts.push(part)}return JSON.parse(Buffer.concat(parts).toString("utf8"))}
function currentNetwork(){if(testMode)return {addresses:[],networks:[]};try{return networkInfo(os.networkInterfaces())}catch{return {addresses:[],networks:[]}}}
const addrList=()=>currentNetwork().addresses;
function savePack(p){
 if(builtinIds.has(p.id))throw Error("Скопируйте встроенный набор под новым ID");
 const next=library.filter(x=>x.id!==p.id);next.push(p);const text=JSON.stringify(next);
 if(next.length>100||Buffer.byteLength(text)>MEDIA.MAX_DRAFT_BYTES)throw Error("Локальная библиотека заполнена");
 if(testMode){library=next;return}
 const temp=gamesFile+".tmp";fs.writeFileSync(temp,text,{mode:0o600});fs.renameSync(temp,gamesFile);library=next;
}
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".ogg":"audio/ogg",".webp":"image/webp",".png":"image/png",".woff2":"font/woff2",".svg":"image/svg+xml",".webmanifest":"application/manifest+json",".txt":"text/plain; charset=utf-8"};
let deliveredQuestion=null;const decodedMedia=new Map();
const testPorts=[];let avatarPreviewGzip=null;
async function handler(req,res){
 try{
 const u=new URL(req.url,"http://local"),p=u.pathname;
 if(testMode&&!loopback(req)){json(res,403,{error:"Стенд доступен только на этом компьютере"});return}
 if((p==="/test"||p==="/test.html")&&!testMode){res.writeHead(404);res.end("Не найдено");return}
 if(req.method!=="GET"&&req.headers.origin){let origin;try{origin=new URL(req.headers.origin).host}catch{throw Error("Неверный origin")};if(origin!==req.headers.host){json(res,403,{error:"Только локальная игра"});return}}
 if(p==="/api/avatar-previews.svg"&&req.method==="GET"){
  const gzip=/\bgzip\b/.test(req.headers["accept-encoding"]??"");const sprite=gzip?(avatarPreviewGzip??=gzipSync(renderAvatarPreviewSprite())):renderAvatarPreviewSprite();res.writeHead(200,{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'","Vary":"Accept-Encoding",...(gzip?{"Content-Encoding":"gzip"}:{})});res.end(sprite);return;
 }
 if(p==="/api/avatar.svg"&&req.method==="GET"){
  const base=u.searchParams.get("base"),pose=u.searchParams.get("pose");
  if(!/^(?:[0-9]|1[0-5])$/.test(base??"")||![8,9].includes([...u.searchParams.keys()].filter(k=>k!=="v").length))throw Error("Некорректный персонаж");
  const raw=Object.fromEntries([...u.searchParams].filter(([key])=>key!=="base"&&key!=="pose"&&key!=="v"));
  const svg=renderAvatar(Number(base),pose,raw);
  res.writeHead(200,{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'"});res.end(svg);return;
 }
 if(p==="/api/health"){json(res,200,{ok:true});return}
 if(p==="/api/bootstrap"&&req.method==="GET"){if(!loopback(req)){json(res,403,{error:"Откройте экран на компьютере"});return}json(res,200,{hostToken:game.host,editorToken,code:game.code,...currentNetwork(),games:meta()});return}
 if(p==="/api/network"&&req.method==="GET"){if(!loopback(req)||bearer(req)!==game.host){json(res,403,{error:"Только ТВ"});return}json(res,200,currentNetwork());return}
 if(p==="/api/lobby"&&req.method==="GET"){json(res,200,{code:game.code,phase:game.phase,avatars:game.players.map(x=>x.avatar),...(testMode?{testMode:true,testPorts}:{})});return}
 if(p==="/api/games"&&req.method==="GET"){json(res,200,{games:meta()});return}
 if(p==="/api/join"&&req.method==="POST"){const b=await body(req);if(String(b.code??"").toUpperCase()!==game.code)throw Error("Неверный код комнаты");const player=game.join(b.name,b.avatar,b.look);broadcast();json(res,200,{token:player.token,id:player.id});return}
 if(p==="/api/action"&&req.method==="POST"){const a=await body(req);game.action(bearer(req),a,getPack);broadcast();json(res,200,{ok:true});return}
 if(p==="/api/session"&&req.method==="GET"){
  const role=game.role(bearer(req));if(!role){json(res,401,{valid:false});return}
  const me=role.player?game.players.find(p=>p.id===role.player):null;
  json(res,200,{valid:true,code:game.code,...(me?{player:{id:me.id,name:me.name,avatar:me.avatar,...(me.look?{look:me.look}:{})}}:{})});return
 }
 if(p==="/api/events"&&req.method==="GET"){
  const token=u.searchParams.get("token")??"";if(!game.role(token)){json(res,401,{error:"Подключитесь повторно"});return}
  if(clients.size>=60){json(res,503,{error:"Слишком много подключений"});return}
  res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache, no-transform","Connection":"keep-alive","X-Accel-Buffering":"no"});res.write("data: "+JSON.stringify(game.view(token))+"\n\n");
  const c={res,token};clients.add(c);res.on("close",()=>clients.delete(c));return
 }
 if(p==="/api/qr"&&req.method==="GET"){
  if(u.searchParams.get("token")!==game.host){json(res,403,{error:"Только ТВ"});return}
  const addresses=addrList(),address=u.searchParams.get("ip")??addresses[0]??"127.0.0.1";if(address!=="127.0.0.1"&&!addresses.includes(address))throw Error("Выберите локальный IP");
  const join="http://"+address+":"+server.address().port+"/join?room="+game.code;
  json(res,200,{join,localOnly:address==="127.0.0.1",qr:await QRCode.toDataURL(join,{margin:2,width:360,errorCorrectionLevel:"M",color:{dark:"#102235",light:"#ffffff"}})});return
 }
 if((p==="/api/media/photo"||p==="/api/media/clip")&&req.method==="GET"){
  const token=u.searchParams.get("token")??"",role=game.role(token),q=game.current();
  if(!role||!q||u.searchParams.get("round")!==game.roundId||!["media","question","creative-ready","creative-vote","reveal"].includes(game.phase)){json(res,404,{error:"Медиа недоступно"});return}
  const clip=p.endsWith("/clip");
  if(!clip&&q.memory&&game.phase!=="reveal"&&!(role.host&&game.phase==="media"&&loopback(req))){json(res,403,{error:"Подсказки скрыты до разбора"});return}
  if(clip&&(!role.host||game.phase!=="media"||!loopback(req))){json(res,403,{error:"Видео доступно только на экране ТВ"});return}
  const row=u.searchParams.get("row"),col=u.searchParams.get("col");
  if(!clip&&(!/^[0-6]$/.test(row??"")||! /^(?:[0-9]|1[01])$/.test(col??"")||row==="6"&&game.phase==="media")){json(res,404,{error:"Фото не найдено"});return}
  const data=clip?q.clip?.data:row==="6"?q.visualOptions?.[Number(col)]:q.rows[Number(row)]?.[Number(col)];
  if(typeof data!=="string"||!(clip?data.startsWith("data:video/"):data.startsWith("data:image/webp;"))){json(res,404,{error:"Медиа не найдено"});return}
  if(deliveredQuestion!==q){decodedMedia.clear();deliveredQuestion=q}
  const key=clip?"clip":row+":"+col;
  if(!decodedMedia.has(key))decodedMedia.set(key,decodeData(data));
  const {mime,bytes}=decodedMedia.get(key),headers={"Content-Type":mime,"X-Content-Type-Options":"nosniff","Cache-Control":"private, max-age=120","Accept-Ranges":"bytes","Content-Security-Policy":"default-src 'none'"};
  const range=req.headers.range;
  if(range){
   const m=/^bytes=(\d*)-(\d*)$/.exec(range);let start=0,end=bytes.length-1;
   if(m&&(m[1]||m[2])){if(m[1]){start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]))}else start=Math.max(0,bytes.length-Number(m[2]))}
   if(!m||!(m[1]||m[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=bytes.length||start>end){res.writeHead(416,{...headers,"Content-Range":"bytes */"+bytes.length});res.end();return}
   res.writeHead(206,{...headers,"Content-Range":"bytes "+start+"-"+end+"/"+bytes.length,"Content-Length":end-start+1});res.end(bytes.subarray(start,end+1));return;
  }
  res.writeHead(200,{...headers,"Content-Length":bytes.length});res.end(bytes);return;
 }
 if(p==="/api/logic-editor"){
  if(!editorAuthorized(req)){json(res,401,{error:"Неверный пароль кабинета"});return}
  if(req.method==="GET"){
   if(u.searchParams.has("list")){json(res,200,{games:meta()});return}
   const requested=u.searchParams.get("id"),pack=requested?getPack(requested):library.at(-1)??demo;
   if(!pack){json(res,404,{error:"Игра не найдена"});return}json(res,200,pack);return
  }
  if(req.method==="POST"){const pack=validatePack(await body(req,MEDIA.MAX_PACK_BYTES),{assets:knownAssets});savePack(pack);json(res,200,{ok:true,id:pack.id,count:pack.items.length});return}
 }
 if(req.method!=="GET"){json(res,405,{error:"Метод не поддерживается"});return}
 if(p.startsWith("/api/")){json(res,404,{error:"Не найдено"});return}
 const key=p==="/"||p==="/join"?"index.html":p==="/editor"?"logic-editor.html":p==="/test"?"test.html":p.replace(/^\/festival\/logic\//,"/assets/logic/").slice(1);
 const bytes=asset(key);if(!bytes){res.writeHead(404);res.end("Не найдено");return}
 res.writeHead(200,{"Content-Type":mime[path.extname(key)]??"application/octet-stream","X-Content-Type-Options":"nosniff","Cache-Control":key.startsWith("assets/")&&![".js",".css",".html",".json",".webmanifest"].includes(path.extname(key))?"public, max-age=86400":"no-cache"});res.end(bytes)
 }catch(e){if(!res.headersSent)json(res,400,{error:e.message||"Не удалось выполнить действие"});else res.end()}
}
const server=http.createServer(handler);
let resolveReady,rejectReady;
export const localServerReady=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject});
// The CLI observes startup errors via its own exit code; the desktop awaits readiness.
localServerReady.catch(()=>{});
const tick=setInterval(()=>{game.tick();broadcast()},200);tick.unref();
const pulse=setInterval(()=>{for(const {res} of clients)res.write(": keepalive\n\n")},15000);pulse.unref();
const portArg=args.find(x=>x.startsWith("--port="));const requested=testMode?0:portArg?Number(portArg.split("=")[1]):Number(process.env.PORT??8787);
const bind=testMode?"127.0.0.1":"0.0.0.0";
async function launch(){
 // Браузер ограничивает HTTP/1.1 шестью соединениями на origin. Разносим
 // пять пультов по двум дополнительным loopback-портам, иначе SSE блокирует запросы.
 if(testMode)for(let i=0;i<2;i++){const endpoint=http.createServer(handler);await new Promise((resolve,reject)=>{endpoint.once("error",reject);endpoint.listen(0,"127.0.0.1",resolve)});testPorts.push(endpoint.address().port)}
 const port=server.address().port,url="http://127.0.0.1:"+port;if(testMode)console.log("Тестовый стенд: "+url+"/test (данные только в памяти)");console.log("\nВидеологика — локальная игра\nТВ: "+url+"\nКабинет: "+url+"/editor\nПароль кабинета: "+editorToken+"\nПодключение телефонов: "+(addrList().map(ip=>"http://"+ip+":"+port+"/join?room="+game.code).join(" или ")||"Нет локальной сети. Подключитесь к Wi-Fi и обновите сеть на экране ТВ.")+"\nОстановка: Ctrl+C\n");resolveReady({url,port,testPorts:[...testPorts],testMode});if(process.platform==="win32"&&!process.versions.electron&&!args.includes("--no-open"))spawn("cmd.exe",["/c","start","",url+(testMode?"/test":"")],{detached:true,stdio:"ignore",windowsHide:true}).unref()}
server.once("error",e=>{if(e.code==="EADDRINUSE"&&!portArg){server.listen(0,bind,onListening)}else{console.error(e.message);rejectReady(e);if(!process.versions.electron)process.exit(1)}});
const onListening=()=>launch().catch(e=>{rejectReady(e);if(!process.versions.electron){console.error(e.message);process.exit(1)}});
server.listen(requested,bind,onListening);
