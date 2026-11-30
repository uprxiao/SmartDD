// F38 draft workbench — deterministic, synthetic-only prototype state.
// Neither optimization nor trial dispatch calls a model, CLI, project or service.
import {defaultDraft, makeRun, scheduleLabel, settleDemo, validateDraft, workspacePath, usableAgents} from './m16-model.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
export const TRIAL_ACTIVE = new Set(['running','waiting','unknown']);
export const TRIAL_OUTCOMES = [['completed','正常完成'],['known-context','调度信息已知 · 无需问答'],['failed','执行失败'],['partial','部分成功'],['question','缺少必要业务规则'],['waiting','等待本人授权'],['unknown','结果待核对']];
export const emptyWorkbench = () => ({sessions:{},trials:[],optimizations:[],editorKey:null,editorView:'edit',trialId:null,showHistory:false});
export const SCHEDULE_SOURCE_LABEL = 'WillYou 内置定时任务';
export const FIXED_SCHEDULE_CONTEXT = '本计划唯一的正式调度入口是 WillYou 内置定时任务。调度由宿主负责，无需向用户询问定时触发方式，也不要另行创建或配置调度。';
export const TRIAL_CONTEXT = `本次是由试运行按钮即时发起的独立测试，不会创建或启用正式计划。${FIXED_SCHEDULE_CONTEXT} 只验证当前业务草稿；只有确实缺少必要业务规则时才可以请求用户澄清。`;
export const UNATTENDED_CONTEXT = `本次由 WillYou 内置调度器正式触发。${FIXED_SCHEDULE_CONTEXT} 使用已确认的业务规则继续；若缺少不可推断的必要信息，输出已完成部分及需补充规则，不自动替用户作出未确认的决定。`;
const MANUAL_PLAN_CONTEXT = `本次由用户对 WillYou 定时计划点击立即运行。${FIXED_SCHEDULE_CONTEXT} 使用现有业务规则完成本轮。`;
export const UNATTENDED_RULE = '每次只执行本轮业务。常规且低风险选择按已约定的要求自行判断并记录依据；缺少必要信息时明确报告缺口与已完成部分，不反复等待同一问题。必须由本人批准的操作仍走原审批机制，不代替本人作出授权。';
const FORK_BUSINESS_QUESTION = {text:'首次运行时，是否也需要对已有的 Fork 项目进行一轮分析？',options:[{id:'baseline-review',label:'建立基线，并分析已有项目中的重点能力',detail:'首次生成一份有价值的综述，后续再按变化增量分析。',rule:'首次运行建立基线，同时对已有 Fork 项目中的重点能力进行一轮分析；后续仅汇报新增项目和重要变化。'},{id:'baseline-only',label:'首次只建立基线，后续再增量分析',detail:'首次保留基线，从下一次运行开始汇报有意义的变化。',rule:'首次运行只建立已有 Fork 项目基线，不生成全面分析；从下一次运行起按新增项目和重要变化汇报。'}]};
const GENERAL_BUSINESS_QUESTION = {text:'最终报告需要包含哪些细节？',options:[{id:'summary',label:'优先给出简要结论和待处理项',detail:'正文保持简洁，证据按实际需要列出。',rule:'最终报告优先给出简要结论、重要证据和待处理项。'},{id:'detailed',label:'提供逐项结果、依据和处理建议',detail:'对每项执行结果给出可以核对的依据。',rule:'最终报告逐项列出执行结果、可核对依据和相应处理建议。'}]};
const businessQuestionFor = prompt => /(fork|开源项目)/i.test(prompt)?FORK_BUSINESS_QUESTION:GENERAL_BUSINESS_QUESTION;
const hasBusinessRule = (prompt,question) => question.options.some(option=>prompt.includes(option.rule))||prompt.includes(`针对“${question.text}”，用户明确的决定：`);
// Historical review links stay usable, but a known schedule fact must not default to a question.
export function defaultTrialOutcome(scenario,hasTrial=false) {
  if(hasTrial)return 'completed';
  if(scenario==='prompt-trial-question')return 'known-context';
  return scenario==='prompt-trial-business-question'?'question':'completed';
}
export const samplePrompt = '我希望每天分析示例 GitHub 账号 Fork 的开源项目，对照当前 WillYou 项目已有功能，找出值得借鉴的技术。重点关注多 Agent 协作、软件开发、自动测试和前端设计，后续希望基于稳定的 Agent 基座构建数字员工团队。请给出有价值的发现和建议，不要直接修改代码。';
export const exampleDraft = projects => ({...defaultDraft(projects),name:'每日开源项目分析 · WillYou',prompt:samplePrompt,schedule:{...defaultDraft(projects).schedule,type:'daily',time:'10:00'},destination:'reuse'});

