// Static design helper, never imported into shared production.
// This module emits no process or listener on import. Only a later authorised
// isolated test can call open() for its exact new private directory.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {realpathSync,statSync} from 'node:fs';
import {relative,isAbsolute,sep} from 'node:path';
const physicalWithin=(parent,path)=>{const d=relative(parent,path);return d!==''&&!isAbsolute(d)&&d!=='..'&&!d.startsWith('..'+sep);};
const timeout=(promise,ms,label)=>Promise.race([promise,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error(label)),ms);timer.unref();})]);
const approvedNode='/Users/liubu/.local/bin/node';
const fixedBody='process.stdin.resume(); process.stdin.once("end",()=>process.exit(0));';
export class OwnedInertCarrier {
 #child;#exited;#identity;#reader;#exactRoot;#privateHome;#actualBefore;#actualAfter;
 constructor({exactFreshRoot,privateHome,reader}){
  this.#exactRoot=realpathSync(exactFreshRoot);this.#privateHome=realpathSync(privateHome);
  assert(/^\/private\/tmp\/willyou-bot-development\.g3HVpS\/DEV80-A047-run\.[A-Za-z0-9]+$/.test(this.#exactRoot));
  assert(physicalWithin(this.#exactRoot,this.#privateHome));assert(statSync(this.#privateHome).isDirectory());
  assert.equal(typeof reader.read,'function');assert.equal(typeof reader.state,'function');assert.equal(typeof reader.ownedGroup,'function');this.#reader=reader;
 }
 // Parent must validate exact Work/actor/register binding before calling;
 // cwd cannot escape this independently created root. No arbitrary script,
 // argv, host/executable, task input, remote network or provider.
 async open(cwd){
  assert(!this.#child);const actual=realpathSync(cwd);assert.equal(actual,cwd);assert(physicalWithin(this.#exactRoot,actual));assert(statSync(actual).isDirectory());
  assert(process.platform==='darwin');
  const child=spawn(approvedNode,['-e',fixedBody],{cwd:actual,detached:true,shell:false,env:{PATH:'/usr/bin:/bin',HOME:this.#privateHome,TMPDIR:this.#privateHome,LANG:'en_US.UTF-8'},stdio:['pipe','ignore','ignore']});
  this.#child=child;this.#exited=new Promise((resolve,reject)=>{child.once('exit',(code,signal)=>resolve({pid:child.pid,code,signal}));child.once('error',reject);});
  // Birth and actual group are supplied by the production native identity
  // helper, never an invented PID/start time or shell process enumeration.
  try { await timeout(new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);}),4000,'own inert test carrier did not spawn');
  const identity=this.#reader.read(child.pid);assert(identity&&identity.pid===child.pid,'original process birth unverified');
  assert.match(identity.startedAt,/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/);
  const group=this.#reader.ownedGroup(identity);assert(group?.state==='running');assert.deepEqual(group.processes,[identity]);
  assert.equal(this.#reader.state(identity),'running');this.#identity=identity;this.#actualBefore={identity,group,cwd:actual,carrierOnly:true};return this.#actualBefore;
  }catch(error){
   // No permission/unknown process proof may leave our own inert ChildProcess
   // running. Close only its original private stdin; never signal a PID.
   try{child.stdin.end();const exit=await timeout(this.#exited,5000,'own carrier normal close pending');this.#actualAfter={exit,identityVerified:false};}catch{}
   throw error;
  }
 }
 async closeNormal(){
  assert(this.#child&&this.#identity);this.#child.stdin.end();const exit=await timeout(this.#exited,5000,'own original normal exit pending; do not continue cleanup');
  assert.equal(exit.pid,this.#identity.pid);assert.equal(exit.code,0);assert.equal(exit.signal,null);
  const state=this.#reader.state(this.#identity),group=this.#reader.ownedGroup(this.#identity);
  assert.equal(state,'stopped');assert.deepEqual(group,{state:'stopped',processes:[]});
  this.#actualAfter={exit,state,group,identity:this.#identity};return this.#actualAfter;
 }
 // Read-only facts limited to this original owned carrier.
 facts(){return {before:this.#actualBefore??null,after:this.#actualAfter??null};}
}
