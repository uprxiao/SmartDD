
function publicMember(member,role,template){
  assert(member&&member.revision.config.roleKeys.includes(role));
  return {id:member.id,rev:member.revision.id,name:member.revision.config.name,role,template};
}

async function preparedStage({p1,manager,pm,peer,w1,m1,scope,lookup,current,noResearchBase}){
  const usePeer=Boolean(peer);
  await focusWork(w1);
  const preparationPrompt=sameWorkReply(usePeer);
  const reply=await send({scope,kind:'reply',text:preparationPrompt,workId:w1.id,name:'W1-same-manager-real-decision-and-specialist-preparation',requireText:false});
  assert.deepEqual([reply.workId,reply.taskId,reply.recipient.id],[w1.id,m1.taskId,manager.id]);
  assert.notEqual(reply.turnId,m1.turnId);
  const fromLeader=await exactTurn(reply,false);
  save('A002-B021-real-original-user-retention-decision',{introducingWork:w1.id,reply:fromLeader,
    original:m1.turnId,userDecision:originalUserBoundary,peerConfigured:usePeer},'wx');
  const participant={pm:publicMember(pm,'product','requirements'),peer:peer?publicMember(peer,'architect','prototype'):null};
  const leader=publicMember(manager,'lead',null);
  const load=async()=>{
    await guard();
    const events=rowsToEvents(dbRead(workEventsSql(w1.id)));
    const w=await current();
    const views=await inspect('botWorks.preparationMaterials',lookup(w1.id));
    const ctx={work:w1,lead:leader,leadTask:m1.taskId,profileId:model.profileId,userData,events,views,...participant};
    return {events,w,views,ctx};
  };
  const inspectParticipant=(step,member)=>{
    const matches=step.events.jobs.filter(x=>x.data.memberId===member.id&&x.data.requirementRevisionId===w1.requirement.id);
    assert(matches.length<=1,'multiple original preparation assignments for a single member');
    const job=matches[0];if(!job)return null;
    const marks=step.events.materials.filter(x=>x.cause===job.cause);
    assert(marks.length<=1);
    const native=dbRead(nativeTurnSql(job.data.taskId,job.data.turnId));
    assert(native.length<=1);
    const finished=marks.length===1&&native[0]?.status==='completed'&&native[0]?.admissionState==='released';
    return {job,native:native[0],material:marks[0],finished};
  };
  const currentPm=await until(async()=>{const stage=await load();return {...stage,pmFact:inspectParticipant(stage,participant.pm)};},
    x=>x.pmFact?.finished,'actual official PM terminal with a real preparation receipt',480000,
    x=>x.pmFact?.native?.status==='unknown'||x.pmFact?.native?.status==='failed'||x.w.state!=='draft');
  const read=dbRead;
  const pmProof=verifyJob(currentPm.pmFact.job,currentPm.pmFact.material,currentPm.ctx,participant.pm,read,true);
  const earlyWork=await current();
  assert.deepEqual([earlyWork.state,earlyWork.confirmation,earlyWork.run],['draft',null,null]);
  save('B021-first-actual-PM-private-conversation-and-preparation-material',pmProof,'wx');
  milestone('B021-actual-official-PM-preparation-original-task-and-own-material',{taskId:pmProof.job.taskId,turnId:pmProof.job.turnId,
    versionId:pmProof.material.versionId,digest:pmProof.material.content.digest});
  await showPreparationCard(participant.pm,pmProof,async()=>focusWork(w1),'08-PM-before-summary');
  let preparations=[pmProof],exchange=null;
  if(usePeer){
    const both=await until(async()=>{
      const step=await load(),fact=inspectParticipant(step,participant.peer);
      if(!fact?.finished)return {...step,peerFact:fact,complete:false};
      const pmCurrent=inspectParticipant(step,participant.pm);
      const p=verifyJob(pmCurrent.job,pmCurrent.material,step.ctx,participant.pm,read,true);
      const other=verifyJob(fact.job,fact.material,step.ctx,participant.peer,read,true);
      const notes=step.events.notes.map(x=>x.data);
      const sent=notes.filter(x=>x.sourceRequestId===p.job.requestId&&x.targetRequestId===other.job.requestId);
      const question=sent.find(x=>x.kind==='question'),handoff=sent.find(x=>x.kind==='handoff');
      const answer=question&&notes.find(x=>x.replyTo===question.requestId&&x.kind==='answer');
      if(!question||!handoff||!answer)return {...step,complete:false};
      const done=[[question,other],[handoff,other],[answer,p]].every(([note,destination])=>{
        const rows=read(nativeTurnSql(destination.job.taskId,note.notificationTurnId));
        assert(rows.length<=1);return rows[0]?.status==='completed'&&rows[0]?.admissionState==='released';
      });
      return {...step,complete:done,pmProof:p,peerProof:other,peerFact:fact};
    },x=>x.complete,'actual direct PM question, peer answer and original material handoff with live notification receipts',560000,
    x=>x.peerFact?.native?.status==='failed'||x.peerFact?.native?.status==='unknown'||x.w.state!=='draft');
    preparations=[both.pmProof,both.peerProof];
    exchange=verifyPeerExchange(both.events,...preparations,both.ctx,read);
    save('A002-B021-actual-independent-peer-and-direct-typed-exchange',{peer:both.peerProof,exchange},'wx');
    milestone('B021-direct-actual-peer-question-answer-material-handoff',{questionId:exchange.question.requestId,
      answerId:exchange.answer.requestId,handoffId:exchange.handoff.requestId,peerTask:both.peerProof.job.taskId});
    await showPreparationCard(participant.peer,both.peerProof,async()=>focusWork(w1),'09-peer-before-summary');
  }
  let currentWork=await current();
  if(currentWork.requirement.id===w1.requirement.id){
    await focusWork(w1);
    const summaryReply=await send({scope,kind:'reply',text:summarize,workId:w1.id,name:'W1-original-manager-may-summarize-only',requireText:false});
    assert.deepEqual([summaryReply.taskId,summaryReply.recipient.id,summaryReply.workId],[m1.taskId,manager.id,w1.id]);
    save('A002-B021-original-manager-summary-user-signal',await exactTurn(summaryReply,false),'wx');
  }
  const joined=await until(async()=>{
    const s=await load();
    return {...s,summary:s.events.summaries.find(row=>row.cause===s.w.requirement.id)||null};
  },s=>!!s.summary&&s.w.requirement.id!==w1.requirement.id&&s.views.filter(v=>v.summaryRevisions.includes(s.w.requirement.id)).length===preparations.length,
  'actual L persists one current pending-confirmation revision containing all original material refs',150000);
  currentWork=joined.w;
  const applicable=preparations.map(p=>({...p,view:joined.views.find(v=>v.requestId===p.job.requestId)}));
  const summary=verifySummary(joined.summary,currentWork,w1,applicable,joined.ctx,read);
  await focusWork(currentWork);
  await text(requirement,'需求确认稿 · V'+currentWork.requirement.number);
  await text(requirement,'实际验收条件');
  await text(requirement,w1.requirement.attachments[0].name);
  assert((await obs(pieces.text,requirement)).includes(currentWork.requirement.digest.slice(0,14)));
  assert(await obs(selector=>[...document.querySelectorAll(selector+' button')].some(x=>x.innerText.trim()==='确认此需求版本'&&!x.disabled),requirement));
  for(const [i,p] of applicable.entries())
    await showPreparationCard(i===0?participant.pm:participant.peer,p,async()=>focusWork(currentWork),'10-updated-confirmation-participant-'+i);
  await tab('计划','团队工作四页签');
  const plan=await inspect('botPlans.current',{projectId:p1.projectId,teamId:p1.teamId,workId:w1.id});
  assert.equal(plan.sealed,null);
  assert.equal(plan.candidate,null);
  const hidden=[...noResearchBase,...applicable.map(p=>p.job.taskId)];
  const noResearch=await expectNoResearch(p1,hidden);
  save('A002-B021-actual-lead-summary-with-original-materials-and-still-no-research',
    {work:currentWork,originalRevision:w1.requirement.id,summary,exchange,participantSessions:applicable.map(x=>x.original),
      mode:usePeer?'direct-peer':'PM-only',noResearch},'wx');
  await shot('11-visible-unconfirmed-L-summary-and-current-files');
  return {work:currentWork,hidden,peerComplete:!!exchange};
}

async function showPreparationCard(member,proof,back,label){
  assert(member);
  const template=member.template==='requirements'?'需求建议稿':'原型建议稿';
  const title=member.name+' · '+template;
  const section=requirement+' details.wy-bot-card';
  const current=await obs((selector,title)=>[...document.querySelectorAll(selector)].find(n=>n.querySelector(':scope > summary')?.innerText.trim()===title)?.open??false,section,title);
  if(!current)await click({selector:section+' > summary',text:title});
  await text(requirement,'原件摘要 '+proof.material.content.digest.slice(0,14));
  await shot(label+'-material');
  await click({selector:section+' button',text:'查看准备会话',ancestor:'details',ancestorChild:':scope > summary',ancestorChildText:title});
  await until(()=>obs(()=>!!document.querySelector('.agent-task-view')),Boolean,'actual selected private preparation conversation');
  const task=await inspect('agentTasks.snapshot',proof.job.taskId);
  assert.equal(task.cwd,proof.directory.path);
  assert(task.turns.some(t=>[t.turn_id,t.run_id,t.native_turn_id,t.status].join('/')===
    [proof.original.turn,proof.original.run,proof.original.nativeTurn,'completed'].join('/')));
  await shot(label+'-original-private-session');
  await back();
}
