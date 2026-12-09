// Reopen the same finished D21 main work, no native inference. Reconcile a stale
// underlying M14 relation only from stronger exact existing delivery evidence.
// Preserves failed notification/attempt and original main evidence snapshots.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {D21Ledger} from './ledger.mjs';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const git=(cwd:string,args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:{PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'},encoding:'utf8'}).trim();
it('D21 reconcile M14 stale notification relation from already completed actual final delivery, zero replay',async()=>{
 const root=realpathSync(process.env.D21_ROOT!);expect(root.startsWith('/private/tmp/willyou-d21-main-fixed.')).toBe(true);
 const evidence=join(root,'receipt-resume-evidence'),old=JSON.parse(readFileSync(join(evidence,'result.json'),'utf8'));
 const closing=JSON.parse(readFileSync(join(evidence,'calls.json'),'utf8')).find((x:any)=>x.name==='wy_close_delivery'&&x.accepted);
 expect(old.terminalClean&&closing).toBeTruthy();
 const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');const ledger=new D21Ledger(db);const config=ledger.config();
 const store=new AgentStore(db),proc=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=proc.read(process.pid)!;
 expect(store.recoverOrphanRuns('d21-reconcile-'+randomUUID())).toHaveLength(0);
 const runs=new AgentRunService({store,drivers:new Map(),processes:proc,host:{instanceId:'d21-reconcile-'+randomUUID(),pid:process.pid,startedAt:birth.startedAt}});
 const profile=(id:string)=>{const m=ledger.member(id);return {profileId:id,driverId:m.engine,name:id,available:true,revision:m.revision,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
 const tasks=new AgentTaskService({store,runs,profileDriver:id=>profile(id).driverId,resolveLaunch:async()=>{throw Error('no new native run allowed');}});
 const integration=join(root,'integration'),workspaces=new GitWorkspaces({store,home:join(root,'host-home')});
 const co=new DelegationService({store,runs,tasks,git:workspaces,roots:id=>[store.task(id)!.cwd],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:config.projectId,name:'D21 original work'})});
 const count=()=>Object.fromEntries(['agent_tasks','agent_turns','agent_delegations','agent_delegation_attempts','d21_reviews','d21_requests','capability_runs'].map(t=>[t,(db.prepare('SELECT count(*) n FROM '+t).get() as any).n]));
 try{
  expect(old.finalIntegration).toBe(git(integration,['rev-parse','HEAD']));expect(closing.result.integrationCommit).toBe(old.finalIntegration);
  const finalTurn=store.turn(closing.turnId)!;expect(finalTurn.status).toBe('completed');expect(finalTurn.run_id).toBe(closing.runId);expect(finalTurn.task_id).toBe(closing.taskId);
  expect(ledger.canDeliver({integrationSha:old.finalIntegration,oracle:true}).ready).toBe(true);
  expect(db.prepare("SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started')").get()).toEqual({n:0});
  const before=count(),results:any[]=[];
  const relations=db.prepare('SELECT * FROM agent_delegations WHERE parent_task_id=? ORDER BY rowid').all(closing.taskId) as any[];
  for(const relation of relations){
   const t=ledger.listTickets().find((x:any)=>x.taskId===relation.child_task_id);
   expect(t?.state).toBe('integrated');expect(closing.result.artifacts.some((x:any)=>x.ticket===t.ticket&&x.sha===t.sha)).toBe(true);
   const workspace=workspaces.workspace(t.taskId)!;
   const range={branch:workspace.branch!,base:workspace.base_commit!,commits:git(workspace.path,['rev-list','--reverse',workspace.base_commit+'..'+t.sha]).split('\n').filter(Boolean),files:git(workspace.path,['diff','--name-only',workspace.base_commit!,t.sha]).split('\n').filter(Boolean)};
   const check=await workspaces.checkMerge(integration,range,'d21-integration');expect(check.pass).toBe(true);
   if(relation.delivery_state==='queued_for_parent'){
    const attempt=db.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(relation.delegation_id) as any;
    const oldTurn=store.turnByClientInput(closing.taskId,'result-'+attempt.attempt_id)!;
    expect(oldTurn.status).toBe('failed');expect(oldTurn.source_kind).toBe('notification');
    // Candidate terminal acknowledgment reconciliation, not a stock M14 capability.
    store.tx(emit=>{
     expect(db.prepare("UPDATE agent_delegations SET delivery_state='delivered',updated_at=? WHERE delegation_id=? AND delivery_state='queued_for_parent'").run(new Date().toISOString(),relation.delegation_id).changes).toBe(1);
     emit(closing.taskId,'delegation.changed',{delegationId:relation.delegation_id,childTaskId:t.taskId,state:'delivered',source:'candidate-current-final-receipt-reconciliation',sameCompletedLeadTurn:closing.turnId});
     ledger.event('m14-result-reconciled',{delegationId:relation.delegation_id,ticket:t.ticket,oldNotificationTurn:oldTurn.turn_id,oldStatus:oldTurn.status,finalCompletedTurn:closing.turnId,exactCurrentSha:t.sha,integrationCommit:old.finalIntegration,replayed:false});
    });
    expect(store.turn(oldTurn.turn_id)?.status).toBe('failed');results.push({ticket:t.ticket,prior:'queued_for_parent',after:'delivered',oldFailedTurn:oldTurn.turn_id,oldFailedStillFailed:true,currentCommit:t.sha,check,actualFinalLeadReceipt:closing.turnId,newNativeTurns:0});
   }else results.push({ticket:t.ticket,prior:relation.delivery_state,after:relation.delivery_state,currentCommit:t.sha,check});
  }
  expect(db.prepare("SELECT count(*) n FROM agent_delegations WHERE delivery_state<>'delivered'").get()).toEqual({n:0});
  expect(count()).toEqual(before);expect(ledger.canDeliver({integrationSha:old.finalIntegration,oracle:true}).ready).toBe(true);
  ledger.continue('terminal receipt reconciliation only');
  writeFileSync(join(root,'relation-reconcile.json'),JSON.stringify({pass:true,results,before,after:count(),newNativeTurns:0,previousDelivery:closing.result,parentCompletedTurn:closing.turnId,source:'explicit candidate reconciliation from actual completed final receipt; stock M14 alone left stale relation',m14Current:db.prepare('SELECT delegation_id,request_key,delivery_state FROM agent_delegations').all()},null,2));
 }finally{await co.close();await runs.closeAll();db.close();}
},30000);
