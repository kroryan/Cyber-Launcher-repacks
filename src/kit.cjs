const fs=require('node:fs/promises');
const path=require('node:path');
const core=require('./core.cjs');
async function createKit({output,platforms,templates,...options}) {
  if(!Array.isArray(platforms)||!platforms.length||platforms.some(p=>!['windows','deck'].includes(p)))throw Error('Choose a target platform');
  for(const p of platforms)if(!templates[p]||!await core.exists(templates[p]))throw Error('Missing launcher runtime for '+p);
  const slug=String(options.name||'Night-City-Loadout').replace(/[^a-z0-9_-]/gi,'-').slice(0,70)||'Loadout';
  let kit=path.join(output,slug);
  if(await core.exists(kit)) {
    if(await core.exists(path.join(kit,'INCOMPLETE.txt'))&&!await core.exists(path.join(kit,'loadout.cpr'))) {
      let retry=2;while(await core.exists(path.join(output,`${slug}-${retry}`)))retry++;kit=path.join(output,`${slug}-${retry}`);
    }else throw Error('Output folder already exists. Choose another pack name.');
  }
  await fs.mkdir(kit,{recursive:true});
  try {
    const manifest=await core.build({...options,output:path.join(kit,'loadout.cpr')});
    for(const p of platforms)await fs.copyFile(templates[p],path.join(kit,p==='windows'?'Cyber-Launcher.exe':'Cyber-Launcher-linux-x64.tar.gz'));
    await fs.writeFile(path.join(kit,'README.txt'),`CYBER LAUNCHER // ${manifest.name}\n\nWindows: run Cyber-Launcher.exe. The adjacent loadout.cpr is detected automatically. Select your Cyberpunk 2077 game root, inspect and install.\nSteam Deck: in Desktop Mode extract Cyber-Launcher-linux-x64.tar.gz beside loadout.cpr, run cyber-launcher (mark executable if needed), and select your Steam Cyberpunk game folder. You may add the launcher as a non-Steam game. Launch the game through Steam / Proton.\n\nEspañol: en Windows abre Cyber-Launcher.exe; se detecta loadout.cpr automáticamente. Selecciona la raíz de Cyberpunk, inspecciona e instala. En Steam Deck extrae el tar.gz junto a loadout.cpr en modo Escritorio, abre cyber-launcher y selecciona el juego. Puedes añadir el launcher a Steam. Inicia el juego mediante Steam/Proton.\n\nDLL overrides, framework versions, filename case and REDmod deployment may need manual setup. Steam Deck hardware/Proton compatibility has not been validated.\nNo game files or Nexus credentials are included. Do not install on an actively Vortex-managed game. Use the launcher to uninstall mods; keep .cyber-launcher backups until then.\n`);
    return {folder:kit,manifest,platforms};
  }catch(e){await fs.writeFile(path.join(kit,'INCOMPLETE.txt'),e.message);throw e;}
}
module.exports={createKit};
