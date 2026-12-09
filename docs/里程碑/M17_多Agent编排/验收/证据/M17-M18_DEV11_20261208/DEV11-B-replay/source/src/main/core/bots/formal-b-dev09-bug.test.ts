// Private exact product work/gate state tests; explicit synthetic native/Git authority. Ordinary benign document functionality, not a real repo or external action.
import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {officialPlanFixture,activateOfficial,softwarePlan,ref,inputOf,out,ruleCheck,checkTask} from './formal-b-dev09-official-fixture';
import {planFixture} from './formal-b-next-execution-fixture';
import {record,sha} from './formal-b-fixture';
type G=ReturnType<typeof activateOfficial>;
const findCheck=(g:G,reviewerId:string,target?:string)=>g.checked.document!.checks.find(c=>c.reviewer.itemId===reviewerId&&(target===undefined||c.target.node.itemId===target))!;
function start(g:G,node:string,member:any,prior?:any,reason='business-rework'){
 const attempt=prior?g.attempts.reserveReattempt(g.source(g.actor),g.input(node,'原合同精确修订 '+randomUUID()),prior.attempt.id,reason as any):g.reserve(node);
 const child=g.childFor(attempt.id,member,prior?.child);if(prior){expect(child.taskId).toBe(prior.child.taskId);expect(child.turnId).not.toBe(prior.child.turnId);}
 return {attempt,child};
}
function publish(g:G,run:any,kind:any,key='out',marker='ordinary confirmed fixture',gitCandidate:any=null){const artifact=g.publishKind(run.attempt.id,run.child,kind,key,marker,gitCandidate);g.validation(run.attempt.id,run.child,artifact.ref);return artifact;}
function review(g:G,node:string,target:any,member:any,verdicts:('PASS'|'FAIL'|'BLOCKED')[],prior?:any,kind:'review'|'test-report'='review',evidenceKind:'review-observation'|'actual-test'='review-observation'){
 const rr=start(g,node,member,prior),report=publish(g,rr,kind,'report'),check=findCheck(g,node,target.nodeKey),outcome=g.submitCheck(rr.attempt.id,rr.child,check,target.ref,report.ref,verdicts,evidenceKind);
 g.finish(rr.attempt.id,rr.child);return {...rr,report,check,...outcome};
}
function actualCases(g:G,{failFirst=false}:{failFirst?:boolean}={}){
 let a=start(g,'cases',g.tester),v1=publish(g,a,'test-cases','out','initial test boundary criteria');g.finish(a.attempt.id,a.child);
 const first=review(g,'coverage',v1,g.product,failFirst?['FAIL','PASS']:['PASS','PASS']);
 if(!failFirst){expect(g.quality.refreshNode(g.runId,'cases').status).toBe('PASS');return {cases:a,art:v1,coverage:first};}
 expect(g.quality.refreshNode(g.runId,'cases').status).toBe('FAIL');
 const second=start(g,'cases',g.tester,a),v2=publish(g,second,'test-cases','out','corrected test coverage and ordinary boundary criteria');g.finish(second.attempt.id,second.child);
 const final=review(g,'coverage',v2,g.product,['PASS','PASS'],first);expect(g.quality.refreshNode(g.runId,'cases').status).toBe('PASS');
 return {first:a,v1,originalCoverage:first,cases:second,art:v2,coverage:final};
}
const bugFacts=['ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test'] as const;
function impl(g:G,run:any,facts:readonly string[],marker:string,previousWorkspace?:string){
 const path=join(g.root,'isolated-benign-worktree-'+run.child.taskId),workspaceId=previousWorkspace??randomUUID(),commitSha=sha('synthetic candidate private '+marker).slice(0,40);
 if(!previousWorkspace){mkdirSync(path);g.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)").run(workspaceId,g.actor.taskId,run.child.taskId,g.dir,path,'fixture-ordinary',sha('base').slice(0,40),'2026-12-07','2026-12-07');}
 // Synthetic Git authority receipt over a real private ordinary document and distinct hash, no repository or native process action.
 const file=join(path,'spec.md'),bytes='# ordinary behaviour\n'+marker+'\n';writeFileSync(file,bytes);expect(sha(readFileSync(file))).toBe(sha(bytes));
 const proof={workspaceId,commitSha,baseCommit:sha('base').slice(0,40),actualReceiptId:'isolated-fixture-git-'+run.attempt.id,receiptDigest:sha(JSON.stringify({workspaceId,commitSha,bytes:sha(bytes)}))};g.gitProofs.set(workspaceId,proof);
 const a=publish(g,run,'implementation','out',marker,{workspaceId,commitSha});
 g.record(run.attempt.id,run.child,[{kind:'author-self-test',key:'self-test',status:'pass',target:a.ref,changeFact:null,detail:'explicit synthetic actual-author receipt'},...facts.map(changeFact=>({kind:'change-fact' as const,key:changeFact,status:'pass' as const,target:a.ref,changeFact:changeFact as any,detail:'explicit synthetic original change fact'}))]);
 g.finish(run.attempt.id,run.child);
 return {art:a,proof,workspaceId,fileSha:sha(bytes)};
}
it('B069 actual negative design finding must block ordinary implementation even if downstream names completed review report as its input',()=>{
 const f=officialPlanFixture(),g=activateOfficial(f,softwarePlan(f)),d=start(g,'design',g.primary),art=publish(g,d,'design','out','ordinary design missing a required business fact');
 g.finish(d.attempt.id,d.child);
 const r=review(g,'design-review',art,g.reviewer,['FAIL','PASS']);
 expect(g.quality.refreshNode(g.runId,'design').status).toBe('FAIL');
 let allowed=false,attempt:any,error:string|undefined;
 try{attempt=g.reserve('implementation');allowed=true;}catch(e){error=String((e as Error).message);}
 record('B069-design-fail-downstream-observation',{design:art.ref,review:r.receipt,actualGate:g.quality.nodeGate(g.runId,'design'),reviewReportGate:g.quality.nodeGate(g.runId,'design-review').status,attempt:attempt??null,allowed,error,plan:g.checked.document,boundary:'normal quality failure scenario; only durable host reserve if accepted, no native begin/dispatch or action'});
 expect(allowed,'design-review report completion alone is not its target design PASS; current FAIL may not permit dependent implementation').toBe(false);
},15000);
it('B057 B058 B069 B073 actual correct explicit design target, QA cases rework/coverage, independent implementation dual FAIL receipts then V2 and actual QA kind before delivery',()=>{
 const f=officialPlanFixture(),d=softwarePlan(f);
 const document={...d,entries:d.entries.map((t:any)=>t.id==='implementation'?{...t,dependsOn:[{itemId:'design'},{itemId:'design-review'}],inputs:[f.requirementInput,inputOf('design','design'),inputOf('design-review','review','report')]}:t)};
 const g=activateOfficial(f,document),cases=actualCases(g,{failFirst:true});
 expect(()=>g.reserve('implementation')).toThrow('前置');
 const design=start(g,'design',g.primary),d1=publish(g,design,'design','out','ordinary design approved current version');g.finish(design.attempt.id,design.child);
 const designReview=review(g,'design-review',d1,g.reviewer,['PASS','PASS']);expect(g.quality.refreshNode(g.runId,'design').status).toBe('PASS');
 const author=start(g,'implementation',g.author),first=impl(g,author,['new'],'ordinary implementation V1 known strict defect');
 expect(()=>g.reserve('qa-run')).toThrow('前置');
 const r=start(g,'implementation-review',g.reviewer),report=publish(g,r,'review','report'),check=findCheck(g,'implementation-review');
 const firstReview=g.submitCheck(r.attempt.id,r.child,check,first.art.ref,report.ref,['PASS','FAIL']);
 expect(firstReview.receipt.dimensions.map(d=>d.verdict)).toEqual(['PASS','FAIL']);
 expect(()=>g.quality.submitReview(g.source(r.child),{...firstReview.input,clientRequestId:randomUUID(),dimensions:firstReview.input.dimensions.slice(0,1)})).toThrow();
 g.finish(r.attempt.id,r.child);expect(g.quality.refreshNode(g.runId,'implementation').status).toBe('FAIL');
 expect(()=>g.reserve('qa-run')).toThrow('前置');expect(g.quality.deliveryReadiness(g.runId).ready).toBe(false);
 const revised=start(g,'implementation',g.author,author),second=impl(g,revised,['new'],'ordinary implementation V2 fixed behaviour',first.workspaceId);
 const nextReview=review(g,'implementation-review',second.art,g.reviewer,['PASS','PASS'],r);
 expect(nextReview.receipt.reviewerId).toBe(designReview.receipt.reviewerId);expect(nextReview.receipt.id).not.toBe(designReview.receipt.id);
 expect(g.repo.exact(g.runId,first.art.ref).current).toBe(false);expect(g.quality.recordedReviewsForArtifact(g.runId,first.art.ref)[0].verdict).toBe('FAIL');
 const qa=start(g,'qa-run',g.tester),qaReport=publish(g,qa,'test-report','report'),qaCheck=findCheck(g,'qa-run');
 expect(qa.attempt.inputs.some(x=>x.kind==='artifact'&&x.artifact.versionId===cases.art.ref.versionId)).toBe(true);
 expect(qa.attempt.inputs.some(x=>x.kind==='artifact'&&x.artifact.versionId===second.art.ref.versionId)).toBe(true);
 const wrong=g.record(qa.attempt.id,qa.child,[{kind:'review-observation',key:'实际验收',status:'pass',target:second.art.ref,changeFact:null,detail:'review statement not independent actual test'}]);
 expect(()=>g.quality.submitReview(g.source(qa.child),{attemptId:qa.attempt.id,clientRequestId:randomUUID(),target:second.art.ref,binding:qaCheck.binding,report:qaReport.ref,dimensions:[{name:'实际验收',verdict:'PASS',evidenceIds:[wrong.id],findings:[]}]})).toThrow('真实证据');
 const actual=g.submitCheck(qa.attempt.id,qa.child,qaCheck,second.art.ref,qaReport.ref,['PASS'],'actual-test');g.finish(qa.attempt.id,qa.child);
 expect(g.quality.refreshNode(g.runId,'implementation').status).toBe('PASS');const readiness=g.quality.deliveryReadiness(g.runId);expect(readiness.ready).toBe(true);
 record('B057-B058-B069-B073-official-exact-quality-chain',{cases,design:{artifact:d1.ref,review:designReview.receipt},implementation:{first:first.art.ref,oldReview:firstReview.receipt,second:second.art.ref,newReview:nextReview.receipt},qa:{actual:actual.receipt,exactInputs:qa.attempt.inputs,task:qa.child.taskId,report:qaReport.ref},readiness,boundary:'real Plan/Artifact/Evidence/Quality and physical private docs; all native/Git and quality observations supplied explicitly synthetic. Actual role experiments/coding/QA and automatic scheduling are not asserted.'});
},25000);
it('B076 B078 actual ordinary Bug OFF four facts => NOT_REQUIRED not PASS, no independent reviewer; missing fact or conflict remains blocked',()=>{
 const f=officialPlanFixture({bug:true}),g=activateOfficial(f,softwarePlan(f,{design:false,review:false})),cases=actualCases(g);
 // Independently check a benign known textual defect and control in the test, not actual model work.
 const expected='contract',bad=' contract ',fixed=bad.trim();expect(bad).not.toBe(expected);expect(fixed).toBe(expected);expect('stable'.trim()).toBe('stable');
 const dev=start(g,'implementation',g.author),version=impl(g,dev,[...bugFacts],'ordinary bounded spelling restoration');
 const gates=g.quality.artifactGates(g.runId,version.art.ref),policy=gates.find(x=>x.key==='ordinary-bug-policy');expect(policy?.status).toBe('NOT_REQUIRED');
 expect(gates.some(x=>x.key.startsWith('rule:')&&x.status==='NOT_REQUIRED')).toBe(true);
 expect(g.quality.recordedReviewsForArtifact(g.runId,version.art.ref)).toHaveLength(0);
 const qa=review(g,'qa-run',version.art,g.tester,['PASS'],undefined,'test-report','actual-test');expect(g.quality.refreshNode(g.runId,'implementation').status).toBe('PASS');expect(g.quality.deliveryReadiness(g.runId).ready).toBe(true);
 const verify=()=>officialPlanFixture({bug:true});
 const h=verify(),missing=activateOfficial(h,softwarePlan(h,{design:false,review:false}));actualCases(missing);const m=start(missing,'implementation',missing.author),mv=impl(missing,m,bugFacts.slice(0,3),'ordinary missing exact self-test change fact');
 const mgates=missing.quality.artifactGates(missing.runId,mv.art.ref);expect(mgates.find(x=>x.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');expect(()=>missing.reserve('qa-run')).toThrow();expect(missing.quality.deliveryReadiness(missing.runId).ready).toBe(false);
 const j=verify(),conflict=activateOfficial(j,softwarePlan(j,{design:false,review:false}));actualCases(conflict);const c=start(conflict,'implementation',conflict.author),cv=impl(conflict,c,[...bugFacts,'new'],'conflicting claimed change facts');
 const cg=conflict.quality.artifactGates(conflict.runId,cv.art.ref);expect(cg.find(x=>x.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');expect(()=>conflict.reserve('qa-run')).toThrow();
 record('B076-B078-off-real-applicability-actual-gates',{ordinary:{artifact:version.art.ref,gates,qa:qa.receipt,readiness:g.quality.deliveryReadiness(g.runId)},missing:{ref:mv.art.ref,gates:mgates},conflicting:{ref:cv.art.ref,gates:cg},localOrdinaryOracle:{before:bad,expected,after:fixed,control:'stable'},boundary:'real host policy and gates on synthetic quality/ACL/Git evidence; local oracle benign separate, no actual model change or native QA'});
},25000);
it('B077 actual frozen ON requires exact current independent two dimensions before QA; toggling current rule OFF does not alter frozen policy',()=>{
 const f=officialPlanFixture({bug:true,alternateReview:true}),g=activateOfficial(f,softwarePlan(f,{design:false,bugPolicy:true}));actualCases(g);
 const dev=start(g,'implementation',g.author),version=impl(g,dev,bugFacts,'ordinary bounded restoration ON');
 expect(g.quality.artifactGates(g.runId,version.art.ref).find(x=>x.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');expect(()=>g.reserve('qa-run')).toThrow();
 const current=g.teams.getTeam({projectId:g.team.projectId,teamId:g.team.id});
 g.teams.saveRules({projectId:current.projectId,teamId:current.id,expectedTeamRevision:current.configRevision,expectedRuleRevisionId:current.ruleRevision.id,rules:{...current.ruleRevision.rules,ordinaryBugReview:{kind:'default-skip'}}});
 expect(g.quality.artifactGates(g.runId,version.art.ref).find(x=>x.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');expect(()=>g.reserve('qa-run')).toThrow();
 const r=start(g,'implementation-review',g.reviewer),report=publish(g,r,'review','report'),bugCheck=g.checked.document!.checks.find(c=>c.binding.kind==='ordinary-bug-review')!,outcome=g.submitCheck(r.attempt.id,r.child,bugCheck,version.art.ref,report.ref,['PASS','PASS']);
 g.finish(r.attempt.id,r.child);
 const gates=g.quality.artifactGates(g.runId,version.art.ref);expect(outcome.receipt.reviewerId).toBe(g.reviewer.id);expect(gates.find(x=>x.key==='bug:'+g.reviewer.id)?.status).toBe('PASS');
 const qa=review(g,'qa-run',version.art,g.tester,['PASS'],undefined,'test-report','actual-test');expect(g.quality.refreshNode(g.runId,'implementation').status).toBe('PASS');expect(g.quality.deliveryReadiness(g.runId).ready).toBe(true);
 record('B077-frozen-on-current-bug-review',{work:g.work.id,frozen:g.actors.snapshot(g.runId,g.work.id).team.ruleRevision,artifact:version.art.ref,review:outcome.receipt,gates,qa:qa.receipt,delivery:g.quality.deliveryReadiness(g.runId),boundary:'synthetic independent Git/observations, real frozen rule, actual SQLite nodes/gates; not actual native ON chain'});
},20000);
it('B078 two custom strict different reviewer identities cannot be satisfied by one dimension pair or by another strict failure',()=>{
 const f=planFixture(),ids=[randomUUID(),randomUUID()],bindings=[f.reviewer.id,f.tester.id],team=f.teams.getTeam({projectId:f.team.projectId,teamId:f.team.id});
 f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,rules:{ordinaryBugReview:{kind:'default-skip'},rules:ids.map((id,i)=>({id,name:'Strict local independent '+i,enabled:true,when:[{kind:'artifact-type',value:'strict-document'}],checks:[{key:'strict',kind:'review',memberId:bindings[i],dimensions:['技术','业务'],independentOf:['author'],predecessorKeys:[]}]}))}});
 const author=f.task('one',f.author,{outputs:[{key:'out',artifactType:'strict-document',template:{kind:'generic',version:1},purpose:'deliverable'}]});
 const tasks=[f.reviewer,f.tester].map((m,i)=>f.task('r'+i,m,{dependsOn:[{itemId:'one'}],inputs:[inputOf('one','strict-document')],acceptanceCriteriaIds:[],outputs:[out('review','review-evidence','report')],validation:[{key:'check',criterionIds:[],expected:'exact current strict receipt'}]}));
 const checks=ids.map((ruleId,i)=>({binding:{kind:'team-rule' as const,ruleId,checkKey:'strict'},target:ref('one'),reviewer:{itemId:'r'+i},dimensions:['技术','业务']}));
 const final=f.task('after',f.leader,{dependsOn:[{itemId:'one'}],inputs:[inputOf('one','strict-document')]});
 const g=activateOfficial(f as any,f.doc([author,...tasks,final],{checks,delivery:[ref('after')]})),a=start(g,'one',g.author),art=publish(g,a,'generic');g.finish(a.attempt.id,a.child);
 const r1=review(g,'r0',art,g.reviewer,['PASS','PASS']);expect(()=>g.reserve('after')).toThrow('前置');
 const r2=review(g,'r1',art,g.tester,['FAIL','PASS']);expect(r1.receipt.reviewerId).not.toBe(r2.receipt.reviewerId);expect(g.quality.refreshNode(g.runId,'one').status).toBe('FAIL');expect(()=>g.reserve('after')).toThrow('前置');
 expect(g.quality.deliveryReadiness(g.runId).ready).toBe(false);
 record('B078-strict-two-independent-reviewers',{artifact:art.ref,first:r1.receipt,second:r2.receipt,gates:g.quality.artifactGates(g.runId,art.ref),noDownstream:true,boundary:'actual two-rule strict gate on benign custom doc and synthetic original proof; no actual independent actors executed'});
});
