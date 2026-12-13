import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, mkdirSync, lstatSync, symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { build,bundle,root,verifyPackage,assertPath,localFixture,verifyPlan,readMethods,roleInputs } from './same-name-live.mjs';
import { contents,finalProof,nodes,queries } from './review-proof.mjs';
import { visibleOutcome } from './review-ui-adapter.mjs';
import { expression } from './geometry.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const validDigest=sha('synthetic');
const source=join(bundle,'source');
verifyPackage();
const f=localFixture();
for(const [name,project] of Object.entries(f.projects)) {
  assert.equal(assertPath(project.path),join(root,'project-'+name.toLowerCase()));
  for(const [filename,expected] of Object.entries(project.fileHashes)) assert.equal(sha(readFileSync(assertPath(join(project.path,filename)))),expected);
  assert.equal(lstatSync(project.path).mode&0o777,0o700);
  const git=(...p)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',project.path,...p],{encoding:'utf8',timeout:4000,
    env:{PATH:'/usr/bin:/bin',HOME:join(root,'git-home'),TMPDIR:join(root,'git-home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:''}}).trim();
  assert.equal(git('rev-parse','HEAD'),project.head);
  assert.equal(git('rev-parse','HEAD^{tree}'),project.tree);
  assert.equal(git('status','--porcelain=v1'),'');
  assert.equal(git('remote'),'');
}
assert.notEqual(f.projects.P1.specSha256,f.projects.P2.specSha256);
assert.match(f.physicalFixtureNonce,/^[a-f0-9-]{36}$/);
for(const [key,p] of Object.entries(f.projects)) {
  assert(readFileSync(p.spec,'utf8').includes(f.physicalFixtureNonce+' '+key));
  assert(!p.path.startsWith('/private/tmp/willyou-frozen-review-a72.'));
}
assert.notEqual(f.projects.P1.fileHashes['docs/result.txt'],f.projects.P2.fileHashes['docs/result.txt']);
for(const path of [root,'/private/tmp',bundle,'/private/tmp/willyou-frozen-review-a72.4fe5285k']) assert.throws(()=>assertPath(path));
const link=join(root,'old-root-escape-test');assert(!existsSync(link));
symlinkSync('/private/tmp/willyou-frozen-review-a72.4fe5285k',link);
try{assert.throws(()=>assertPath(link));}finally{unlinkSync(link);}
assert(!existsSync(join(root,'owned-review')));
assert(!existsSync(join(root,'proof','new-work-intent.json')));
assert(!readMethods.some(r=>/create|commit|accept|dispatch|save|assign/.test(r)));
assert.match(roleInputs.L,/禁止主动为 B 预留、创建、重试或派发/);

const sourceSchema=JSON.parse(readFileSync(join(source,'drizzle/meta/_journal.json'))).entries;
const ddl=sourceSchema.map(m=>readFileSync(join(source,'drizzle',m.tag+'.sql'),'utf8')).join('\n');
const stmts=Object.values(queries).map(query=>query('fixture-work-id','fixture-member-id'));
for(const stmt of stmts) assert(stmt.startsWith('SELECT '));
execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:ddl+'\n'+stmts.join(';\n')+';',timeout:5000,stdio:['pipe','pipe','pipe']});
assert.throws(()=>queries.run("ID'; DELETE FROM tasks; --"));
new Function('return '+expression(visibleOutcome,'[data-testid="bot-group"] .wy-bot-work-detail','exact-version',validDigest,'review-waiting'));

