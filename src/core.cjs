const fs = require('node:fs/promises');
const nativeFs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const yazl = require('yazl');
const yauzl = require('yauzl');

const STATE = '.cyber-launcher';
const ROOTS = new Set(['archive','bin','r6','red4ext','engine','mods','v2077']);
function documentation(p) {
  relative(p);
  if(ROOTS.has(p.split('/')[0].toLowerCase()))return false;
  return /\.(md|markdown)$/i.test(p) || /(?:^|\/)(?:[^/]*(?:credits|readme|licen[cs]e|changelog|authors|thanks)[^/]*)(?:\.(txt|html?|pdf))?$/i.test(p);
}
const skip = p => /(^|\/)(__folder_managed_by_vortex|__vortex[^/]*|vortex\.[^/]*|desktop\.ini)$/i.test(p);
async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }
async function json(p) { return JSON.parse(await fs.readFile(p, 'utf8')); }
async function hash(p) { const h = crypto.createHash('sha256'); for await (const c of nativeFs.createReadStream(p)) h.update(c); return h.digest('hex'); }
function relative(p) {
  if (typeof p !== 'string' || !p || p.includes('\\') || p.startsWith('/') || /[:\x00-\x1f]/.test(p)) throw Error('Unsafe file path: ' + p);
  const bits = p.split('/');
  if (bits.some(b => !b || b === '.' || b === '..' || /[. ]$/.test(b) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(b))) throw Error('Unsafe file path: ' + p);
  return p;
}
function modPath(p) {
  relative(p);
  if (!ROOTS.has(p.split('/')[0].toLowerCase()) || /^archive\/pc\/(content|ep1)\//i.test(p) || /^bin\/x64\/cyberpunk2077\.exe$/i.test(p)) throw Error('Not a supported mod path: ' + p);
  return p;
}
async function safe(root, rel) {
  relative(rel);
  const base = path.resolve(root), target = path.resolve(base, ...rel.split('/'));
  if (!target.startsWith(base + path.sep)) throw Error('Path escapes root');
  let p = base;
  for (const part of [null, ...rel.split('/')]) {
    if (part) p = path.join(p, part);
    try { if ((await fs.lstat(p)).isSymbolicLink()) throw Error('Symbolic links / junctions are not supported: ' + p); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  return target;
}
async function walk(root, prefix = '') {
  const result = [];
  for (const e of await fs.readdir(path.join(root, prefix), { withFileTypes: true })) {
    const rel = prefix ? prefix + '/' + e.name : e.name;
    if (e.isSymbolicLink()) throw Error('Linked source rejected: ' + rel);
    if (skip(rel)) continue;
    if (e.isDirectory()) result.push(...await walk(root, rel));
    else if (e.isFile()) result.push({ path: rel, bytes: (await fs.stat(path.join(root, rel))).size });
  }
  return result;
}
function defaults() {
  const home = os.homedir();
  return {
    vortex: path.join(process.env.APPDATA || path.join(home, '.config'), 'Vortex', 'cyberpunk2077', 'mods'),
    game: process.platform === 'win32' ? 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Cyberpunk 2077' : path.join(home, '.local/share/Steam/steamapps/common/Cyberpunk 2077')
  };
}
async function detect() {
  const d = defaults();
  const vortexPaths = [d.vortex];
  const gamePaths = [d.game];
  if (process.platform !== 'win32') gamePaths.push(path.join(os.homedir(), '.steam/steam/steamapps/common/Cyberpunk 2077'));
  const vr = path.dirname(path.dirname(d.vortex));
  try {
    const snap = await json(path.join(vr, 'cyberpunk2077/snapshots/snapshot.json'));
    if (snap.basePath) gamePaths.unshift(snap.basePath);
  } catch {}
  for (const g of [...gamePaths]) {
    try { const m = await json(path.join(g, 'vortex.deployment.json')); if (m.stagingPath) vortexPaths.unshift(m.stagingPath); } catch {}
  }
  // Read Steam library locations; no writes to Steam or Vortex state.
  const steamRoots = process.platform === 'win32' ? ['C:/Program Files (x86)/Steam', 'C:/Program Files/Steam'] : [path.join(os.homedir(), '.local/share/Steam'), path.join(os.homedir(), '.steam/steam'), '/run/media/deck'];
  for (const root of steamRoots) {
    try { const vdf = await fs.readFile(path.join(root, 'steamapps/libraryfolders.vdf'), 'utf8'); for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) gamePaths.push(path.join(m[1].replaceAll('\\\\','\\'), 'steamapps/common/Cyberpunk 2077')); } catch {}
  }
  const found = async (items, check) => { for (const p of [...new Set(items)]) if (await exists(check ? path.join(p, check) : p)) return p; return ''; };
  return { vortex: await found(vortexPaths), game: await found(gamePaths, 'bin/x64/Cyberpunk2077.exe') };
}
async function scan(staging, game = '') {
  await safe(staging, '__probe__');
  let deployment;
  if (game) { try { deployment = await json(path.join(game, 'vortex.deployment.json')); } catch {} }
  const active = new Set((deployment?.files || []).map(f => f.source));
  const mods = [];
  for (const e of await fs.readdir(staging, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith('__')) continue;
    const files = await walk(path.join(staging, e.name));
    if(/^collection_/i.test(e.name)&&files.every(f=>f.path==='collection.json'||documentation(f.path)))continue;
    const unsupported = files.filter(f => { try { if(documentation(f.path))return false;modPath(f.path); return false; } catch { return true; } }).map(f=>f.path);
    mods.push({ id: e.name, name: e.name, bytes: files.reduce((n,f)=>n+f.bytes,0), count: files.length, deployed: deployment ? active.has(e.name) : null, unsupported });
  }
  return { mods: mods.sort((a,b)=>a.name.localeCompare(b.name)), hasDeployment: !!deployment };
}
async function build({staging, ids, output, name = 'Night City Loadout', game = '', deployedOnly = false, onProgress = ()=>{}}) {
  if (!Array.isArray(ids) || !ids.length) throw Error('Select at least one mod');
  if (new Set(ids).size !== ids.length) throw Error('Duplicate mod');
  let winners;
  if(deployedOnly) {
    const deployment=await json(path.join(game,'vortex.deployment.json'));
    winners=new Map(deployment.files.map(f=>[(f.target ? f.target+'/' : '')+f.relPath.replaceAll('\\','/'),f.source]).map(([p,id])=>[p.toLowerCase(),id]));
  }
  const all = new Map(); const docs=[]; const mods = []; let bytes = 0;
  for (let index=0;index<ids.length;index++) {
    const id = ids[index]; if (path.basename(id) !== id || id === '.' || id === '..') throw Error('Invalid mod ID');
    const root = await safe(staging, id); let files = await walk(root);
    for(const f of files.filter(f=>documentation(f.path))) {
      const source=await safe(root,f.path);
      docs.push({...f,mod:id,entry:`documentation/${index}/${f.path}`,source,sha256:await hash(source)});
    }
    files=files.filter(f=>!documentation(f.path));
    if(winners) files=files.filter(f=>winners.get(f.path.toLowerCase())===id);
    if (!files.length) throw Error('Empty mod: ' + id);
    for (const f of files) {
      modPath(f.path); const key = f.path.toLowerCase();
      if (all.has(key)) throw Error('Unresolved file conflict: ' + f.path + ' (' + all.get(key).mod + ' / ' + id + '). Export deployed winners or remove one mod.');
      const source = await safe(root, f.path);
      all.set(key, {...f, mod:id, source, sha256:await hash(source)}); bytes += f.bytes;
    }
    mods.push({id, name:id}); onProgress({phase:'hash', current:index+1,total:ids.length});
  }
  const manifest = {format:'cyber-launcher', version:1, id:crypto.randomUUID(), name:String(name).slice(0,120), createdAt:new Date().toISOString(), bytes, mods, files:[...all.values()].map(({source,...f})=>f), documentation:docs.map(({source,...f})=>f), notes:['Dependencies and game compatibility require validation before distribution.']};
  await fs.mkdir(path.dirname(output), {recursive:true});
  if (await exists(output)) throw Error('Output already exists');
  const temporary = output + '.partial';
  const zip = new yazl.ZipFile();
  const writing = pipeline(zip.outputStream, nativeFs.createWriteStream(temporary, {flags:'wx'}));
  zip.addBuffer(Buffer.from(JSON.stringify(manifest)), 'manifest.json');
  for (const f of all.values()) zip.addFile(f.source, 'payload/' + f.path);
  for (const f of docs) zip.addFile(f.source,f.entry);
  zip.end();
  try { await writing; await fs.rename(temporary, output); } catch(e) { await fs.rm(temporary,{force:true}); throw e; }
  return manifest;
}
async function unzip(archive, destination) {
  await fs.mkdir(destination,{recursive:true});
  return new Promise((resolve,reject)=>{
    yauzl.open(archive,{lazyEntries:true},(err,zip)=>{
      if(err) return reject(err);
      let bytes=0, entries=0; const names=new Set();
      const fail=e=>{zip.close();reject(e);};
      zip.on('error',fail); zip.on('end',resolve);
      zip.on('entry',entry=>{ (async()=>{
        const name=entry.fileName.replace(/\/$/,''); relative(name);
        if (names.has(name.toLowerCase())) throw Error('Duplicate archive path'); names.add(name.toLowerCase());
        if (((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000) throw Error('Archive links rejected');
        bytes+=entry.uncompressedSize; entries++;
        if(bytes>100*1024**3 || entries>200000) throw Error('Archive exceeds extraction limits');
        const target=await safe(destination,name);
        if(entry.fileName.endsWith('/')) await fs.mkdir(target,{recursive:true});
        else {
          await fs.mkdir(path.dirname(target),{recursive:true});
          const stream=await new Promise((res,rej)=>zip.openReadStream(entry,(e,s)=>e?rej(e):res(s)));
          await pipeline(stream,nativeFs.createWriteStream(target,{flags:'wx'}));
        }
        zip.readEntry();
      })().catch(fail); }); zip.readEntry();
    });
  });
}
async function validate(root) {
  const m=await json(path.join(root,'manifest.json'));
  if(m.format!=='cyber-launcher'||m.version!==1||!Array.isArray(m.files)||!Array.isArray(m.mods)||!m.files.length||!m.mods.length||m.files.length>200000) throw Error('Invalid pack manifest');
  const mods=new Set(m.mods.map(x=>x.id)); const seen=new Set(); let bytes=0;
  for(const f of m.files) {
    modPath(f.path); if(seen.has(f.path.toLowerCase())||!mods.has(f.mod)||!/^[a-f0-9]{64}$/.test(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<0) throw Error('Invalid file record'); seen.add(f.path.toLowerCase());
    const file=await safe(path.join(root,'payload'),f.path);
    if((await fs.stat(file)).size!==f.bytes || await hash(file)!==f.sha256) throw Error('Checksum mismatch: '+f.path); bytes+=f.bytes;
  }
  if(bytes!==m.bytes) throw Error('Invalid pack size');
  const docPaths=new Set();
  for(const f of m.documentation||[]) {
    relative(f.entry);
    if(!f.entry.startsWith('documentation/')||docPaths.has(f.entry.toLowerCase())||!mods.has(f.mod)||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid documentation record');
    docPaths.add(f.entry.toLowerCase());const file=await safe(root,f.entry);
    if((await fs.stat(file)).size!==f.bytes||await hash(file)!==f.sha256)throw Error('Documentation checksum mismatch: '+f.path);
  }
  return m;
}
async function withPack(archive,action) {
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cyber-pack-'));
  try { await unzip(archive,temp); return await action(temp,await validate(temp)); } finally { await fs.rm(temp,{recursive:true,force:true}); }
}
async function inspect(archive) { return withPack(archive,async(_,m)=>m); }
async function atomicJson(file,data) { await fs.writeFile(file+'.tmp',JSON.stringify(data,null,2)); await fs.rename(file+'.tmp',file); }
async function install(archive,game,{onProgress=()=>{}}={}) {
  if(!await exists(path.join(game,'bin/x64/Cyberpunk2077.exe'))) throw Error('Select the Cyberpunk 2077 root folder (bin/x64/Cyberpunk2077.exe is missing)');
  if(await exists(path.join(game,'vortex.deployment.json'))) throw Error('Vortex manages this game. Use an isolated game folder or purge Vortex deployment first.');
  await safe(game,STATE+'/receipt.json');
  const state=path.join(game,STATE); await fs.mkdir(state,{recursive:true});
  const lock=await fs.open(path.join(state,'lock'),'wx').catch(()=>{throw Error('Another operation is running, or an interrupted operation needs recovery.');});
  try { return await withPack(archive,async(root,m)=>{
    if(await exists(path.join(state,'receipt.json'))) throw Error('A pack is already installed. Uninstall it before installing another version.');
    if(await exists(path.join(state,'journal.json'))) throw Error('Interrupted install detected. Recover it before continuing.');
    const free=await fs.statfs(game); if(Number(free.bavail)*Number(free.bsize)<m.bytes*2+64*1024**2) throw Error('Insufficient disk space for installation and backups');
    const receipt={...m,files:[],status:'installing'};
    await atomicJson(path.join(state,'journal.json'),receipt);
    try {
      for(const f of m.files) {
        const target=await safe(game,f.path), backup=await safe(path.join(state,'backup'),f.path);
        const existed=await exists(target); if(existed && !(await fs.lstat(target)).isFile()) throw Error('Target is not a file: '+f.path);
        if(existed) { await fs.mkdir(path.dirname(backup),{recursive:true}); await fs.copyFile(target,backup); }
        // Journal before mutation so an interrupted write remains recoverable.
        receipt.files.push({...f,existed}); await atomicJson(path.join(state,'journal.json'),receipt);
        await fs.mkdir(path.dirname(target),{recursive:true});
        // unlink first: never mutate another manager's hardlinked staging file.
        if(existed) await fs.unlink(target);
        await fs.copyFile(await safe(path.join(root,'payload'),f.path),target,nativeFs.constants.COPYFILE_EXCL);
        onProgress({phase:'install',current:receipt.files.length,total:m.files.length});
      }
      receipt.status='installed'; await atomicJson(path.join(state,'receipt.json'),receipt); await fs.rm(path.join(state,'journal.json')); return receipt;
    } catch(e) {
      await restore(game,receipt,true); await fs.rm(path.join(state,'journal.json'),{force:true}); throw e;
    }
  }); } finally { await lock.close(); await fs.rm(path.join(state,'lock'),{force:true}); }
}
async function restore(game,receipt,force=false) {
  const changed=[];
  for(const f of receipt.files) {
    modPath(f.path); const target=await safe(game,f.path);
    if(await exists(target) && !force && await hash(target)!==f.sha256) changed.push(f.path);
    if(f.existed && !await exists(await safe(path.join(game,STATE,'backup'),f.path))) throw Error('Missing backup: '+f.path);
  }
  if(changed.length) throw Error('Modified files preserved. Back them up before uninstalling: '+changed.slice(0,5).join(', '));
  for(const f of [...receipt.files].reverse()) {
    const target=await safe(game,f.path); await fs.rm(target,{force:true});
    if(f.existed) await fs.copyFile(await safe(path.join(game,STATE,'backup'),f.path),target);
  }
}
async function uninstall(game) {
  await safe(game,STATE+'/receipt.json'); const state=path.join(game,STATE);
  const lock=await fs.open(path.join(state,'lock'),'wx');
  try {
    const receipt=await json(path.join(state,'receipt.json'));
    await restore(game,receipt); await fs.rm(path.join(state,'receipt.json'));
    await fs.rm(path.join(state,'backup'),{recursive:true,force:true}); return {name:receipt.name,count:receipt.files.length};
  } finally { await lock.close(); await fs.rm(path.join(state,'lock'),{force:true}); }
}
async function installed(game) { try{return await json(path.join(game,STATE,'receipt.json'));}catch{return null;} }
async function updateArchive(archive,output,name) {
  // This alpha accepts archives already arranged from the game's root. FOMOD needs an explicit installer.
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cyber-update-'));
  try { const staging=path.join(temp,'staging'),mod=path.join(staging,'Local update'); await unzip(archive,mod); return await build({staging,ids:['Local update'],output,name}); }
  finally { await fs.rm(temp,{recursive:true,force:true}); }
}
async function updateMod(archive,game,modId) {
  const receipt=await json(path.join(game,STATE,'receipt.json'));
  if(!receipt.mods.some(m=>m.id===modId))throw Error('Choose an installed mod');
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cyber-replace-'));
  try {
    const staging=path.join(temp,'staging');
    for(const mod of receipt.mods) { relative(mod.id);if(mod.id.includes('/'))throw Error('Invalid mod ID');await fs.mkdir(path.join(staging,mod.id),{recursive:true}); }
    for(const f of receipt.files) {
      modPath(f.path);const source=await safe(game,f.path);
      if(await hash(source)!==f.sha256)throw Error('Modified file preserved: '+f.path);
      const dest=await safe(staging,f.mod+'/'+f.path);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.copyFile(source,dest);
    }
    const oldPack=path.join(temp,'previous.cpr'),newPack=path.join(temp,'updated.cpr');
    const options={staging,ids:receipt.mods.map(m=>m.id),name:receipt.name};
    await build({...options,output:oldPack});
    // Delete only the validated mod subdirectory inside our fresh temporary staging area.
    const modRoot=await safe(staging,modId);await fs.rm(modRoot,{recursive:true,force:true});
    await unzip(archive,modRoot);
    await build({...options,output:newPack}); // rejects conflicting or unsupported archive layouts before touching the game
    await uninstall(game);
    try { return await install(newPack,game); }
    catch(e) {try{await install(oldPack,game);}catch(rollback){throw Error('Update and rollback failed: '+e.message+' / '+rollback.message);}throw e;}
  } finally { await fs.rm(temp,{recursive:true,force:true}); }
}
async function recover(game) {
  await safe(game,STATE+'/journal.json');const state=path.join(game,STATE);
  const journal=await json(path.join(state,'journal.json'));
  if(await exists(path.join(state,'receipt.json'))) throw Error('An installed receipt exists; manual review is required');
  // A stale lock is deliberately not auto-removed. Recovery must be invoked in a fresh application session.
  for(const f of journal.files) {modPath(f.path);if(typeof f.existed!=='boolean')throw Error('Invalid recovery journal');}
  await restore(game,journal,true);
  await fs.rm(path.join(state,'journal.json'));await fs.rm(path.join(state,'lock'),{force:true});
  await fs.rm(path.join(state,'backup'),{recursive:true,force:true});return true;
}
module.exports={exists,json,hash,relative,modPath,safe,walk,detect,scan,build,unzip,validate,inspect,install,uninstall,installed,updateArchive,updateMod,recover,STATE};
