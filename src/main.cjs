const {app,BrowserWindow,ipcMain,dialog,shell}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
const {spawn}=require('node:child_process');
const core=require('./core.cjs');
let win, busy=false;
const smoke=process.argv.includes('--smoke');
if(!smoke&&!app.requestSingleInstanceLock())app.quit();
const progress=p=>win?.webContents.send('progress',p);
function handle(name,fn,mutation=false) { ipcMain.handle(name,async(_,args)=>{
  if(mutation&&busy) return {ok:false,error:'Another operation is running'};
  if(mutation) busy=true;
  try{return {ok:true,value:await fn(args||{})};}catch(e){return {ok:false,error:e.message};}finally{if(mutation)busy=false;}
}); }
handle('detect',async()=>{
  const found=await core.detect();const base=path.dirname(process.env.PORTABLE_EXECUTABLE_FILE||app.getPath('exe'));
  for(const folder of [base,path.dirname(base)]){const pack=path.join(folder,'loadout.cpr');if(await core.exists(pack)){found.pack=pack;break;}}
  return found;
});
handle('folder',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory']});return r.canceled?'':r.filePaths[0];});
handle('file',async({kind})=>{const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:kind==='archive'?'ZIP archive':'Cyber pack',extensions:kind==='archive'?['zip']:['cpr']}]});return r.canceled?'':r.filePaths[0];});
handle('scan',({staging,game})=>core.scan(staging,game));
handle('installed',({game})=>core.installed(game));
handle('update-mod',async({archive,game,modId,language})=>{
  const es=language==='es';const r=await dialog.showMessageBox(win,{type:'question',buttons:es?['Cancelar','Actualizar']:['Cancel','Update'],defaultId:0,cancelId:0,message:es?'¿Actualizar este mod desde el ZIP seleccionado?':'Update this mod from the selected ZIP?',detail:modId});
  if(r.response!==1)return null;return core.updateMod(archive,game,modId);
},true);
handle('recover',async({game,language})=>{
  const es=language==='es';const r=await dialog.showMessageBox(win,{type:'warning',buttons:es?['Cancelar','Restaurar']:['Cancel','Recover'],defaultId:0,cancelId:0,message:es?'¿Restaurar una instalación interrumpida?':'Recover an interrupted installation?',detail:es?'Cierra cualquier otro proceso del launcher antes de continuar. Se restaurarán los archivos registrados en el diario.':'Close any other launcher process before continuing. Files recorded in the journal will be restored.'});
  if(r.response!==1)return null;return core.recover(game);
},true);
handle('inspect',({archive})=>core.inspect(archive));
handle('uninstall',async({game,language})=>{const es=language==='es';const r=await dialog.showMessageBox(win,{type:'question',buttons:es?['Cancelar','Desinstalar']:['Cancel','Uninstall'],defaultId:0,cancelId:0,message:es?'¿Desinstalar los mods gestionados y restaurar los originales?':'Uninstall managed mods and restore original files?'});if(r.response!==1)return null;return core.uninstall(game);},true);
handle('install',async({archive,game,language})=>{const es=language==='es';const r=await dialog.showMessageBox(win,{type:'question',buttons:es?['Cancelar','Instalar']:['Cancel','Install'],defaultId:0,cancelId:0,message:es?'¿Instalar este paquete en la carpeta del juego seleccionada?':'Install this modpack into the selected game folder?',detail:game});if(r.response!==1)return null;return core.install(archive,game,{onProgress:progress});},true);
handle('build',async(args)=>{
  const {output,platforms, ...options}=args;
  if(!Array.isArray(platforms)||!platforms.length||platforms.some(p=>!['windows','deck'].includes(p)))throw Error('Choose a target platform');
  const slug=String(options.name||'Night-City-Loadout').replace(/[^a-z0-9_-]/gi,'-').slice(0,70)||'Loadout';
  const kit=path.join(output,slug); if(await core.exists(kit))throw Error('Output folder already exists. Choose another pack name.');
  const templates={};
  // Resolve all runtime templates before creating output, so a missing Deck runtime cannot produce a misleading complete kit.
  for(const platform of platforms) {
    const local=platform==='windows'?process.env.PORTABLE_EXECUTABLE_FILE:path.join(path.dirname(process.env.PORTABLE_EXECUTABLE_FILE||app.getPath('exe')),'Cyber-Launcher-0.1.0-linux-x64.tar.gz');
    if(local&&await core.exists(local)) templates[platform]=local;
    else {
      const picked=await dialog.showOpenDialog(win,{title:platform==='windows'?'Select Cyber Launcher portable Windows EXE':'Select Cyber Launcher Linux x64 tar.gz (built on Windows)',properties:['openFile'],filters:[{name:'Cyber Launcher runtime',extensions:platform==='windows'?['exe']:['gz']}]});
      if(picked.canceled)return null; templates[platform]=picked.filePaths[0];
    }
  }
  await fs.mkdir(kit,{recursive:true});
  try {
    const manifest=await core.build({...options,output:path.join(kit,'loadout.cpr'),onProgress:progress});
    for(const [platform,template]of Object.entries(templates)) await fs.copyFile(template,path.join(kit,platform==='windows'?'Cyber-Launcher.exe':'Cyber-Launcher-linux-x64.tar.gz'));
    await fs.writeFile(path.join(kit,'README.txt'),`CYBER LAUNCHER // ${manifest.name}\n\nWindows: run Cyber-Launcher.exe, select your game and loadout.cpr, then Install.\nSteam Deck: extract Cyber-Launcher-linux-x64.tar.gz in Desktop Mode, run cyber-launcher-repacks (or the included executable), select the Steam Cyberpunk game folder and loadout.cpr. Add the launcher to Steam as a non-Steam game if desired. Launch Cyberpunk with Steam / Proton.\nThe launcher runs natively on Linux; the game and Windows mods use Proton. Dependencies and DLL overrides may require manual configuration. This build has not been hardware-tested on Deck.\n\nEspañol: Windows: abre Cyber-Launcher.exe, selecciona el juego y loadout.cpr y pulsa Instalar. Steam Deck: extrae el tar.gz en modo Escritorio, abre el ejecutable del launcher y selecciona la carpeta del juego y loadout.cpr. Inicia Cyberpunk mediante Steam/Proton.\n\nDo not install on an actively Vortex-managed game. Uninstall the previous pack before replacing it. Keep .cyber-launcher backups until you uninstall.\n`);
    return {folder:kit,manifest,platforms};
  }catch(e){await fs.writeFile(path.join(kit,'INCOMPLETE.txt'),e.message);throw e;}
},true);
handle('zip',async({archive,name})=>{
  const dest=await dialog.showSaveDialog(win,{defaultPath:(name||'Local-update')+'.cpr',filters:[{name:'Cyber pack',extensions:['cpr']}]});if(dest.canceled)return null;
  return core.updateArchive(archive,dest.filePath,name);
},true);
handle('launch',async({game})=>{
  const exe=path.join(game,'bin/x64/Cyberpunk2077.exe');if(!await core.exists(exe))throw Error('Game executable not found');
  if(process.platform==='win32') { const child=spawn(exe,[],{cwd:path.dirname(exe),detached:true,stdio:'ignore'}); child.on('error',e=>progress({phase:'error',message:e.message}));child.unref(); }
  else await shell.openExternal('steam://rungameid/1091500'); return true;
});
handle('open',async({folder})=>{if(!path.isAbsolute(folder))throw Error('Absolute path required');const error=await shell.openPath(folder);if(error)throw Error(error);return true;});
app.whenReady().then(async()=>{
  win=new BrowserWindow({width:1320,height:900,minWidth:1000,minHeight:740,backgroundColor:'#080d13',show:true,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.on('close',e=>{if(busy)e.preventDefault();});
  await win.loadFile(path.join(__dirname,'index.html'));
  if(smoke){try{
    await new Promise(r=>setTimeout(r,1000));
    const state=await win.webContents.executeJavaScript(`({title:document.title,buttons:document.querySelectorAll('button').length,language:document.documentElement.lang,art:document.querySelector('.hero').getBoundingClientRect().height,artLoaded:document.querySelector('.hero-content img').naturalWidth>0,vortexDetected:!!document.getElementById('staging').value})`);
    console.log('SMOKE',JSON.stringify(state));
    const out=path.join(process.cwd(),'work');await fs.mkdir(out,{recursive:true});
    const shot=await win.webContents.capturePage();await fs.writeFile(path.join(out,'launcher.png'),shot.toPNG());
    const spanish=await win.webContents.executeJavaScript(`document.getElementById('language').value='es';document.getElementById('language').dispatchEvent(new Event('change'));({language:document.documentElement.lang,heading:document.querySelector('h1').innerText})`);
    console.log('LOCALE',JSON.stringify(spanish));
    await win.webContents.executeJavaScript(`document.getElementById('language').value='en';document.getElementById('language').dispatchEvent(new Event('change'));`);
    }catch(e){console.error('SMOKE FAILED',e);process.exitCode=1;}finally{app.quit();}
  }
});
app.on('window-all-closed',()=>app.quit());
