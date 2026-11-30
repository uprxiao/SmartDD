import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultDraft, saveDraft, launchDemo, validateDraft, taskConfig } from '../src/m16-model.mjs';
import {
  FIXED_SCHEDULE_CONTEXT, TRIAL_CONTEXT, UNATTENDED_CONTEXT, UNATTENDED_RULE, defaultTrialOutcome, attachPlanExecutionContext, exampleDraft, emptyWorkbench,
  createDraftSession, updateDraftSession, closeDraftSession, resumeDraftSession, pendingDrafts,
  executionSignature, optimizationSignature, optimizationSnapshot, optimizationCandidate, recommendedOptimizer,
  validateTrialDraft, trialEnvironments, startTrialRun, settleTrialRun, answerTrialQuestion,
  applyTrialDecision, trialIsCurrent, canAdoptTrial, markDraftPublished, simulateUnattendedQuestion
} from '../src/m16-trial-model.mjs';

const now=Date.parse('2026-11-30T02:00:00Z');
const projects=[{id:'smartdd',name:'WillYou',dirs:[{id:'git',path:'/example/WillYou',isDefault:true,available:true,vcs:'Git'}]},{id:'ais',name:'AIS',dirs:[{id:'svn',path:'/example/AIS',isDefault:true,available:true,vcs:'SVN'}]}];
const task={id:'original-task',project:'smartdd',dirId:'git',cwd:'/example/WillYou',runner:'codex',model:'gpt-6.2-sol',permission:'ask',effort:'中等'};
const tasks=[task];
const draft=()=>({...exampleDraft(projects),schedule:{...defaultDraft(projects,now).schedule,type:'daily',time:'10:00',zone:'Asia/Shanghai'}});
const start=(state,id,environment='current',outcome='completed')=>startTrialRun(state,'draft',{id,environment,outcome,now,projects,tasks});
const session=(value=draft(),plan=null)=>createDraftSession(emptyWorkbench(),'draft',value,plan);
const settle=(state,id,status)=>settleTrialRun(state,id,status,now+2000);

test('optimization keeps the original and requires explicit application; feedback extends the candidate',()=>{
  const original=draft(),state=session(original),snapshot=optimizationSnapshot(original,projects,'opt');
  const first=optimizationCandidate(snapshot),second=optimizationCandidate(snapshot,['只报告新增发现']);
  assert.ok(first.markdown.includes(original.prompt));
  assert.ok(first.markdown.includes(UNATTENDED_RULE));
  assert.ok(!first.markdown.includes(FIXED_SCHEDULE_CONTEXT),'fixed scheduling facts are supplied by the host, not the user prompt');
  assert.ok(second.markdown.includes('只报告新增发现'));
  assert.equal(second.round,2);
  assert.equal(state.sessions.draft.draft.prompt,original.prompt);
  assert.equal(updateDraftSession(state,'draft',{prompt:second.markdown}).sessions.draft.draft.prompt,second.markdown);
  assert.ok(optimizationCandidate(optimizationSnapshot({...original,prompt:'整理采购清单'},projects,'other')).markdown.includes('整理采购清单'));
});

test('optimizer recommends an independent Sonnet without changing the formal Opus model',()=>{
  const original={...draft(),agent:'cc-sub',model:'opus',effort:'高'};
  const choice=recommendedOptimizer(original),snapshot=optimizationSnapshot(original,projects,'new',choice);
  assert.equal(choice.agent,'cc-sub');assert.equal(choice.model,'sonnet');assert.equal(snapshot.optimizer.model,'sonnet');
  assert.equal(snapshot.context.model,'opus');assert.equal(original.model,'opus');assert.equal(original.effort,'高');
  assert.equal(recommendedOptimizer(original,[]),null);
});

