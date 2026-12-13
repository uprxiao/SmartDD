from pathlib import Path
root=Path('/private/tmp/willyou-post-supplement-review.j_f9vpu7')
original=Path('/private/tmp/willyou-review-dispatch-package.pjq2vjfz/source/src/main/core/bots/missing-output-supplement-regression.test.ts')
source=original.read_text()
start=source.index("it('A028 green:")
end=source.index('\n// A058:',start)
s=source[start:end]
s=s.replace("it('A028 green: exact trusted decision and one bounded old-task missing-output supplement, actual controlled document verification'", "it('I282 A028 exact authorized supplement wakes one original A029 independent review'")
old=""" const lead=await f.start(draft),w=f.confirm(draft),plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author)]));"""
assert old in s
s=s.replace(old,""" const reviewer=f.team.members.find(m=>m.revision.config.roleKeys.includes('reviewer'))!;
 const teamScope={projectId:'project',teamId:f.team.id};
 f.teams.updateMember({...teamScope,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,
   review:{kind:'required',reviewerInstanceId:reviewer.id}});
 const target={node:{itemId:'one'},outputKey:'out'};
 const lead=await f.start(draft),w=f.confirm(draft);
 const review=f.task(w,reviewer,{id:'review',dependsOn:[target.node],acceptanceCriteriaIds:[],
   access:{mode:'enforced-read-only',policyRef:documentWorkPolicyId,workspace:'private-work-documents',paths:[]},
   inputs:[{kind:'output',source:target,artifactType:'document',versionPolicy:'current'}],
   outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],
   validation:[{key:'report',criterionIds:[],expected:'Exact verdict',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Checked'}}]});
 const plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author),review],{checks:[{
   binding:{kind:'member-review',authorInstanceId:f.author.id},target,reviewer:{itemId:'review'},dimensions:['count'],
   documentChecks:[{dimension:'count',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]
 }]}));""")
start=s.index(' const noCurrentPermission=')
end=s.index(' // General Continue',start)
s=s[:start]+''' expectNoIndependentReview('completed-original-unsigned-tail');

'''+s[end:]
old=" const launch=await f.accepted(w,lead,plan),runId=launch.runId;await f.actualStarted(lead);"
new=r''' const launch=await f.accepted(w,lead,plan),runId=launch.runId;await f.actualStarted(lead);
 const proofRoot=realpathSync(process.env.WILLYOU_I282_PROOF??'/never');
 expect(proofRoot).toMatch(/^\/private\/tmp\/willyou-post-supplement-review\.j_f9vpu7\/[a-z0-9-]+$/);
 expect(f.root.startsWith(join(proofRoot,'tmp')+'/')).toBe(true);
 const checkpoints:unknown[]=[];
 const capture=(name:string,data:unknown)=>{
   checkpoints.push({name,data});
   writeFileSync(join(proofRoot,'controlled-business-cut.json'),JSON.stringify({fixtureRoot:f.root,workId:w.id,runId,checkpoints},null,2)+'\n',{mode:0o600});
 };
 const reviewRows=()=>plainRows(f,`SELECT a.id,a.request_key,a.state,a.ordinal,a.member_id,a.source_actor_id,a.source_task_id,a.source_run_id,a.source_turn_id,
   a.agent_task_id,a.agent_run_id,a.agent_turn_id,a.delegation_id,a.agent_attempt_id,h.id AS handoff_id,
   json_extract(m.input_ref,'$.initiator') AS initiator,json_extract(m.input_ref,'$.parentTurnId') AS m14_parent_turn
   FROM bot_execution_attempts a LEFT JOIN bot_handoffs h ON h.attempt_id=a.id
   LEFT JOIN agent_delegation_attempts m ON m.delegation_id=a.delegation_id AND m.attempt_id=a.agent_attempt_id
   WHERE a.work_run_id=? AND a.node_key='review' ORDER BY a.ordinal`,runId);
 function expectNoIndependentReview(name:string){
  f.hostRuntime.reconcile(w.id);
  const step={reviewRows:reviewRows(),automatic:events(f,runId,'host-review-registered'),
    ready:f.attempts.dependencyReady(runId,'review','one'),reviewState:f.plans.hostNode(runId,'review').node.row.state};
  capture(name,step);
  expect(step).toEqual({reviewRows:[],automatic:[],ready:false,reviewState:'pending'});
 }
 expectNoIndependentReview('before-initial-author');'''
