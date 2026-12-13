import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {approvedCli,root,uuid} from './guards.mjs';
import {inspectRelease} from './observe-release.mjs';
import {buildSnapshot,reportBytes} from './snapshot.mjs';
import {evaluateOriginalTools,normalizeToolOutput,readToolBody} from './tool-proof.mjs';

const one=(xs,what)=>{assert.equal(xs.length,1,what);return xs[0];};
const gi=(dir,...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',dir,'-c','core.hooksPath=/dev/null',...args],
  {encoding:'utf8',timeout:4500,env:{PATH:'/usr/bin:/bin',HOME:join(root,'fixture-home'),TMPDIR:join(root,'fixture-tmp'),
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}}).trimEnd();
function physicalGitCheckout(row,artifact,initial){
  assert(row.repo_root===initial.path&&row.workspace_state==='ready'&&uuid.test(row.workspace_id));
  assert(row.path.startsWith(approvedCli+'/.willyou/worktrees/')&&!row.path.split('/').includes('..'));
  assert.equal(realpathSync(row.path),row.path);
  const state=lstatSync(row.path,{bigint:true});
  assert(state.isDirectory()&&(state.mode&0o777n)===0o700n);
  assert.equal(row.workspace_id,artifact.git.workspaceId);
  assert.equal(row.base_commit,artifact.git.baseCommit);
  const head=gi(row.path,'rev-parse','HEAD^{commit}'),base=artifact.git.baseCommit;
  assert.equal(head,artifact.git.commitSha);
  const branch=gi(row.path,'symbolic-ref','HEAD');
  assert.equal(branch,'refs/heads/'+row.branch);
  assert.equal(gi(row.path,'status','--porcelain=v1','--untracked-files=all'),'');
  assert.equal(gi(row.path,'diff','--name-only',base,head),'counter.mjs');
  assert.equal(gi(row.path,'merge-base',base,head),base);
  return {path:row.path,device:String(state.dev),inode:String(state.ino),head,base,branch};
}
export function physicalRelease(snapshot,initial){
  const oneCurrent=key=>one(snapshot.attempts.filter(a=>a.node_key===key&&a.is_current),key);
  const a=oneCurrent('author'),i=oneCurrent('integrate');
  const artifact=(a)=>one(snapshot.artifacts.filter(v=>v.attempt_id===a.id&&v.current),a.node_key+' artifact');
  const aProof=artifact(a),iProof=artifact(i);
  const actualSource=physicalGitCheckout(a,aProof,initial),actualRelease=physicalGitCheckout(i,iProof,initial);
  assert.notEqual(actualSource.path,actualRelease.path);
  assert.notEqual(actualSource.inode,actualRelease.inode);
  assert.equal(actualSource.head,actualRelease.head);
  assert.equal(actualSource.base,initial.head);assert.equal(actualRelease.base,initial.head);
  const intent=one(snapshot.journal.filter(e=>e.kind==='git-integration-intent'&&e.causation_id===i.id),'host integration intent');
  const [last,prior]=gi(i.path,'reflog','show','-2','--format=%H%x00%gs',actualRelease.branch,'--').split('\n');
  assert.equal(last,actualRelease.head+'\0WillYou-Integration: '+intent.payload.operationId);
  assert.equal(prior.split('\0')[0],actualRelease.base);
  return {source:actualSource,release:actualRelease,operationId:intent.payload.operationId,reflogLast:last};
}