const ids={A:'synthetic-A',B:'synthetic-B',C:'synthetic-C',D:'synthetic-D',L:'synthetic-L'};
const roleModels={kind:'profile',profileId:'synthetic-codex-profile',model:'qualification-target-model',effort:'high'};
const scope={workId:'record-work',workRunId:'record-work-run',projectId:'project-id-P1',teamId:'team-member-scope'};
const spec={id:'approved-attachment-content',ref:'attachment:approved-attachment-content',revisionId:'requirement-v1',contentDigest:sha('exact spec'),requirementDigest:sha('confirmed req')};
const av={artifact_id:'sealed-a-artifact',id:'sealed-a-version',current_version_id:'sealed-a-version',digest:sha('exact V1'),ordinal:1};
const vRef={artifactId:av.artifact_id,versionId:av.id,digest:av.digest,ordinal:1};
const setup={...ids,scope,model:roleModels,planId:'frozen-plan-one',ruleRevisionId:'frozen-team-rule',confirmedSpec:spec};
const rows={};
for(const [label,node] of [['A',nodes.author],['B',nodes.review],['D',nodes.after]]) {
  rows[label]={id:'attempt-'+label,node_key:node,member_id:ids[label],member_revision_id:'rev-'+label,state:'completed',turn_state:'completed',
    admission_state:'released',scope:'private-documents',ordinal:1,source_task_id:'lead-task',source_run_id:'lead-run',source_turn_id:'lead-turn',source_actor_id:'lead-actor',
    profile_id:roleModels.profileId,model:roleModels.model,effort:roleModels.effort,driver_id:'codex-app-server',
    input_digest:sha('input-'+label),inputs_json:JSON.stringify(label==='A'?[]:[{kind:'artifact',artifact:vRef}]),agent_task_id:'task-'+label,agent_run_id:'run-'+label,agent_turn_id:'turn-'+label,
    native_turn_id:'native-turn-'+label,native_session:'native-session-'+label,binding_id:'binding-'+label,admission_id:'admission-'+label,handoff_id:'handoff-'+label,
    request_key:'request-'+label,delegation_id:'delegation-'+label,agent_attempt_id:'agent-attempt-'+label};
}
const {A:a,B:b,D:d}=rows;
const vFor=(r,kind,version)=>({node_key:r.node_key,artifact_id:'artifact-'+version,id:version,current_version_id:version,ordinal:1,digest:sha(version),author_id:r.member_id,attempt_id:r.id,
  source_task_id:r.agent_task_id,source_run_id:r.agent_run_id,source_turn_id:r.agent_turn_id,git_proof_json:null,template_json:JSON.stringify({kind,version:1})});
const author={...vFor(a,'generic',av.id),...av},review=vFor(b,'review','review-version-one'),final=vFor(d,'generic','downstream-version-one');
const verdict={id:'review-receipt',attempt_id:b.id,target_version_id:av.id,target_digest:av.digest,reviewer_id:b.member_id,report_version_id:review.id,verdict:'PASS',
  dimensions_json:JSON.stringify(['业务','技术'].map((name,i)=>({name,verdict:'PASS',evidenceIds:['proof-review-'+i]})))};