export function createDraftSession(state,key,draft,plan=null,view='edit') {
  if(state.sessions[key])throw Error('草稿身份已存在');
  const session={key,id:plan?.id??null,baseRevision:plan?.revision??null,priorTier:plan?.permission??'ask',draft:clone(draft),publishedPlanId:null,adoptedTrialId:null};
  return {...state,sessions:{...state.sessions,[key]:session},editorKey:key,editorView:view,trialId:null};
}
export function resumeDraftSession(state,key,view='edit') {
  const session=state.sessions[key];
  return !session||session.publishedPlanId?state:{...state,editorKey:key,editorView:view,trialId:null};
}
export function updateDraftSession(state,key,update) {
  const session=state.sessions[key];if(!session||session.publishedPlanId)return state;
  const next=typeof update==='function'?update(session.draft):{...session.draft,...update};
  return {...state,sessions:{...state.sessions,[key]:{...session,draft:next}}};
}
export function closeDraftSession(state,keep=false) {
  const key=state.editorKey;if(!key)return state;
  const sessions={...state.sessions};if(!keep&&!state.trials.some(run=>run.draftKey===key)&&!(state.optimizations??[]).some(run=>run.draftKey===key))delete sessions[key];
  return {...state,sessions,editorKey:null,editorView:'edit'};
}
export const openTrialHistory = state => ({...state,showHistory:true,trialId:null,editorKey:null});
export const leaveTrialHistory = state => ({...state,showHistory:false,trialId:null});
export const openTrialRecord = (state,id) => state.trials.some(run=>run.id===id)?({...state,showHistory:true,trialId:id,editorKey:null}):state;
export const trialsForDraft = (state,key) => state.trials.filter(run=>run.draftKey===key);
export const pendingDrafts = state => Object.values(state.sessions).filter(s=>!s.publishedPlanId);
export const latestTrial = (state,key) => trialsForDraft(state,key)[0]??null;
export const currentDraft = state => state.editorKey?state.sessions[state.editorKey]??null:null;

// The literal Markdown and execution-relevant selections are the test identity.
// Changing only a title, calendar time, grace or notification preference does not invalidate a run.
export function executionSignature(draft,projects) {
  return JSON.stringify([draft.prompt,draft.projectId,draft.dirId,workspacePath(draft,projects),draft.standaloneMode,draft.localPath,draft.workspace,draft.workspace==='existing'?null:draft.branch,draft.destination,draft.taskId,draft.boundTask,draft.agent,draft.model,draft.effort,draft.permission,!!draft.delegation,!!draft.retrySafeGit]);
}
export function optimizationSignature(draft,projects) {
  return JSON.stringify([executionSignature(draft,projects),draft.name,scheduleLabel(draft.schedule),draft.schedule.zone]);
}
export const optimizationAgents=()=>usableAgents.filter(a=>a.tool==='claude');
export function recommendedOptimizer(draft,agents=optimizationAgents()){
  const agent=agents.find(a=>a.id===draft.agent)??agents[0];if(!agent)return null;
  const model=agent.models.find(m=>/sonnet/i.test(m.id))??agent.models[0];
  return {agent:agent.id,model:model?.id,effort:model?.defaultEffort??agent.defaultEffort??''};
}
export function optimizationSnapshot(draft,projects,id,optimizer=recommendedOptimizer(draft)) {
  return {id,optimizer:optimizer?clone(optimizer):null,original:draft.prompt,signature:optimizationSignature(draft,projects),context:{name:draft.name,project:projects.find(p=>p.id===draft.projectId)?.name??'未关联项目',directory:workspacePath(draft,projects),agent:draft.agent,model:draft.model,effort:draft.effort,frequency:scheduleLabel(draft.schedule),delegation:!!draft.delegation}};
}
export function optimizationCandidate(snapshot,feedback=[]) {
  const original=snapshot.original;
  const isFork=/(fork|开源项目)/i.test(original)&&/willyou/i.test(original);
  const lines=[
    '# 任务目标',isFork?'每天发现值得 WillYou 借鉴的 Fork 项目更新并给出研发建议。':snapshot.context.name||'完成本次定时任务。',
    '## 原始任务要求',original,
    '## 执行与输出',...(isFork?['- 核对新增与重要更新，对照当前实现去重，提供项目、证据、建议与优先级。']:['- 按原要求完成必要步骤，提供可核对结果，不增加无关操作。']),
    '- 报告完成项、失败原因与待核对项；没有变化时如实说明。',
    '## 无人值守执行规则',UNATTENDED_RULE
  ];
  if(feedback.length)lines.push('## 用户补充要求',...feedback.map(text=>`- ${text}`));
  return {markdown:lines.join('\n\n'),changes:['把任务目标、执行范围和步骤分开，保留原始要求。','补充明确的最终输出、失败与未知结果处理规则。','补充无人值守的业务判断规则；WillYou 固定调度信息由宿主提供，无需写入提示词。',...(isFork?['增加对照当前项目、增量调研及去重要求。']:[]),...(feedback.length?['已纳入用户本次追加的要求。']:[])],round:feedback.length+1};
}

