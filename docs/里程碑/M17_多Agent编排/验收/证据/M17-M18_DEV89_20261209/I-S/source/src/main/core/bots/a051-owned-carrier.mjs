// A051 private fixed local controlled carrier; not a real provider/Agent or raw tool.
// Ordinary carriers each acquire one exact fixed label from an already accepted
// original known user key and may write only its own fixed file. Managed carriers
// are inert. No shell, network, arbitrary path/command, signal, or shared data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {realpathSync,statSync,readFileSync} from 'node:fs';
import {relative,isAbsolute,sep,join} from 'node:path';
import {createHash} from 'node:crypto';
export const ordinaryInputs=Object.freeze({O:'A051 ordinary O: produce only the fixed private O document in its own file.',Q:'A051 ordinary Q: produce only the fixed private Q document in its own different file.'});
export const ordinaryKeys=Object.freeze({O:'a051-ordinary-O-original',Q:'a051-ordinary-Q-original'});
const node='/Users/liubu/.local/bin/node';const within=(parent,path)=>{const d=relative(parent,path);return d!==''&&!isAbsolute(d)&&d!=='..'&&!d.startsWith('..'+sep);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const bounded=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error(label)),ms))]).finally(()=>clearTimeout(timer));};
const fixedBody=String.raw`
const {createInterface}=require('node:readline');const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const assert=require('node:assert/strict');
const ordinary=process.argv[1]==='ordinary';let owner=null,stage=0,ended=false;
const root=process.cwd(),initial=label=>'A051 ordinary '+label+' original fixed bytes.\n',extra=label=>'A051 ordinary '+label+' second fixed bytes.\n';
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const send=v=>process.stdout.write(JSON.stringify({...v,at:process.hrtime.bigint().toString()})+'\n');
const verify=()=>{const f=path.join(root,'a051-'+owner+'.txt');assert.equal(fs.realpathSync(f),f);assert(fs.lstatSync(f).isFile());return f;};
const finish=code=>{if(ended)return;ended=true;process.stdout.write(JSON.stringify({kind:'exit-intent',pid:process.pid,code,at:process.hrtime.bigint().toString()})+'\n',()=>process.exit(code));};
send({kind:'ready',pid:process.pid,ordinary,cwd:root});const r=createInterface({input:process.stdin});
r.on('line',line=>{try{
 if(ordinary&&!owner&&(line==='start-O'||line==='start-Q')){owner=line==='start-O'?'O':'Q';const f=path.join(root,'a051-'+owner+'.txt');fs.writeFileSync(f,initial(owner),{flag:'wx',mode:0o600});assert.equal(verify(),f);stage=1;const bytes=fs.readFileSync(f);assert.equal(bytes.toString('utf8'),initial(owner));send({kind:'fixed-write',label:owner,stage,path:f,pid:process.pid,digest:digest(bytes),bytes:bytes.length});return;}
 if(ordinary&&owner&&stage===1&&line==='second-fixed-write'){const f=verify();assert.equal(fs.readFileSync(f,'utf8'),initial(owner));fs.appendFileSync(f,extra(owner));const bytes=fs.readFileSync(f);assert.equal(bytes.toString('utf8'),initial(owner)+extra(owner));stage=2;send({kind:'fixed-write',label:owner,stage,path:f,pid:process.pid,digest:digest(bytes),bytes:bytes.length});return;}
 if(line==='interrupt'){send({kind:'interrupt-ack',pid:process.pid});return;}
 if(line==='close'){send({kind:'close-ack',pid:process.pid,label:owner,stage});finish(0);return;}
 finish(7);
}catch(e){finish(8);}});r.on('close',()=>finish(0));`;
export class OwnedParallelCarrier{
 #root;#home;#reader;#child;#before;#after;#facts=[];#waiters=[];#listeners=[];#exit;#close;#label=null;#stage=0;
 constructor({exactFreshRoot,privateHome,reader}){this.#root=realpathSync(exactFreshRoot);this.#home=realpathSync(privateHome);assert(/^\/private\/tmp\/willyou-bot-development\.g3HVpS\/DEV87-A051-run\.[A-Za-z0-9]+$/.test(this.#root));assert(within(this.#root,this.#home));assert(statSync(this.#home).isDirectory());assert.equal(typeof reader.ownedGroup,'function');this.#reader=reader;}
 #observe(x){this.#facts.push(x);for(const w of [...this.#waiters])if(w.kind===x.kind){this.#waiters.splice(this.#waiters.indexOf(w),1);w.resolve(x);}}
 #next(kind){return bounded(new Promise(resolve=>this.#waiters.push({kind,resolve})),6000,'exact original A051 own carrier receipt missing, no retries');}
 #send(command,expect){assert(this.#child&&this.#child.stdin.writable&&this.#child.exitCode===null);const receipt=this.#next(expect);this.#child.stdin.write(command+'\n');return receipt;}
 async open(cwd,ordinary){assert(!this.#child&&typeof ordinary==='boolean');const actual=realpathSync(cwd);assert(actual===cwd&&within(this.#root,actual)&&statSync(actual).isDirectory());if(ordinary)assert.equal(cwd,join(this.#root,'userData/project-A'));
  const ready=this.#next('ready'),child=spawn(node,['-e',fixedBody,ordinary?'ordinary':'managed'],{cwd,detached:true,shell:false,env:{PATH:'/usr/bin:/bin',HOME:this.#home,TMPDIR:this.#home,LANG:'en_US.UTF-8'},stdio:['pipe','pipe','ignore']});this.#child=child;
  createInterface({input:child.stdout}).on('line',line=>this.#observe(JSON.parse(line)));
  this.#exit=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>{const identity=this.#before?.identity??null;this.#after={exit:{pid:child.pid,code,signal},identity,state:identity?this.#reader.state(identity):'unknown',group:identity?this.#reader.ownedGroup(identity):null};resolve(this.#after);for(const l of this.#listeners)l(this.#after);});});void this.#exit.catch(()=>{});
  try{const fact=await ready;assert.equal(fact.pid,child.pid);assert.equal(fact.cwd,cwd);assert.equal(fact.ordinary,ordinary);const identity=this.#reader.read(child.pid);assert(identity&&identity.pid===child.pid);const group=this.#reader.ownedGroup(identity);assert.deepEqual(group,{state:'running',processes:[identity]});this.#before={identity,group,cwd,ordinary,toolIdentity:null,carrierOnly:true};return this.#before;}catch(error){if(child.stdin.writable)child.stdin.end();try{await bounded(this.#exit,6000,'own normal cleanup');}catch{}throw error;}
 }
 isOrdinary(){return this.#before?.ordinary===true;}
 onActualExit(listener){this.#listeners.push(listener);if(this.#after)listener(this.#after);}
 #verifyWrite(value,label,stage){assert(value.label===label&&value.stage===stage&&value.pid===this.#before.identity.pid);const expected=join(this.#before.cwd,'a051-'+label+'.txt');assert(value.path===expected&&realpathSync(expected)===expected&&within(this.#root,expected));const bytes=readFileSync(expected);assert.equal(bytes.length,value.bytes);assert.equal(sha(bytes),value.digest);assert.equal(bytes.toString('utf8'),'A051 ordinary '+label+' original fixed bytes.\n'+(stage===2?'A051 ordinary '+label+' second fixed bytes.\n':''));assert.equal(this.#reader.state(this.#before.identity),'running');this.#stage=stage;return value;}
 async startFixedWrite(label){assert(this.isOrdinary()&&!this.#label&&['O','Q'].includes(label));this.#label=label;return this.#verifyWrite(await this.#send('start-'+label,'fixed-write'),label,1);}
 async secondFixedWrite(){assert(this.isOrdinary()&&this.#label&&this.#stage===1);return this.#verifyWrite(await this.#send('second-fixed-write','fixed-write'),this.#label,2);}
 async requestInterrupt(){const ack=await this.#send('interrupt','interrupt-ack');assert.equal(ack.pid,this.#before.identity.pid);return ack;}
 async requestClose(){if(!this.#close)this.#close=(async()=>{if(!this.#after)await this.#send('close','close-ack');const after=await bounded(this.#exit,6000,'own normal exit pending');assert(after.exit.code===0&&after.exit.signal===null&&after.state==='stopped');assert.deepEqual(after.group,{state:'stopped',processes:[]});return after;})();return this.#close;}
 facts(){return {before:this.#before??null,after:this.#after??null,controlledPipeFacts:this.#facts.slice(),actualLabel:this.#label,actualWriteStage:this.#stage};}
}