const journal=[];
const ev=(kind,causation_id,payload={},eventId)=>journal.push({seq:journal.length+1,id:eventId??'event-'+(journal.length+1),kind,causation_id,authority:'host',payload});
const done=r=>ev('native-terminal-verified',r.id,{actualTurn:{turn_id:r.agent_turn_id,status:'completed'}});
const ownCheckId='author-validation-real-shaped';
ev('handoff-prepared',a.id,{handoffId:a.handoff_id});ev('native-dispatch-intent',a.id,{requestKey:a.request_key,direct:false});
ev('artifact-version-submitted',av.id);ev('document-validation-executed','author-validation-key',{attemptId:a.id,source:{taskId:a.agent_task_id,runId:a.agent_run_id,turnId:a.agent_turn_id},fact:{kind:'validation',status:'pass',target:vRef}},ownCheckId);
ev('actual-evidence-registered','author-proof');ev('member-admission-released',a.admission_id);done(a);ev('actual-result-consumed','author-result-ats',{resultReceiptId:'author-result'});
ev('handoff-prepared',b.id,{handoffId:b.handoff_id});ev('host-review-registered',b.id,{authors:[a.id],handoffId:b.handoff_id,inputDigest:b.input_digest});ev('native-dispatch-intent',b.id,{requestKey:b.request_key,direct:false});
ev('independent-review-receipt',verdict.id);done(b);ev('member-admission-released',b.admission_id);ev('handoff-prepared',d.id,{handoffId:d.handoff_id});ev('native-dispatch-intent',d.id,{requestKey:d.request_key,direct:false});done(d);ev('work-delivery-requested','durable-delivery',{source:{taskId:a.source_task_id}});ev('work-delivery-verified','original-release-proof');
const freezeTeam={leadInstanceId:ids.L,ruleRevision:{id:setup.ruleRevisionId},allMemberBindings:Object.entries(ids).map(([k,id])=>({id,revisionId:'rev-'+k,config:{model:roleModels},review:k==='A'?{kind:'required',reviewerInstanceId:ids.B}:k==='B'?{kind:'required',reviewerInstanceId:ids.C}:{kind:'none'}}))};
const delegation=(r,initiator)=>({delegation_id:r.delegation_id,request_key:r.request_key,parent_task_id:r.source_task_id,parent_run_id:r.source_run_id,child_task_id:r.agent_task_id,
  access:'read',managed:1,agent_attempt_id:r.agent_attempt_id,child_turn_id:r.agent_turn_id,initiator,original_parent_turn:r.source_turn_id});
const full=(r,inputRef,inputDigest)=>({seq:23,receiptId:'synthetic-full-read-'+r.id+inputRef,taskId:r.agent_task_id,runId:r.agent_run_id,turnId:r.agent_turn_id,bindingId:r.binding_id,nativeSession:r.native_session,inputRef,inputDigest,complete:1,bytes:44,totalBytes:44,source:'input-read'});
const s={run:[{id:scope.workRunId,work_id:scope.workId,project_id:scope.projectId,team_id:scope.teamId,plan_id:setup.planId,state:'delivered',requirement_revision_id:spec.revisionId,requirement_digest:spec.requirementDigest,snapshot_json:JSON.stringify({team:freezeTeam})}],
 actors:[{id:a.source_actor_id,instance_id:ids.L,task_id:a.source_task_id,phase:'accepted',node_key:null}], attempts:[a,b,d],versions:[author,review,final],journal,reviews:[verdict],third:[{actors:0,attempts:0,admissions:0,budget:0}],results:[{id:'author-result',attempt_id:a.id,task_id:a.agent_task_id,state:'consumed',consumer_receipt_id:'author-result-ats'}],
 evidence:[{id:'author-proof',attempt_id:a.id,original_operation_id:'document-check:'+ownCheckId},...[0,1].map(i=>({id:'proof-review-'+i,attempt_id:b.id,origin_task_id:b.agent_task_id,origin_run_id:b.agent_run_id,origin_turn_id:b.agent_turn_id,proof_json:JSON.stringify({observations:[{kind:'review-observation',target:vRef,status:'pass'}]})}))],
 delegations:[delegation(a,'work'),delegation(b,'host-review'),delegation(d,'work')],fullReads:[full(b,'artifact:'+av.id,av.digest),full(b,spec.ref,spec.contentDigest),full(d,'artifact:'+av.id,av.digest)]};
assert.equal(finalProof(s,setup).reviewReceipt,verdict.id);
const negatives=[
 ['L-dispatched-B',v=>{v.delegations[1].initiator='work';}],
 ['host-registration-missing',v=>{v.journal=v.journal.filter(e=>e.kind!=='host-review-registered');}],
 ['premature-auto-registration',v=>{v.journal.find(e=>e.kind==='handoff-prepared'&&e.causation_id===b.id).seq=1;}],
 ['only-terminal-text',v=>{v.evidence.shift();}],
 ['stale-version-claimed',v=>{v.reviews[0].target_digest=sha('older artifact');}],
 ['cross-instance-same-thread',v=>{v.attempts[1].native_session=v.attempts[0].native_session;}],
 ['untrusted-spec',v=>{v.fullReads[1].inputDigest=sha('wrong scope');}],
 ['review-before-original-terminal',v=>{v.journal.find(e=>e.kind==='member-admission-released'&&e.causation_id===a.admission_id).seq=999;}],
 ['recursive-C',v=>{v.third[0].admissions=1;}],
 ['same-label-or-duplicated-proof',v=>{const rr=JSON.parse(v.reviews[0].dimensions_json);rr[1].evidenceIds=rr[0].evidenceIds;v.reviews[0].dimensions_json=JSON.stringify(rr);}],
 ['premature-next-step',v=>{v.journal.find(e=>e.kind==='handoff-prepared'&&e.causation_id===d.id).seq=5;}],
 ['duplicate-delivery',v=>{v.journal.push({...v.journal.at(-1)});}]];
