async function verifyOriginalQualification() {
  const {reader,writer}=retained.qualification;
  const read=await inspect('botNativeProfile.status',model);
  const write=await inspect('botNativeProfile.authorStatus',model);
  const flags={reader:publicProbe(reader,read),writer:publicProbe(writer,write)};
  save('current-product-role-visibility',flags,'wx');
  assert(flags.reader.sourceMatches&&flags.writer.sourceMatches,
    'Existing authorized role proofs are no longer recognized by the current packaged product; no input sent');
  for(const old of [reader,writer])
    assert.deepEqual(dbRead(qualificationSql(old.requestId)),[probeExpected(old,old.host,model)]);
  milestone('same-physical-product-recognizes-original-reader-and-writer',flags);
}
async function reopenOriginalWork() {
  const {projectId,teamId,workId,groupId}=fixed;
  const core={projectId,teamId,workId},scope={...core,origin:{kind:'group',groupId}};
  const get=()=>inspect('botWorks.get',scope);
  const planning=()=>inspect('botWorks.planningStatus',scope);
  const current=()=>inspect('botPlans.current',core);
  const configured=await inspect('botTeams.team',{projectId,teamId});
  assert.equal(configured.groupId,groupId);
  assert.equal(configured.leadInstanceId,retained.actor.instance_id);
  const config={projectId,teamId,directoryId:retained.work.directory_id,team:configured,members:retained.config.members};
  for(const [role,value] of Object.entries(config.members)) {
    const member=configured.members.find(row=>row.id===value.id);
    assert.equal(member?.revision.id,value.revision,role);
    assert.equal(member.revision.config.roleKeys[0],role);
    assert.deepEqual(member.revision.config.model,model);
  }
  for(const slot of ['first','second'])assert.deepEqual(configured.members.find(row=>row.id===config.members[slot+'-author'].id).revision.review,
    {kind:'required',reviewerInstanceId:config.members[slot+'-reviewer'].id});
  const confirmed=await get();
  assert.deepEqual([confirmed.id,confirmed.state,confirmed.confirmation.id,confirmed.confirmation.revisionId,confirmed.requirement.id,confirmed.requirement.digest,confirmed.run],
    [workId,'confirmed',retained.work.confirmation_id,retained.work.current_revision_id,retained.work.current_revision_id,retained.work.requirement_digest,null]);
  const title='M17-A021 两位作者依赖同一路径';
  assert.equal(confirmed.requirement.title,title);
  const attachment=confirmed.requirement.attachments;
  assert.equal(attachment.length,1);
  assert.equal(attachment[0].content.digest,draftFixture.recipeDigest);
  const from=await planning();
  assert.equal(from.taskId,retained.actor.task_id);
  assert.deepEqual([from.originalTurn?.id,from.originalTurn?.status],[retained.originalTurn.turn_id,'completed']);
  assert.equal(from.checks.find(row=>row.key==='role-and-access')?.state,'verified');
  assert.equal((await current()).latest.id,retained.priorPlan.id);
  assert.deepEqual(await inspect('botWorks.launchHistory',scope),[]);
  await openProject(projectId);
  const surface=await until(async()=>{
    if((await obs(pieces.text,group+' header h1')).includes(configured.name))return 'group';
    if((await obs(pieces.text,projectBots+' h2')).includes(configured.name))return 'management';
    return null;
  },Boolean,'existing project exact team page');
  if(surface==='management')await button('打开团队群',projectBots+' button');
  await text(group+' header h1',configured.name);
  await click({selector:buttons.work,text:title});
  await text(requirement,title);
  assert.equal((await get()).confirmation.id,confirmed.confirmation.id);
  milestone('same-original-confirmed-work-and-planning-task-visible',{...fixed,confirmation:confirmed.confirmation.id,task:retained.actor.task_id});
  await shot('same-existing-confirmed-work-before-new-reply');
  const groupScope={projectId,teamId,groupId,workId};
  const knownTurns=new Set([retained.originalTurn.turn_id]);
  const historyBefore=dbRead(planRowsSql(workId));
  assert.deepEqual(historyBefore,[retained.priorPlan]);
  const deadline=Date.now()+maxWorkMs;
  let activitySamples=0;
  const progress=(read,done,label)=>waitForActivity({read,done,label,deadline,signal:async()=>{
    await guard();return dbRead(activitySql(workId,retained.actor.task_id));
  },record:sample=>save('scoped-progress-'+String(++activitySamples).padStart(4,'0'),sample,'wx')});
  const expectNoChild=async()=>{
    assert.equal((await get()).run,null);
    assert.deepEqual(dbRead(noChildrenSql(workId)),[noChildren]);
    return noChildren;
  };
  async function sendReply(stage,rows) {
    const note=noteFor(stage,rows.at(-1).id,retained.work,planShape);
    const receipt=async()=>(await inspect('botGroup.list',groupScope)).items.find(item=>item.kind==='reply'&&item.text===note);
    assert.equal(await receipt(),undefined);
    assert.deepEqual(dbRead(planRowsSql(workId)),rows);
    await expectNoChild();
    await button('回复当前工作',messages+' button');
    await fill({selector:messages+' textarea[aria-label="给团队发消息"]'},note);
    save(stage+'-before-single-reply',{...fixed,parentTaskId:retained.actor.task_id,priorPlanId:rows.at(-1).id,
      confirmationId:confirmed.confirmation.id,noteSha256:noteHash(note)},'wx');
    await click({selector:messages+' button[aria-label="发送给团队"]',text:'发送给团队'});
    const actual=await until(receipt,row=>row?.workId===workId&&uuid.test(row?.requestId)&&uuid.test(row?.turnId),
      'same original Work one new '+stage+' reply',30000,row=>['unknown','blocked'].includes(row?.state));
    assert.equal(actual.recipient.id,retained.actor.instance_id);
    assert(!knownTurns.has(actual.turnId));
    knownTurns.add(actual.turnId);
    save(stage+'-actual-group-reply',{workId,requestId:actual.requestId,turnId:actual.turnId,recipient:actual.recipient.id},'wx');
    const stageResult=await collectSettled({wait:progress,prior:rows,work:retained.work,actor:retained.actor,turnId:actual.turnId,stage,
      record:part=>{
        const key=part.row?.id??part.terminal.turn_id;
        save(stage+(part.row?'-observed-plan-':'-settled-turn-')+key,part,'wx');
      },
      read:async()=>{
        const status=await planning();
        const planRows=dbRead(planRowsSql(workId));
        const turn=dbRead('SELECT turn_id,task_id,run_id,status,source_kind,native_turn_id FROM agent_turns WHERE turn_id='+sqlId(actual.turnId));
        const admission=dbRead('SELECT state,member_id,task_id,turn_id FROM bot_admissions WHERE work_id='+sqlId(workId)+' AND turn_id='+sqlId(actual.turnId));
        assert(turn.length<=1&&admission.length<=1);
        return {taskId:status.taskId,rows:planRows,turn:turn[0],admission:admission[0]};
      }});
    const after=await current();
    assert.equal(after.latest.id,stageResult.latest.id);
    if(stage!=='ordered'){
      actualControl(stage,after.latest,config.members);
      save(stage+'-confirmed-original-negative-proof',{...stageResult,noChild:await expectNoChild()},'wx');
      await shot(stage+'-current-work-plan-rejected');
    }
    return {stageResult,after};
  }
  let rows=historyBefore;
  let yes,proposed;
  for(const stage of stages){
    const step=await sendReply(stage,rows);
    rows=step.stageResult.rows;
    if(stage==='ordered'){
      yes=step.stageResult;
      proposed=step.after;
    }
  }
  /* ORIGINAL VALID-PLAN-THROUGH-DELIVERY */
}

