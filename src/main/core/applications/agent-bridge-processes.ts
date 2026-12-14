import {realpathSync} from 'node:fs';
import type {Socket} from 'node:net';
import {ApplicationError} from '@shared/applications';
import type {ProcessIdentity,ProcessIdentityReader} from './process-identity';
import type {UnixPeerIdentityReader} from './unix-peer-identity';
import type {CapabilityRunRegistry,OwnedRunProcess} from './run-registry';
import type {RunPeerRootAuthorizer} from './run-backend-authority';
interface Tracked {runId:string;handle:OwnedRunProcess;identity:ProcessIdentity;detach:()=>void;state:'active'|'unknown';exiting?:Promise<void>}
/** Agent-spawned bridges are owned only after kernel peer + executable + CLI ancestry proof.
 * Socket closure is not an exit event. Unknown identity retains its registry lease.
 */
export class AgentBridgeProcesses {
 private readonly tracked=new Map<string,Tracked>();private readonly pending=new Set<Promise<unknown>>();private closed=false;private closing?:Promise<void>;private polling=false;private readonly timer:ReturnType<typeof setInterval>;
 private readonly provisioning=new Set<string>();
 constructor(private readonly runs:CapabilityRunRegistry,private readonly peers:UnixPeerIdentityReader,private readonly processes:ProcessIdentityReader,private readonly options:{pollMs?:number;waitForCliMs?:number;signal?:(identity:ProcessIdentity)=>void;disposeWaitMs?:number;additionalRoot?:RunPeerRootAuthorizer}={}){this.timer=setInterval(()=>{void this.poll();},Math.max(20,options.pollMs??500));this.timer.unref();}
 attach(socket:Socket,runId:string,handle:OwnedRunProcess):Promise<void>{const work=this.attachOnce(socket,runId,handle);this.pending.add(work);void work.finally(()=>this.pending.delete(work)).catch(()=>{});return work;}
 private async identify(socket:Socket,runId:string,allowAdditionalRoot=true){
  if(this.closed)throw new ApplicationError('CANCELED','桥进程监督已停止');const deadline=performance.now()+Math.max(1,Math.min(2000,this.options.waitForCliMs??1500));let context=this.runs.bridgePreparation(runId);
  while(context.run.state==='prepared'&&performance.now()<deadline&&!context.signal.aborted&&!socket.destroyed&&!this.closed){await new Promise<void>(done=>setTimeout(done,10));context=this.runs.bridgePreparation(runId);}
  if(this.closed||socket.destroyed||context.run.state!=='active'||context.signal.aborted||context.run.pid===null||context.run.processStartedAt===null)throw new ApplicationError('SCOPE_DENIED','原生CLI尚未确认启动或本次运行已停止');
  const proof=await this.peers.read(socket),latest=this.runs.get(runId);if(latest.pid!==context.run.pid||latest.processStartedAt!==context.run.processStartedAt)throw new ApplicationError('NATIVE_IDENTITY_CONFLICT','原生CLI启动身份已改变');let expected:string;try{expected=realpathSync(process.execPath);}catch{throw new ApplicationError('HOST_INCOMPATIBLE','无法核验当前桥执行器');}
  let actualImage:string|null=null;try{if(proof)actualImage=realpathSync(proof.peer.executable);}catch{/* The original image must still be verifiable. */}
  if(!proof)throw new ApplicationError('RESOURCE_RECOVERY_REQUIRED','无法核验本次桥进程身份，保留启动窗口与占用');
  const belongs=proof.ancestors.some(item=>item.pid===context.run.pid&&item.startedAt===context.run.processStartedAt)||
    allowAdditionalRoot&&this.options.additionalRoot?.authorize(runId,proof)===true;
  if(proof.uid!==process.getuid?.()||proof.peer.pid===context.run.pid||actualImage!==expected||!belongs)throw new ApplicationError('SCOPE_DENIED','连接进程不是本次CLI的受管桥');
  return {identity:{pid:proof.peer.pid,startedAt:proof.peer.startedAt},signal:context.signal};
 }
 private async attachOnce(socket:Socket,runId:string,handle:OwnedRunProcess):Promise<void>{
  const owner=await this.identify(socket,runId);
  await this.attachIdentified(socket,runId,handle,owner);
  // Only the broker transport is watched. The Codex ticket socket closes before this transport starts.
  // Retire the exact child so native stdio cannot look open after losing its broker.
  const retire=()=>this.revokeBridge(runId,handle.processId);
  if(socket.destroyed)retire();
  else socket.once('close',retire);
 }
 /** The native CLI has already spawned this requester. Register only after
  * kernel peer proof, and before handing back any file with launch authority. */
 provision(socket:Socket,runId:string,reserve:()=>Promise<OwnedRunProcess>):Promise<OwnedRunProcess>{
  const work=this.provisionOnce(socket,runId,reserve);
  this.pending.add(work);void work.finally(()=>this.pending.delete(work)).catch(()=>{});
  return work;
 }
 private async provisionOnce(socket:Socket,runId:string,reserve:()=>Promise<OwnedRunProcess>){
  const owner=await this.identify(socket,runId,false),key=owner.identity.pid+':'+owner.identity.startedAt;
  if(this.provisioning.has(key)||[...this.tracked.values()].some(t=>t.identity.pid===owner.identity.pid&&t.identity.startedAt===owner.identity.startedAt))
    throw new ApplicationError('AUTH_REQUIRED','此桥进程已登记');
  this.provisioning.add(key);
  try{
    if(this.closed||socket.destroyed||owner.signal.aborted)throw new ApplicationError('CANCELED','桥启动核验已取消');
    const handle=await reserve();
    try{await handle.arm();}catch(error){await handle.cancelBeforeLaunch().catch(()=>{});throw error;}
    await this.attachIdentified(socket,runId,handle,owner);
    return handle;
  }finally{this.provisioning.delete(key);}
 }
 private async attachIdentified(socket:Socket,runId:string,handle:OwnedRunProcess,owner:Awaited<ReturnType<AgentBridgeProcesses['identify']>>){
  const {identity,signal}=owner,old=this.tracked.get(handle.processId);
  if(old&&(old.runId!==runId||old.identity.pid!==identity.pid||old.identity.startedAt!==identity.startedAt))throw new ApplicationError('NATIVE_IDENTITY_CONFLICT','原桥进程身份不能替换');
  try{await handle.attach(identity.pid,identity.startedAt);}catch(error){
    // A proved peer can exit between the socket probe and attach. Never adopt a
    // reused PID. Only a confirmed stopped original identity may finalize it.
    const current=this.runs.store.sqlite.prepare('SELECT pid,process_started_at FROM capability_run_processes WHERE process_id=? AND run_id=?').get(handle.processId,runId) as {pid:number|null;process_started_at:string|null}|undefined;
    if(error instanceof ApplicationError&&error.code==='RESOURCE_RECOVERY_REQUIRED'&&current&&(current.pid===null||current.pid===identity.pid&&current.process_started_at===identity.startedAt)&&this.processes.state(identity)==='stopped')await handle.exited();throw error;
  }const row=this.runs.store.sqlite.prepare('SELECT pid,process_started_at FROM capability_run_processes WHERE process_id=? AND run_id=?').get(handle.processId,runId) as {pid:number;process_started_at:string}|undefined;
  if(!row||row.pid!==identity.pid||row.process_started_at!==identity.startedAt)throw new ApplicationError('NATIVE_IDENTITY_CONFLICT','桥实际启动身份发生变化');
  if(!old){const aborted=()=>this.signal(identity),entry:Tracked={runId,handle,identity,detach:()=>signal.removeEventListener('abort',aborted),state:'active'};this.tracked.set(handle.processId,entry);signal.addEventListener('abort',aborted,{once:true});if(signal.aborted||this.closed||socket.destroyed)this.signal(identity);}
  if(this.closed||socket.destroyed||signal.aborted)throw new ApplicationError('CANCELED','桥启动核验已取消');this.runs.assertBridge(runId,handle.processId);
 }
 /** Cleanup receipt only: a rejected M14 handshake must still account for its real child, without granting bridge authority. */
 observeRejected(socket:Socket,runId:string,handle:OwnedRunProcess):Promise<void>{const work=this.observeRejectedOnce(socket,runId,handle);this.pending.add(work);void work.finally(()=>this.pending.delete(work)).catch(()=>{});return work;}
 private async observeRejectedOnce(socket:Socket,runId:string,handle:OwnedRunProcess){
  const existing=this.tracked.get(handle.processId);if(existing){if(existing.runId!==runId)throw new ApplicationError('SCOPE_DENIED','桥清理来源不符');this.signal(existing.identity);return;}
  const run=this.runs.get(runId),child=this.runs.store.sqlite.prepare("SELECT r.binding_id,p.state FROM capability_runs r JOIN capability_run_processes p ON p.run_id=r.run_id WHERE r.run_id=? AND p.process_id=? AND p.kind='bridge'").get(runId,handle.processId) as {binding_id:string|null;state:string}|undefined;
  if(!child?.binding_id||!['armed','unknown'].includes(child.state)||!run.pid||!run.processStartedAt)throw new ApplicationError('SCOPE_DENIED','没有可核对的任务桥启动窗口');
  const proof=await this.peers.read(socket);if(!proof||proof.uid!==process.getuid?.()||proof.peer.pid===run.pid||realpathSync(proof.peer.executable)!==realpathSync(process.execPath)||!proof.ancestors.some(p=>p.pid===run.pid&&p.startedAt===run.processStartedAt))throw new ApplicationError('SCOPE_DENIED','拒绝的连接没有本任务进程来源');
  const latest=this.runs.get(runId);if(latest.pid!==run.pid||latest.processStartedAt!==run.processStartedAt)throw new ApplicationError('NATIVE_IDENTITY_CONFLICT','原任务进程来源已变化');
  const identity={pid:proof.peer.pid,startedAt:proof.peer.startedAt};await handle.attach(identity.pid,identity.startedAt);
  this.tracked.set(handle.processId,{runId,handle,identity,detach:()=>{},state:'active'});this.signal(identity);
 }
 revokeBridge(runId:string,processId:string):void {const entry=this.tracked.get(processId);if(entry?.runId===runId)this.signal(entry.identity);}
 private signal(identity:ProcessIdentity):void{if(this.processes.state(identity)!=='running')return;try{if(this.options.signal)this.options.signal(identity);else process.kill(identity.pid,'SIGTERM');}catch{/* Recheck actual identity later,never infer exit from signalling. */}}
 revokeRun(runId:string):void{for(const entry of this.tracked.values())if(entry.runId===runId)this.signal(entry.identity);}
 poll():Promise<void>{return this.sweep(false);}
 private async sweep(allowClosed:boolean):Promise<void>{
  if(this.closed&&!allowClosed||this.polling)return;this.polling=true;
  try{
   const entries=[...this.tracked].filter(([,entry])=>!entry.exiting);
   const identities=entries.map(([,entry])=>entry.identity);
   // Observe only already-attested identities, at the same poll cadence. No
   // cache, no new authority, and signal/attachment checks remain individual.
   let states:ReturnType<NonNullable<ProcessIdentityReader['states']>>|undefined;
   try{states=this.processes.states?.(identities);}catch{/* Preserve the original individual observations. */}
   if(states&&(states.length!==entries.length||states.some(state=>!['running','stopped','unknown'].includes(state))))states=undefined;
   for(let i=0;i<entries.length;i++){const[id,entry]=entries[i];if(this.closed&&!allowClosed)break;if(entry.exiting||this.tracked.get(id)!==entry)continue;const state=states?states[i]:this.processes.state(entry.identity);if(state!=='stopped'){entry.state=state==='unknown'?'unknown':'active';continue;}
   const work=entry.handle.exited();entry.exiting=work;this.pending.add(work);try{await work;entry.detach();if(this.tracked.get(id)===entry)this.tracked.delete(id);}catch{entry.exiting=undefined;entry.state='unknown';}finally{this.pending.delete(work);}
  }}finally{this.polling=false;}
 }
 status(){return[...this.tracked.values()].map(entry=>({runId:entry.runId,processId:entry.handle.processId,pid:entry.identity.pid,startedAt:entry.identity.startedAt,state:entry.state}));}
 dispose():Promise<void>{if(this.closing)return this.closing;this.closed=true;clearInterval(this.timer);for(const entry of this.tracked.values())this.signal(entry.identity);this.closing=(async()=>{await Promise.allSettled([...this.pending]);for(const entry of this.tracked.values())this.signal(entry.identity);const deadline=performance.now()+Math.max(1,Math.min(5000,this.options.disposeWaitMs??2000));do{await this.sweep(true);if(!this.tracked.size||[...this.tracked.values()].every(entry=>entry.state==='unknown'))break;await new Promise<void>(done=>setTimeout(done,10));}while(performance.now()<deadline);for(const entry of this.tracked.values()){entry.state='unknown';entry.detach();}})();return this.closing;}
}
