import {exactAttemptRows,attemptObservationSql} from './attempt-observation.mjs';
import {makeAuthorRecorder} from './capture-author.mjs';
import {observeStep,waitForStage} from './stages.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {root,ownPath,oid,digest} from './scenario.mjs';
import {assertPreparedAuthorScope} from './scope.mjs';
import {assertAutomaticReview} from './automatic-review.mjs';
const id=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(dir,...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',dir,...args],{encoding:'utf8',timeout:4500,
 env:{PATH:'/usr/bin:/bin',HOME:join(root,'home'),GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
function exactReview(value,member,artifact){
 assert.equal(value?.reviewer_id,member);
 assert.equal(value.target_digest,artifact.digest);
 assert.equal(value.target_version_id,artifact.id);
 assert.equal(value.verdict,'PASS');
 const dimensions=JSON.parse(value.dimensions_json);
 assert.deepEqual(dimensions.map(d=>({technical:'技术',business:'业务'}[d.name]??d.name)).sort(),['技术','业务'].sort());
 assert(dimensions.every(d=>d.verdict==='PASS'&&d.evidenceIds.length));
}
function actualReport(runtime,projectId,workId,ref){
 assert(id.test(ref.id)&&digest.test(ref.digest)&&ref.bytes>0&&ref.bytes<16*1024*1024);
 const owner=sha(JSON.stringify({id:workId,kind:'work',projectId}));
 const file=ownPath(join(runtime,'userData/bot-work-content/objects',owner,ref.id));
 assert(lstatSync(file).isFile());
 const bytes=readFileSync(file);
 assert.equal(bytes.length,ref.bytes);
 assert.equal(sha(bytes),ref.digest);
 return JSON.parse(bytes.toString('utf8'));
}
export async function observeA021({workId,runId,config,dbRead,guardDatabase,save,until,fixtureGit,fixtureTree,physicalBase,shot,milestone,get,projectPath,runtime,cli}){
 assert(id.test(workId)&&id.test(runId));
 const q=sql=>dbRead(sql.replaceAll('RUN_ID',runId));
 let marker,waiting,waitingOnRelease,sampleAt=0,lastSnapshot;
 const recordAuthors=makeAuthorRecorder(save);
 const reviewOwner=config.members['integration-reviewer'].id;
 const read=async()=>{
   if(lastSnapshot&&Date.now()-sampleAt<420)return lastSnapshot;
   guardDatabase();
   const [before]=q("SELECT r.state AS workState,(SELECT coalesce(max(seq),0) FROM bot_work_events WHERE work_run_id=r.id) AS watermark FROM bot_work_runs r WHERE r.id='RUN_ID'");
   assert(before);
   const nodes=q("SELECT node_key,state,contract_digest FROM bot_plan_nodes WHERE work_run_id='RUN_ID' ORDER BY node_key");
   const attempts=exactAttemptRows(q(attemptObservationSql));
   const reviews=q(`SELECT id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,dimensions_json,verdict,created_at
      FROM bot_review_receipts WHERE work_run_id='RUN_ID' ORDER BY created_at,id`);
   const journal=q(`SELECT seq,id,kind,authority,causation_id,persisted_at,payload_json FROM bot_work_events WHERE work_run_id='RUN_ID'
      AND kind IN ('git-integration-intent','git-integration-applied','native-dispatch-intent','native-git-registration-prepared','native-git-registration-done','native-git-author-effect-issued','native-git-author-effect-observed','artifact-version-submitted','work-delivery-verified','native-terminal-verified','member-admission-released','actual-result-consumed','handoff-prepared','host-review-registered','software-verification-started','software-verification-finished','independent-code-review-observed','member-handoff-proposed','member-handoff-linked','native-not-issued-terminal-verified') ORDER BY seq`)
     .map(({payload_json:raw,...row})=>({...row,payload:JSON.parse(raw)}));
   // The version table is queried after the event ledger to avoid comparing a
   // newer dispatch receipt against a pre-publication version snapshot.
   const versions=q(`SELECT a.node_key,a.output_key,a.current_version_id,v.artifact_id,v.id,v.digest,v.ordinal,
      v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.attempt_id,v.created_at,v.git_proof_json
      FROM bot_artifacts a JOIN bot_artifact_versions v ON a.id=v.artifact_id WHERE a.work_run_id='RUN_ID' ORDER BY a.node_key,v.ordinal`)
     .map(({git_proof_json:raw,...row})=>({...row,git:raw?JSON.parse(raw):null}));
   const results=q(`SELECT id,attempt_id,task_id,state,consumer_receipt_id FROM bot_actual_results WHERE work_run_id='RUN_ID' ORDER BY rowid`);
   const delegations=q(`SELECT d.delegation_id,d.request_key,d.parent_task_id,d.parent_run_id,d.child_task_id,
     m.attempt_id AS agent_attempt_id,m.child_turn_id,d.access,json_extract(d.target_json,'$.managed') AS managed,
     json_extract(m.input_ref,'$.initiator') AS initiator,json_extract(m.input_ref,'$.parentTurnId') AS original_parent_turn
     FROM agent_delegations d JOIN agent_delegation_attempts m ON m.delegation_id=d.delegation_id
     WHERE d.parent_task_id IN (SELECT source_task_id FROM bot_execution_attempts WHERE work_run_id='RUN_ID') ORDER BY d.rowid,m.ordinal`);
   const [after]=q("SELECT r.state AS workState,(SELECT coalesce(max(seq),0) FROM bot_work_events WHERE work_run_id=r.id) AS watermark FROM bot_work_runs r WHERE r.id='RUN_ID'");
   if(!after||before.watermark!==after.watermark||before.workState!==after.workState)return null;
   const s={nodes,attempts,reviews,journal,versions,results,delegations,workState:after.workState,watermark:after.watermark};
   lastSnapshot=s;sampleAt=Date.now();
   recordAuthors(s);
   if(!version(s,'integrate-first')){
     const next=attempt(s,'second');
     assert(!next?.native_turn_id&&!next?.started_at);
     assert(!journal.some(e=>e.kind==='native-dispatch-intent'&&e.causation_id===next?.id));
     const first=attempt(s,'first'),pending=nodes.find(n=>n.node_key==='second');
     if(!waiting&&first?.native_turn_id&&['pending','blocked'].includes(pending?.state)){
       waiting={first,next:next??null,pending,primary:physicalBase()};
       save('ordered-old-head-no-early-dispatch',waiting);
     }
   }
   const firstRelease=version(s,'integrate-first');
   if(firstRelease){
    const firstAudit=integrationReview(s,'integrate-first');
    const next=attempt(s,'second');
    if(!firstAudit){
      assert(!next?.native_turn_id&&!next?.started_at);
      assert(!journal.some(event=>event.kind==='native-dispatch-intent'&&event.causation_id===next?.id));
      if(!waitingOnRelease){
        waitingOnRelease={firstRelease,claimed:next??null,nodes,primary:physicalBase()};
        save('exact-first-release-awaits-independent-B2-before-dependent-issue',waitingOnRelease,'wx');
      }
    }
   }
   const key=JSON.stringify([nodes,attempts.map(a=>[a.id,a.state,a.native_turn_id,a.turn_status,a.admission_state]),versions.map(v=>v.id),reviews.map(x=>x.id),journal.at(-1)?.seq]);
   if(key!==marker){marker=key;save('latest-observed-original-work',s);console.log('I362',JSON.stringify({attempts:attempts.map(x=>[x.node_key,x.state]),versions:versions.map(x=>[x.node_key,x.id]),reviews:reviews.map(x=>x.verdict),last:journal.at(-1)?.kind}));}
   return s;
 };
 const attempt=(s,key)=>s.attempts.findLast(a=>a.node_key===key);
 const version=(s,key)=>s.versions.find(v=>v.node_key===key&&v.current_version_id===v.id);
 const applied=(s,v)=>s.journal.find(e=>e.kind==='git-integration-applied'&&e.causation_id===v.attempt_id);
 const publication=(s,v)=>s.journal.find(e=>e.kind==='artifact-version-submitted'&&e.causation_id===v.id);
 function integrationReview(snapshot,node){
  const target=version(snapshot,node),reviewNode='review-'+node;
  const reviewer=attempt(snapshot,reviewNode);
  if(!target||!reviewer||reviewer.admission_state!=='released'||reviewer.state!=='completed')return null;
  const receipt=snapshot.reviews.find(r=>r.attempt_id===reviewer.id&&r.target_version_id===target.id&&r.target_digest===target.digest);
  if(!receipt||receipt.verdict!=='PASS')return null;
  return {target,reviewNode,reviewer,receipt};
 }
 function verifiedReview(snapshot,node){
  const observed=integrationReview(snapshot,node);
  assert(observed,'Missing independently reviewed current candidate '+node);
  const {target,reviewNode,reviewer,receipt}=observed;
  const exactReviewer=node==='first'?config.members['first-reviewer'].id:
     node==='second'?config.members['second-reviewer'].id:reviewOwner;
  exactReview(receipt,exactReviewer,target);
  assert.notEqual(target.author_id,exactReviewer);
  assert.equal(reviewer.member_id,exactReviewer);
  const automatic=assertAutomaticReview(snapshot,{authorNode:node,reviewNode,artifact:target,reviewerId:exactReviewer,reviewReceipt:receipt});
  const evidence=snapshot.journal.filter(event=>event.kind==='independent-code-review-observed'&&event.payload.input?.attemptId===reviewer.id&&
   event.payload.input.target.versionId===target.id&&event.payload.input.target.digest===target.digest);
  assert.equal(evidence.length,1);
  const event=evidence[0];
  assert.equal(event.authority,'host');
  assert.equal(event.payload.commit,target.git.commitSha);
  assert.equal(event.payload.input.report.versionId,receipt.report_version_id);
  assert.equal(event.payload.read.ref,'git-review:'+target.id);
  assert(event.payload.read.totalBytes>0&&id.test(event.payload.read.contextReceiptId)&&id.test(event.payload.read.inputReadReceiptId)&&id.test(event.payload.read.effectReceiptId));
  assert.deepEqual(event.payload.input.dimensions.map(d=>({technical:'技术',business:'业务'}[d.name]??d.name)).sort(),['业务','技术'].sort());
  const report=version(snapshot,reviewNode);
  assert(report?.id===receipt.report_version_id&&report.attempt_id===reviewer.id);
  const terminal=snapshot.journal.find(e=>e.kind==='native-terminal-verified'&&e.causation_id===reviewer.id);
  const drain=snapshot.journal.find(e=>e.kind==='member-admission-released'&&e.causation_id===reviewer.admission_id);
  assert(terminal&&drain&&terminal.seq>event.seq&&drain.seq>event.seq);
  return {target,reviewer,receipt,automatic,observation:event,report,terminal,drain};
 }
 const distinctWorkspace=(a)=>{
   assert.equal(a.repo_root,projectPath);assert(a.workspace_state==='ready'&&/^[a-zA-Z0-9_-]+$/.test(a.branch));
   const selected=join(cli,'.willyou/worktrees','i362-'+config.projectId.replaceAll('-','').slice(0,6),a.branch);
   assert.equal(a.path,selected);
   assert.equal(realpathSync(selected),selected);
   assert.equal(lstatSync(selected).mode&0o777,0o700,'Managed checkout must satisfy current host-only physical scope policy');
   assert.equal(git(selected,'symbolic-ref','--short','HEAD'),a.branch);
   return selected;
 };
 const scopeReceipts=()=>q(`SELECT causation_id AS attemptId,json_extract(payload_json,'$.turnId') AS turnId,
   json_extract(payload_json,'$.workspaceId') AS workspaceId,json_extract(payload_json,'$.sourceHead') AS base,
   json_extract(payload_json,'$.branch') AS branch,json_extract(payload_json,'$.readRoots') AS readRoots,
   json_extract(payload_json,'$.writeRoots') AS writeRoots FROM bot_work_events
   WHERE work_run_id='RUN_ID' AND authority='host' AND kind='native-git-registration-prepared'`);
 const pathAuthority=attempt=>{
   const rows=scopeReceipts().filter(row=>row.attemptId===attempt.id);
   assert.equal(rows.length,1);
   return assertPreparedAuthorScope(rows[0],{attempt:attempt.id,turn:attempt.agent_turn_id,workspace:attempt.workspace_id,
     base:attempt.base_commit,branch:attempt.branch});
 };
 const authorProofs=new Map();
 function authorCompletion(snapshot,node){
   if(authorProofs.has(node))return authorProofs.get(node);
   const child=attempt(snapshot,node),candidate=version(snapshot,node);
   if(!child||!candidate||!candidate.git||child.state!=='completed'||child.admission_state!=='released'||
      child.turn_status!=='completed'||!child.ended_at)return null;
   const published=publication(snapshot,candidate);
   const terminal=snapshot.journal.find(e=>e.kind==='native-terminal-verified'&&e.authority==='host'&&e.causation_id===child.id);
   const released=snapshot.journal.find(e=>e.kind==='member-admission-released'&&e.authority==='host'&&e.causation_id===child.admission_id);
   const operation=snapshot.journal.find(e=>e.kind==='software-verification-started'&&e.authority==='host'&&
     e.payload.input?.attemptId===child.id&&e.payload.input.target?.versionId===candidate.id&&e.payload.input.check.kind==='author-self-test');
   const finished=operation&&snapshot.journal.find(e=>e.kind==='software-verification-finished'&&e.authority==='host'&&
     e.causation_id===operation.id&&e.payload.status==='pass'&&digest.test(e.payload.report?.digest??''));
   if(!published||!terminal||!released||!finished)return null;
   assert.deepEqual([candidate.attempt_id,candidate.source_task_id,candidate.source_run_id,candidate.source_turn_id],
     [child.id,child.agent_task_id,child.agent_run_id,child.agent_turn_id]);
   assert.deepEqual([terminal.payload.actualTurn.task_id,terminal.payload.actualTurn.run_id,terminal.payload.actualTurn.turn_id,terminal.payload.actualTurn.status],
     [child.agent_task_id,child.agent_run_id,child.agent_turn_id,'completed']);
   assert(published.seq<finished.seq&&finished.seq<terminal.seq&&finished.seq<released.seq);
   const drain=released.payload.drain;
   assert(drain?.nativeSafe&&drain.descendantsSafe&&drain.businessSafe&&drain.admissionFrozen&&drain.actualQueueReleased);
   assert.equal(operation.payload.commit,candidate.git.commitSha);
   const report=actualReport(runtime,config.projectId,workId,finished.payload.report);
   assert.equal(report.command,'node-permission-macos-seatbelt');
   assert(report.complete&&report.isolation.scratchRoundTrip&&report.cases.length===1&&report.cases[0].status==='pass');
   const tree=distinctWorkspace(child);
   const exactFile=git(tree,'show',candidate.git.commitSha+':state.mjs');
   assert.equal(git(tree,'rev-parse','HEAD'),candidate.git.commitSha);
   assert.equal(git(tree,'rev-parse',candidate.git.commitSha+'^'),child.base_commit);
   assert.equal(git(tree,'status','--porcelain=v1'),'');
   assert.equal(git(tree,'diff','--name-only',child.base_commit,candidate.git.commitSha,'--'),'state.mjs');
   assert.match(exactFile,/ordered:\s*true/);
   assert.match(exactFile,new RegExp('preserved:\\s*'+(node==='first'?'false':'true')));
   const caseId=report.cases[0].id;
   assert.equal(caseId,node==='first'?'AC1':'AC2');
   const verified={child,candidate,terminal,released,operation,finished,caseId,exactFile,registeredProject:physicalBase()};
   authorProofs.set(node,verified);
   return verified;
 }
 const stages={until,read,save,attempt,version,integrationReview,authorComplete:(s,node)=>!!authorCompletion(s,node),
  stageObserved:(s,node)=>{
    if(['first','second'].includes(node)){
      const verified=authorCompletion(s,node);
      assert(verified);
      save('verified-native-write-and-safe-release-'+node,verified,'wx');
    }else if(node.startsWith('review-')){
      save('verified-current-exact-independent-review-'+node,verifiedReview(s,node.slice('review-'.length)),'wx');
    }
  }};
 const firstStage=await waitForStage(stages,'first');
 assert(waiting,'Missing direct evidence that the second ticket waited after first native begin');
 assert(waitingOnRelease,'Missing direct evidence that the second ticket waits for the distinct integration review after release');
 const first=version(firstStage,'first'),iFirst=version(firstStage,'integrate-first');
 assert(first.git&&iFirst.git&&first.git.commitSha===iFirst.git.commitSha&&iFirst.git.commitSha!==fixtureTree.head);
 assert.equal(first.author_id,config.members['first-author'].id);
 assert.equal(iFirst.author_id,config.members.integrator.id);
 const b=firstStage.reviews.find(r=>r.target_version_id===first.id);
 exactReview(b,config.members['first-reviewer'].id,first);
 const firstAuto=assertAutomaticReview(firstStage,{authorNode:'first',reviewNode:'review-first',artifact:first,reviewerId:config.members['first-reviewer'].id,reviewReceipt:b});
 const i1=applied(firstStage,iFirst),p1=publication(firstStage,iFirst);
 assert(i1?.authority==='host'&&p1&&i1.seq<p1.seq&&i1.payload.candidate.commitSha===first.git.commitSha);
 assert(b.created_at<=i1.persisted_at);
 const b2First=verifiedReview(firstStage,'integrate-first');
 assert.notEqual(b2First.receipt.target_version_id,b.target_version_id);
 const firstAuthor=attempt(firstStage,'first');
 const linkedHandoffs=[];
 for(const node of ['review-first','integrate-first']){
   const actualRecipient=attempt(firstStage,node);
   assert(actualRecipient&&actualRecipient.handoff_id);
   const proposals=firstStage.journal.filter(event=>event.kind==='member-handoff-proposed'&&
     event.payload.intent?.source?.attemptId===firstAuthor.id&&event.payload.intent?.target?.nodeKey===node);
   assert(proposals.length<=1);
   if(!proposals.length){linkedHandoffs.push({node,proposalAbsent:true});continue;}
   const [proposed]=proposals;
   const {intent}=proposed.payload;
   assert.equal(proposed.authority,'host');
   assert.deepEqual([intent.source.taskId,intent.source.runId,intent.source.turnId,intent.source.memberId],
     [firstAuthor.agent_task_id,firstAuthor.agent_run_id,firstAuthor.agent_turn_id,firstAuthor.member_id]);
   assert.equal(intent.target.memberId,actualRecipient.member_id);
   assert(intent.outputs.some(output=>output.artifact.versionId===first.id&&output.artifact.digest===first.digest));
   const matched=firstStage.journal.filter(event=>event.kind==='member-handoff-linked'&&event.causation_id===proposed.payload.id&&
      event.payload.attemptId===actualRecipient.id);
   assert.equal(matched.length,1);
   const [link]=matched;
   assert.deepEqual([link.authority,link.payload.proposalDigest,link.payload.handoffId],
     ['host',proposed.payload.intentDigest,actualRecipient.handoff_id]);
   assert(proposed.seq<link.seq);
   linkedHandoffs.push({node,proposalId:proposed.payload.id,linkId:link.id,handoffId:actualRecipient.handoff_id,versionId:first.id});
 }
 save('first-domain-review-and-dedicated-integration',{first,iFirst,b,firstAuto,i1,p1,b2First,linkedHandoffs,primary:physicalBase()});
 try{await shot('original-first-integration-observed');}catch(error){save('first-integration-screenshot-gap',{message:String(error.message)},'wx');}
 const running=await observeStep(stages,'second-claim',s=>!!attempt(s,'second')?.native_turn_id&&!!attempt(s,'second')?.path,420000);
 const c=attempt(running,'second'),a=attempt(running,'first');
 const child=distinctWorkspace(c);
 const acceptedInputs=JSON.parse(c.inputs_json);
 assert(acceptedInputs.some(v=>v.kind==='artifact'&&v.artifact.versionId===iFirst.id&&v.artifact.digest===iFirst.digest));
 const dispatch=running.journal.find(e=>e.kind==='native-dispatch-intent'&&e.causation_id===c.id);
 assert(dispatch&&p1.seq<dispatch.seq&&b2First.terminal.seq<dispatch.seq&&b2First.drain.seq<dispatch.seq);
 assert(acceptedInputs.some(v=>v.kind==='artifact'&&v.artifact.versionId===b2First.report.id&&v.artifact.digest===b2First.report.digest));
 assert.equal(c.base_commit,iFirst.git.commitSha);
 assert(a.admission_state==='released'&&Number.isSafeInteger(a.released_at)&&Number.isSafeInteger(c.claimed_at));
 assert(a.released_at<=c.claimed_at);
 assert(a.ended_at&&Date.parse(a.ended_at)<=Date.parse(c.started_at));
 assert(a.native_pid>1&&c.native_pid>1&&a.native_birth&&c.native_birth);
 assert.notDeepEqual([a.native_pid,a.native_birth],[c.native_pid,c.native_birth]);
 const authorsScope={first:pathAuthority(a),second:pathAuthority(c)};
 assert.equal(dispatch.payload.gitBase.commitSha,iFirst.git.commitSha);
 assert.equal(dispatch.payload.gitBase.integration.versionId,iFirst.id);
 assert.equal(dispatch.payload.gitBase.integration.registeredHead,fixtureTree.head);
 assert(c.started_at&&Date.parse(c.started_at)>=iFirst.created_at);
 assert.notEqual(c.agent_task_id,a.agent_task_id);
 assert.notEqual(c.agent_turn_id,a.agent_turn_id);
 assert.notEqual(c.native_turn_id,a.native_turn_id);
 assert(c.binding_id&&a.binding_id&&c.native_session&&a.native_session);
 assert.notEqual(c.binding_id,a.binding_id);
 assert.notEqual(c.native_session,a.native_session);
 assert.equal(git(child,'merge-base',iFirst.git.commitSha,'HEAD'),iFirst.git.commitSha);
 save('second-claimed-predecessor-exact-base',{c,a,acceptedInputs,dispatch,authorsScope,primary:physicalBase()},'wx');
 try{await shot('original-dependent-native-started');}catch(error){save('second-claim-screenshot-gap',{message:String(error.message)},'wx');}
 await waitForStage(stages,'second');
 const finished=await observeStep(stages,'delivery',s=>!!integrationReview(s,'integrate-second')&&s.journal.some(r=>r.kind==='work-delivery-verified'),300000);
 const second=version(finished,'second'),iSecond=version(finished,'integrate-second');
 assert(second.git&&iSecond.git&&second.git.commitSha===iSecond.git.commitSha&&oid.test(second.git.commitSha));
 assert.equal(second.author_id,config.members['second-author'].id);
 assert.equal(iSecond.author_id,config.members.integrator.id);
 const d=finished.reviews.find(r=>r.target_version_id===second.id);
 exactReview(d,config.members['second-reviewer'].id,second);
 const secondAuto=assertAutomaticReview(finished,{authorNode:'second',reviewNode:'review-second',artifact:second,reviewerId:config.members['second-reviewer'].id,reviewReceipt:d});
 const i2=applied(finished,iSecond),p2=publication(finished,iSecond);
 const b2Second=verifiedReview(finished,'integrate-second');
 assert.equal(b2Second.reviewer.member_id,b2First.reviewer.member_id);
 for(const field of ['id','request_key','agent_task_id','agent_turn_id','native_turn_id'])assert.notEqual(b2First.reviewer[field],b2Second.reviewer[field]);
 assert.notEqual(b2First.receipt.id,b2Second.receipt.id);
 assert(i2?.authority==='host'&&p2&&i2.seq<p2.seq&&i2.payload.candidate.commitSha===second.git.commitSha);
 assert(d.created_at<=i2.persisted_at&&b.reviewer_id!==d.reviewer_id&&i1.payload.operationId!==i2.payload.operationId);
 const names=['first','integrate-first','second','integrate-second'];
 const how=names.map(key=>{
   const recorded=attempt(finished,key),produced=version(finished,key),path=distinctWorkspace(recorded);
   assert.equal(produced.git.workspaceId,recorded.workspace_id);
   assert.equal(git(path,'rev-parse','HEAD'),produced.git.commitSha);
   assert.equal(git(path,'status','--porcelain=v1'),'');
   assert.equal(git(path,'diff','--name-only',produced.git.baseCommit,produced.git.commitSha,'--'),'state.mjs');
   const common=realpathSync(git(path,'rev-parse','--path-format=absolute','--git-common-dir'));
   const metadata=realpathSync(git(path,'rev-parse','--absolute-git-dir'));
   assert.equal(common,realpathSync(join(projectPath,'.git')));
   assert(metadata.startsWith(common+'/worktrees/'));
   return {recorded,produced,path,common,metadata,actualFile:git(path,'show',produced.git.commitSha+':state.mjs')};
 });
 for(const field of ['path','metadata'])assert.equal(new Set(how.map(v=>v[field])).size,4);
 assert.equal(new Set(how.map(v=>v.recorded.branch)).size,4);
 const registeredPhysical=q(`SELECT target_ref AS checkoutPath,head_before AS base,
   json_extract(result_json,'$.workspaceId') AS workspaceId,
   json_extract(result_json,'$.physicalCheckout.checkout.path') AS physicalPath,
   json_extract(result_json,'$.physicalCheckout.common.path') AS common,
   json_extract(result_json,'$.physicalCheckout.gitDir.path') AS gitDir
   FROM agent_intents WHERE state='done' AND action='worktree_add' AND
   json_extract(result_json,'$.childTaskId') IN (SELECT agent_task_id FROM bot_execution_attempts WHERE work_run_id='RUN_ID')`);
 for(const workspace of how){
   const rows=registeredPhysical.filter(row=>row.workspaceId===workspace.recorded.workspace_id);
   assert.deepEqual(rows,[{checkoutPath:workspace.path,base:workspace.recorded.base_commit,
     workspaceId:workspace.recorded.workspace_id,physicalPath:workspace.path,common:workspace.common,gitDir:workspace.metadata}]);
 }
 assert.equal(fixtureGit('remote'),'');
 assert.equal(git(child,'rev-parse',second.git.commitSha+'^'),iFirst.git.commitSha);
 const receipts=q(`SELECT s.id,s.payload_json AS start,f.payload_json AS finish FROM bot_work_events s JOIN bot_work_events f ON s.id=f.causation_id
     WHERE s.work_run_id='RUN_ID' AND f.work_run_id='RUN_ID' AND s.kind='software-verification-started' AND f.kind='software-verification-finished' ORDER BY s.seq`)
   .map(r=>({id:r.id,start:JSON.parse(r.start),finish:JSON.parse(r.finish)}));
 const originalSoftwareReports=how.map(({produced})=>{
   const r=receipts.find(x=>x.start.input.check.kind==='author-self-test'&&x.start.input.target.versionId===produced.id&&digest.test(x.finish.report?.digest??''));
   assert(r?.finish.status==='pass'&&r.start.commit===produced.git.commitSha);
   const report=actualReport(runtime,config.projectId,workId,r.finish.report);
   assert.equal(report.command,'node-permission-macos-seatbelt');
   assert(report.complete&&report.isolation.scratchRoundTrip&&report.cases.length===1&&report.cases[0].status==='pass');
   return {operation:r.id,version:produced.id,reportRef:r.finish.report,caseId:report.cases[0].id};
 });
 assert.equal((await get()).run.state,'delivered');
 const carrier=finished.journal.find(e=>e.kind==='work-delivery-verified');
 assert(b2Second.terminal.seq<carrier.seq&&b2Second.drain.seq<carrier.seq);
 const final={carrier,first,second,iFirst,iSecond,b,d,firstAuto,secondAuto,b2First,b2Second,i1,i2,linkedHandoffs,originalSoftwareReports,how,authorsScope,registeredPhysical,primary:physicalBase(),
   branch:fixtureGit('symbolic-ref','HEAD'),formalF1AdditionalExecutorStillNeedsIndependentEvidence:true,a037F2NotRun:true};
 save('actual-ordered-author-chain-and-dirty-tree',final);
 milestone('actual-same-path-two-author-two-independent-review-complete',{workId,runId,carrier:carrier.id});
 await shot('exact-original-ordered-same-path-delivery');
 return final;
}
