const fs=require('node:fs/promises');
const path=require('node:path');
async function findRuntimes({resources,exe,portable,version}) {
  const names={windows:'windows-portable.exe',deck:'linux-x64.tar.gz'};
  const result={};
  const roots=[path.join(resources,'runtimes'),path.join(path.dirname(exe),'runtimes'),path.dirname(portable||exe)];
  for(const platform of ['windows','deck']) {
    const candidates=roots.flatMap(root=>[path.join(root,names[platform]),path.join(root,platform==='windows'?`Cyber-Launcher-${version}-portable.exe`:`Cyber-Launcher-${version}-linux-x64.tar.gz`)]);
    if(platform==='windows'&&portable)candidates.push(portable);
    for(const file of candidates){try{if((await fs.stat(file)).isFile()){result[platform]=file;break;}}catch{}}
  }
  return result;
}
module.exports={findRuntimes};
