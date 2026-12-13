async function continueConfirmed(retained){
  const {scope:core,teamName,members,attachment,confirmationId,requirement:retainedRequirement,plan:retainedPlan,qualification}=retained;
  const {origin,...scope}=core;
  const get=()=>inspect('botWorks.get',core),history=()=>inspect('botWorks.launchHistory',core);
  const current=await get();
  assert.equal(current.id,scope.workId);
  assert.equal(current.state,'confirmed');
  assert.equal(current.run,null);
  assert.equal(current.requirement.id,retainedRequirement.id);
  assert.equal(current.requirement.digest,retainedRequirement.digest);
  assert.equal(current.confirmation.id,confirmationId);
  assert.deepEqual(current.requirement.attachments,[attachment]);
  const planning=await inspect('botPlans.current',scope);
  assert.equal(planning.latest.id,retainedPlan.id);
  const plan=planning.candidate;
  assert.equal(plan.state,'validated');
  assert.equal(plan.id,retainedPlan.id);
  assert.equal(plan.digest,retainedPlan.digest);
  assert.deepEqual(plan.source,retainedPlan.source);
  assert.deepEqual(plan.document,retainedPlan.document);
  assert(checkActualPlan(plan.document,knownControlPlan(members,current.requirement,attachment)));
  const team=await inspect('botTeams.team',{projectId:scope.projectId,teamId:scope.teamId});
  assert.equal(team.name,teamName);
  assert.equal(team.leadInstanceId,members.L);
  assert.equal(team.groupId,origin.groupId);
  assert.deepEqual(team.members.map(m=>m.id).sort(),Object.values(members).sort());
  assert.deepEqual(await history(),[]);
  assert.equal(count('bot_work_runs'),0);
  assert.equal(count('bot_execution_attempts'),0);
  const originalProfile=await inspect('botNativeProfile.status',qualification.model);
  assert.equal(originalProfile.state,'verified','current App must recheck the original authorized reader');
  assert.equal(originalProfile.requestId,qualification.id);
  assert.equal(originalProfile.proofDigest,qualification.digest);
  assert.deepEqual(dbRead('SELECT profile_id,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='+quoteId(qualification.id)+' AND invalidated_at IS NULL'),
    [{profile_id:qualification.model.profileId,host_contract:build.mainSha256,state:'verified',evidence_digest:qualification.digest}]);
  assert.equal(count('bot_native_profile_probes'),1);
  assert.equal((await inspect('botWorks.planningStatus',core)).taskId,retainedPlan.source.taskId);
  milestone('same-original-confirmation-and-valid-plan-cold-verified',{scope,confirmationId,requirementId:retainedRequirement.id,
    attachment,plan:{id:plan.id,digest:plan.digest,source:plan.source},oldPlanCount:retained.historicalPlans.length,qualificationId:qualification.id});

  await openProject(scope.projectId);
  const surface=await until(async()=>{
    if((await obs(pieces.text,group+' header h1')).includes(teamName))return 'group';
    if((await obs(pieces.text,projectBots+' h2')).includes(teamName))return 'management';
    return null;
  },Boolean,'original group surface');
  if(surface==='management')await button('打开团队群',projectBots+' button');
  await text(group+' header h1',teamName);
  await click({selector:group+' .wy-bot-work-list button strong',text:workTitle});
  await shot('cold-start-exact-original-confirmed-work');
  await button('运行启动预检',planPane+' button');
  const pre=await until(async()=>(await history())[0],v=>['prepared','rejected'].includes(v?.state),'same Work first actual launch preflight',60000);
  save('launch-original-preflight',pre,'wx');
  assert.equal(pre.state,'prepared',JSON.stringify(pre.checks));
  assert.deepEqual(pre.plan,{id:plan.id,digest:plan.digest});
  assert.equal(pre.requirementRevisionId,current.requirement.id);
  assert.equal(count('bot_execution_attempts'),0);
  await button('确认启动',planPane+' button');
  const accepted=await until(get,w=>w.run?.id,'real UI accepts the original single Work',45000);
  const receipt=one(await history(),'same actual launch receipt');
  for(const k of ['clientRequestId','prepareId','intentDigest'])assert.equal(pre[k],receipt[k]);
  assert.equal(receipt.state,'accepted');
  assert.equal(count('bot_work_runs'),1);
  const lead=one(dbRead('SELECT id,task_id,instance_id FROM bot_work_actor_bindings WHERE work_run_id='+quoteId(accepted.run.id)+
    " AND phase='accepted' AND node_key IS NULL AND state='active'"),'transferred manager');
  assert.deepEqual(lead,{id:retainedPlan.source.actorBindingId,task_id:retainedPlan.source.taskId,instance_id:members.L});
  const bound={...scope,runId:accepted.run.id,members,profileId:qualification.model.profileId,
    planId:plan.id,confirmationId,requirementId:current.requirement.id};
  save('same-work-accepted',{bound,receipt,lead},'wx');
  await shot('same-work-real-acceptance');return bound;
}