for(const [name,mut] of negatives){const copy=structuredClone(s);mut(copy);assert.throws(()=>finalProof(copy,setup),undefined,name);}
const access={mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]};
const specNode={kind:'attachment',contentId:spec.id,revisionId:spec.revisionId,digest:spec.contentDigest};
const aOut={node:{itemId:nodes.author},outputKey:'out'};
const outInput={kind:'output',source:aOut,artifactType:'document',versionPolicy:'current'};
const output=(key,purpose,kind)=>({key,purpose,template:{kind,version:1},artifactType:'document'});
const val=(text,outputKey,section='result')=>({criterionIds:['AC1'],documentCheck:{kind:'section-text',outputKey,section,match:'contains',text}});
const p={entries:[
  {kind:'task',id:nodes.author,ownerInstanceId:ids.A,outputs:[output('out','deliverable','generic')],inputs:[specNode],access,validation:[val(contents.VALUE,'out')]},
  {kind:'task',id:nodes.review,ownerInstanceId:ids.B,outputs:[output('review','review-evidence','review')],inputs:[specNode,outInput],access,validation:[val('本轮实际复核范围','review','scope')],dependsOn:[aOut.node]},
  {kind:'task',id:nodes.after,ownerInstanceId:ids.D,outputs:[output('final','deliverable','generic')],inputs:[outInput],access,validation:[val(contents.AFTER,'final')],dependsOn:[aOut.node,{itemId:nodes.review}]},
],checks:[{binding:{kind:'member-review',authorInstanceId:ids.A},reviewer:{itemId:nodes.review},target:aOut,dimensions:['技术','业务'],documentChecks:['技术','业务'].map(dimension=>({dimension,check:val(contents.VALUE,'out').documentCheck}))}],delivery:[aOut,{node:{itemId:nodes.after},outputKey:'final'}]};
assert(verifyPlan(p,ids,spec));
for(const mutation of [x=>x.entries[1].ownerInstanceId=ids.C,x=>x.entries[1].access.policyRef='requirement:wrong',x=>x.entries[2].dependsOn.pop(),x=>x.entries[1].inputs.pop()]) {
 const change=structuredClone(p);mutation(change);assert.throws(()=>verifyPlan(change,ids,spec));
}
const frozenAttempt=readFileSync(join(source,'src/main/core/bots/attempt-service.ts'),'utf8'), frozenDocument=readFileSync(join(source,'src/main/core/bots/document-evidence-authority.ts'),'utf8');
assert(frozenAttempt.includes("'host-review-registered','host'"));
assert(frozenDocument.includes("'document-validation-executed','host'"));
console.log(JSON.stringify({group:['M17-A029','M18-B037'],build,realFrozenMigrations:sourceSchema.length,readonlyStatements:stmts.length,documentReceiptHostContract:true,
  positiveSnapshots:1,rejectedSnapshots:negatives.map(([n])=>n),positivePlans:1,rejectedPlans:4,pathsRejected:5,dynamicCdpCompiled:1,
  twoActualLocalGitBaselines:true,privateSyntheticReceiptsOnly:true,AppStarted:false,portsOpened:0,credentialsRead:false,formalPasses:0},null,2));