test('only execution settings invalidate trial matching; optimizer additionally tracks plan context',()=>{
  const value=draft(),calendar={...value,name:'新名称',grace:0,successNotify:true,enabled:false,schedule:{...value.schedule,time:'11:00'}};
  assert.equal(executionSignature(calendar,projects),executionSignature(value,projects));
  assert.notEqual(optimizationSignature(calendar,projects),optimizationSignature(value,projects));
  for(const patch of [{prompt:'新增要求'},{model:'different'},{permission:'full'},{destination:'new'},{delegation:true},{dirId:'changed'},{workspace:'dedicated'}]){
    assert.notEqual(executionSignature({...value,...patch},projects),executionSignature(value,projects));
  }
});

test('new trial has independent frozen identity and does not insert an official plan or run',()=>{
  const plans=[],runs=[],current=session();
  const result=start(current,'trial-1','worktree');
  assert.equal(result.error,'');
  assert.equal(result.run.planId,null);
  assert.equal(result.run.purpose,'trial');
  assert.equal(result.run.trigger,'trial');
  assert.equal(result.run.taskId,'demo-trial-task-trial-1');
  assert.equal(result.run.scheduleSource,'willyou');
  assert.equal(result.run.runtimeContext,TRIAL_CONTEXT);
  assert.ok(result.run.previewRecord.events.some(event=>event.detail===TRIAL_CONTEXT));
  assert.equal(result.run.cwd,'~/.willyou/worktrees/试运行-trial-1');
  assert.deepEqual(plans,[]);assert.deepEqual(runs,[]);
  const changed=updateDraftSession(result.state,'draft',{prompt:'改变提示词'});
  assert.equal(result.run.snapshot.prompt,current.sessions.draft.draft.prompt);
  assert.equal(changed.trials[0].snapshot.prompt,current.sessions.draft.draft.prompt);
  assert.equal(trialIsCurrent(changed.trials[0],changed.sessions.draft,projects),false);
});

test('editing a bound existing plan keeps its task and revision intact during trial',()=>{
  const original=saveDraft({...draft(),...taskConfig(task,projects),destination:'existing',taskId:task.id},'p',null,now);
  const current=session(original,original),result=start(current,'trial-bound');
  assert.equal(result.error,'');
  assert.equal(result.run.planId,'p');
  assert.notEqual(result.run.taskId,task.id);
  assert.equal(result.run.cwd,task.cwd);
  assert.equal(result.run.snapshot.boundTask,task.id);
  assert.equal(original.revision,1);assert.equal(original.boundTask,task.id);
  assert.deepEqual(current.sessions.draft.draft,original);
  const completed=settle(result.state,'trial-bound','completed');
  assert.ok(canAdoptTrial(completed.trials[0],completed.sessions.draft,projects,[original],completed.trials));
  assert.equal(canAdoptTrial(completed.trials[0],completed.sessions.draft,projects,[{...original,revision:2}],completed.trials),false);
});

test('every trial has a new task and a pending trial prevents duplicates or premature enabling',()=>{
  const one=start(session(),'first');
  const blocked=start(one.state,'second');
  assert.notEqual(blocked.error,'');assert.equal(blocked.state,one.state);
  const complete=settle(one.state,'first','completed');
  const two=start(complete,'second');
  assert.equal(two.error,'');
  assert.notEqual(two.run.taskId,one.run.taskId);
  assert.equal(two.run.trialNumber,2);
  assert.equal(canAdoptTrial(complete.trials[0],two.state.sessions.draft,projects,[],two.state.trials),false);
  const failed=settle(two.state,'second','failed');
  assert.equal(canAdoptTrial(failed.trials[1],failed.sessions.draft,projects,[],failed.trials),false);
});

