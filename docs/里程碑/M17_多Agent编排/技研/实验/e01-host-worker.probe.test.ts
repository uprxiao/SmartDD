// E01: actual existing host code and on-disk SQLite; deterministic driver double.
// No production Workflow Engine, native Agent, model, network or user data.
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DirectoryQueue,directoryIdentity} from '@main/core/agent/directory-queue';
import {Emitter,type AgentDriver,type DriverInstance,type DriverOpenOptions,type TurnInput} from '@main/core/agent/driver';
import {until,tick} from '@main/core/agent/test-doubles';

function assertPrivateProbeHome(){
  if(!process.env.WILLYOU_TEST_CACHE_DIR||!process.env.M17_PROBE_PRIVATE_ROOT)throw new Error('private probe environment required');
  if(!realpathSync(tmpdir()).startsWith(realpathSync(process.env.M17_PROBE_PRIVATE_ROOT)+'/'))throw new Error('probe fixture tmpdir is not private');
}
let fakePid=55000;
class ProbeDriver implements DriverInstance{
  readonly driverId='codex-app-server' as const;
  private events=new Emitter();
  on=this.events.on.bind(this.events);
  turns:TurnInput[]=[];
  nativeId='';
  async open(o:DriverOpenOptions){
    this.nativeId=o.resumeNativeId??randomUUID();
    this.events.emit({type:'process',pid:++fakePid});
    return {nativeId:this.nativeId,confirmed:true,defaultModel:'fixture-model'};
  }
  async startTurn(input:TurnInput){
    this.turns.push(input);const id='fixture-turn-'+this.turns.length;
    this.events.emit({type:'turn.started',nativeTurnId:id,clientInputId:input.clientInputId});
    return {nativeTurnId:id};
  }
  finish(){
    const id='fixture-turn-'+this.turns.length;
    this.events.emit({type:'item.completed',nativeItemId:id,itemType:'agentMessage',payload:{id,type:'agentMessage',text:'ordinary fixture result'}});
    this.events.emit({type:'turn.completed',nativeTurnId:id,status:'completed'});
  }
  async respond(){}
  async interrupt(){this.events.emit({type:'turn.completed',nativeTurnId:'fixture-turn-'+this.turns.length,status:'interrupted'});}
  async close(){this.events.emit({type:'exit',code:0,signal:null});}
}
function openFixture(root:string,db:Database.Database){
  const store=new AgentStore(db),instances:ProbeDriver[]=[];
  const driver:AgentDriver={id:'codex-app-server',command:'fixture',create(){const instance=new ProbeDriver();instances.push(instance);return instance}};
  const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',driver]]),processes:{read:pid=>({pid,startedAt:'fixture-process-birth'}),state:()=> 'unknown'},host:{instanceId:'probe',pid:process.pid,startedAt:null}});
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',
    resolveLaunch:async()=>({driverId:'codex-app-server',executable:{path:'/fixture-never-spawned',version:'0.169.0'},env:{},stateRoot:root,compatibility:{},extraArgs:[],model:'fixture-model'})});
  return {store,instances,runs,tasks};
}
function openDb(path:string){
  const db=new Database(path);db.pragma('foreign_keys=ON');runBundledMigrations(db);return db;
}
const createInput=(id:string,root:string)=>({clientTaskId:id,projectId:null,dirId:null,cwd:root,title:'M17 host fixture',profileId:'fixture',tier:'ask' as const,model:'fixture-model'});
it('E01-P01 actual host creates an independent task and one system-origin turn, and a reopened database reuses its receipt',async()=>{
  assertPrivateProbeHome();
  const base=realpathSync(mkdtempSync(join(tmpdir(),'e01-worker-'))),root=join(base,'work'),path=join(base,'ledger.sqlite');
  mkdirSync(root);writeFileSync(join(root,'notes.txt'),'ordinary work fixture');
  const taskId=randomUUID(),input=createInput(taskId,root);
  let db=openDb(path),f=openFixture(root,db);
  try{
    const first=f.tasks.create(input),again=f.tasks.create(input);
    expect(first.taskId).toBe(taskId);expect(again.taskId).toBe(taskId);
    expect(f.store.task(taskId)?.parent_task_id).toBeNull();
    const issued=f.tasks.enqueueHost(taskId,'workflow-probe-step-1','Review fixture notes','system');
    const replay=f.tasks.enqueueHost(taskId,'workflow-probe-step-1','Review fixture notes','system');
    expect(replay.duplicate).toBe(true);
    expect(replay.turn.turn_id).toBe(issued.turn.turn_id);
    await until(()=>f.instances[0]?.turns.length===1&&!!f.store.turn(issued.turn.turn_id)?.run_id,5000);
    const turn=f.store.turn(issued.turn.turn_id)!;
    expect(turn.source_kind).toBe('system');
    expect(f.store.run(turn.run_id!)?.task_id).toBe(taskId);
    expect(f.store.turns(taskId)).toHaveLength(1);
    expect(db.prepare('SELECT COUNT(*) AS n FROM agent_delegations').get()).toEqual({n:0});
    expect(f.instances).toHaveLength(1);
    f.instances[0].finish();
    await until(()=>f.store.turn(turn.turn_id)?.status==='completed',5000);
    const runId=turn.run_id;
    await f.runs.closeAll();
    await tick(20);
    db.close();
    db=openDb(path);f=openFixture(root,db);
    const recreated=f.tasks.create(input);
    const restored=f.tasks.enqueueHost(taskId,'workflow-probe-step-1','Review fixture notes','system');
    await tick(30);
    expect(recreated.taskId).toBe(taskId);
    expect(restored.duplicate).toBe(true);
    expect(restored.turn.turn_id).toBe(issued.turn.turn_id);
    expect(f.store.turns(taskId)).toHaveLength(1);
    expect(f.store.turn(turn.turn_id)?.run_id).toBe(runId);
    expect(f.instances).toHaveLength(0);
    console.info('E01-P01 receipt facts',JSON.stringify({taskId,turnId:issued.turn.turn_id,runId,source:'system',turnCount:1,driverStartsBeforeReopen:1,driverStartsAfterReopen:0,parent:null,driver:'deterministic test double'}));
  }finally{await f.runs.closeAll();await tick(20);db.close();rmSync(base,{recursive:true,force:true});}
});
it('E01-P02 DirectoryQueue works with ordinary host task IDs, persists FIFO and requires complete drain proof',()=>{
  assertPrivateProbeHome();
  const base=realpathSync(mkdtempSync(join(tmpdir(),'e01-queue-'))),root=join(base,'work'),path=join(base,'queue.sqlite');mkdirSync(root);
  let db=openDb(path);
  try{
    let store=new AgentStore(db);
    const create=()=>store.createTask({projectId:null,dirId:null,cwd:root,title:'ordinary queue fixture',selection:{driverId:'codex-app-server',profileId:'fixture',tier:'ask'}});
    const existing=create(),workflow=create(),identity=directoryIdentity(root,[root]).identity;
    let queue=new DirectoryQueue(store);
    const a=queue.enter(existing,identity),b=queue.enter(workflow,identity);
    expect(queue.acquire(a.queue_id)).toBe(true);
    expect(queue.acquire(b.queue_id)).toBe(false);
    const incomplete={nativeExited:true,descendantsDrained:true,businessDrained:false,admissionFrozen:true};
    expect(()=>queue.release(a.queue_id,incomplete)).toThrow(/排空/);
    db.close();db=openDb(path);store=new AgentStore(db);queue=new DirectoryQueue(store);
    expect(queue.forTask(existing)?.state).toBe('active');
    expect(queue.forTask(workflow)?.state).toBe('queued');
    expect(queue.acquire(b.queue_id)).toBe(false);
    expect(queue.release(a.queue_id,{...incomplete,businessDrained:true})).toBe(true);
    expect(queue.acquire(b.queue_id)).toBe(true);
    expect(queue.release(b.queue_id,{...incomplete,businessDrained:true})).toBe(true);
    console.info('E01-P02 queue facts',JSON.stringify({existing,workflow,queueA:a.queue_id,queueB:b.queue_id,afterReopen:['active','queued'],incompleteRelease:'rejected',final:[queue.get(a.queue_id)?.state,queue.get(b.queue_id)?.state],drainProof:'synthetic'}));
  }finally{db.close();rmSync(base,{recursive:true,force:true});}
});
