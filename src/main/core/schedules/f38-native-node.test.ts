import {expect,it} from 'vitest';
import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService,type LaunchResolver} from '@main/core/agent/agent-task-service';
import {ScheduleService} from '@main/core/schedules/service';
import type {AgentWorkspace} from '@main/core/agent/wiring';
import {Emitter,type AgentDriver,type DriverInstance,type DriverOpenOptions,type TurnInput} from '@main/core/agent/driver';
import {until,tick} from '@main/core/agent/test-doubles';

class NodeFixture implements DriverInstance {
 readonly driverId='claude-sdk' as const;
 emitter=new Emitter();
 on=this.emitter.on.bind(this.emitter);emit=this.emitter.emit.bind(this.emitter);
 started=false;
 async open(_o:DriverOpenOptions){return {nativeId:'synthetic-native-session',confirmed:true}}
 async injectHistory(_s:string){}
 async startTurn(t:TurnInput){this.started=true;this.emit({type:'turn.started',nativeTurnId:'turn-1',clientInputId:t.clientInputId});return {nativeTurnId:'turn-1'}}
 async respond(){}
 async interrupt(){this.emit({type:'turn.completed',nativeTurnId:'turn-1',status:'interrupted'});this.emit({type:'node.state',nodeId:'fixture-child',state:'interrupted',nativeTask:{kind:'subagent',background:true}})}
 async close(){this.emit({type:'exit',code:0,signal:null})}
}
it.each(['answer','stop','node-ended'] as const)('F38 native scheduled child survives parent termination and settles by %s',async mode=>{
 const root=mkdtempSync(join(tmpdir(),'willyou-f38-node-review-'));
 const db=new Database(':memory:');db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db),insts:NodeFixture[]=[];
 const driver:AgentDriver={id:'claude-sdk',command:'synthetic',create(){const i=new NodeFixture();insts.push(i);return i;}};
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture',pid:process.pid,startedAt:null}});
 const launch:LaunchResolver=async()=>({driverId:'claude-sdk',executable:{path:'/fixture',version:'2.1.326'},env:{HOME:root,TMPDIR:root,PATH:'/usr/bin:/bin'},stateRoot:root,compatibility:{},extraArgs:[]});
 const svc=new AgentTaskService({store,runs,resolveLaunch:launch,profileDriver:()=> 'claude-sdk',userData:root});
 const agent={store,tasks:svc,runs,delegations:{setMode:()=>{}}} as unknown as AgentWorkspace;
 const schedule=new ScheduleService({agent,home:root,userData:root,profile:()=>({available:true,compatibility:'fixture',kind:'claude',providerBacked:true}),changed:()=>{}});
 try{
  schedule.start();
  const p=await schedule.save({schedule:{type:'interval',zone:'UTC',minutes:60},grace:60,enabled:false,config:{title:'fixture native node',prompt:'only synthetic native node fixture',projectId:null,dirId:null,cwd:root,workspace:'directory',baseRef:null,destination:'new',boundTask:null,profileId:'fixture',tier:'ask',delegation:false,notifyCompleted:false}});
  const c=schedule.runNow(p.id,p.revision,'fixture-request');if(!('run'in c))throw Error('claim missing');
  const id=c.run.id;await until(()=>insts[0]?.started&&!!schedule.store.run(id)?.turnId);
  const r=schedule.store.run(id)!,i=insts[0];
  const active=r.taskId!,nativeRun=store.turn(r.turnId!)!.run_id!;
  i.emit({type:'node.state',nodeId:'fixture-child',state:'running',nativeTask:{kind:'subagent',background:true}});
  i.emit({type:'request',requestKey:'node-approval',kind:'command_approval',nodeId:'fixture-child',payload:{tool:'Bash',input:{command:'printf fixture'}}});
  await until(()=>schedule.store.run(id)?.status==='waiting');
  const pre=store.pendingRequests(active)[0];
  expect(pre.origin.turnId).toBe(r.turnId);
  i.emit({type:'item.completed',nativeItemId:'parent-finished',itemType:'assistant',payload:{role:'assistant',content:[{type:'text',text:'Synthetic parent report, child pending'}]}});
  i.emit({type:'turn.completed',nativeTurnId:'turn-1',status:'completed'});
  await tick(50);
  const observed={nodeLive:runs.nativeBusy(nativeRun),status:schedule.store.run(id)?.status,request:store.request(pre.requestId)?.status};
  expect(observed).toMatchObject({nodeLive:true,status:'waiting',request:'pending'});
  if(mode==='stop'){
    await schedule.stopRun(id);await until(()=>schedule.store.run(id)?.status==='stopped');
    expect(store.request(pre.requestId)?.status).toBe('retired');expect(runs.nativeBusy(nativeRun)).toBe(false);
  }else{
    if(mode==='answer'){
      await svc.respond(active,pre.requestId,pre.revision,{behavior:'allow',updatedInput:{command:'printf fixture'}});
      await until(()=>schedule.store.run(id)?.status==='running');expect(store.request(pre.requestId)?.status).toBe('resolved');
    }
    i.emit({type:'node.state',nodeId:'fixture-child',state:'completed',nativeTask:{kind:'subagent',background:true}});
    await until(()=>['partial','failed','completed'].includes(schedule.store.run(id)!.status));
    // The original parent only reported while the child was still pending. No
    // later full report is supplied, so the completed child is not false success.
    expect(schedule.store.run(id)?.status).not.toBe('completed');
    expect(store.request(pre.requestId)?.status).toBe(mode==='answer'?'resolved':'retired');
    expect(runs.nativeBusy(nativeRun)).toBe(false);
  }
 }finally{await schedule.stop();await runs.closeAll();db.close();rmSync(root,{recursive:true,force:true});}
});
