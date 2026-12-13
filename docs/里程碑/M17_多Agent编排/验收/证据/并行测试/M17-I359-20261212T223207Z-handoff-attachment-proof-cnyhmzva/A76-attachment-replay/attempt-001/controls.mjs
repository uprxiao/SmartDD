import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,symlinkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {root,approvedCli,cliString,fileSha,ownPrivate,verifyPackage} from './guards.mjs';
import {database,databaseSha,retainedOwnerPath,retainedDatabase,retainedRuntime,retainedUserData,oldRoot} from './retained.mjs';
import {knownControlPlan,checkActualPlan,nodes} from './scenario.mjs';
import {queries} from './observe.mjs';
import {prepare} from './seed.mjs';
import {check} from './verify-offline.mjs';

export async function offline({retained,source,expressions}){
  const controlRoot=join(root,'path-controls');
  if(!existsSync(controlRoot))mkdirSync(controlRoot,{mode:0o700});
  assert.equal(ownPrivate(controlRoot,false),controlRoot);
  assert.equal(retainedOwnerPath(retainedRuntime,retainedRuntime,false),retainedRuntime);
  assert.equal(retainedDatabase(database),database);
  assert.equal(cliString(approvedCli),approvedCli);
  const link=join(controlRoot,'link-to-old');
  assert(!existsSync(link));
  symlinkSync(retainedRuntime,link,'dir');
  const badPaths=[
    ()=>ownPrivate(oldRoot,false),
    ()=>ownPrivate(retainedRuntime,false),
    ()=>ownPrivate(link,false),
    ()=>retainedOwnerPath(controlRoot,retainedRuntime,false),
    ()=>retainedOwnerPath(oldRoot,oldRoot,false),
    ()=>retainedOwnerPath(retainedRuntime+'/../'+retainedRuntime.split('/').at(-1),retainedRuntime,false),
    ()=>retainedOwnerPath(retainedUserData,retainedRuntime,false),
    ()=>retainedDatabase(link+'/userData/smartdd.db'),
    ()=>verifyPackage('/private/tmp/willyou-reviewed-integration-build.qb5t2j_q'),
    ()=>cliString('/unbound-daily-profile'),
  ];
  try{for(const reject of badPaths)assert.throws(reject);}finally{unlinkSync(link);}
  const fixture=join(root,'project-offline-with-c');
  if(!existsSync(fixture))prepare('offline-with-c');
  await check({expressions,source});

  const {plan,requirement,attachment,members}=retained;
  const expected=knownControlPlan(members,requirement,attachment);
  assert(checkActualPlan(plan.document,expected));
  const node=(doc,id)=>doc.entries.find(n=>n.id===id);
  const attachmentOf=(doc,id)=>node(doc,id).inputs.find(i=>i.kind==='attachment');
  const businessNegatives=[
    d=>attachmentOf(d,nodes.A).contentId=randomUUID(),
    d=>attachmentOf(d,nodes.A).revisionId=randomUUID(),
    d=>attachmentOf(d,nodes.B).digest='0'.repeat(64),
    d=>node(d,nodes.B).inputs.push({...attachmentOf(d,nodes.B)}),
    d=>node(d,nodes.C).inputs.push({...attachmentOf(d,nodes.B)}),
    d=>node(d,nodes.A).failurePolicy.onBusinessFailure='block',
    d=>node(d,nodes.B).failurePolicy.automaticTransientRetry=1,
    d=>node(d,nodes.B).failurePolicy.onBusinessFailure='block',
    d=>node(d,nodes.C).dependsOn.pop(),
    d=>node(d,nodes.C).failurePolicy.automaticTransientRetry=1,
    d=>d.checks[0].documentChecks.pop(),
    d=>d.delivery.pop(),
  ];
  for(const tamper of businessNegatives){
    const wrong=structuredClone(plan.document);tamper(wrong);
    assert.throws(()=>checkActualPlan(wrong,expected));
  }
  assert.throws(()=>knownControlPlan(members,requirement,{...attachment,access:'verification-only'}));
  assert.throws(()=>knownControlPlan(members,requirement,{...attachment,content:{...attachment.content,id:'invalid'}}));
  assert.throws(()=>knownControlPlan(members,requirement,{...attachment,content:{...attachment.content,digest:'0'.repeat(64)}}));

  const sqlKey=plan.id;
  for(const sql of Object.values(queries)){
    execFileSync('/usr/bin/sqlite3',['-readonly',pathToFileURL(database).href+'?mode=ro&immutable=1',
      'PRAGMA query_only=ON; EXPLAIN QUERY PLAN '+sql.replace('?',"'"+sqlKey+"'")],{
       encoding:'utf8',timeout:5000,maxBuffer:65536,env:{PATH:'/usr/bin:/bin',HOME:root,LC_ALL:'C'}});
  }
  assert.equal(fileSha(retainedDatabase()),databaseSha);
  assert(['-wal','-shm','-journal'].every(suffix=>!existsSync(database+suffix)));
  console.log(JSON.stringify({group:'I359',status:'cold-ready',originalClosedDbSha256:databaseSha,
    originalWork:retained.scope,originalPlan:{id:plan.id,digest:plan.digest,source:plan.source},originalConfirmationId:retained.confirmationId,
    validatedAttachment:attachment,originalPlanStates:retained.historicalPlans.map(x=>[x.ordinal,x.state,x.diagnostics.length]),
    controlledCases:{legacyAttachmentGuardReproduced:true,originalV2Rejected:true,originalV3Accepted:true,
      sourceBoundObservationSQL:Object.keys(queries).length,additionalBusinessNegative:businessNegatives.length+3,
      exactPathPositive:3,exactPathNegative:badPaths.length},
    appStarted:false,portsOpened:false,realModelInvoked:false,noFormalCaseCompletionClaim:true},null,2));
}