test('normal completion with current configuration can be adopted only with a separate publish action',()=>{
  const first=start(session(),'first');
  assert.equal(canAdoptTrial(first.run,first.state.sessions.draft,projects,[]),false);
  let complete=settle(first.state,'first','completed');
  assert.equal(complete.trials[0].previewRecord.result.kind,'final');
  assert.equal(complete.sessions.draft.publishedPlanId,null);
  assert.ok(canAdoptTrial(complete.trials[0],complete.sessions.draft,projects,[],complete.trials));
  const changed=updateDraftSession(complete,'draft',{permission:'full'});
  assert.equal(canAdoptTrial(changed.trials[0],changed.sessions.draft,projects,[]),false);
  const unchangedRecords=complete.trials;
  complete=markDraftPublished(complete,'draft','new-plan','first');
  assert.deepEqual(complete.trials,unchangedRecords);
  assert.equal(complete.sessions.draft.publishedPlanId,'new-plan');
  assert.equal(complete.sessions.draft.adoptedTrialId,'first');
  assert.equal(pendingDrafts(complete).length,0);
  assert.equal(canAdoptTrial(complete.trials[0],complete.sessions.draft,projects,[]),false);
});

test('the old scheduler-question review link now completes with the fixed WillYou context and no user question',()=>{
  assert.equal(defaultTrialOutcome('prompt-trial-question'),'known-context');
  assert.equal(defaultTrialOutcome('prompt-trial'),'completed');
  assert.equal(defaultTrialOutcome('prompt-trial-business-question'),'question');
  assert.equal(defaultTrialOutcome('prompt-trial-question',true),'completed');
  const original=session(),before=start(original,'known','current',defaultTrialOutcome('prompt-trial-question'));
  assert.equal(before.run.scheduleSource,'willyou');
  assert.ok(before.run.runtimeContext.includes(FIXED_SCHEDULE_CONTEXT));
  assert.equal(before.run.snapshot.prompt,original.sessions.draft.draft.prompt);
  const handled=settle(before.state,'known','known-context'),run=handled.trials[0];
  assert.equal(run.status,'running');assert.equal(run.awaiting,null);assert.equal(run.questionCount,0);assert.equal(run.approvalCount,0);
  assert.equal(run.question,null);assert.equal(run.answer,null);assert.equal(run.autoOutcome,'completed');
  assert.equal(run.taskId,before.run.taskId);assert.equal(run.turnId,before.run.turnId);
  assert.ok(run.previewRecord.events.some(event=>event.label==='已自动应用固定调度信息'));
  assert.equal(settle(handled,'known','known-context'),handled);
  const done=settle(handled,'known','completed');
  assert.ok(canAdoptTrial(done.trials[0],done.sessions.draft,projects,[],done.trials));
  assert.equal(done.sessions.draft.draft.prompt,original.sessions.draft.draft.prompt);
  assert.equal(answerTrialQuestion(done,'known',{id:'willyou'}),done);
  assert.equal(applyTrialDecision(done,'known'),done);
});

for(const stateName of ['failed','partial','unknown','waiting','stopped']){
  test(`trial ${stateName} is not a passing unattended result`,()=>{
    const first=start(session(),'first');
    const current=settle(first.state,'first',stateName);
    assert.equal(current.trials[0].status,stateName);
    assert.equal(canAdoptTrial(current.trials[0],current.sessions.draft,projects,[]),false);
    if(stateName==='partial')assert.ok(current.trials[0].receipts.some(r=>r.status==='failed'));
    if(stateName==='unknown')assert.notEqual(start(current,'again').error,'');
    if(stateName==='waiting'){
      assert.equal(current.trials[0].awaiting,'approval');
      assert.equal(current.trials[0].approvalCount,1);
      assert.equal(answerTrialQuestion(current,'first',{id:'baseline-review'}),current);
      const resumed=settle(current,'first','running');
      const done=settle(resumed,'first','completed');
      assert.equal(canAdoptTrial(done.trials[0],done.sessions.draft,projects,[]),false);
    }
  });
}

