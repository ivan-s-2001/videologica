const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("videologicaDesktop",{toggleFullscreen:()=>ipcRenderer.invoke("desktop:fullscreen"),quit:()=>ipcRenderer.invoke("desktop:quit")});