assert old in s
s=s.replace(old,new)
s=s.replace(" expect(events(f,runId,'missing-output-supplement-authorized')).toEqual([]);\n\n // The targeted", " expect(events(f,runId,'missing-output-supplement-authorized')).toEqual([]);\n expectNoIndependentReview('ordinary-continue-is-not-supplement-authorization');\n\n // The targeted")
s=s.replace(" const authorized=events(f,runId,'missing-output-supplement-authorized');", " expectNoIndependentReview('authorized-decision-before-publication');\n const authorized=events(f,runId,'missing-output-supplement-authorized');")
s=s.replace(" const produced=await submittedDocument", " const leadEffects={prepare:effectCount(f,lead,'prepare-attempt'),dispatch:effectCount(f,lead,'dispatch')};\n const produced=await submittedDocument",1)
s=s.replace(" const newEnded=await f.finish(child.childId", " expect(produced.ref.ordinal).toBe(1);\n expectNoIndependentReview('current-v1-author-self-test-but-original-native-turn-open');\n const newEnded=await f.finish(child.childId",1)
cut=s.index(" expect(f.quality.nodeGate(runId,'one').status).toBe('PASS'); // current explicit")
s=s[:cut]+'''
 const completedProof=originalM14TurnTerminal(f.store,child.childId,newEnded.turnId)!;
 const released=f.admission(w,child.childId,newEnded.turnId)!;
 expect(released.drain?.originalReceiptId).toBe(completedProof.receiptId);
 const v1=f.repo.current(runId,target)!;
 expect(v1.ref).toEqual(produced.ref);expect(v1.attemptId).toBe(next.id);
 const result2=()=>f.results.list(runId).find(x=>x.attemptId===next.id);
 await wait(()=>expect(result2()?.state).toBe('consumed'));
 expect(result2()).toMatchObject({state:'consumed',consumer:{verified:true},proof:{key:{taskId:child.childId,attemptId:completed.agent_attempt_id,resultRevision:2}}});
 const parentNotice=f.store.turnByClientInput(lead,'result-'+completed.agent_attempt_id)!;
 expect(parentNotice).toMatchObject({status:'accepted',run_id:null,native_turn_id:null,started_at:null});
 expect(f.source(lead)).toEqual(continued);
 expect(f.attempts.dependencyReady(runId,'review','one')).toBe(true);
 const gate=f.quality.nodeGate(runId,'one');
 expect(gate).toMatchObject({status:'WAITING',attempt:{id:next.id},validation:[expect.objectContaining({status:'PASS'})]});
 expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 expect(f.attempts.row(original.id)).toEqual(original);
 expect(f.results.list(runId).find(x=>x.id===oldResult.id)).toMatchObject({state:'consumed',proof:oldResult.proof,consumer:{receiptId:oldResult.consumer?.receiptId}});
 f.hostRuntime.reconcile(w.id);f.hostRuntime.reconcile(w.id);
 let reachedReview=false;
 try{await vi.waitFor(()=>expect(reviewRows()).toMatchObject([{agent_task_id:expect.any(String)}]),{interval:20,timeout:2400});reachedReview=true;}catch{/* preserve the original product cut below */}
 const matched=reviewRows() as {id:string,agent_task_id:string|null,agent_attempt_id:string|null,source_task_id:string,source_run_id:string,source_turn_id:string,request_key:string,handoff_id:string}[];
 const host=events(f,runId,'host-review-registered');
 capture('authorized-supplement-terminal-exact-review-cut',{reachedReview,oldAttempt:original.id,oldResult:oldResult.id,childTask:child.childId,
  supplement:{id:next.id,taskId:completed.agent_task_id,delegationId:completed.delegation_id,turnId:completed.agent_turn_id,
    sourceActorId:completed.source_actor_id,sourceTaskId:completed.source_task_id,sourceRunId:completed.source_run_id,sourceTurnId:completed.source_turn_id},
  authorVersion:produced.ref,selfTest:checked.receipt.proof.observations,released:{id:released.id,state:released.state,originalReceiptId:released.drain?.originalReceiptId},
  result:{id:result2()?.id,state:result2()?.state,consumer:result2()?.consumer},leadNotice:{id:parentNotice.turn_id,status:parentNotice.status,runId:parentNotice.run_id},
  leadEffects,gate:gate.status,bDependencyReady:true,reviewRows:matched,hostEvents:host,
  ledger:plainRows(f,`SELECT seq,kind,authority,causation_id,json_extract(payload_json,'$.authors') AS author_attempts
   FROM bot_work_events WHERE work_run_id=? AND kind IN ('native-terminal-verified','member-admission-released','actual-result-consumed','handoff-prepared','host-review-registered','native-dispatch-intent') ORDER BY seq`,runId)});
 expect(effectCount(f,lead,'prepare-attempt')).toBe(leadEffects.prepare);
 expect(effectCount(f,lead,'dispatch')).toBe(leadEffects.dispatch);
 const observedIssues:unknown[]=[];
 const boundedExpect=(run:()=>void)=>{try{run();}catch(e){observedIssues.push(e);}};
 boundedExpect(()=>expect(matched).toHaveLength(1));
 boundedExpect(()=>expect(host).toHaveLength(1));
 const b=matched[0];
 if(b?.agent_task_id){
   boundedExpect(()=>expect(b).toMatchObject({ordinal:1,member_id:reviewer.id,source_actor_id:completed.source_actor_id,
     source_task_id:continued.taskId,source_run_id:continued.runId,source_turn_id:continued.turnId,initiator:'host-review',m14_parent_turn:continued.turnId}));
   boundedExpect(()=>expect(host[0]).toMatchObject({authority:'host',causation_id:b.id}));
   boundedExpect(()=>expect(JSON.parse((host[0] as {payload_json:string}).payload_json)).toMatchObject({authors:[next.id],handoffId:b.handoff_id}));
   boundedExpect(()=>expect(f.attempts.inputs(f.attempts.row(b.id))).toContainEqual(expect.objectContaining({kind:'artifact',artifact:v1.ref})));
   expect(b.agent_task_id).not.toBe(child.childId);
   const source=await f.actualStarted(b.agent_task_id);
   const actual=f.actors.resolve(source);expect(actual.memberId).toBe(reviewer.id);expect(actual.taskId).toBe(b.agent_task_id);
   const countB=()=>reviewRows().map(row=>({id:(row as {id:string}).id,key:(row as {request_key:string}).request_key}));
   const identifiers=countB();f.hostRuntime.reconcile(w.id);f.hostRuntime.reconcile(w.id);
   expect(countB()).toEqual(identifiers);
   expect(events(f,runId,'host-review-registered')).toEqual(host);
   capture('sole-original-review-actually-claimed',{actor:actual,identifiers,autoReceipt:host[0]});
   await f.finish(b.agent_task_id,'Controlled reviewer ended with no verdict. No independent result or delivery is claimed.');
   await waitSettled(f,w,b.id,'completed');
 }
 await f.finish(lead,'Controlled original dispatcher ended; retain its unissued original result notification.');
 const authorNotice=await observeNotice(f,lead,'result-'+completed.agent_attempt_id);
 expect(authorNotice.actualResult).toMatchObject({taskId:child.childId,attemptId:completed.agent_attempt_id,resultRevision:2});
 if(b?.agent_attempt_id&&b.agent_task_id){
   await f.finish(lead,'Only acknowledge the original supplement result. No review dispatch.');
   const reviewerNotice=await observeNotice(f,lead,'result-'+b.agent_attempt_id);
   expect(reviewerNotice.actualResult).toMatchObject({taskId:b.agent_task_id,attemptId:b.agent_attempt_id,resultRevision:1});
 }
 await finishAndClose(f,w,lead,'Finished controlled original results only; no business delivery.');
 for(const taskId of [child.childId,b?.agent_task_id].filter((id):id is string=>Boolean(id))){
   const idle=f.runs.runForTask(taskId);if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 }
 const latest=f.plans.hostRun(runId).run;
 const paused=decide({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:latest.version,
   action:'pause',reason:'Finish the owned controlled test only.'});
 expect(paused.state).toBe('paused');
 const safe={nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:1,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0};
 await wait(()=>expect(safeReadAllCounts(f)).toEqual(safe));
 expect(events(f,runId,'missing-output-supplement-reserved')).toHaveLength(1);
 expect(f.count('bot_artifact_versions')).toBe(1);
 expect(f.count('bot_review_receipts')).toBe(0);
 expect(events(f,runId,'work-delivery-verified')).toEqual([]);
 capture('closed-controlled-business-activity',{counts:safeReadAllCounts(f),reviewRows:reviewRows(),hostEvents:events(f,runId,'host-review-registered'),
   terminalSupplementCount:1,actualModelCalls:0,actualAppLaunches:0});
 if(observedIssues.length)throw observedIssues[0];
},110000);
'''
(root/'source/src/main/core/bots/missing-output-supplement-regression.test.ts').write_text(source+'\n'+s)
