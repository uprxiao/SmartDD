
function rowsFromOrigin(taskId){
  scopeCheck([taskId]);
  return dbRead(`SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id FROM agent_turns
    WHERE task_id='${taskId}' ORDER BY rowid`);
}
async function retainedRoles(){
  const receipts=retained.team;
  const [team,other]=await Promise.all([inspect('botTeams.team',receipts.p1),inspect('botTeams.team',receipts.p2)]);
  const slots=Object.fromEntries(Object.entries(receipts.members).map(([name,m])=>[name,
    {slotId:m.sourceSlotId,templateId:m.templateId,templateRevisionId:m.sourceTemplateRevisionId}]));
  const exact=verifyC1Teams(team,other,slots,model);
  for(const [key,m] of Object.entries(exact))
    assert.deepEqual([m.id,m.revision.id],[receipts.members[key].id,receipts.members[key].revisionId]);
  assert.equal(team.name,teamTitle);
  return {team,other,slots};
}
async function currentQualifications(){
  const relevant={reader:'botNativeProfile.status',writer:'botNativeProfile.authorStatus'};
  for(const [role,method] of Object.entries(relevant)){
    const expected=qualification[role],current=await inspect(method,model);
    if(current.state!=='verified'||current.requestId!==expected.requestId||current.proofDigest!==expected.proofDigest){
      save('same-original-qualification-not-current-'+role,{state:current.state,requestId:current.requestId??null},'wx');
      throw Error('Current App cannot recheck the original qualification: '+role);
    }
    scopeCheck([expected.requestId]);
    assert.deepEqual(dbRead(`SELECT profile_id AS profileId,model,effort,state,evidence_digest AS digest,
      invalidated_at AS invalidated FROM bot_native_profile_probes WHERE request_id='${expected.requestId}'`),[
      {profileId:model.profileId,model:model.model,effort:model.effort,state:'verified',digest:expected.proofDigest,invalidated:null},
    ]);
  }
  save('same-cold-exact-reader-writer-qualification',qualification,'wx');
}
async function openOriginAndSupplement(config){
  const scope=retained.scope,original=retained.ordinary.O1;
  const {origin,...local}=scope;
  const groupScope={...local,groupId:config.team.groupId};
  const get=()=>inspect('botWorks.get',scope);
  const history=()=>inspect('botWorks.launchHistory',scope);
  const plans=()=>inspect('botPlans.current',local);
  const list=()=>inspect('botWorks.list',{projectId:scope.projectId,teamId:scope.teamId,origin});
  const draft=await get();
  assert.deepEqual([draft.id,draft.state,draft.origin,draft.run,draft.directoryId],
    [retained.work.id,'confirmed',origin,null,retained.work.directory_id]);
  assert.deepEqual([draft.confirmation.id,draft.requirement.id,draft.requirement.digest,draft.requirement.markdown,draft.requirement.acceptanceCriteria],
    [retained.work.confirmation_id,retained.work.requirement_revision_id,retained.work.requirement_digest,retained.request,retained.criteria]);
  assert.deepEqual(draft.requirement.attachments.map(a=>[a.name,a.access,a.content.digest]),
    [['verification-recipe.json','verification-recipe',retained.recipeSha256]]);
  assert.deepEqual((await list()).map(x=>x.id),[draft.id]);
  assert.deepEqual(await history(),[]);
  assert.deepEqual(await plans(),{candidate:null,sealed:null,latest:null});
  assert.deepEqual(rowsFromOrigin(original.taskId),retained.originTurns);
  const status=await inspect('botWorks.planningStatus',scope);
  assert.equal(planningBranch(status,await plans(),retained),'new-supplement');
  const snapshot=await inspect('agentTasks.snapshot',original.taskId);
  assert(snapshot.workReadOnly&&snapshot.workSourceTeamId===scope.teamId);
  await click({selector:navHome});
  await click({selector:taskRow(original.taskId)});
  await text('.agent-task-head','受团队 Work 管理 · 只读');
  await visibleOrdinaryHistory(original);
  await click({selector:'.agent-task-head [aria-label="查看团队工作"]'});
  const title=draft.requirement.title;
  await text(group+' .wy-bot-work-detail h2',title);
  await tab('计划','团队工作四页签');
  const panel=await until(()=>obs(visiblePlanningSummary,planPane),s=>s.originalPreparation&&s.supplementalInstruction,
    'actual bound real original preparation and new supplement UI',20000);
  assert.deepEqual(panel,{firstButton:false,originalPreparation:true,supplementalInstruction:true,uncertain:false});
  const listedMessages=(await inspect('botGroup.list',groupScope)).items;
  assert(!listedMessages.some(i=>i.text===supplement));
  assert(listedMessages.some(i=>i.turnId===retained.originalMessage.source_turn_id&&i.requestId===retained.originalMessage.client_request_id));
  await shot('01-original-confirmed-work-preparation-reply-path');
  const prior=retained.originTurns;
  reserve('exact-same-work-new-supplement',{scope,confirmationId:draft.confirmation.id,
    existingTurnIds:prior.map(x=>x.turn_id),originalClarificationRequest:retained.originalMessage.client_request_id,newInputSha256:shaJson(supplement)});
  await button('回复当前工作',messages+' button');
  await fill({selector:messages+' textarea[aria-label="给团队发消息"]'},supplement);
  await click({selector:messages+' button[aria-label="发送给团队"]'});
  const accepted=await until(async()=>{
    const hits=(await inspect('botGroup.list',groupScope)).items.filter(i=>i.text===supplement);
    assert(hits.length<=1);
    return hits[0]??null;
  },m=>m?.requestId&&m?.turnId,'same Work new supplement receipt',30000,
  m=>m&&['failed','unknown','blocked','rejected','interrupted','cancelled'].includes(m.state));
  assert(!prior.some(t=>t.turn_id===accepted.turnId));
  assert.notEqual(accepted.requestId,retained.originalMessage.client_request_id);
  assert.deepEqual([accepted.workId,accepted.taskId,accepted.recipient.id],[draft.id,original.taskId,retained.actor.instance_id]);
  save('02-same-original-task-new-supplement-issued',{workId:accepted.workId,taskId:accepted.taskId,turnId:accepted.turnId,requestId:accepted.requestId,
    recipient:accepted.recipient.id,confirmationId:draft.confirmation.id},'wx');
  const statusAfter=await until(()=>inspect('botWorks.planningStatus',scope),s=>s.originalTurn?.id===accepted.turnId&&
    ['completed','failed','unknown','interrupted','canceled','cancelled'].includes(s.originalTurn.status),
    'same original manager novel supplement reaches a known terminal status',420000);
  const actual=rowsFromOrigin(original.taskId);
  assert.deepEqual(actual.slice(0,prior.length),prior);
  assert.equal(actual.length,prior.length+1);
  const turn=actual.at(-1);
  assert.deepEqual([turn.turn_id,turn.source_kind],[accepted.turnId,'user']);
  save('03-same-original-turns-retained-and-new-supplement-ended',{prior,turn,statusAfter,planHistory:await inspect('botPlans.history',local)},'wx');
  assert(turn.status==='completed'&&turn.native_turn_id);
  assert.equal(statusAfter.originalTurn.status,'completed');
  assert.equal((await get()).run,null);
  await exactHistory(original);
  await tab('计划','团队工作四页签');
  return {get,history,plans,scope,groupScope,local,draft,title,list,preparation:{turnId:turn.turn_id,nativeTurnId:turn.native_turn_id}};
}

async function separatelyObserveReview(final){
  const execution={projectId:final.scope.projectId,teamId:final.scope.teamId,workId:final.scope.workId,workRunId:final.runId};
  const reviewId=retained.team.members.B.id;
  const watched=await until(async()=>{
    await guard();
    const work=await inspect('botWorks.get',final.scope);
    const attempts=attemptRows(final.runId);
    const live=await inspect('botExecution.attempts',execution);
    return {state:work.run.state,attempts,live};
  },x=>x.state==='delivered'||['failed','paused','cancelled','completed'].includes(x.state),
    'current ordinary Task-origin Work reaches actual review/delivery terminal',650000);
  const actualReview=watched.attempts.filter(a=>a.memberId===reviewId);
  const reviewed={state:watched.state,authorId:final.author.id,artifact:final.artifact.ref,attempts:watched.attempts,
    independentReview:actualReview,quality:await inspect('botExecution.artifactQuality',{scope:execution,ref:final.artifact.ref})};
  save('09-actual-independent-review-and-delivery-status',reviewed,'wx');
  return reviewed;
}
