'use strict';
// Fixed harmless own temporary writer, one known label and one private path.
// No network, children, user input, native tools, model, or external files.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root='/private/tmp/willyou-a050-dev80-JQEDmx',cwd=path.join(root,'project-o'),label=process.argv[2],e=path.join(root,'evidence');
if(!['O','O2'].includes(label)||process.argv.length!==3||fs.realpathSync(process.cwd())!==cwd||process.env.HOME!==path.join(root,'home'))process.exit(3);
const target=path.join(cwd,label==='O'?'own-O.txt':'own-O2.txt'),stop=path.join(e,label+'-stop');
if(fs.existsSync(target)||fs.existsSync(stop))process.exit(3);
fs.writeFileSync(target,'A050 ordinary local '+label+' write\n',{flag:'wx',mode:0o600});const item=fs.lstatSync(target);
fs.writeFileSync(path.join(e,label+'-ready.json'),JSON.stringify({label,pid:process.pid,parentPid:process.ppid,cwd,exe:fs.realpathSync(process.execPath),target,dev:String(item.dev),ino:String(item.ino),initialBytes:item.size},null,2)+'\n',{flag:'wx',mode:0o600});
let ticks=0;const timer=setInterval(()=>{ticks++;fs.appendFileSync(target,'local '+label+' tick '+ticks+'\n');
 if(fs.existsSync(stop)||ticks>=100){const explicit=fs.existsSync(stop);clearInterval(timer);fs.appendFileSync(target,explicit?'normal finish\n':'bounded expire\n');const raw=fs.readFileSync(target);fs.writeFileSync(path.join(e,label+'-done.json'),JSON.stringify({label,pid:process.pid,ticks,explicit,code:explicit?0:4,bytes:raw.length,digest:crypto.createHash('sha256').update(raw).digest('hex')},null,2)+'\n',{flag:'wx',mode:0o600});process.exitCode=explicit?0:4;}
},120);
