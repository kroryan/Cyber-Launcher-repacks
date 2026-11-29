const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createKit}=require('../src/kit.cjs');
const core=require('../src/core.cjs');
test('builder creates Windows + Deck kits from one source and a shared pack',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'cyber-kit-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const staging=path.join(root,'staging'),mod=path.join(staging,'Fixture/r6/tweaks');await fs.mkdir(mod,{recursive:true});await fs.writeFile(path.join(mod,'example.yaml'),'example: true');
  const windows=path.join(root,'portable.exe'),deck=path.join(root,'linux.tar.gz');await fs.writeFile(windows,'WINDOWS TEMPLATE');await fs.writeFile(deck,'LINUX TEMPLATE');
  const kit=await createKit({output:root,staging,ids:['Fixture'],name:'Dual target',platforms:['windows','deck'],templates:{windows,deck}});
  assert.equal(await fs.readFile(path.join(kit.folder,'Cyber-Launcher.exe'),'utf8'),'WINDOWS TEMPLATE');
  assert.equal(await fs.readFile(path.join(kit.folder,'Cyber-Launcher-linux-x64.tar.gz'),'utf8'),'LINUX TEMPLATE');
  assert.equal((await core.inspect(path.join(kit.folder,'loadout.cpr'))).mods.length,1);
  assert.match(await fs.readFile(path.join(kit.folder,'README.txt'),'utf8'),/Steam Deck/);
});
test('missing Deck runtime is rejected before creating the kit',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'cyber-kit-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await assert.rejects(createKit({output:root,name:'Missing',platforms:['deck'],templates:{}}),/Missing launcher runtime/);
  assert.equal(await core.exists(path.join(root,'Missing')),false);
});