export function validateTrialDraft(draft,projects,tasks,now=Date.now()) {
  // A manual trial validates the executable draft, not the future calendar.
  const baseline=defaultDraft(projects,now);
  return validateDraft({...draft,schedule:baseline.schedule,grace:baseline.grace,ended:false},projects,tasks,now);
}
export function trialEnvironments(draft,projects) {
  const dir=projects.find(p=>p.id===draft.projectId)?.dirs?.find(d=>d.id===draft.dirId);
  const bound=!!draft.cwd&&(draft.destination==='existing'||draft.destination==='reuse'&&draft.boundTask);
  const currentPath=bound?draft.cwd:dir?.path??(draft.standaloneMode==='local'?draft.localPath:'由系统分配独立测试目录');
  const options=[{id:'current',label:draft.projectId?'项目现有目录':draft.standaloneMode==='local'?'选定本机目录':'系统独立测试目录',path:currentPath,description:'与正式项目共享文件时，测试可能产生实际文件或外部操作。'}];
  if(dir?.vcs==='Git')options.push({id:'worktree',label:'独立 Git Worktree',path:'~/.willyou/worktrees/试运行-<独立身份>',description:'使用独立工作树，不复用正式计划的工作树；外部服务仍使用原有授权。'});
  const defaultId=options.length>1&&(draft.workspace!=='existing'||bound&&String(draft.cwd).includes('worktrees'))?'worktree':'current';
  return {options,defaultId};
}
const evt=(kind,label,detail,at)=>({kind,label,detail,at});
function trialReceipts(status) {
  const ok={label:'读取示例项目资料',status:'succeeded',detail:'合成数据读取完成'}, work={label:'对照当前项目能力',status:'succeeded',detail:'合成对照完成'}, report={label:'整理建议报告',status:'succeeded',detail:'合成最终回复已记录'};
  if(status==='completed')return [ok,work,report];
  if(status==='partial')return [ok,work,{label:'核对第三个示例来源',status:'failed',detail:'模拟来源请求失败 · 退出码 1'}];
  if(status==='failed')return [{label:'读取示例项目资料',status:'failed',detail:'模拟来源请求失败 · 退出码 1'}];
  if(status==='unknown')return [{label:'读取示例项目资料',status:'unconfirmed',detail:'模拟未收到终态回执'}];
  if(status==='waiting')return [{label:'读取示例项目资料',status:'waiting',detail:'模拟等待本人批准'}];
  return [{label:'读取示例项目资料',status:status==='stopped'?'stopped':'running',detail:status==='stopped'?'试运行已停止（合成）':'正在执行（合成）'}];
}
function trialResult(run,status) {
  if(status==='completed')return {
    kind:'final',summary:'示例：两项可以优先验证的技术建议，一项待继续观察。',
    markdown:[
      '**试运行报告（原型合成示例）**',
      '本次仅演示执行与结果展示，不表示已读取 GitHub 或实际项目源码。',
      '**今日发现**',
      '- 示例项目 A：多 Agent 角色分工与任务验收；建议先验证现有委派机制能否复用。',
      '- 示例项目 B：前端设计审查与自动测试；建议作为项目工作模板候选。',
      '**下一步**','- 高优先级：对照已有能力，列出最小可行的验证任务。','- 待观察：持续跟踪示例项目变化，避免重复推荐。',
      '**完成情况**','已完成合成执行步骤；正式运行前由你判断这样的结果是否符合预期。',...(run.questionCount||run.approvalCount?['本轮发生了人工干预，尚不能证明可以无人值守。']:[])
    ],artifacts:[{name:'试运行分析报告.md',path:'试运行成果/分析报告.md',text:'合成示例文件\n\n两项演示建议：多 Agent 协作、前端设计与测试。\n未读取、创建或修改任何实际文件。'}]
  };
  if(status==='partial')return {kind:'partial',markdown:['**本次试运行部分完成（合成）**','- 示例项目 A 和 B 已整理。','- 第三个示例来源访问失败，尚未取得完整汇报。','请调整提示词的失败处理要求，或核对来源后重新试运行。'],artifacts:[]};
  return null;
}
export function startTrialRun(state,key,{id,environment,outcome='completed',now=Date.now(),projects=[],tasks=[]}) {
  const session=state.sessions[key];if(!session||session.publishedPlanId)return {state,error:'当前草稿不可用'};
  if(state.trials.some(run=>run.id===id))return {state,error:'试运行身份已存在'};
  if(state.trials.some(run=>run.draftKey===key&&TRIAL_ACTIVE.has(run.status)))return {state,error:'当前草稿已有未收口的试运行，请先查看原记录'};
  const error=validateTrialDraft(session.draft,projects,tasks,now);if(error)return {state,error};
  const config=trialEnvironments(session.draft,projects),option=config.options.find(o=>o.id===environment);
  if(!option||!TRIAL_OUTCOMES.some(([key])=>key===outcome))return {state,error:'请选择可用的试运行配置'};
  const snapshot=clone(session.draft);
  // Even for a bound/continuous plan, a trial is a new and independent task.
  const isolated={...snapshot,id:session.id??key,destination:'new',taskId:'',boundTask:null,cwd:null,workspace:'existing'};
  const base=makeRun(isolated,id,'trial',now,'running',now,projects);
  const run={...base,id,planId:session.id,draftKey:key,purpose:'trial',taskId:`demo-trial-task-${id}`,turnId:`demo-trial-turn-${id}`,snapshot,signature:executionSignature(snapshot,projects),trialNumber:trialsForDraft(state,key).length+1,environment,
    cwd:environment==='worktree'?`~/.willyou/worktrees/试运行-${id}`:option.path==='由系统分配独立测试目录'?`~/.willyou/试运行/${id}`:option.path,
    branch:environment==='worktree'?`willyou/trial-${id}`:null,baseCommit:environment==='worktree'?'合成基准提交':null,
    scheduleSource:'willyou',runtimeContext:TRIAL_CONTEXT,autoOutcome:outcome,readyAt:now+1800,questionCount:0,approvalCount:0,awaiting:null,question:null,answer:null,decisionApplied:false,receipts:trialReceipts('running'),
    previewRecord:{events:[evt('start','独立试运行任务已受理','使用草稿快照与所选 Agent（合成）',now),evt('work','WillYou 固定调度上下文',TRIAL_CONTEXT,now),evt('work','开始执行提示词','不进入正式计划，也不复用正式绑定会话（合成）',now)],result:null}};
  return{state:{...state,editorKey:null,trialId:id,showHistory:true,trials:[run,...state.trials]},run,error:''};
}
export function settleTrialRun(state,id,requested,now=Date.now()) {
  const run=state.trials.find(r=>r.id===id);if(!run||!TRIAL_ACTIVE.has(run.status))return state;
  if(requested==='known-context'&&run.status!=='running')return state;
  const question=requested==='question'?businessQuestionFor(run.snapshot.prompt):null;
  if(run.status==='running'&&(requested==='known-context'||question&&hasBusinessRule(run.snapshot.prompt,question))){
    const label=requested==='known-context'?'已自动应用固定调度信息':'已按草稿中的业务规则继续';
    if(run.previewRecord.events.some(event=>event.label===label))return state;
    const detail=requested==='known-context'?'WillYou 是唯一正式触发入口，已知信息由宿主提供，不生成用户问答。':'已找到明确的业务决定，无需重复询问。';
    const next={...run,readyAt:now+800,autoOutcome:'completed',previewRecord:{...run.previewRecord,events:[...run.previewRecord.events,evt('work',label,detail,now)]}};
    return {...state,trials:state.trials.map(r=>r.id===id?next:r)};
  }
  const allowed=run.status==='unknown'?['failed']:run.status==='waiting'?['running','stopped','failed']:['completed','partial','failed','waiting','question','unknown','stopped'];
  if(!allowed.includes(requested)||run.awaiting==='question'&&requested==='running')return state;
  const status=requested==='question'?'waiting':requested;
  const reason=requested==='question'?'模拟：Agent 提出了业务澄清问题':({completed:'',partial:'模拟：2 项工具成功，1 项失败',failed:run.awaiting==='question'?'模拟：未取得必要回答，试运行未完成':'模拟：示例来源请求失败，未取得最终回复',waiting:'模拟：等待本人授权',unknown:'模拟：提交结果未确认，需要核对原回执',stopped:'试运行已停止（合成）',running:''})[status];
  const next={...run,status,reason,finishedAt:TRIAL_ACTIVE.has(status)?null:now,readyAt:status==='running'?now+1000:null,autoOutcome:status==='running'?'completed':null,
    awaiting:requested==='question'?'question':requested==='waiting'?'approval':null,question:requested==='question'?clone(question):run.question,questionCount:run.questionCount+(requested==='question'?1:0),approvalCount:run.approvalCount+(requested==='waiting'?1:0),
    receipts:requested==='question'?[{label:'Agent 请求业务澄清',status:'waiting',detail:'等待用户回答（合成）'}]:trialReceipts(status),previewRecord:{events:[...run.previewRecord.events,evt(status==='completed'?'done':status==='failed'||status==='partial'?'error':status==='unknown'||status==='waiting'?'warn':status==='stopped'?'stop':'work',requested==='question'?'Agent 请求澄清（AskUserQuestion）':status==='completed'?'本次试运行已完成':status==='running'?'原试运行继续':({'failed':'本次试运行失败','partial':'部分操作未完成','waiting':'等待本人授权','unknown':'回执待核对','stopped':'用户停止本次试运行'})[status],reason||'合成回执已记录',now)],result:trialResult(run,status)}};
  return {...state,trials:state.trials.map(r=>r.id===id?next:r)};
}
export function answerTrialQuestion(state,id,answer,now=Date.now()) {
  const run=state.trials.find(r=>r.id===id);if(!run||run.status!=='waiting'||run.awaiting!=='question'||!run.question)return state;
  const option=run.question.options.find(o=>o.id===answer?.id);
  const text=option?.label??(answer?.id==='custom'?String(answer.text??'').trim():'');if(!text)return state;
  const rule=option?.rule??`针对“${run.question.text}”，用户明确的决定：${text}。只在该规则的适用范围内执行；不得自行扩大授权。`;
  const next={...run,answer:{id:answer.id,text,rule},status:'running',reason:'',awaiting:null,readyAt:now+1000,autoOutcome:'completed',receipts:trialReceipts('running'),previewRecord:{events:[...run.previewRecord.events,evt('work','用户回答了本次试运行问题',text,now)],result:null}};
  return {...state,trials:state.trials.map(r=>r.id===id?next:r)};
}
export function applyTrialDecision(state,id) {
  const run=state.trials.find(r=>r.id===id),session=run&&state.sessions[run.draftKey];
  if(!run?.answer||run.decisionApplied||!session||session.publishedPlanId||TRIAL_ACTIVE.has(run.status))return state;
  const rule=run.answer.rule;
  const prompt=session.draft.prompt.includes(rule)?session.draft.prompt:`${session.draft.prompt.trimEnd()}\n\n## 本次试运行确认的执行规则\n${rule}`;
  const updated=updateDraftSession(state,run.draftKey,{prompt});
  return {...updated,trials:updated.trials.map(r=>r.id===id?{...r,decisionApplied:true}:r)};
}
export function trialIsCurrent(run,session,projects) {
  return !!run&&!!session&&run.signature===executionSignature(session.draft,projects);
}
export function canAdoptTrial(run,session,projects,plans,trials=[]) {
  if(!run||!session||session.publishedPlanId||run.status!=='completed'||run.questionCount>0||run.approvalCount>0||!trialIsCurrent(run,session,projects))return false;
  const recent=trials.find(r=>r.draftKey===session.key);
  if(recent&&recent.id!==run.id||trials.some(r=>r.draftKey===session.key&&TRIAL_ACTIVE.has(r.status)))return false;
  const prior=session.id?plans.find(p=>p.id===session.id):null;
  return !session.id||!!prior&&!prior.archived&&prior.revision===session.baseRevision;
}
export function markDraftPublished(state,key,planId,trialId=null) {
  const session=state.sessions[key];if(!session)return state;
  return {...state,editorKey:null,trialId:null,showHistory:false,sessions:{...state.sessions,[key]:{...session,publishedPlanId:planId,adoptedTrialId:trialId}}};
}

