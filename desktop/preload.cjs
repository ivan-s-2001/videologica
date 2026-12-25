const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("videologicaDesktop",{toggleFullscreen:()=>ipcRenderer.invoke("desktop:fullscreen"),getFullscreen:()=>ipcRenderer.invoke("desktop:fullscreen-state"),onFullscreen:fn=>{if(typeof fn==="function")ipcRenderer.on("desktop:fullscreen-change",(_e,value)=>fn(!!value))},quit:()=>ipcRenderer.invoke("desktop:quit")});
