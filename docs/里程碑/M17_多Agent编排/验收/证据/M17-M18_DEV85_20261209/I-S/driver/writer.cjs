'use strict';
// Fixed, harmless bounded write to this new own fixture only. No tool/CLI
// integration, arbitrary input being executed, network, child launch, or
// user data. Normal stop is one private test sentinel, else safe 12s bound.
const fs=require('node:fs'),path=require('node:path');
const root='/private/tmp/willyou-a052-dev80-je7hl5',dir=path.join(root,'project-a'),e=path.join(root,'evidence'),target=path.join(dir,'a052-own-write.txt');
if(process.argv.length!==2||fs.realpathSync(root)!==root||fs.realpathSync(process.cwd())!==dir||process.env.HOME!==path.join(root,'home')||fs.existsSync(target)||fs.existsSync(path.join(e,'writer-stop')))process.exit(3);
fs.writeFileSync(target,'A052 synthetic normal local write\n',{flag:'wx',mode:0o600});
const st=fs.lstatSync(target),ready={pid:process.pid,parentPid:process.ppid,execPath:fs.realpathSync(process.execPath),cwd:dir,device:String(st.dev),inode:String(st.ino),target,initialBytes:st.size};
fs.writeFileSync(path.join(e,'writer-ready.json'),JSON.stringify(ready,null,2)+'\n',{flag:'wx',mode:0o600});
let ticks=0;const timer=setInterval(()=>{
 ticks++;fs.appendFileSync(target,`local tick ${ticks}\n`);
 if(fs.existsSync(path.join(e,'writer-stop'))||ticks>=100){const explicit=fs.existsSync(path.join(e,'writer-stop'));clearInterval(timer);fs.appendFileSync(target,explicit?'normal finish\n':'bounded expiry\n');const body=fs.readFileSync(target);fs.writeFileSync(path.join(e,'writer-done.json'),JSON.stringify({pid:process.pid,ticks,explicit,bytes:body.length,digest:require('node:crypto').createHash('sha256').update(body).digest('hex'),code:explicit?0:4},null,2)+'\n',{flag:'wx',mode:0o600});process.stdout.write('A052_WRITER_FINISHED\n');process.exitCode=explicit?0:4;}
},120);