// The scheduler identity is a host fact, not an editable prompt or potential
// user question. Record it before the simulated agent executes the plan.
export function attachPlanExecutionContext(data,id,now=Date.now()) {
  const run=data.runs.find(r=>r.id===id);if(!run||run.status!=='running'||!run.taskId||!run.turnId||run.runtimeContext)return data;
  const context=run.trigger==='scheduled'?UNATTENDED_CONTEXT:MANUAL_PLAN_CONTEXT;
  const at=Math.max(now,run.startedAt??now),record=run.previewRecord??{events:[],result:null};
  const next={...run,scheduleSource:'willyou',runtimeContext:context,previewRecord:{...record,events:[...record.events,evt('work','WillYou 固定调度上下文',context,at)]}};
  return {...data,runs:data.runs.map(r=>r.id===id?next:r)};
}

// Only genuinely missing business rules can lead to a clarification scenario.
// Formal execution never exposes an interactive choice about scheduling.
export function simulateUnattendedQuestion(data,id,now=Date.now(),resolved=false) {
  const run=data.runs.find(r=>r.id===id);if(!run||run.trigger!=='scheduled'||run.status!=='running')return data;
  const contextual=attachPlanExecutionContext(data,id,now),current=contextual.runs.find(r=>r.id===id);
  const at=Math.max(now,run.startedAt??now);
  const question=businessQuestionFor(current.prompt),canContinue=resolved||hasBusinessRule(current.prompt,question),reason=`需补充执行规则：${question.text} 本轮未自动代答，保留已有记录并结束；请通过试运行明确业务规则。`;
  const closed=settleDemo(contextual,id,canContinue?'completed':'failed',at+1000);
  const events=[...(current.previewRecord?.events??[]),evt('warn','Agent 请求业务澄清（AskUserQuestion）',question.text,at),evt('work','核对已确认的业务规则',canContinue?'合成演示：已有适用的业务规则，同一轮按规则继续。':'合成演示：没有足够的已确认规则，不能替用户猜测。',at)];
  return {...closed,hint:canContinue?'无人值守演示：按已确认业务规则继续，同一轮获得最终结果（合成）':'无人值守演示：缺少必要业务规则，已保留结果与原因（合成）',runs:closed.runs.map(r=>r.id===id?{...r,reason:canContinue?'':reason,previewRecord:{events:[...events,evt(canContinue?'done':'error',canContinue?'本轮继续执行并取得终态回执':'本轮需补充规则',canContinue?'合成最终回复已确认；没有新建任务或代替用户授权。':reason,at+1000)],result:canContinue?r.previewRecord?.result??trialResult(current,'completed'):current.previewRecord?.result??{kind:'partial',markdown:['**本轮未完成（合成）**','已保留执行过程；没有已确认的最终业务结果。','需补充执行规则后再进行独立试跑。'],artifacts:[]}}}:r)};
}
