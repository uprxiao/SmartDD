import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {root,bundle,verifyPackage,ownPrivate,within,cliString,approvedCli,fileSha,sha} from './guards.mjs';
import {expression} from './geometry.mjs';
import {queries,snapshot,classifySpontaneous} from './observe.mjs';
import {assertObservedExit,mayAskNormalQuit,originalDispatcher} from './authority-proof.mjs';
import {requirements,roleKeys,knownControlPlan,checkActualPlan,specDigest,specName,nodes} from './scenario.mjs';
import {project} from './seed.mjs';

const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const ownJson=path=>readJson(ownPrivate(path,true));
function replayOriginalProof(){
  const u=randomUUID,h='a'.repeat(64);
  const bound={workId:u(),runId:u(),projectId:u(),teamId:u(),confirmationId:u(),requirementId:u(),planId:u(),
    members:Object.fromEntries(Object.keys(roleKeys).map(k=>[k,u()]))};
  const attempt={id:u(),source_actor_id:u(),source_task_id:u(),source_run_id:u(),source_turn_id:u(),node_key:nodes.C,member_id:bound.members.C,
    contract_digest:h,input_digest:h,intent_digest:h,request_key:'original-test-key',delegation_id:u(),agent_attempt_id:u(),agent_task_id:u()};
  const t=Date.parse('2026-12-13T01:00:00Z');
  const event=(kind,seq,payload)=>({kind,seq,id:u(),authority:'host',causation_id:attempt.id,persisted_at:t+seq,payload});
  const s={work:{confirmation_id:bound.confirmationId,requirement_revision_id:bound.requirementId,current_plan_revision_id:bound.planId},
    actors:[{id:attempt.source_actor_id,task_id:attempt.source_task_id,phase:'accepted',node_key:null,instance_id:bound.members.L,instance_revision_id:u()}],
    nodes:[{node_key:attempt.node_key,instance_id:attempt.member_id,contract_digest:h}],
    events:[event('handoff-prepared',1,{requestKey:attempt.request_key,inputDigest:h,contractDigest:h,handoffId:u()}),
      event('native-dispatch-intent',2,{requestKey:attempt.request_key,direct:false}),
      event('native-delegation-receipt',3,{requestKey:attempt.request_key,delegationId:attempt.delegation_id,agentAttemptId:attempt.agent_attempt_id,childTaskId:attempt.agent_task_id})],
    receipts:[{task_id:attempt.source_task_id,runId:attempt.source_run_id,turnId:attempt.source_turn_id,source:'before-effect',action:'dispatch',nativeTurnId:u(),
      bindingId:u(),contextReceiptId:u(),receiptId:u(),created_at:new Date(t).toISOString()}]};
  assert.equal(originalDispatcher(s,bound,attempt).actualParentTask,attempt.source_task_id);
  const negatives=[
    x=>x.actors[0].instance_id=bound.members.A,
    x=>x.work.confirmation_id=u(),
    x=>x.events[2].payload.childTaskId=u(),
    x=>x.events[1].payload.requestKey='another-key',
    x=>x.events[0].payload.inputDigest='b'.repeat(64),
    x=>x.events[2].seq=1,
    x=>x.receipts[0].turnId=u(),
    x=>x.receipts[0].created_at=new Date(t+9).toISOString(),
  ];
  for(const change of negatives){
    const fresh=structuredClone(s);change(fresh);assert.throws(()=>originalDispatcher(fresh,bound,attempt));
  }
  const tag=u(),turn={turn_id:tag,status:'accepted',run_id:null,native_turn_id:null,started_at:null};
  const active={state:'active',pid:7001};
  assert.equal(mayAskNormalQuit([turn],[active],[tag]),true);
  assert.equal(mayAskNormalQuit([{...turn,status:'unknown'}],[active],[tag]),false);
  assert.equal(mayAskNormalQuit([{...turn,run_id:u()}],[active],[tag]),false);
  assert.equal(mayAskNormalQuit([turn],[{...active,state:'draining'}],[tag]),false);
  assert.equal(mayAskNormalQuit([turn],[active],[]),false);
  const exit={exit:{pid:8888,code:0,signal:null},stopped:{state:'stopped'},quitAcknowledged:true,ports:{44001:'ECONNREFUSED',44002:'ECONNREFUSED'},
    stoppedNative:[{after:{state:'stopped'}}],wal:false,shm:false,journal:false};
  assertObservedExit(exit,8888,44001);
  const wrongExit=[
    x=>x.exit.code=1,x=>x.exit.pid=9999,x=>x.quitAcknowledged=false,
    x=>x.ports[44002]='open',x=>x.stoppedNative[0].after.state='running',x=>x.journal=true,
  ];
  for(const change of wrongExit){
    const fresh=structuredClone(exit);change(fresh);assert.throws(()=>assertObservedExit(fresh,8888,44001));
  }
  return 1+negatives.length+5+1+wrongExit.length;
}
export async function check({expressions}){
  const fixture=project('offline-with-c');
  const old='/private/tmp/willyou-version-comparison.0i3tpwts';
  for(const path of [old,old+'/project-offline-with-c',root+'/../willyou-version-comparison.0i3tpwts','/private/tmp/willyou-parent-delivery-real.pidp0wl2/proof']){
    assert.throws(()=>ownPrivate(path,false));
  }
  assert.throws(()=>verifyPackage('/private/tmp/willyou-reviewed-integration-build.qb5t2j_q'));
  assert.throws(()=>cliString('/unbound-daily-profile'));
  assert.equal(cliString(approvedCli),approvedCli);
  for(const f of expressions)new Script(expression(f));
  const ids=Object.fromEntries(Object.keys(roleKeys).map(k=>[k,randomUUID()]));
  const identity={workId:randomUUID(),runId:randomUUID(),projectId:randomUUID(),teamId:randomUUID()};
  const revision={id:randomUUID(),digest:'e'.repeat(64)};
  const doc=knownControlPlan(ids,revision,{name:specName,mime:'text/markdown',content:{id:randomUUID(),digest:specDigest}});
  assert(checkActualPlan(doc,doc));
  for(const weaker of [
    d=>d.entries.find(t=>t.id===nodes.C).dependsOn.pop(),
    d=>d.entries.find(t=>t.id===nodes.Z).ownerInstanceId=ids.C,
    d=>d.checks[0].reviewer={itemId:nodes.C},
    d=>d.entries.find(t=>t.id===nodes.B).access.mode='write',
  ]){
    const changed=structuredClone(doc);weaker(changed);assert.throws(()=>checkActualPlan(changed,doc));
  }
  assert.equal(requirements().attachments.length,1);
  assert(Object.values(queries).every(sql=>/^SELECT\b/i.test(sql.trim())));
  const syntheticQuery=(key,parameters)=>{
    assert(Object.hasOwn(queries,key));
    assert.deepEqual(parameters,key==='activity'?[]:[identity.runId]);
    if(key==='work')return [{id:identity.runId,work_id:identity.workId,project_id:identity.projectId,team_id:identity.teamId}];
    if(key==='activity')return [{activeNative:0,activeAdmissions:0,activeTurns:0,liveProcesses:0}];
    return [];
  };
  assert.equal(snapshot(syntheticQuery,identity).work.id,identity.runId);
  assert.throws(()=>snapshot(syntheticQuery,{...identity,teamId:randomUUID()}));
  const ref=randomUUID(),row={item_id:randomUUID(),task_id:randomUUID(),turn_id:randomUUID(),run_id:randomUUID(),terminal_state:'failed'};
  const a={node_key:nodes.B,id:randomUUID(),member_id:ids.B,agent_task_id:row.task_id,agent_turn_id:row.turn_id,agent_run_id:row.run_id};
  const v={id:ref,node_key:nodes.A,ref:{versionId:ref}};
  const raw={row,body:{name:'wy_work_input',input:{ref:'artifact:'+ref},output:'旧版不允许'},bodyDigest:sha('synthetic class guard fixture')};
  assert.deepEqual(classifySpontaneous({attempts:[],versions:[v]},[raw]),[]);
  assert.deepEqual(classifySpontaneous({attempts:[a],versions:[{...v,node_key:nodes.Z}]},[raw]),[]);
  const scoped=classifySpontaneous({attempts:[a],versions:[v]},[raw]);
  assert.equal(scoped.length,1);assert.equal(scoped[0].nativeWriteDenialProven,false);
  console.log(JSON.stringify({status:'offline-ready',baseline:bundle,sourcePathsAndLocks:7,compiledExpressions:expressions.length,
    originalDispatchAndClosureReplay:replayOriginalProof(),readOnlySqlTemplates:Object.keys(queries).length,fixture,
    openedApp:false,databaseOpened:false,modelsCalled:false,actualAcceptanceClaimed:false}));
}
/* The retained-run proof is in retained.mjs; the original new-run verifier is kept as a reference. */
export async function verifyClosed({mark,build,nativeIdentity}){
  const m=ownJson(mark);assert.deepEqual(m.build,build);assert(mark===join(root,'i340-'+m.tag+'.json'));
  assert(m.runtime.startsWith(join(root,'runtime-'+m.tag+'.')));ownPrivate(m.runtime,false);
  const current=ownJson(join(m.runtime,'evidence/owned-app-result.json'));
  assert.deepEqual(current.build,build);assert.equal(current.runtime,m.runtime);
  assert.equal(current.normalClosure,join(m.runtime,'evidence/actual-original-normal-closure.json'));
  const cl=ownJson(current.normalClosure);assert.equal(fileSha(current.normalClosure),current.normalClosureSha256);
  assert.deepEqual(cl.build,build);assert.equal(cl.runtime,m.runtime);
  const db=ownPrivate(join(m.runtime,'userData/smartdd.db'),true);assert.equal(db,cl.dbFile);assert.equal(cl.userData,join(m.runtime,'userData'));
  assertObservedExit(cl.cleanup,current.owned.identity.pid,current.owned.switchPort);
  assert.equal(nativeIdentity(cl.cleanup.exit.pid).state,'stopped');
  assert(Object.keys(cl.cleanup.ports).length>=2&&Object.values(cl.cleanup.ports).every(s=>s==='ECONNREFUSED'));
  assert(cl.cleanup.stoppedNative.every(p=>p.after.state==='stopped'));
  assert(['-wal','-shm','-journal'].every(suffix=>!existsSync(db+suffix)));
  const st=statSync(db);assert.deepEqual({device:st.dev,inode:st.ino},cl.dataIdentity);assert.equal(fileSha(db),cl.databaseSha256);
  assert.deepEqual(project(m.tag),cl.fixtureUnchanged);
  const value=JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json',pathToFileURL(db).href+'?mode=ro&immutable=1','PRAGMA quick_check'],
    {encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',HOME:m.runtime,LC_ALL:'C'}}));
  assert.deepEqual(value,[{quick_check:'ok'}]);
  return {status:'verified-closed-original',exit:cl.cleanup.exit,activity:cl.activity,dbHash:cl.databaseSha256,
    sourceClosures:{caseA085:current.outcomes?.a085??false,caseA026:current.outcomes?.a026??false},formalComplete:false};
}