test('only a missing business rule is clarified, the same trial resumes, and a confirmed rule is not asked again',()=>{
  const initial=start(session(),'first','current','question');
  const question=settle(initial.state,'first','question');
  assert.equal(question.trials[0].status,'waiting');
  assert.equal(question.trials[0].awaiting,'question');
  assert.equal(question.trials[0].questionCount,1);
  assert.equal(question.trials[0].answer,null);
  assert.ok(question.trials[0].question.text.includes('已有的 Fork'));
  assert.ok(question.trials[0].question.options.every(option=>!['willyou','external','both'].includes(option.id)));
  assert.equal(answerTrialQuestion(question,'first',{id:'willyou'}),question,'old scheduling choices cannot answer a business question');
  assert.equal(answerTrialQuestion(question,'first',{id:'custom',text:'  '}),question);
  assert.equal(settle(question,'first','running'),question);
  const custom=answerTrialQuestion(question,'first',{id:'custom',text:'首次分析已有项目中的重点能力'},now+3000);
  assert.ok(custom.trials[0].answer.rule.includes('首次分析已有项目中的重点能力'));
  const chosen=question.trials[0].question.options.find(option=>option.id==='baseline-review');
  const answered=answerTrialQuestion(question,'first',{id:chosen.id},now+3000);
  assert.equal(answered.trials[0].taskId,initial.run.taskId);
  assert.equal(answered.trials[0].turnId,initial.run.turnId);
  assert.equal(answered.trials[0].answer.rule,chosen.rule);
  assert.equal(answered.sessions.draft.draft.prompt,draft().prompt);
  const completed=settleTrialRun(answered,'first','completed',now+4000);
  assert.equal(canAdoptTrial(completed.trials[0],completed.sessions.draft,projects,[]),false);
  const applied=applyTrialDecision(completed,'first');
  assert.ok(applied.sessions.draft.draft.prompt.includes(chosen.rule));
  assert.equal(applied.trials[0].snapshot.prompt,draft().prompt);
  assert.equal(trialIsCurrent(applied.trials[0],applied.sessions.draft,projects),false);
  assert.equal(applyTrialDecision(applied,'first'),applied);
  const retest=start(applied,'second','current','question');
  const known=settle(retest.state,'second','question');
  assert.equal(known.trials[0].status,'running');assert.equal(known.trials[0].question,null);
  assert.ok(known.trials[0].previewRecord.events.some(event=>event.label==='已按草稿中的业务规则继续'));
  const done=settle(known,'second','completed');
  assert.equal(done.trials[0].questionCount,0);
  assert.equal(done.trials[0].approvalCount,0);
  assert.ok(canAdoptTrial(done.trials[0],done.sessions.draft,projects,[],done.trials));
});

test('the generic business fixture does not reuse the fork or scheduler questions',()=>{
  const value={...draft(),prompt:'整理采购报告。'};
  const first=start(session(value),'generic','current','question');
  const current=settle(first.state,'generic','question');
  assert.equal(current.trials[0].question.text,'最终报告需要包含哪些细节？');
  assert.ok(current.trials[0].question.options.some(option=>option.id==='summary'));
  assert.equal(answerTrialQuestion(current,'generic',{id:'baseline-review'}),current);
});

test('closing and reopening drafts preserves test history, without a phantom formal plan',()=>{
  const unsaved=session();
  assert.equal(pendingDrafts(closeDraftSession(unsaved)).length,0);
  assert.equal(pendingDrafts(closeDraftSession(unsaved,true)).length,1);
  const running=start(unsaved,'first');
  const edited=resumeDraftSession(running.state,'draft');
  const closed=closeDraftSession(edited);
  assert.equal(pendingDrafts(closed).length,1);
  assert.equal(closed.trials[0].id,'first');
  assert.equal(resumeDraftSession(closed,'draft').editorKey,'draft');
});

