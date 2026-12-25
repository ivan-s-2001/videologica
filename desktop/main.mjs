import {app,BrowserWindow,Menu,dialog,screen,ipcMain,session} from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import {mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";

const testMode=process.argv.includes("--test-mode");
const smoke=process.argv.includes("--desktop-smoke");
const smokeFile=process.env.VIDEOLOGICA_DESKTOP_SMOKE;
const scriptDir=path.dirname(fileURLToPath(import.meta.url));
app.setName("Videologica");
if(testMode||smoke){const profile=smokeFile?path.join(path.dirname(smokeFile),"profile"):path.join(app.getPath("appData"),"Videologica-test");mkdirSync(profile,{recursive:true});app.setPath("userData",profile)}
app.setAppUserModelId("org.videologica.desktop");
if(!app.requestSingleInstanceLock()){app.quit()}
let main,editor,base,port,testPorts=[];
const windows=new Set();
const localOrigins=()=>new Set([base,...testPorts.map(p=>"http://127.0.0.1:"+p)]);
function localUrl(raw){try{return localOrigins().has(new URL(raw).origin)}catch{return false}}
function normalizeJoin(raw){
 try{const u=new URL(raw);if(u.protocol==="http:"&&Number(u.port)===port&&u.pathname==="/join")return base+u.pathname+u.search}catch{}
 return null;
}
function toggle(win){if(win&&!win.isDestroyed())win.setFullScreen(!win.isFullScreen())}
function createWindow(url,kind="other"){
 const display=screen.getPrimaryDisplay(),area=display.workArea;
 const win=new BrowserWindow({title:kind==="editor"?"Видеологика — редактор":"Видеологика",width:Math.min(1440,area.width),height:Math.min(900,area.height),minWidth:Math.min(640,area.width),minHeight:Math.min(400,area.height),show:false,backgroundColor:"#151e22",autoHideMenuBar:true,icon:path.join(scriptDir,"icon.png"),webPreferences:{preload:path.join(scriptDir,"preload.cjs"),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false,backgroundThrottling:false}});
 windows.add(win);win.on("closed",()=>{windows.delete(win);if(win===editor)editor=null});
 win.on("enter-full-screen",()=>{if(!win.isDestroyed())win.webContents.send("desktop:fullscreen-change",true)});
 win.on("leave-full-screen",()=>{if(!win.isDestroyed())win.webContents.send("desktop:fullscreen-change",false)});
 win.webContents.setWindowOpenHandler(({url:target})=>{
  const normalized=normalizeJoin(target)??(localUrl(target)?target:null);if(!normalized)return {action:"deny"};
  const u=new URL(normalized);
  if(u.pathname==="/editor"){openEditor();return {action:"deny"}}
  if(u.pathname==="/join"){createWindow(normalized,"controller");return {action:"deny"}}
  return {action:"deny"};
 });
 win.webContents.on("will-navigate",details=>{if(!localUrl(details.url)){details.preventDefault();return}if(win===editor&&new URL(details.url).pathname==="/"){details.preventDefault();main?.focus();win.close()}});
 win.webContents.on("will-frame-navigate",details=>{if(!localUrl(details.url)&&details.url!=="about:blank")details.preventDefault()});
 win.webContents.on("before-input-event",(e,input)=>{if(input.type==="keyDown"&&input.key==="F11"){e.preventDefault();toggle(win)}});
 win.webContents.on("did-fail-load",(_e,code,description,_url,isMain)=>{if(isMain&&code!==-3&&!smoke)dialog.showErrorBox("Не удалось открыть Видеологику",description)});
 win.on("ready-to-show",()=>{if(kind==="main"&&!testMode&&!smoke)win.setFullScreen(true);else if(kind!=="controller"&&!smoke)win.maximize();win.show()});
 win.loadURL(url).catch(e=>{if(!smoke)dialog.showErrorBox("Не удалось открыть Видеологику",e.message)});
 return win;
}
function openEditor(){
 if(!base)return;
 if(editor&&!editor.isDestroyed()){editor.focus();return editor}
 editor=createWindow(base+"/editor","editor");return editor;
}
function moveToDisplay(display){
 if(!main||main.isDestroyed())return;
 const full=main.isFullScreen();
 const move=()=>{main.unmaximize();main.setBounds(display.workArea);if(full)main.setFullScreen(true);else main.maximize();main.focus()};
 if(full){main.once("leave-full-screen",move);main.setFullScreen(false)}else{main.unmaximize();move()}
}
function makeMenu(){
 const displays=screen.getAllDisplays();
 Menu.setApplicationMenu(Menu.buildFromTemplate([
 {label:"Игра",submenu:[{label:"Экран игры",click:()=>main?.focus()},{label:"Редактор игр",accelerator:"Ctrl+E",click:openEditor},{type:"separator"},{label:"Выход",accelerator:"Alt+F4",click:()=>app.quit()}]},
 {label:"Экран",submenu:[{label:"Полноэкранный режим",accelerator:"F11",click:()=>toggle(BrowserWindow.getFocusedWindow()??main)},{type:"separator"},...displays.map((d,i)=>({label:`Дисплей ${i+1} · ${d.size.width}×${d.size.height}${d.id===screen.getPrimaryDisplay().id?" (основной)":""}`,click:()=>moveToDisplay(d)}))]}
 ]));
}
ipcMain.handle("desktop:fullscreen",event=>{if(!localUrl(event.senderFrame?.url??""))return;const win=BrowserWindow.fromWebContents(event.sender);toggle(win)});
ipcMain.handle("desktop:fullscreen-state",event=>localUrl(event.senderFrame?.url??"")?!!BrowserWindow.fromWebContents(event.sender)?.isFullScreen():false);
ipcMain.handle("desktop:quit",event=>{if(localUrl(event.senderFrame?.url??"")&&BrowserWindow.fromWebContents(event.sender)===main)app.quit()});
app.on("second-instance",()=>{if(main){if(main.isMinimized())main.restore();main.focus()}});
app.on("window-all-closed",()=>app.quit());
async function waitFor(win,selector){for(let i=0;i<100;i++){if(await win.webContents.executeJavaScript(`!!document.querySelector(${JSON.stringify(selector)})`).catch(()=>false))return;await new Promise(r=>setTimeout(r,150))}throw Error("Не появился элемент "+selector)}
// The Windows CI exercises the actual packaged native executable, not an external browser.
async function desktopSmoke(){
 if(!smokeFile)throw Error("Не указан путь отчёта");
 await waitFor(main,testMode?"iframe":"#menuPlay");let editorUrl=null;if(!testMode){await main.webContents.executeJavaScript("document.querySelector('#menuEditor').click()");for(let i=0;i<80&&!editor;i++)await new Promise(r=>setTimeout(r,100));if(!editor)throw Error("Редактор не открылся в собственном окне");await waitFor(editor,"#gameSave");editorUrl=editor.webContents.getURL();editor.close();for(let i=0;i<30&&editor;i++)await new Promise(r=>setTimeout(r,100));await main.webContents.executeJavaScript("document.querySelector('#menuPlay').click()");await waitFor(main,"#openLobby");await main.webContents.executeJavaScript("document.querySelector('#openLobby').click()");await waitFor(main,"#start")}
 const details={electron:process.versions.electron,windowCount:BrowserWindow.getAllWindows().length,url:main.webContents.getURL(),sizes:[]};
 if(testMode){
  details.frames=await main.webContents.executeJavaScript("document.querySelectorAll('iframe').length");if(details.frames!==6)throw Error("Нет шести экранов стенда");
 }else{
  for(const [w,h] of [[1280,720],[1024,768],[1600,900],[800,600]]){
   main.setContentSize(w,h);await new Promise(r=>setTimeout(r,250));
   const metrics=await main.webContents.executeJavaScript("(()=>{const s=document.querySelector('.studio'),b=s.getBoundingClientRect();return {w:innerWidth,h:innerHeight,x:b.x,y:b.y,sw:b.width,sh:b.height,scroll:document.documentElement.scrollWidth>innerWidth}})()");
   if(metrics.x<-.5||metrics.y<-.5||metrics.sw+metrics.x>metrics.w+.5||metrics.sh+metrics.y>metrics.h+.5||metrics.scroll||Math.abs(metrics.sw/metrics.sh-16/9)>.015)throw Error("Сцена обрезана: "+JSON.stringify(metrics));
   details.sizes.push(metrics);
  }
  details.editorWindow=editorUrl;
  const api=await fetch(base+"/api/health");if(!api.ok)throw Error("Нет встроенного сервера");
  details.fullscreenBefore=main.isFullScreen();await main.webContents.executeJavaScript("document.querySelector('#full').click()");for(let i=0;i<30&&!main.isFullScreen();i++)await new Promise(r=>setTimeout(r,100));details.fullscreenAfter=main.isFullScreen();if(!details.fullscreenAfter)throw Error("Полноэкранный режим не включился");await waitFor(main,'#full[aria-pressed="true"] use[href$="i-corners-in"]');main.setFullScreen(false);await waitFor(main,'#full[aria-pressed="false"] use[href$="i-corners-out"]');
 }
 await fs.writeFile(smokeFile,JSON.stringify(details));if(testMode)app.quit();else{await main.webContents.executeJavaScript("document.querySelector('#menuBack').click()");await waitFor(main,"#menuBack");await main.webContents.executeJavaScript("document.querySelector('#menuBack').click()");await waitFor(main,"#menuExit");await main.webContents.executeJavaScript("document.querySelector('#menuExit').click()").catch(()=>{})}
}
async function start(){
 process.env.VIDEOLOGICA_PUBLIC_DIR=path.join(app.getAppPath(),"public");
 const {localServerReady}=await import("../src/server.mjs");const ready=await localServerReady;({url:base,port,testPorts}=ready);
 session.defaultSession.setPermissionRequestHandler((contents,permission,callback)=>callback(permission==="clipboard-sanitized-write"&&localUrl(contents.getURL())));
 session.defaultSession.setPermissionCheckHandler((_contents,permission,origin)=>permission==="clipboard-sanitized-write"&&localUrl(origin));
 session.defaultSession.webRequest.onBeforeRequest((details,callback)=>{const u=details.url;callback({cancel:!(localUrl(u)||u.startsWith("data:")||u.startsWith("blob:")||u==="about:blank")})});
 makeMenu();for(const e of ["display-added","display-removed","display-metrics-changed"])screen.on(e,makeMenu);
 main=createWindow(base+(testMode?"/test":""),"main");
 main.on("closed",()=>app.quit());
 if(smoke)await desktopSmoke();
}
if(app.hasSingleInstanceLock())app.whenReady().then(start).catch(async e=>{if(smokeFile)await fs.writeFile(smokeFile,JSON.stringify({error:e.message})).catch(()=>{});else dialog.showErrorBox("Не удалось запустить Видеологику",e.message);app.exit(1)});
