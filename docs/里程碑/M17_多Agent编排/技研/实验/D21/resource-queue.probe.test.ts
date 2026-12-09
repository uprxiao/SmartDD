// D21 C2 candidate resource arbitration with actual M14 DirectoryQueue and disk.
// No model executions; this exposes the production ordinary-task admission gap.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {directoryIdentity} from '@main/core/agent/directory-queue';
it('D21 resource arbitration avoids whole-project serialization but ordinary tasks need candidate registration',async()=>{
 const root=realpathSync(process.env.D21_ROOT!);expect(root.startsWith('/private/tmp/willyou-d21-resource.')).toBe(true);
 const shared=join(root,'shared'),unrelated=join(root,'other'),home=join(root,'home');
 for(const p of [shared,unrelated,home])mkdirSync(p,{recursive:true});
 const db=new Database(join(root,'db.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db),runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'d21-resource',pid:process.pid,startedAt:null}});
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('no native dispatch');}});
 const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'r1',available:true,models:['fixture']});
 const co=new DelegationService({store,runs,tasks,git:new GitWorkspaces({store,home}),roots:id=>[store.task(id)!.cwd],profile,profiles:()=>[profile('bot'),profile('ordinary')],project:()=>({id:'private',name:'Resource fixture'})});
 const create=(id:string,cwd:string)=>tasks.create({projectId:null,dirId:null,cwd,title:id,profileId:id,tier:'ask',model:'fixture'}).taskId;
 const owner=create('bot',shared),ordinary=create('ordinary',shared),parallel=create('ordinary',unrelated);
 try {
  const sharedId=directoryIdentity(shared,[shared]).identity,otherId=directoryIdentity(unrelated,[unrelated]).identity;
  const q=co.queue;const a=q.enter(owner,sharedId);expect(q.acquire(a.queue_id)).toBe(true);
  const baselineOrdinaryAllowed=await co.beforeDispatch(ordinary);expect(baselineOrdinaryAllowed).toBe(true);
  // Candidate common controlled-resource registration atop the actual queue.
  const b=q.enter(ordinary,sharedId),c=q.enter(parallel,otherId);
  const collidingAllowed=q.acquire(b.queue_id),disjointAllowed=q.acquire(c.queue_id);
  expect(collidingAllowed).toBe(false);expect(disjointAllowed).toBe(true);
  const proof={nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true};
  expect(()=>q.release(a.queue_id,{...proof,businessDrained:false})).toThrow();
  expect(q.release(a.queue_id,proof)).toBe(true);expect(q.acquire(b.queue_id)).toBe(true);
  expect(q.release(b.queue_id,proof)).toBe(true);expect(q.release(c.queue_id,proof)).toBe(true);
  writeFileSync(join(root,'resource-result.json'),JSON.stringify({baselineOrdinaryAllowed,collidingAllowed,disjointAllowed,afterOwnerRelease:true,source:'actual M14 DirectoryQueue + candidate explicit registration; deterministic no native run, drain proof synthetic',boundary:'does not prove C2 production runtime; locates necessary common resource admission seam'},null,2));
 }finally{await co.close();await runs.closeAll();db.close();}
},20000);