test('trial validates the current executable configuration separately from future calendar',()=>{
  const invalid={...draft(),schedule:{...draft().schedule,type:'cron',cron:'99 99 xxx'}};
  assert.notEqual(validateDraft(invalid,projects,tasks,now),'');
  assert.equal(validateTrialDraft(invalid,projects,tasks,now),'');
  assert.equal(start(session(invalid),'first').error,'');
  assert.notEqual(validateTrialDraft({...invalid,prompt:''},projects,tasks,now),'');
  assert.equal(trialEnvironments({...draft(),projectId:'ais',dirId:'svn'},projects).options.length,1);
  assert.notEqual(start(session({...draft(),projectId:'ais',dirId:'svn'}),'first','worktree').error,'');
});

test('formal scheduled and immediate runs get fixed WillYou context before execution, without changing the prompt',()=>{
  const plan=saveDraft(draft(),'formal',null,now);
  const data={plans:[plan],runs:[],notifications:[]};
  for(const trigger of ['scheduled','manual']){
    const launched=launchDemo(data,plan.id,trigger,'r-'+trigger,now,'due',projects,tasks).data;
    const original=launched.runs[0],contextual=attachPlanExecutionContext(launched,original.id,now),run=contextual.runs[0];
    assert.equal(run.scheduleSource,'willyou');assert.ok(run.runtimeContext.includes(FIXED_SCHEDULE_CONTEXT));
    assert.equal(run.prompt,original.prompt);assert.equal(run.taskId,original.taskId);assert.equal(run.turnId,original.turnId);assert.equal(run.status,'running');
    assert.deepEqual(contextual.plans,launched.plans);
    assert.equal(run.previewRecord.events.filter(event=>event.label==='WillYou 固定调度上下文').length,1);
    assert.equal(attachPlanExecutionContext(contextual,original.id,now),contextual);
    assert.equal(run.approval,null);
  }
});

test('scheduled missing business rule records context once and ends visibly without requesting a scheduling decision',()=>{
  const plan=saveDraft(draft(),'formal',null,now);
  const data={plans:[plan],runs:[],notifications:[]};
  const launch=launchDemo(data,plan.id,'scheduled','formal-run',now,'due',projects,tasks).data;
  const original=launch.runs[0];
  assert.equal(original.status,'running');
  const failed=simulateUnattendedQuestion(launch,original.id,now);
  const run=failed.runs[0];
  assert.equal(failed.runs.length,1);
  assert.equal(run.taskId,original.taskId);assert.equal(run.turnId,original.turnId);
  assert.equal(run.status,'failed');assert.ok(run.reason.includes('需补充执行规则'));assert.equal(run.approval,null);
  assert.ok(run.reason.includes('已有的 Fork'));assert.ok(!run.reason.includes('询问定时触发方式'));
  assert.equal(run.previewRecord.result.kind,'partial');
  assert.ok(run.previewRecord.events.some(e=>e.detail===UNATTENDED_CONTEXT));
  assert.equal(run.previewRecord.events.filter(e=>e.label==='WillYou 固定调度上下文').length,1);
  assert.ok(failed.notifications.some(n=>n.runId===run.id));
  assert.equal(failed.plans[0].nextAt,launch.plans[0].nextAt);
  assert.equal(simulateUnattendedQuestion(failed,run.id,now),failed);
  const continued=simulateUnattendedQuestion(launch,original.id,now,true);
  assert.equal(continued.runs.length,1);assert.equal(continued.runs[0].status,'completed');
  assert.equal(continued.runs[0].taskId,original.taskId);
  assert.equal(continued.runs[0].previewRecord.result.kind,'final');
  assert.equal(continued.runs[0].approval,null);
  const sample=settle(start(session(),'rule-example','current','question').state,'rule-example','question');
  const rule=sample.trials[0].question.options[0].rule;
  const confirmedPlan=saveDraft({...draft(),prompt:draft().prompt+'\n'+rule},'confirmed',null,now);
  const confirmedLaunch=launchDemo({plans:[confirmedPlan],runs:[],notifications:[]},confirmedPlan.id,'scheduled','confirmed-run',now,'due',projects,tasks).data;
  assert.equal(simulateUnattendedQuestion(confirmedLaunch,'confirmed-run',now).runs[0].status,'completed');
});
