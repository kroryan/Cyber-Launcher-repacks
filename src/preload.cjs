const {contextBridge,ipcRenderer}=require('electron');
const allowed=new Set(['detect','folder','file','scan','installed','inspect','install','uninstall','build','zip','launch','open','update-mod','recover']);
contextBridge.exposeInMainWorld('cyber',{
  call:(name,args)=>{if(!allowed.has(name))throw Error('Unknown operation');return ipcRenderer.invoke(name,args);},
  onProgress:fn=>ipcRenderer.on('progress',(_,p)=>fn(p))
});