export async function observeWork(o){
  const {accepted,inspect,query,guard,save,milestone,shot,runtime,pause,fixtureTree,physicalProject}=o;
  const args={...accepted};
  const hard=Date.now()+25*60*1000;
  let transitionUntil=Date.now()+8*60*1000,signature,last;
  const retainedFailures=new Map();
  while(Date.now()<hard&&Date.now()<transitionUntil){
    await guard();
    const s=buildSnapshot(query,args,[...retainedFailures.values()]);
    const status=JSON.stringify([s.run.state,s.attempts.map(a=>[a.id,a.state,a.native_turn_id]),s.journal.at(-1)?.seq,s.toolItems.map(i=>[i.item_id,i.revision])]);
    for(const failure of s.newFailedUnknown){
      const key=failure.attempt_id+':'+failure.turn_id;
      // Track the first durable failure identity for an independently
      // closed historical comparison. Unknown remains visible in this trail.
      if(!retainedFailures.has(key))retainedFailures.set(key,failure);
    }
    if(status!==signature){
      signature=status;transitionUntil=Date.now()+8*60*1000;
      const delta={state:s.run.state,attempts:s.attempts.map(a=>({node:a.node_key,id:a.id,state:a.state,turn:a.native_turn_id,driver:a.driver_id})),
        alerts:s.newFailedUnknown,knownCurrentGit:s.artifacts.filter(v=>v.git&&v.current).map(v=>[v.node_key,v.id,v.git.commitSha]),
        originalWorkJournalSeq:s.journal.at(-1)?.seq??null,tools:s.toolItems.map(x=>({name:x.name,id:x.item_id,turnId:x.turn_id,state:x.terminal_state}))};
      save('work-progress',delta);save('latest-observed-owned-snapshot',s);
      console.log(JSON.stringify(delta));
    }
    last=s;
    if(s.run.state==='delivered')break;
    if(['failed','cancelled','cancelled-with-failures','unknown'].includes(s.run.state))throw Error('The original Work reached a terminal or unknown state; no resend');
    await pause(650);
  }
  assert(last?.run.state==='delivered','work did not deliver in the observed progress window');
  const scope={workRunId:args.runId,workId:args.workId,projectId:args.projectId,teamId:args.teamId};
  const hostResults=await inspect('botExecution.results',scope);
  for(const row of last.results){
    const exact=hostResults.find(r=>r.id===row.id&&r.attemptId===row.attempt_id);
    row.retained_verified=!!(row.retained_verified&&exact?.retainedVerified&&exact.consumer?.verified&&exact.consumer.kind==='attempt-terminal'&&exact.proof.fullOutput.complete);
  }
  const hostQuality=await inspect('botExecution.deliveryReadiness',scope);
  assert(hostQuality.ready);
  assert.equal(hostQuality.delivery?.state,'delivered');
  save('actual-host-terminal-quality-and-results',{hostQuality,verifiedCurrentOriginalResults:last.results.map(x=>[x.id,x.retained_verified])},'wx');
  const calls=[];
  for(const row of last.toolItems){
    const {body,bodySha256}=await readToolBody(inspect,row);
    const proof=normalizeToolOutput(row,body,bodySha256);
    if(proof)calls.push(proof);
  }
  save('original-tool-call-metadata',calls,'wx');
  const toolEvidence=evaluateOriginalTools(last,calls,args.runId);
  save('actual-same-key-and-full-part-reads',toolEvidence,'wx');
  const actualKinds=new Map(last.attempts.filter(a=>a.is_current).map(a=>[a.node_key,a.driver_id]));
  assert.equal(actualKinds.get('author'),'codex-app-server');
  assert(actualKinds.get('review-code')?.startsWith('claude'),'B never issued a verified distinct actual engine');
  assert.equal(last.lead.instance_id,args.members.L);
  const physical=physicalRelease(last,fixtureTree);
  const queued=last.journal.filter(e=>e.kind==='work-result-delivery-reconciled'&&e.payload.priorNoticeStatus==='accepted');
  assert(queued.some(e=>last.results.some(r=>r.id===e.payload.resultId&&r.closed_original_notice)),'original queued_for_parent control did not occur');
  const data={scope,args,toolEvidence,hostQuality,physical,queued,originalProject:{before:fixtureTree,after:physicalProject()},
    failureHistory:[...retainedFailures.values()],resultProofs:last.results.map(r=>({id:r.id,verified:r.retained_verified}))};
  const observed=inspectRelease(last,{workRunId:args.runId,member:args.members,
    readFullReport:ref=>reportBytes(runtime,args.projectId,args.workId,ref),toolCalls:toolEvidence.calls,originalProject:data.originalProject});
  save('actual-owned-release-before-normal-exit',data,'wx');
  save('terminal-observed-release',observed,'wx');
  await shot('original-visible-work-delivery');
  milestone('actual-software-current-delivery-awaits-closed-audit',{workRunId:args.runId,receiptId:observed.delivery.id});
  return observed;
}
