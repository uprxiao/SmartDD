// A056 private fixed data-only controlled process carrier. Never production.
// Only one original own carrier and its own fixed local Git observation child;
// normal pipe protocol and EOF, no arbitrary command, signal, model or network.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {realpathSync,statSync} from 'node:fs';
import {relative,isAbsolute,sep,join} from 'node:path';
const within=(parent,path)=>{const d=relative(parent,path);return d!==''&&!isAbsolute(d)&&d!=='..'&&!d.startsWith('..'+sep);};
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label)),ms);})]).finally(()=>clearTimeout(timer));};
const node='/Users/liubu/.local/bin/node';
const fixedTool=String.raw`
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const cwd=process.cwd();
const g=(...args)=>{const x=spawnSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null',...args],{cwd,env:process.env,encoding:'utf8',timeout:4000});assert.equal(x.status,0);return x.stdout.trim();};
const head=g('rev-parse','HEAD'),status=g('status','--porcelain=v1','-uall');assert(/^[a-f0-9]{40,64}$/.test(head));assert.equal(status,'');
console.log(JSON.stringify({kind:'fixed-tool-ready',pid:process.pid,cwd,head,status}));
process.stdin.resume();process.stdin.once('end',()=>process.exit(0));`;
const fixedParent=String.raw`
const {spawn}=require('node:child_process');const {createInterface}=require('node:readline');
const toolBody=`+JSON.stringify(fixedTool)+String.raw`;
const withTool=process.argv[1]==='tool';let child=null,toolLive=false,closing=false,ended=false,ready=false;
const write=(v)=>process.stdout.write(JSON.stringify({...v,at:process.hrtime.bigint().toString()})+'\n');
const finish=(code)=>{if(ended)return;ended=true;process.stdout.write(JSON.stringify({kind:'parent-exit-intent',code,at:process.hrtime.bigint().toString()})+'\n',()=>process.exit(code));};
if(withTool){child=spawn(process.execPath,['-e',toolBody],{cwd:process.cwd(),env:process.env,detached:false,shell:false,stdio:['pipe','pipe','ignore']});toolLive=true;
 createInterface({input:child.stdout}).on('line',line=>{const v=JSON.parse(line);if(v.kind!=='fixed-tool-ready'||v.pid!==child.pid||v.cwd!==process.cwd()||ready)finish(2);else{ready=true;write({kind:'ready',pid:process.pid,tool:v});}});
 child.once('exit',(code,signal)=>{toolLive=false;write({kind:'tool-exit',pid:child.pid,code,signal});if(closing)finish(code===0&&signal===null?0:3);else finish(4);});child.once('error',()=>finish(5));
}else{ready=true;write({kind:'ready',pid:process.pid,tool:null});}
const r=createInterface({input:process.stdin});r.on('line',line=>{
 if(line==='interrupt'){write({kind:'interrupt-ack',pid:process.pid,toolLive});return;}
 if(line==='close'){if(closing)return;closing=true;write({kind:'close-ack',pid:process.pid,toolLive});if(!toolLive)finish(0);return;}
 if(line==='release-tool'&&closing&&toolLive){write({kind:'release-ack',toolPid:child.pid,cleanup:false});child.stdin.end();return;}
 // This private fixed protocol accepts no other operation or payload.
 finish(6);
});r.on('close',()=>{if(!closing)closing=true;if(toolLive&&child.stdin.writable)child.stdin.end();else if(!toolLive)finish(0);});`;
export class OwnedStopCarrier{
 #root;#home;#reader;#child;#lineReader;#before;#after;#evidence=[];#listeners=[];#waiters=[];#exit;#closing;#released=false;#cleanup=false;
 constructor({exactFreshRoot,privateHome,reader}){
  this.#root=realpathSync(exactFreshRoot);this.#home=realpathSync(privateHome);assert(/^\/private\/tmp\/willyou-bot-development\.g3HVpS\/DEV86\-A056\-run\.[A-Za-z0-9]+$/.test(this.#root));assert(within(this.#root,this.#home));assert(statSync(this.#home).isDirectory());assert.equal(typeof reader.ownedGroup,'function');this.#reader=reader;
 }
 #observe(message){this.#evidence.push(message);for(const w of [...this.#waiters])if(w.kind===message.kind){this.#waiters.splice(this.#waiters.indexOf(w),1);w.resolve(message);}}
 #next(kind){return bounded(new Promise(resolve=>this.#waiters.push({kind,resolve})),7000,'original owned carrier '+kind+' not observed; no retries');}
 #send(value,expected){assert(this.#child&&this.#child.stdin.writable&&this.#child.exitCode===null);const p=this.#next(expected);this.#child.stdin.write(value+'\n');return p;}
 async open(cwd,withTool=false){
  assert(!this.#child&&typeof withTool==='boolean');const actual=realpathSync(cwd);assert.equal(actual,cwd);assert(within(this.#root,cwd));assert(statSync(cwd).isDirectory());assert(process.platform==='darwin');
  if(withTool)assert(cwd.endsWith('/main_willyou_a056-fixed-owned-tool-active'));
  const ready=this.#next('ready');const child=spawn(node,['-e',fixedParent,withTool?'tool':'inert'],{cwd,detached:true,shell:false,env:{PATH:'/usr/bin:/bin',HOME:this.#home,TMPDIR:this.#home,LANG:'en_US.UTF-8',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'},stdio:['pipe','pipe','ignore']});this.#child=child;
  this.#lineReader=createInterface({input:child.stdout});this.#lineReader.on('line',line=>this.#observe(JSON.parse(line)));
  this.#exit=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>{
   const exit={pid:child.pid,code,signal};let group=null,state='unknown',toolState=null;
   if(this.#before){const id=this.#before.identity;state=this.#reader.state(id);group=this.#reader.ownedGroup(id);toolState=this.#before.toolIdentity?this.#reader.state(this.#before.toolIdentity):null;}
   this.#after={exit,state,group,toolState,identity:this.#before?.identity??null,toolIdentity:this.#before?.toolIdentity??null,cleanupRelease:this.#cleanup};resolve(this.#after);for(const l of this.#listeners)l(this.#after);
  });});void this.#exit.catch(()=>{});
  try{const announcement=await ready;assert.equal(announcement.pid,child.pid);const identity=this.#reader.read(child.pid);assert(identity&&identity.pid===child.pid);const group=this.#reader.ownedGroup(identity);assert.equal(group?.state,'running');const toolIdentity=announcement.tool?this.#reader.read(announcement.tool.pid):null;
   if(withTool){assert(toolIdentity&&toolIdentity.pid!==identity.pid);assert.equal(announcement.tool.cwd,cwd);assert.equal(announcement.tool.status,'');assert.deepEqual(group.processes.map(x=>x.pid).sort((a,b)=>a-b),[identity.pid,toolIdentity.pid].sort((a,b)=>a-b));assert.deepEqual(group.processes.find(x=>x.pid===toolIdentity.pid),toolIdentity);assert.equal(this.#reader.state(toolIdentity),'running');}
   else{assert.equal(announcement.tool,null);assert.deepEqual(group.processes,[identity]);}
   this.#before={identity,group,cwd,toolIdentity,actualFixedTool:announcement.tool,carrierOnly:true};return this.#before;
  }catch(error){if(child.stdin.writable)child.stdin.end();try{await bounded(this.#exit,8000,'own carrier cleanup pending');}catch{}throw error;}
 }
 onActualExit(listener){this.#listeners.push(listener);if(this.#after)listener(this.#after);}
 async requestInterrupt(){const ack=await this.#send('interrupt','interrupt-ack');assert.equal(ack.pid,this.#before.identity.pid);if(this.#before.toolIdentity&&!this.#released)assert(ack.toolLive);return ack;}
 async requestClose(){
  if(!this.#closing)this.#closing=(async()=>{
   if(this.#after)return this.#after;const ack=await this.#send('close','close-ack');assert.equal(ack.pid,this.#before.identity.pid);
   if(this.#before.toolIdentity&&!this.#released){assert(ack.toolLive);return {pendingPhysicalDrain:true,ack};}
   return this.#verifyExit(await bounded(this.#exit,7000,'original own normal close pending'));
  })();return this.#closing;
 }
 hasRunningTool(){return !!this.#before?.toolIdentity&&!this.#after;}
 #verifyExit(after){assert.equal(after.exit.pid,this.#before.identity.pid);assert.equal(after.exit.code,0);assert.equal(after.exit.signal,null);assert.equal(after.state,'stopped');assert.deepEqual(after.group,{state:'stopped',processes:[]});if(this.#before.toolIdentity)assert.equal(after.toolState,'stopped');return after;}
 async releaseOriginalToolNormally(){
  assert(this.#before.toolIdentity&&!this.#released&&!this.#after);const close=await this.#closing;assert(close?.pendingPhysicalDrain&&close.ack.toolLive);assert.equal(this.#reader.state(this.#before.toolIdentity),'running');assert.equal(this.#reader.state(this.#before.identity),'running');this.#released=true;
  const release=await this.#send('release-tool','release-ack');assert.equal(release.toolPid,this.#before.toolIdentity.pid);const after=this.#verifyExit(await bounded(this.#exit,7000,'original own root and child no normal exit'));
  const e=this.#evidence.filter(v=>v.kind==='tool-exit');assert.equal(e.length,1);assert.equal(e[0].code,0);assert.equal(e[0].signal,null);assert.equal(e[0].pid,this.#before.toolIdentity.pid);return after;
 }
 async releaseOwnedToolForCleanup(){if(!this.hasRunningTool())return;this.#cleanup=true;await this.requestClose();if(!this.#released)await this.releaseOriginalToolNormally();else await bounded(this.#exit,7000,'original own cleanup awaiting normal exit');}
 facts(){return {before:this.#before??null,after:this.#after??null,controlledPipeFacts:this.#evidence.slice(),releaseWasOnlyTestCleanup:this.#cleanup};}
}