let preexistingNotifications=[];
try {
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
  assert.deepEqual(checkRetained(),retained);
  await launch();
  samePreparedWork(dbRead,retained);
  preexistingNotifications=dbRead("SELECT turn_id,status,source_kind,run_id,native_turn_id,started_at FROM agent_turns WHERE status IN ('accepted','started','dispatching','unknown')");
  assert(preexistingNotifications.every(a=>a.status==='accepted'&&a.source_kind==='notification'&&!a.run_id&&!a.native_turn_id&&!a.started_at));
  await verifyOriginalQualification();
  result.observation=await reopenOriginalWork();
  result.outcome='Actual original Work evidence collected for M17-A021 and shared physical M17-A037 steps';
}catch(error){
  result.error={message:String(error.message)};
  result.outcome='Incomplete original Work, retained original business and current receipt state';
  if(app&&owner&&target)try{await shot('actual-recovery-stop-state');}catch(e){result.failureScreenshotError=String(e.message);}
  process.exitCode=1;
}finally{
  try{await closeOwner(preexistingNotifications.map(row=>row.turn_id));}catch(error){result.cleanupError=String(error.message);process.exitCode=1;}
  if(result.cleanup?.exit)result.appExit=result.cleanup.exit;
  result.finishedAt=new Date().toISOString();keep();
}
