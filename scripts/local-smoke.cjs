// Read one tiny staged mod; install only in a disposable fixture, never the real game.
const c=require('../src/core.cjs');
const fs=require('node:fs/promises');
const path=require('node:path');
(async()=>{
  const detected=await c.detect();if(!detected.vortex)throw Error('No Vortex staging found');
  const scanned=await c.scan(detected.vortex,detected.game);
  const mod=scanned.mods.filter(m=>!m.unsupported.length&&m.count&&m.bytes>0).sort((a,b)=>a.bytes-b.bytes)[0];if(!mod)throw Error('No suitable tiny mod');
  await fs.mkdir(path.join(process.cwd(),'work'),{recursive:true});
  const root=await fs.mkdtemp(path.join(process.cwd(),'work','real-mod-smoke-'));
  const game=path.join(root,'fake-game');await fs.mkdir(path.join(game,'bin/x64'),{recursive:true});await fs.writeFile(path.join(game,'bin/x64/Cyberpunk2077.exe'),'TEST FIXTURE; NOT A GAME');
  const pack=path.join(root,'tiny.cpr');const m=await c.build({staging:detected.vortex,ids:[mod.id],output:pack,name:'Isolated tiny mod test'});
  await c.inspect(pack);await c.install(pack,game);for(const f of m.files)if(await c.hash(path.join(game,f.path))!==f.sha256)throw Error('Installed hash mismatch');
  await c.uninstall(game);for(const f of m.files)if(await c.exists(path.join(game,f.path)))throw Error('Uninstall left a mod file');
  console.log(JSON.stringify({ok:true,source:'Vortex staging (read only)',mod:mod.name,bytes:mod.bytes,files:mod.count,cycle:'build -> verify -> install in fake game -> hash check -> uninstall',realGameTouched:false}));
})().catch(e=>{console.error(e);process.exitCode=1;});
