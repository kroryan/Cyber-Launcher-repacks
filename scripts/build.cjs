const {build,Platform,Arch}=require('electron-builder');
const fs=require('node:fs/promises');
const path=require('node:path');
const pkg=require('../package.json');
(async()=>{
  process.env.ELECTRON_BUILDER_COMPRESSION_LEVEL ||= '1';
  // Build lean player runtimes first. Only the installed studio embeds them,
  // so repacks never recursively include copies of the studio/templates.
  await build({targets:Platform.LINUX.createTarget('tar.gz',Arch.x64),publish:'never',config:{extraResources:[]}});
  await build({targets:Platform.WINDOWS.createTarget('portable',Arch.x64),publish:'never',config:{extraResources:[]}});
  const release=path.resolve('release');
  const windows=path.join(release,`Cyber-Launcher-${pkg.version}-portable.exe`);
  const deck=path.join(release,`Cyber-Launcher-${pkg.version}-linux-x64.tar.gz`);
  await fs.access(windows);await fs.access(deck);
  await build({targets:Platform.WINDOWS.createTarget('nsis',Arch.x64),publish:'never',config:{extraResources:[
    {from:windows,to:'runtimes/windows-portable.exe'},
    {from:deck,to:'runtimes/linux-x64.tar.gz'}
  ]}});
})().catch(e=>{console.error(e);process.exitCode=1;});
