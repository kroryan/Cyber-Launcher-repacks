const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const c=require('../src/core.cjs');
const {findRuntimes}=require('../src/runtimes.cjs');
const {createKit}=require('../src/kit.cjs');
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'cyber-regression-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));const staging=path.join(root,'staging'),game=path.join(root,'game');await put(staging,'Mod/r6/tweaks/a.yaml','test: true');await put(game,'bin/x64/Cyberpunk2077.exe','fake game');return{root,staging,game,output:path.join(root,'pack.cpr')};}
async function put(root,rel,text){const p=path.join(root,rel);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,text);}
test('installed studio selects both bundled runtimes without a picker',async t=>{
  const {root}=await fixture(t);const resources=path.join(root,'resources');
  await put(resources,'runtimes/windows-portable.exe','windows');await put(resources,'runtimes/linux-x64.tar.gz','linux');
  assert.deepEqual(await findRuntimes({resources,exe:path.join(root,'Cyber Launcher.exe'),version:'0.1.1'}),{windows:path.join(resources,'runtimes/windows-portable.exe'),deck:path.join(resources,'runtimes/linux-x64.tar.gz')});
});
for(const deployedOnly of [false,true])test('credits preserved separately from game files (deployed='+deployedOnly+')',async t=>{
  const f=await fixture(t);await put(f.staging,'Mod/Archer_9_CREDITS.md','Original author credits');
  await put(f.game,'vortex.deployment.json',JSON.stringify({files:[{source:'Mod',relPath:'r6\\tweaks\\a.yaml'},{source:'Mod',relPath:'Archer_9_CREDITS.md'}]}));
  assert.deepEqual((await c.scan(f.staging,f.game)).mods[0].unsupported,[]);
  const m=await c.build({...f,ids:['Mod'],deployedOnly});assert.equal(m.documentation.length,1);assert.equal(m.files.length,1);
  assert.equal((await c.inspect(f.output)).documentation[0].path,'Archer_9_CREDITS.md');
  await fs.rm(path.join(f.game,'vortex.deployment.json'));await c.install(f.output,f.game);assert.equal(await c.exists(path.join(f.game,'Archer_9_CREDITS.md')),false);await c.uninstall(f.game);
});
test('Vortex collection metadata is not an installable mod',async t=>{const f=await fixture(t);await put(f.staging,'collection_example/collection.json','{}');assert.equal((await c.scan(f.staging)).mods.length,1);});
test('retry preserves incomplete output and creates a fresh sibling',async t=>{
  const f=await fixture(t);const windows=path.join(f.root,'template.exe');await fs.writeFile(windows,'template');await put(f.root,'Retry/INCOMPLETE.txt','previous error');
  const kit=await createKit({...f,output:f.root,ids:['Mod'],name:'Retry',platforms:['windows'],templates:{windows}});assert.equal(path.basename(kit.folder),'Retry-2');assert.equal(await fs.readFile(path.join(f.root,'Retry/INCOMPLETE.txt'),'utf8'),'previous error');
});
