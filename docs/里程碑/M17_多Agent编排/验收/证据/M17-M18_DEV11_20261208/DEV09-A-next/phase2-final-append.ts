
it('DEV09 PHASE2 A103 exact frozen benign read/write task paths, handoff from contract, incompatible readonly write rejected, native capability absent',async()=>{
 const p=fixture(),task=p.task('one',p.author,{access:{mode:'enforced-read-only',policyRef:'local-fixture-policy',workspace:'shared-directory',paths:[{path:'inputs/p.md',operation:'read'},{path:'inputs/q.md',operation:'read'},{path:'drafts/own.md',operation:'write'}]}});
 const bad=p.submit(p.doc([task]));expect(bad.state).toBe('rejected');expect(bad.diagnostics.map(d=>d.code)).toContain('read-only-write');expect(p.count('bot_plan_nodes')).toBe(0);
 const exact={...task,access:{...task.access,mode:'write' as const}},f=executionFixture({withReview:false,prepared:p,makeDocument:g=>g.doc([exact],{baseRevisionId:bad.id,revisionReason:'Explicit current approved task paths'})}),a=f.reserve('one');
 expect(a.handoff.markdown).toContain('read inputs/p.md');expect(a.handoff.markdown).toContain('read inputs/q.md');expect(a.handoff.markdown).toContain('write drafts/own.md');
 expect(f.plans.hostNode(f.runId,'one').node.contract.task.access).toEqual(exact.access);
 // Actual host prerequisite without qualified native denies effects; no
 // attempted unauthorized file open/write or OS privilege request.
 const ch=f.childFor(a.id,f.author),runtime=await noNativeRuntimeNext(f),i=runtime.identity(f.source(ch));
 expect(()=>runtime.contextForLaunch(ch.taskId,{path:'/fixture/native',version:'fixture'})).toThrow('尚未核证');expect(()=>runtime.context.beforeEffect(i,'submit-artifact')).toThrow();
 f.actors.revoke(ch.taskId);expect(()=>runtime.current(i)).toThrow('撤回');
 console.info('A103-NEXT-data',JSON.stringify({deniedDiagnostic:bad.diagnostics,actualTask:ch.taskId,contract:a.contractDigest,frozenPaths:exact.access.paths,actualACL:false,providerCalls:0}));
});
it('DEV09 PHASE2 A105 actual retained raw bytes, exact result revisions, truncated then original recovered, duplicate/out-of-order consumer and one operation multi logical facts',()=>{
 const f=admissionFixture(executionFixture({withReview:false})),a=f.reserve('one'),ch=f.childFor(a.id,f.author),art=f.publish(a.id,ch);
 const raw1=Buffer.from('{"revision":1,"detail":"完整一","observations":["check","input"]}'),raw2=Buffer.from('{"revision":2,"detail":"另一个精确完整结果"}');
 const path1=join(f.root,'result-1.json'),path2=join(f.root,'result-2.json');writeFileSync(path1,raw1);writeFileSync(path2,raw2);
 const raws=new Map([[1,{file:path1,hash:hashNext(raw1),complete:true}],[2,{file:path2,hash:hashNext(raw2),complete:false}]]);
 const authority={
  resolve:(_a:any,key:any)=>{const r=raws.get(key.resultRevision)!;return {key,originalDigest:r.hash,receiptRef:'exact-local-result-'+key.resultRevision,status:'received' as const,fullOutput:{ref:'raw-'+key.resultRevision,digest:r.hash,complete:r.complete},observedAt:timestamp};},
  verifyRetained:(_a:any,proof:any)=>{const r=raws.get(proof.key.resultRevision);return !!r&&existsSync(r.file)&&hashNext(readFileSync(r.file))===proof.originalDigest;},
  verifyConsumer:(_a:any,_proof:any,consumer:any)=>consumer.targetId===art.artifactId&&consumer.inputDigest===art.ref.digest,
 };
 const evidence=f.record(a.id,ch,[{kind:'validation',key:'check',status:'pass',target:art.ref,changeFact:null,detail:'actual retained fixture raw one'},
   {kind:'input-read',key:'current-input',status:'pass',target:art.ref,changeFact:null,detail:'second logical observation of the same actual proof'}],'original-one-multiple');
 expect(f.evidence.register(f.source(ch),{attemptId:a.id,operationRef:'original-one-multiple'})).toEqual(evidence);
 expect(f.evidence.forAttempt(f.runId,a.id)).toHaveLength(1);expect(evidence.proof.observations).toHaveLength(2);expect(f.finish(a.id,ch).status).toBe('PASS');
 f.db.prepare('UPDATE agent_delegations SET result_revision=2 WHERE delegation_id=?').run(ch.delegationId);
 const results=new BotResultService(f.works,f.attempts,authority,()=>timestamp),key=(resultRevision:number)=>({taskId:ch.taskId,attemptId:ch.agentAttemptId,resultRevision}),consumer=(r:number)=>({key:'consumer-'+r,kind:'artifact',targetId:art.artifactId,inputDigest:art.ref.digest});
 const newPartial=results.observe(a.id,key(2));expect(newPartial.proof.fullOutput?.complete).toBe(false);expect(()=>results.consume(f.runId,key(2),consumer(2))).toThrow('原件');
 const oldest=results.observe(a.id,key(1)),oldConsumed=results.consume(f.runId,key(1),consumer(1));expect(oldConsumed.state).toBe('consumed');expect(oldest.id).toBe(oldConsumed.id);
 expect(results.observe(a.id,key(1))).toEqual(oldConsumed);expect(results.consume(f.runId,key(1),consumer(1))).toEqual(oldConsumed);expect(results.list(f.runId)).toHaveLength(2);
 raws.get(2)!.complete=true;rmSync(path2);expect(()=>results.observe(a.id,key(2))).toThrow('原件');writeFileSync(path2,raw2);
 const full=results.observe(a.id,key(2));expect(full.id).toBe(newPartial.id);expect(full.proof.fullOutput?.complete).toBe(true);
 rmSync(path2);expect(()=>results.consume(f.runId,key(2),consumer(2))).toThrow('证据');writeFileSync(path2,raw2);
 const consumed=results.consume(f.runId,key(2),consumer(2));expect(consumed.state).toBe('consumed');expect(consumed.consumer?.receiptId).not.toBe(oldConsumed.consumer?.receiptId);
 expect(results.observe(a.id,key(2))).toEqual(consumed);expect(()=>results.observe(a.id,key(3))).toThrow('尚无');
 const reopened=reopen09(f),again=new BotResultService(reopened.works,reopened.attempts,authority,()=>timestamp);expect(again.list(f.runId)).toEqual(results.list(f.runId));expect(again.observe(a.id,key(1))).toEqual(oldConsumed);
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='actual-result-consumed'").pluck().get(f.runId)).toBe(2);
 console.info('A105-NEXT-data',JSON.stringify({actualRawHashes:[hashNext(raw1),hashNext(raw2)],revisions:results.list(f.runId),originalLogicalOperation:evidence.id,logicalObservationCount:2,actualOperationCount:1,actualRawFile:true,actualNativeWakeUpsNotTested:true}));
});
it('DEV09 PHASE2 A106 real harmless nonzero tool and completed transport fails dependent gate; controlled denial blocks reattempt, independent work proceeds, proven transient once only',async()=>{
 const f=executionFixture({withReview:false,makeDocument:g=>g.doc([g.task('one'),g.task('after',g.tester,{dependsOn:[{itemId:'one'}],inputs:[inputFromNext('one','document')]}),g.task('independent',g.reviewer)],{delivery:[{node:{itemId:'after'},outputKey:'out'},{node:{itemId:'independent'},outputKey:'out'}]})}),{runWorkspaceCommand}=await import('../agent/git-workspaces');
 const a=f.reserve('one'),ch=f.childFor(a.id,f.author),art=f.publish(a.id,ch),cmd=await runWorkspaceCommand(f.dir,'node',['-e','process.stdout.write("ordinary synthetic fixture failed check");process.exitCode=3;'],10000);expect(cmd.code).toBe(3);
 f.store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:'nonzero-ordinary-check',type:'command_execution',payload:{command:'ordinary synthetic fixture check',output:cmd.stdout,exitCode:cmd.code},terminalState:'completed'});
 f.store.upsertItem({taskId:ch.taskId,runId:ch.runId,turnId:ch.turnId,nativeKey:'transport-completed',type:'assistant_message',payload:{text:'completed'},terminalState:'completed'});
 const p=f.record(a.id,ch,[{kind:'validation',key:'check',status:'fail',target:art.ref,changeFact:null,detail:JSON.stringify(cmd)}],'retained-exit-three');
 expect(f.finish(a.id,ch).status).toBe('FAIL');expect(f.store.turn(ch.turnId)?.status).toBe('completed');expect(()=>f.reserve('after')).toThrow('前置');
 f.authority.reattempt=false;expect(()=>f.attempts.reserveReattempt(leadNext(f),f.input('one','Not authorized alternate'),a.id,'business-rework')).toThrow('续接');
 expect(f.attempts.listInternal(f.runId).filter(x=>x.nodeKey==='one')).toHaveLength(1);
 const i=f.reserve('independent'),other=f.childFor(i.id,f.reviewer),value=f.publish(i.id,other);f.validation(i.id,other,value.ref);expect(f.finish(i.id,other).status).toBe('PASS');expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
 const t=executionFixture({withReview:false}),first=t.reserve('one'),child=t.childFor(first.id,t.author);t.store.endTurn(child.turnId,'failed');t.attempts.settleTerminal(first.id);
 const again=t.attempts.reserveReattempt(leadNext(t),t.input('one'),first.id,'transient-retry'),c2=t.childFor(again.id,t.author,child);t.store.endTurn(c2.turnId,'failed');t.attempts.settleTerminal(again.id);
 expect(()=>t.attempts.reserveReattempt(leadNext(t),t.input('one'),again.id,'transient-retry')).toThrow('最多');
 const unknown=executionFixture({withReview:false}),u=unknown.reserve('one'),uc=unknown.childFor(u.id,unknown.author);unknown.store.endTurn(uc.turnId,'unknown');unknown.attempts.settleTerminal(u.id);
 expect(()=>unknown.attempts.reserveReattempt(leadNext(unknown),unknown.input('one'),u.id,'transient-retry')).toThrow('续接');
 expect(unknown.attempts.beginDispatch(leadNext(unknown),u.id).mayIssueNative).toBe(false);
 console.info('A106-NEXT-data',JSON.stringify({realTool:cmd,recordedEvidence:p.id,transport:'completed',dependentBlocked:true,independentArtifact:value.ref,controlledDenialAuthorization:false,allowedTransient:[first.id,again.id],unknownOriginal:u.requestKey,actualAlternateNativeRequests:0}));
});
it('DEV09 PHASE2 A107 actual production Markdown and evidence schema self-check all templates, Unicode/escape/negative shapes and harmless local renderer command missing dependency',async()=>{
 const {renderArtifact}=await import('./work-markdown'),{botMarkdownTemplateKinds}=await import('@shared/bot-plan'),{runWorkspaceCommand}=await import('../agent/git-workspaces');
 const f=fixture(),metadata={workId:f.work.id,author:'local 角色 "quoted" \\',input:'汉字😀\n下一行'},checked=[];
 for(const kind of botMarkdownTemplateKinds){
  const t=markdownTemplate(kind),sections=Object.fromEntries(t.sections.map(([key])=>[key,'正文😀 "quote" \\ path\r\n下一行\n']));
  const result=renderArtifact(kind,metadata,sections),raw=result.bytes.toString('utf8'),front=JSON.parse(raw.slice(4,raw.indexOf('\n---\n',4)));expect(front.metadata).toEqual(metadata);
  expect(raw).not.toContain('\r');expect(Buffer.from(raw,'utf8')).toEqual(result.bytes);expect(result.template.schemaDigest).toBe(t.schemaDigest);
  const missing={...sections};delete missing[t.sections[0][0]];expect(()=>renderArtifact(kind,metadata,missing)).toThrow('必要段落');expect(()=>renderArtifact(kind,metadata,{...sections,extra:'not in template'})).toThrow('必要段落');
  checked.push({kind,sha:hashNext(result.bytes),schema:t.schemaDigest,bytes:result.bytes.length});
 }
 const proof={originalOperationId:'local-format-check',originalDigest:'a'.repeat(64),observedAt:timestamp,fullOutput:{ref:'source-raw',digest:'b'.repeat(64),complete:true},observations:[{kind:'validation',key:'check',status:'pass',target:null,changeFact:null,detail:'actual fixed parser sample'}]};
 expect(botEvidenceProofSchema.safeParse(proof).success).toBe(true);for(const bad of [{...proof,originalDigest:'a'.repeat(63)},{...proof,observations:[]},{...proof,observations:{status:'pass'}},{...proof,unexpected:'wrong-depth'}])expect(botEvidenceProofSchema.safeParse(bad).success).toBe(false);
 const cmd=await runWorkspaceCommand(f.dir,'node',['-e','process.stdout.write(JSON.stringify({unicode:"汉字😀",count:2}));'],10000);expect(cmd.code).toBe(0);expect(JSON.parse(cmd.stdout)).toEqual({unicode:'汉字😀',count:2});
 const absent=await runWorkspaceCommand(f.dir,join(f.root,'definitely-not-installed-helper'),[],10000);expect(absent.code).toBe(-1);
 const empty=await runWorkspaceCommand(f.dir,'node',['-e','process.exitCode=0;'],10000);expect(empty.code).toBe(0);expect(()=>JSON.parse(empty.stdout)).toThrow();
 console.info('A107-NEXT-data',JSON.stringify({checked,normalCommand:cmd,missingDependency:absent,emptyOutput:empty,nativeSandboxInstall:false,environmentFailureNotBusinessPass:true}));
});
