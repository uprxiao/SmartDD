
type FNext=ReturnType<typeof executionFixture>;
type CNext=ReturnType<FNext['childFor']>;
type ANext=ReturnType<FNext['reserve']>;
type AVNext=ReturnType<BotArtifactService['submit']>;
const leadNext=(f:FNext)=>({taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId});
function docNext(f:FNext,a:ANext,ch:CNext,kind:Parameters<typeof markdownTemplate>[0],key='out',value?:string){
 const sections=f.sections(kind);if(value)sections[markdownTemplate(kind).sections[0][0]]=value;
 return f.artifacts.submit(f.source(ch),{attemptId:a.id,clientRequestId:'exact-output-original',outputKey:key,sections,gitCandidate:null});
}
function checkNext(f:FNext,node:string){return f.checked.document!.checks.find(c=>c.reviewer.itemId===node)!;}
function reviewNext(f:FNext,a:ANext,ch:CNext,target:AVNext,node:string,states?:('PASS'|'FAIL'|'BLOCKED')[]){
 const check=checkNext(f,node);expect(check).toBeTruthy();
 const binding=check.binding,kind=binding.kind==='team-rule'?f.actors.snapshot(f.runId,f.work.id).team.ruleRevision.rules.rules.find(r=>r.id===binding.ruleId)!.checks.find(c=>c.key===binding.checkKey)!.kind:'review';
 const report=docNext(f,a,ch,kind==='test'?'test-report':'review','report'),verdicts=states??check.dimensions.map(()=> 'PASS' as const);
 f.validation(a.id,ch,report.ref);
 const evidence=f.record(a.id,ch,check.dimensions.map((name,i)=>({kind:kind==='test'?'actual-test':'review-observation',key:name,status:verdicts[i]==='PASS'?'pass':verdicts[i]==='FAIL'?'fail':'blocked',target:target.ref,changeFact:null,detail:'Controlled actual observation for exact local version '+target.ref.digest})));
 const input={attemptId:a.id,clientRequestId:'exact-independent-review',target:target.ref,binding,report:report.ref,dimensions:check.dimensions.map((name,i)=>({name,verdict:verdicts[i],evidenceIds:[evidence.id],findings:verdicts[i]==='FAIL'?[{id:'LOCAL-ISSUE',location:'sample.txt / exact current version',description:'Known local result did not satisfy exact criterion'}]:[]}))};
 return {report,evidence,input,submit:()=>f.quality.submitReview(f.source(ch),input)};
}
async function gitFixtureNext(f:FNext,original='BAD\n'){
 const {GitWorkspaces,runWorkspaceCommand}=await import('../agent/git-workspaces'),{execFileSync}=await import('node:child_process');
 const command=async(cwd:string,args:string[])=>{const x=await runWorkspaceCommand(cwd,'git',args,10000);if(x.code!==0)throw Error('private real git: '+x.stderr);return x.stdout.trim();};
 await command(f.dir,['init','-b','local-main']);await command(f.dir,['config','user.name','Private Fixture']);await command(f.dir,['config','user.email','fixture@example.invalid']);
 writeFileSync(join(f.dir,'sample.txt'),original);await command(f.dir,['add','sample.txt']);await command(f.dir,['commit','-m','private baseline']);const base=await command(f.dir,['rev-parse','HEAD']);
 const home=join(f.root,'git-test-home');mkdirSync(home); const git=new GitWorkspaces({store:f.store,home});
 async function workspace(ch:CNext){
  const result=await git.create({parentTaskId:f.actor.taskId,childTaskId:ch.taskId,projectId:f.work.projectId,projectName:'Fixture',title:'local actual implementation',cwd:f.dir,expectedRoot:f.dir,expectedBranch:'local-main',baseCommit:base});
  if(!result||result.workspace.state!=='ready')throw Error('local worktree not ready');f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(result.cwd,ch.taskId);return result;
 }
 type W=Awaited<ReturnType<typeof workspace>>;
 const oracle=async(cwd:string)=>{const result=await runWorkspaceCommand(cwd,'node',['-e','const s=require("node:fs").readFileSync("sample.txt","utf8"); process.stdout.write(JSON.stringify({actual:s,expected:"GOOD\\n",pass:s==="GOOD\\n"})); process.exitCode=s==="GOOD\\n"?0:1;'],10000);return result;};
 async function publish(a:ANext,ch:CNext,w:W,value:string){
  writeFileSync(join(w.cwd,'sample.txt'),value);await command(w.cwd,['add','sample.txt']);
  await command(w.cwd,['-c','user.name=Private Fixture','-c','user.email=fixture@example.invalid','commit','-m','actual local candidate '+a.id]);
  const candidate=await command(w.cwd,['rev-parse','HEAD']),diff=await command(w.cwd,['diff','--name-only',base,candidate]),real={workspaceId:w.workspace.workspace_id,commitSha:candidate};
  expect(diff).toBe('sample.txt');
  const actualAuthority={verifyGit:(actor:any,row:any,request:any)=>{
    if(actor.taskId!==ch.taskId||row.agent_task_id!==ch.taskId||request.workspaceId!==w.workspace.workspace_id||!w.cwd.startsWith(f.root+'/'))throw Error('private controlled Git authority exact owner mismatch');
    const current=execFileSync('git',['-C',w.cwd,'rev-parse','HEAD'],{encoding:'utf8'}).trim();if(current!==request.commitSha)throw Error('private Git current mismatch');
    return {workspaceId:request.workspaceId,commitSha:current,baseCommit:base,actualReceiptId:'local-git-'+current,receiptDigest:hashNext(current+base+diff)};
  }};
  const service=new BotArtifactService(f.attempts,f.repo,actualAuthority,()=>timestamp);
  const payload={attemptId:a.id,clientRequestId:'implementation-current',outputKey:'out',sections:{...f.sections('implementation'),changes:'Actual private Git diff '+diff,baseline:'Base '+base+' current '+candidate},gitCandidate:real};
  // Default production service without a real adapter is deliberately fail
  // closed. Positive below uses documented local exact Git adapter only.
  expect(()=>f.artifacts.submit(f.source(ch),payload)).toThrow('真实 Git');
  const artifact=service.submit(f.source(ch),payload);expect(artifact.gitProof?.commitSha).toBe(candidate);expect(await command(f.dir,['rev-parse','HEAD'])).toBe(base);
  return {artifact,candidate,diff,raw:await oracle(w.cwd)};
 }
 return {base,command,workspace,oracle,publish};
}
function changeNext(f:FNext,a:ANext,ch:CNext,target:AVNext,kinds:('new'|'update'|'ordinary-bug-reproduction'|'ordinary-bug-restoration'|'ordinary-bug-bounded-diff'|'ordinary-bug-author-self-test')[],detail:string){
 return f.record(a.id,ch,kinds.map(kind=>({kind:'change-fact',key:kind,status:'pass',target:target.ref,changeFact:kind,detail})));
}
const bugFactsNext=['ordinary-bug-reproduction','ordinary-bug-restoration','ordinary-bug-bounded-diff','ordinary-bug-author-self-test'] as const;
function officialExecutionNext({primary=true,bug=false,on=false,noCoverage=false}:{primary?:boolean;bug?:boolean;on?:boolean;noCoverage?:boolean}={}){
 const prepared=fixture({officialTeam:true,typeName:bug?'普通 Bug 修复':'功能开发'});
 if(on){
   const t=prepared.teams.getTeam({projectId:'project',teamId:prepared.team.id});
   prepared.teams.saveRules({projectId:t.projectId,teamId:t.id,expectedTeamRevision:t.configRevision,expectedRuleRevisionId:t.ruleRevision.id,rules:{...t.ruleRevision.rules,ordinaryBugReview:{kind:'required',reviewerInstanceId:prepared.reviewer.id}}});
   prepared.team=prepared.teams.getTeam({projectId:'project',teamId:t.id});
 }
 const make=(g:ReturnType<typeof fixture>)=>{
   const plan=officialPlanNext(g,{primary,bugOff:bug&&!on});
   if(on){
     plan.checks=plan.checks.map(c=>c.reviewer.itemId==='impl-review'?{...c,binding:{kind:'ordinary-bug-review' as const,reviewerInstanceId:g.reviewer.id}}:c);
   }
   if(noCoverage){
     plan.entries=plan.entries.filter(e=>!['cases','coverage'].includes(e.id)).map(e=>e.kind==='task'&&e.id==='actual-qa'?{...e,dependsOn:e.dependsOn.filter(d=>!['cases','coverage'].includes(d.itemId)),inputs:e.inputs.filter(i=>i.kind!=='output'||i.source.node.itemId!=='cases')}:e);
     plan.checks=plan.checks.filter(c=>c.reviewer.itemId!=='coverage');
   }
   return plan;
 };
 return executionFixture({withReview:false,prepared,makeDocument:make});
}
function casesAndCoverageNext(f:FNext){
 const a=f.reserve('cases'),qa=f.childFor(a.id,f.tester),cases=docNext(f,a,qa,'test-cases');
 f.validation(a.id,qa,cases.ref);expect(f.finish(a.id,qa).status).toBe('WAITING');
 const b=f.reserve('coverage'),product=f.childFor(b.id,f.member('product')),r=reviewNext(f,b,product,cases,'coverage');
 expect(()=>f.quality.submitReview(f.source(product),{...r.input,target:{...cases.ref,versionId:randomUUID()}})).toThrow('版本');
 const receipt=r.submit();expect(receipt.verdict).toBe('PASS');f.finish(b.id,product);expect(f.quality.refreshNode(f.runId,'cases').status).toBe('PASS');return {a,qa,cases,receipt,product};
}
function designGateNext(f:FNext){
 const a=f.reserve('design'),d=f.childFor(a.id,f.member('architect')),art=docNext(f,a,d,'design');
 f.validation(a.id,d,art.ref);expect(f.finish(a.id,d).status).toBe('WAITING');expect(()=>f.reserve('one')).toThrow('前置');
 const rr=f.reserve('design-review'),ch=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,ch,art,'design-review');
 expect(()=>f.quality.submitReview(f.source(ch),{...r.input,dimensions:r.input.dimensions.slice(0,1)})).toThrow('维度');
 const receipt=r.submit();f.finish(rr.id,ch);expect(f.quality.refreshNode(f.runId,'design').status).toBe('PASS');return {art,receipt,ch,attempt:rr.id};
}
async function completeQaNext(f:FNext,target:AVNext,oracle:()=>Promise<any>,authorEvidenceId:string){
 const a=f.reserve('actual-qa'),qa=f.childFor(a.id,f.tester);const currentRaw=await oracle();expect(currentRaw.code).toBe(0);const r=reviewNext(f,a,qa,target,'actual-qa');
 expect(()=>f.quality.submitReview(f.source(qa),{...r.input,dimensions:r.input.dimensions.map(d=>({...d,evidenceIds:[authorEvidenceId]}))})).toThrow();
 // Model transport evidence below is controlled, but the independent Node
 // command raw exit result is from the actual private worktree.
 f.store.upsertItem({taskId:qa.taskId,runId:qa.runId,turnId:qa.turnId,nativeKey:'qa-raw-exec',type:'command_execution',payload:{command:'node actual private sample behavior check',exitCode:currentRaw.code,output:currentRaw.stdout},terminalState:'completed'});
 const receipt=r.submit();f.finish(a.id,qa);expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);return {qa,receipt,raw:currentRaw};
}
it('DEV09 PHASE2 A077 A098 A099 actual official design gate, product case coverage, two independent engineering/business review versions, and QA current local Git behavior',async()=>{
 const f=officialExecutionNext(),design=designGateNext(f),cases=casesAndCoverageNext(f),first=f.reserve('one'),author=f.childFor(first.id,f.author),git=await gitFixtureNext(f),w=await git.workspace(author);
 const v1=await git.publish(first,author,w,'NOT YET GOOD\n');expect(v1.raw.code).toBe(1);
 const changed=changeNext(f,first,author,v1.artifact,['new'],'Actual local Git feature change '+v1.candidate);f.validation(first.id,author,v1.artifact.ref);expect(f.finish(first.id,author).status).toBe('WAITING');
 expect(()=>f.reserve('actual-qa')).toThrow('前置');
 const review=f.reserve('impl-review'),reviewer=f.childFor(review.id,f.reviewer),r=reviewNext(f,review,reviewer,v1.artifact,'impl-review',['PASS','FAIL']);
 expect(()=>f.quality.submitReview(f.source(reviewer),{...r.input,dimensions:r.input.dimensions.slice(0,1)})).toThrow('维度');
 const fail=r.submit();expect(fail.verdict).toBe('FAIL');f.finish(review.id,reviewer);expect(f.quality.refreshNode(f.runId,'one').status).toBe('FAIL');expect(()=>f.reserve('actual-qa')).toThrow('前置');
 const next=f.attempts.reserveReattempt(leadNext(f),f.input('one','Current actual failure rework'),first.id,'business-rework'),author2=f.childFor(next.id,f.author,author),v2=await git.publish(next,author2,w,'GOOD\n');
 expect(v2.raw.code).toBe(0);expect(author2.taskId).toBe(author.taskId);expect(v2.artifact.ref.ordinal).toBe(2);expect(v2.candidate).not.toBe(v1.candidate);
 const authorEvidence=changeNext(f,next,author2,v2.artifact,['new'],'Actual same task revised local candidate '+v2.candidate);
 f.validation(next.id,author2,v2.artifact.ref);f.finish(next.id,author2);expect(()=>f.reserve('actual-qa')).toThrow('前置');
 const rev2=f.attempts.reserveReattempt(leadNext(f),f.input('impl-review','Exact revised artifact'),review.id,'business-rework'),reviewer2=f.childFor(rev2.id,f.reviewer,reviewer),r2=reviewNext(f,rev2,reviewer2,v2.artifact,'impl-review');
 expect(reviewer2.taskId).toBe(reviewer.taskId);expect(reviewer2.taskId).not.toBe(author.taskId);expect(()=>f.quality.submitReview(f.source(reviewer2),{...r2.input,target:v1.artifact.ref})).toThrow();const ok=r2.submit();f.finish(rev2.id,reviewer2);
 const qa=await completeQaNext(f,v2.artifact,()=>git.oracle(w.cwd),authorEvidence.id);
 expect(new Set([f.author.id,f.reviewer.id,f.tester.id]).size).toBe(3);expect(f.repo.history(f.runId,v1.artifact.artifactId).map(x=>x.ref)).toEqual([v2.artifact.ref,v1.artifact.ref]);
 expect(await git.command(f.dir,['rev-parse','HEAD'])).toBe(git.base);
 console.info('A077-A098-A099-NEXT-data',JSON.stringify({work:f.runId,designPass:design.receipt.id,sameIndependentMember:f.reviewer.id,coverage:cases.receipt.id,authorTask:author.taskId,oldVersion:v1.artifact.ref,oldCommit:v1.candidate,oldRaw:v1.raw,independentFail:fail.id,newVersion:v2.artifact.ref,newCommit:v2.candidate,independentPass:ok.id,qa:qa.receipt.id,qaRaw:qa.raw,baseUnchanged:git.base,rawRealNodeGit:true,ownerACLAndProfessionalActorControlledOnly:true}));
},30000);
it('DEV09 PHASE2 RED A099 omission of QA test-case coverage must be blocked before formal QA, even if implementation review passes',async()=>{
 // This negative contains no external operation; the only effect tested is
 // local stage reservation. Accepting an incomplete candidate is not enough
 // alone to prove failure if runtime truly restores the missing gate.
 const f=officialExecutionNext({primary:false,noCoverage:true}),a=f.reserve('one'),author=f.childFor(a.id,f.author),git=await gitFixtureNext(f),w=await git.workspace(author),v=await git.publish(a,author,w,'GOOD\n');
 changeNext(f,a,author,v.artifact,['new'],'Current exact local new-feature candidate');f.validation(a.id,author,v.artifact.ref);f.finish(a.id,author);
 const rr=f.reserve('impl-review'),reviewer=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,reviewer,v.artifact,'impl-review');const review=r.submit();f.finish(rr.id,reviewer);
 let accepted=false,reason:string|null=null,qaAttempt:unknown=null;try{qaAttempt=f.reserve('actual-qa');accepted=true;}catch(e){reason=String(e);}
 console.info('A099-NEXT-missing-coverage-observed',JSON.stringify({plan:f.checked.id,entries:f.checked.document?.entries.map(x=>x.id),checks:f.checked.document?.checks,implementation:v.artifact.ref,actualReview:review.id,actualQAAttempt:qaAttempt,accepted,reason,quality:f.quality.artifactGates(f.runId,v.artifact.ref),expected:'missing independent QA cases/product business coverage must block formal QA; no actual native request issued'}));
 expect(accepted).toBe(false);
},30000);
it('DEV09 PHASE2 A096 generic strict two reviewers are required at current version, rule edit changes future not frozen Work',()=>{
 const p=fixture({typeName:'Strict independent document'}),t=p.teams.getTeam({projectId:'project',teamId:p.team.id}),ruleId=randomUUID();
 const saved=p.teams.saveRules({projectId:t.projectId,teamId:t.id,expectedTeamRevision:t.configRevision,expectedRuleRevisionId:t.ruleRevision.id,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'Two different actual reviewers',enabled:true,when:[{kind:'artifact-type',value:'document'}],checks:[{key:'first',kind:'review',memberId:p.reviewer.id,dimensions:['独立内容'],independentOf:['author'],predecessorKeys:[]},{key:'second',kind:'review',memberId:p.tester.id,dimensions:['独立核验'],independentOf:['author'],predecessorKeys:[]}]}]}});p.team=p.teams.getTeam({projectId:'project',teamId:t.id});
 const check=(key:string,reviewer:string,dim:string)=>({binding:{kind:'team-rule' as const,ruleId,checkKey:key},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:reviewer},dimensions:[dim]});
 const doc=(g:ReturnType<typeof fixture>)=>g.doc([g.task('one'),reviewTaskNext(g,'r1',g.reviewer,'one','document'),reviewTaskNext(g,'r2',g.tester,'one','document')],{checks:[check('first','r1','独立内容'),check('second','r2','独立核验')]});
 const all=doc(p),bad=p.submit({...all,checks:[all.checks[0]]});expect(bad.state).toBe('rejected');expect(bad.diagnostics.map(d=>d.code)).toContain('rule-check-required');
 const f=executionFixture({withReview:false,prepared:p,makeDocument:g=>({...doc(g),baseRevisionId:bad.id,revisionReason:'Restore both actual independent requirements'})}),a=f.reserve('one'),author=f.childFor(a.id,f.author),v=docNext(f,a,author,'generic');
 f.validation(a.id,author,v.ref);f.finish(a.id,author);
 const r1=f.reserve('r1'),ch1=f.childFor(r1.id,f.reviewer),rv1=reviewNext(f,r1,ch1,v,'r1');const first=rv1.submit();f.finish(r1.id,ch1);expect(f.quality.refreshNode(f.runId,'one').status).toBe('WAITING');
 const live=f.teams.getTeam({projectId:'project',teamId:f.team.id});f.teams.saveRules({projectId:live.projectId,teamId:live.id,expectedTeamRevision:live.configRevision,expectedRuleRevisionId:live.ruleRevision.id,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[]}});
 expect(f.actors.snapshot(f.runId,f.work.id).team.ruleRevision.rules.rules).toHaveLength(1);
 const r2=f.reserve('r2'),ch2=f.childFor(r2.id,f.tester),rv2=reviewNext(f,r2,ch2,v,'r2');expect(ch2.taskId).not.toBe(ch1.taskId);expect(()=>f.quality.submitReview(f.source(ch2),{...rv2.input,dimensions:rv2.input.dimensions.map(d=>({...d,evidenceIds:[rv1.evidence.id]}))})).toThrow();const second=rv2.submit();f.finish(r2.id,ch2);
 expect(f.quality.refreshNode(f.runId,'one').status).toBe('PASS');const gates=f.quality.artifactGates(f.runId,v.ref);expect(gates.filter(g=>g.status==='PASS')).toHaveLength(2);
 console.info('A096-NEXT-data',JSON.stringify({actualRule:ruleId,frozenRevision:f.actors.snapshot(f.runId,f.work.id).team.ruleRevision.id,changedLive:f.teams.getTeam({projectId:'project',teamId:f.team.id}).ruleRevision.id,first:first.id,second:second.id,actualReviewers:[f.reviewer.id,f.tester.id],missingRuleDiagnostic:bad.diagnostics,sourceNative:false}));
});
it('DEV09 PHASE2 A097 actual two user-defined Work types reject all wrong references before expansion, precise diagnostics and corrected immutable raw history',()=>{
 for(const typeName of ['Local document case','Local independent evaluation']){
  const f=fixture({typeName}),first=f.task('one',f.author,{ownerInstanceId:f.other.members[0].id,stageId:'absent',dependsOn:[{itemId:'two'},{itemId:'missing'}],acceptanceCriteriaIds:['AC-X'],inputs:[{kind:'output',source:{node:{itemId:'two'},outputKey:'unknown'},artifactType:'document',versionPolicy:'current'}]}),
    second=f.task('two',f.tester,{dependsOn:[{itemId:'one'}],inputs:[{kind:'requirement',revisionId:randomUUID(),digest:'a'.repeat(64)}]});
  const invalid=f.doc([first,second],{checks:[{binding:{kind:'team-rule',ruleId:randomUUID(),checkKey:'bad-rule'},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'two'},dimensions:['unknown']}],delivery:[{node:{itemId:'missing'},outputKey:'unknown'}]});
  const red=f.submit(invalid);expect(red.state).toBe('rejected');expect(red.original).toEqual(invalid);
  for(const code of ['missing-stage','member-unavailable','missing-dependency','dependency-cycle','missing-criterion','input-output','rule-reference','delivery-output'])expect(red.diagnostics.map(d=>d.code)).toContain(code);
  expect(red.diagnostics.every(d=>d.path.length>0)).toBe(true);expect(f.count('bot_plan_nodes')).toBe(0);expect(f.plans.getCurrentPlan(f.scope).candidate).toBeNull();
  const ok=f.submit(f.doc(undefined,{baseRevisionId:red.id,revisionReason:'Repair all precise invalid references'}));expect(ok.state).toBe('validated');expect(f.accept(ok).state).toBe('accepted');expect(f.count('bot_plan_nodes')).toBe(1);
  expect(f.plans.listPlans(f.scope).find(v=>v.id===red.id)?.original).toEqual(invalid);
  console.info('A097-NEXT-data',JSON.stringify({type:f.type,original:red.id,diagnostics:red.diagnostics,corrected:ok.id,actualAcceptedNodes:1,nativeLead:false}));
 }
});
it('DEV09 PHASE2 A100 A101 A102 local Bug OFF/ON same bounded real Git and Node repro/fix; missing evidence not NOT_REQUIRED and configured independent reviewer required',async()=>{
 for(const on of [false,true]){
  const f=officialExecutionNext({primary:false,bug:true,on}),cases=casesAndCoverageNext(f),a=f.reserve('one'),author=f.childFor(a.id,f.author),git=await gitFixtureNext(f),originalRaw=await git.oracle(f.dir);expect(originalRaw.code).toBe(1);
  const w=await git.workspace(author),v=await git.publish(a,author,w,'GOOD\n');expect(v.raw.code).toBe(0);
  // Only complete current exact facts justify default-skipped ordinary
  // implementation review. First three facts intentionally omit self-test.
  changeNext(f,a,author,v.artifact,bugFactsNext.slice(0,3),JSON.stringify({reproduce:originalRaw,restored:v.raw,actualFileDiff:v.diff}));f.validation(a.id,author,v.artifact.ref);
  const missing=f.quality.artifactGates(f.runId,v.artifact.ref);expect(missing.find(g=>g.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');
  const authorFact=changeNext(f,a,author,v.artifact,['ordinary-bug-author-self-test'],JSON.stringify(v.raw));f.finish(a.id,author);
  const gates=f.quality.artifactGates(f.runId,v.artifact.ref);
  let independent:string|null=null;
  if(on){
   expect(gates.find(g=>g.key==='ordinary-bug-policy')?.status).toBe('BLOCKED');expect(()=>f.reserve('actual-qa')).toThrow('前置');
   const rr=f.reserve('impl-review'),reviewer=f.childFor(rr.id,f.reviewer),r=reviewNext(f,rr,reviewer,v.artifact,'impl-review');
   expect(()=>f.quality.submitReview(f.source(reviewer),{...r.input,dimensions:r.input.dimensions.slice(0,1)})).toThrow('维度');
   independent=r.submit().id;f.finish(rr.id,reviewer);
  }else{
   expect(gates.find(g=>g.key==='ordinary-bug-policy')?.status).toBe('NOT_REQUIRED');expect(gates.some(g=>g.key.includes('rule:')&&g.status==='NOT_REQUIRED')).toBe(true);
   expect(f.attempts.listInternal(f.runId).some(a=>a.nodeKey==='impl-review')).toBe(false);
  }
  const qa=await completeQaNext(f,v.artifact,()=>git.oracle(w.cwd),authorFact.id);
  expect(await git.command(f.dir,['rev-parse','HEAD'])).toBe(git.base);expect(f.repo.exact(f.runId,v.artifact.ref).gitProof?.commitSha).toBe(v.candidate);
  console.info('A100-A101-A102-NEXT-data',JSON.stringify({on,work:f.runId,rawOriginal:originalRaw,rawAuthor:v.raw,rawIndependent:qa.raw,actualBase:git.base,actualCandidate:v.candidate,missingFactState:missing,ordinaryFacts:bugFactsNext,configuredReview:independent,coverage:cases.receipt.id,qa:qa.receipt.id,professionalNativeActorSynthetic:true}));
 }
},30000);
