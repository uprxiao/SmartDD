import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Activity,AlertCircle,ArrowLeft,ArrowRight,ArrowUpRight,CheckCircle2,ChevronRight,Circle,Clock3,FileText,GitBranch,Home,LayoutGrid,ListChecks,MessageSquare,Moon,PanelRight,Pause,Play,Plus,Search,Send,Settings2,ShieldCheck,Square,Sun,Users,Workflow,X,Bot,Lock,RefreshCw} from 'lucide-react';
import {templates,newRun,advance,allNodes,findNode,activeWorkers,confirmDecision,recordOutcome,currentAttempt,confirmPlan,patchPlan,choosePlanShape,planCheck,retry,rework,reworkTargets,reconcileUnknown,addNote,runStatus,stateNames,demoRuns,togglePause,stopRun,executionFor,inputArtifactRefs,groupNode,inspectGate,runFacts,dispatchLimitReached,runNeedsAttention} from './m17-model.mjs';
import {launchKey,sourceFor,launchSignature,launchStatusLabel,teamExecutionSnapshot} from './m17-launch.mjs';
import {baseRoles,defaultTeam,inventories,resolveConfig,effortLabel,candidatesFor,resourcePlan} from './m17-config.mjs';
import {kinds,requiresRole,workerKinds} from './m17-fixtures.mjs';
import {BasicSettings,TeamManager,LaunchTeamConfig,WorkflowEditor,Errors} from './M17ConfigurationPanels.jsx';
import './m17.css';
import {M14RecordedWorkLog} from './M14TaskArea.jsx';
import {groupEventMessages,syntheticWorkLog,workProgress,addGroupNote} from './project-group-model.mjs';

const icons={pending:Circle,queued:Clock3,running:Activity,waiting:AlertCircle,passed:CheckCircle2,failed:AlertCircle,unknown:AlertCircle,stale:RefreshCw,stopped:Square};
const labels={settings:'基础设置',templates:'工作流',editor:'编辑工作流',configure:'启动预检',roles:'团队与成员',runs:'运行记录',run:'调度工作台'};
const policies={'different-models':'严格跨模型评审','independent-sessions':'独立会话（允许同模型）'};
const emptyOverrides=()=>({roles:{},nodes:{},skillOptions:{}});
const roleName=(catalog,id)=>catalog.find(r=>r.id===id)?.name??'宿主 / 人工';
function IconFor({state,size=14}){const Icon=icons[state]??Circle;return <Icon size={size} className={'m17-state-'+state}/>}
function Pill({state,children}){return <span className={'m17-pill '+(state?'m17-pill-'+state:'')}>{children}</span>}
function runTone(run){const s=runStatus(run);return s.startsWith('需要')||s.includes('结果未知')?'waiting':s==='运行中'?'running':s.startsWith('待返工')||s.startsWith('超限')||s.startsWith('派发上限')?'failed':s.startsWith('已完成')?'passed':'pending'}
function TemplateGlyph({size=20}){return <Workflow size={size}/>}
function TemplateOutline({template,catalog}){
  return <ol className="m17-outline">{template.nodes.map((n,i)=><li key={n.id}><span className="m17-step-index">{String(i+1).padStart(2,'0')}</span><div><b>{n.name}</b><small>{kinds[n.kind]}{requiresRole(n)?' · '+roleName(catalog,n.roleId):''}</small>{n.skills&&<small>主＋辅助：{n.skills}（同一会话）</small>}{n.outputArtifact&&<small>交接：{n.outputArtifact}</small>}{n.kind==='group'&&<span className="m17-tiny-accent">运行时按已确认清单展开</span>}</div><span title={n.deps.map(d=>template.nodes.find(x=>x.id===d)?.name).join('、')}>{template.starts.includes(n.id)?'起点':n.deps.length+' 项前置'}{template.ends.includes(n.id)?' · 完成':''}</span></li>)}</ol>
}
export function TemplateDetail({template,catalog,revisions,onRevision,onUse,onDuplicate,onEdit}){
  const [tab,setTab]=useState('overview');
  const roles=[...new Set(template.nodes.filter(requiresRole).map(n=>n.roleId))];
  const old=revisions[0]?.rev!==template.rev;
  return <article className="m17-template-detail">
    <div className="m17-template-head"><div className="m17-template-icon"><TemplateGlyph size={26}/></div><div><div className="m17-kicker">{template.tag==='自定义'?'自定义工作流':'WillYou 官方候选'} · {template.rev}</div><h2>{template.name}</h2><p>{template.desc}</p></div></div>
    <div className="m17-template-actions"><button className="m17-primary" onClick={onUse}>启动工作流 <ArrowRight size={15}/></button><button onClick={onDuplicate}>复制为自定义</button>{template.tag==='自定义'&&!old&&<button onClick={onEdit}>编辑</button>}</div>
    <div className="m17-detail-metrics"><span>{template.nodes.length} 个阶段</span><span>{roles.length} 类角色</span><span>{template.nodes.some(n=>n.kind==='group')?'受控任务组':'固定骨架'}</span><span>{template.nodes.filter(n=>n.kind==='quality').length} 个质量检查</span></div>
    <nav className="m17-tabbar" aria-label="工作流详情">{[['overview','概览'],['structure','流程结构'],['roles','角色与方法'],['history','历史版本']].map(([id,label])=><button key={id} className={tab===id?'m17-selected':''} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {tab==='history'&&<section><h3>版本历史 <span>{old?'历史修订 · 只读':'当前修订'}</span></h3><label className="m17-inline-label">已保存修订<select aria-label="工作流修订" value={template.rev} onChange={e=>onRevision(e.target.value)}>{revisions.map(r=><option key={r.rev} value={r.rev}>{r.rev} · {r.name}</option>)}</select></label><p>编辑保存新修订，旧运行不变化。可使用旧的已保存定义，不需要 Bot。</p></section>}
    {tab==='overview'&&<><section><h3>它怎么工作</h3><p>工作流骨架固定，宿主推进阶段。{template.nodes.some(n=>n.kind==='group')?'任务组依据前置计划、在确认后按依赖与资源展开；':''} 必要质量关卡不可跳过。</p></section>
    <section><h3>预期交付物</h3><p>{template.outputs||'由工作流定义'}</p><p className="m17-notice">{template.nodes.some(n=>n.kind==='integrate')?'研发集成在专属工作树，验收后由用户决定是否合并，不自动发布。':'按已保存工作流的产物与验收合同交付，不自动发布。'}</p></section><section><h3>阶段概览</h3><div className="m17-flow-chips">{template.nodes.map(n=><span key={n.id} title={n.deps.map(id=>template.nodes.find(v=>v.id===id)?.name).join('、')}>{n.name}</span>)}</div><button className="m17-quiet" onClick={()=>setTab('structure')}>查看完整结构 →</button></section></>}
    {tab==='roles'&&<section><h3>角色要求</h3><div className="m17-chip-set">{roles.map(r=><span className="m17-chip" key={r}>{roleName(catalog,r)}</span>)}</div><p>不包含固定成员、账号或模型。</p><TemplateOutline template={template} catalog={catalog}/></section>}
    {tab==='structure'&&<section><h3>流程结构预览 <span>{template.nodes.length} 个阶段</span></h3><TemplateOutline template={template} catalog={catalog}/></section>}
  </article>
}

function PlanCard({run,update,onSelect,currentProfiles}){
  const group=groupNode(run),plan=run.plan,[ack,setAck]=useState(false);
  useEffect(()=>setAck(false),[plan?.revision]);
  if(!group||!plan||plan.state!=='draft')return null;
  const check=planCheck(run,currentProfiles),candidates=candidatesFor(run.configuration,group.roleId);
  const itemName=id=>plan.tickets.find(t=>t.id===id)?.name??'已移除 '+id;
  const patch=(id,fields)=>update(r=>patchPlan(r,r.plan.tickets.map(t=>t.id===id?{...t,...fields}:t)));
  const remove=id=>update(r=>patchPlan(r,r.plan.tickets.filter(t=>t.id!==id)));
  const add=()=>update(r=>patchPlan(r,[...r.plan.tickets,{id:'T-'+crypto.randomUUID().slice(0,4),name:'',instructions:'',acceptance:'',roleId:group.roleId,deps:[],memberId:''}]));
  return <article className="m17-plan-card" data-testid="m17-plan-card">
    <div className="m17-plan-head"><span className="m17-gate-label"><AlertCircle size={16}/> 待你确认 · 二次预检</span><Pill>计划 R{plan.revision}</Pill></div>
    <h2>{group.examplePlans?'研发任务计划':'任务组计划'}</h2><p>本节点给出合成分工；你可以调整任务、依赖和成员，再一次确认。当前 <b>{group.examplePlans?'未派发研发 Ticket':'未派发 Ticket'}</b>；独立前置满足的节点可先推进。</p>
    <div className="m17-plan-counts">{plan.tickets.length} 项任务 · {plan.tickets.filter(t=>!t.deps.length).length} 独立 · {plan.tickets.filter(t=>t.deps.length).length} 有前置依赖</div>
    <div className="m17-actions m17-plan-actions"><button className={plan.shape==='single'?'m17-selected':''} onClick={()=>update(r=>choosePlanShape(r,'single'))}>单任务示例</button>{group.examplePlans?.multi&&<button className={plan.shape==='multi'?'m17-selected':''} onClick={()=>update(r=>choosePlanShape(r,'multi'))}>多任务示例</button>}<button disabled={plan.tickets.length>=run.limits.maxTickets} onClick={add}><Plus size={14}/> 添加 Ticket</button></div>
    <div className="m17-plan-items m17-plan-items-compact">{plan.tickets.map(t=>{
      const info=check.resolved.find(x=>x.id===t.id);
      return <div className="m17-plan-item" key={t.id} data-ticket={t.id}>
        <div className="m17-plan-item-head"><span className="m17-ticket-tag">{t.id}</span><div><b>{t.name||'未命名任务'}</b><small>{t.deps.length?'等待 '+t.deps.map(itemName).join('、'):'独立就绪候选'}</small></div><Pill state={info?.errors.length?'failed':'running'}>{info?.resources.label??'待检查'}</Pill></div>
        <label className="m17-inline-label">拟选执行成员<select aria-label={t.id+' 执行成员'} value={t.memberId??''} onChange={e=>patch(t.id,{memberId:e.target.value})}><option value="">按组节点 / 角色默认</option>{candidates.map(m=><option key={m.id} value={m.id}>{m.name}{m.binding?' · '+m.binding.model:'（不可用）'}</option>)}</select></label>
        <small className="m17-binding-line">实际解析：{info?.binding?.name??'无可用成员'}{info?.binding?' · '+info.binding.model+' · '+effortLabel(info.binding.effort):''} · {info?.binding?.profile??'无配置'}</small>
        <details className="m17-ticket-edit"><summary>编辑任务范围、交付与依赖</summary><div className="m17-form">
          <label>任务名称<input aria-label={t.id+' 任务名称'} value={t.name} onChange={e=>patch(t.id,{name:e.target.value})}/></label>
          <label>任务指令<textarea aria-label={t.id+' 任务指令'} value={t.instructions} onChange={e=>patch(t.id,{instructions:e.target.value})}/></label>
          <label>交付要求<textarea aria-label={t.id+' 交付要求'} value={t.acceptance} onChange={e=>patch(t.id,{acceptance:e.target.value})}/></label>
          <div className="m17-deps"><b>前置 Ticket</b>{plan.tickets.filter(v=>v.id!==t.id).map(v=><label key={v.id}><input type="checkbox" aria-label={t.id+' 依赖 '+v.id} checked={t.deps.includes(v.id)} onChange={e=>patch(t.id,{deps:e.target.checked?[...t.deps,v.id]:t.deps.filter(d=>d!==v.id)})}/>{v.id} {v.name}</label>)}{t.deps.filter(d=>!plan.tickets.some(v=>v.id===d)).map(d=><button key={d} onClick={()=>patch(t.id,{deps:t.deps.filter(id=>id!==d)})}>移除悬空引用 {d}</button>)}</div>
          <button className="m17-quiet" onClick={()=>remove(t.id)}>移除 {t.id}（下游引用须显式处理）</button>
        </div></details>
      </div>
    })}</div>
    {check.warnings.length>0&&<div className="m17-notice">{check.warnings.map(w=><p key={w}>{w}</p>)}<label className="m17-switch"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>已知悉本清单实际访问及串行策略</label></div>}
    <Errors errors={check.errors} title="二次预检未通过"/>
    <div className="m17-plan-footer"><span><ShieldCheck size={15}/>{check.errors.length?'当前无法执行':'合成二次预检通过'} · 一次确认后冻结清单</span><button className="m17-primary" disabled={!!check.errors.length||!!check.warnings.length&&!ack} onClick={()=>update(r=>confirmPlan(r,plan.revision,ack,currentProfiles))}><Lock size={14}/> 确认任务计划并执行</button></div>
    <button className="m17-quiet" onClick={()=>onSelect(group.id)}>查看任务组规则 <ChevronRight size={13}/></button>
  </article>
}
function PlanSummary({run,onSelect}){
  const group=groupNode(run);
  if(!group||run.plan?.state!=='confirmed')return <div className="m17-notice">等待调度员产出候选清单，确认前不会创建研发 Ticket。</div>;
  return <div className="m17-plan-summary-card"><div className="m17-plan-head"><div><b>研发计划 R{run.plan.revision}</b><small>已确认 · 清单已冻结</small></div><Pill state={group.state}><Lock size={11}/>{run.tickets.filter(n=>n.state==='passed').length}/{run.tickets.length}</Pill></div>
    {run.tickets.map(t=><button key={t.id} className="m17-ticket-row" onClick={()=>onSelect(t.id)}><IconFor state={t.state}/><span><b>{t.ticketId} · {t.name}</b><small>{t.execution.binding.name} · {t.execution.resources.label}</small><small>{t.deps.filter(id=>id.includes('/')).length?'依赖：'+t.deps.filter(id=>id.includes('/')).map(id=>findNode(run,id)?.ticketId).join(' / '):'独立任务'}</small></span><span className={'m17-state-'+t.state}>{stateNames[t.state]}</span><ChevronRight size={13}/></button>)}
    <small>合成确认收据：{run.plan.receipt}</small></div>
}
function DecisionCard({node,run,update,onOpen}){
  const [editing,setEditing]=useState(false),[feedback,setFeedback]=useState('');
  return <article className="m17-gate-card"><div className="m17-gate-label"><AlertCircle size={16}/> 需要你 · 合成决策</div><h3>{node.name}</h3><p>{node.instructions||'请确认当前业务决定，确认后继续。'}</p><div className="m17-actions"><button className="m17-primary" onClick={()=>update(r=>confirmDecision(r,node.id,true))}>{node.id==='align'?'确认范围':'确认继续'}</button><button onClick={()=>run.teamId?setEditing(!editing):update(r=>confirmDecision(r,node.id,false))}>需要调整</button><button className="m17-quiet" onClick={onOpen}>查看关卡 <ChevronRight size={13}/></button></div>{editing&&<div className="pt-form"><label className="pt-field">反馈意见<textarea value={feedback} onChange={e=>setFeedback(e.target.value)} placeholder="说明具体需要修正的地方…"/></label><button disabled={!feedback.trim()} onClick={()=>update(r=>{let next=confirmDecision(addNote(r,'审核意见：'+feedback),node.id,false);if(node.humanGateProducerId)next=rework(next,node.id,node.humanGateProducerId);return next})}>提交意见并返工</button></div>}</article>
}
function MemberAvatar({member,size=28}){return <span className="pt-avatar" style={{'--avatar':member?.avatar?.color??'#777',width:size,height:size}}>{member?.avatar?.glyph??member?.name?.[0]??'系'}</span>}
function nodeMember(run,node){return node&&run.configuration.members.find(m=>m.id===executionFor(run,node)?.binding?.memberId)}
function TeamActivities({run,onSelect,grouped=false}) {
 const nodes=allNodes(run).filter(n=>workerKinds.has(n.kind)),active=nodes.filter(n=>n.state==='running'||n.state==='unknown'),remaining=nodes.filter(n=>n.state!=='running'&&n.state!=='unknown');
 const activePeople=new Set(active.map(n=>nodeMember(run,n)?.id).filter(Boolean)).size;
 const sorted=[...active,...remaining.filter(n=>n.state==='queued'||n.state==='waiting'),...remaining.filter(n=>!['queued','waiting'].includes(n.state))];
 if(grouped)return <div className="pt-activity pt-activity-grouped"><div className="pt-activity-heading"><b>成员与本次分工</b><span>{activePeople} 位工作中</span></div>{run.configuration.members.map(m=>{const jobs=sorted.filter(n=>nodeMember(run,n)?.id===m.id);return <section key={m.id} className="pt-member-jobs"><div className="pt-member-job-head"><MemberAvatar member={m} size={26}/><span><b>{m.name}</b><small>{m.id===run.managerId?'负责人':m.description??m.roleIds.join('、')}</small></span><small>{jobs.some(n=>n.state==='running')?'工作中':jobs.some(n=>n.state==='unknown')?'待核实':jobs.some(n=>['pending','queued','waiting','stale'].includes(n.state))?'等待':jobs.length?'已完成':'未分派'}</small></div>{jobs.map(n=><button key={n.id} onClick={()=>onSelect(n.id)} className="pt-activity-card"><span><b>{n.name}</b></span><span className={'pt-activity-status m17-state-'+n.state}><IconFor state={n.state} size={12}/>{stateNames[n.state]}</span><ChevronRight size={12}/></button>)}</section>})}</div>;
 return <div className="pt-activity"><div className="pt-activity-heading"><b>团队成员 · 本次分工</b><span>{activePeople} 位工作中 / {run.configuration.members.length} 位成员</span></div><div className="pt-activity-list">{sorted.map(n=>{const m=nodeMember(run,n);return <button key={n.id} onClick={()=>onSelect(n.id)} className="pt-activity-card"><MemberAvatar member={m}/><span><b>{m?.name??'未匹配'}</b><small>{n.name}</small></span><span className={'pt-activity-status m17-state-'+n.state}><IconFor state={n.state} size={12}/>{stateNames[n.state]}</span></button>})}</div></div>
}
export function GroupMessage({message,run,onSelect,onFocus,workTitle}){
 const m=run?.configuration.members.find(x=>x.id===message.memberId);
 const user=message.type==='user',system=message.type==='system';
 return <article className={'pt-group-message '+(user?'pt-group-user':system?'pt-group-system':'')}>
  {!system&&<MemberAvatar member={user?{name:'你',avatar:{glyph:'你',color:'#777'}}:m} size={30}/>}
  <div className="pt-group-message-body"><div className="pt-group-msg-meta"><b>{user?'你':system?'系统':m?.name??'负责人'}</b>{message.at>0&&<small>{new Date(message.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</small>}{workTitle&&<button className="pt-work-tag" onClick={()=>onFocus?.(message.workId)}>{workTitle}</button>}</div>
  <p>{message.text.split(/(@[^ 「。]+)(?= |$|「|。)/g).map((t,i)=>t.startsWith('@')?<strong className="pt-mention" key={i}>{t}</strong>:<span key={i}>{t}</span>)}</p>
  {message.handoff?.receiverId&&<details className="pt-handoff"><summary>任务交接单 · {message.handoff.input?.length??0} 项前置输入</summary><dl><dt>目标</dt><dd>{message.handoff.goal}</dd><dt>输入 / 版本</dt><dd>{message.handoff.input?.map(x=><div key={x.producerId}>{x.artifactType} · {x.version??'本次目标'}</div>)||'用户目标'}</dd><dt>输出</dt><dd>{message.handoff.output}</dd><dt>验收标准</dt><dd>{message.handoff.acceptance}</dd><dt>执行约束</dt><dd>{message.handoff.constraints}</dd><dt>验收责任人</dt><dd>{message.handoff.acceptorIds?.map(id=>run.configuration.members.find(m=>m.id===id)?.name??id).join('、')||'按冻结计划核验'}</dd><dt>返工反馈</dt><dd>{message.handoff.feedback?<>{message.handoff.feedback.reason}<small>{message.handoff.feedback.failedAttemptId}</small></>:'无'}</dd><dt>指定评审</dt><dd>{message.handoff.reviewerIds?.map(id=>run.configuration.members.find(m=>m.id===id)?.name??id).join('、')||'按冻结计划的接收/验收规则'}</dd></dl></details>}
  {message.handoff?.version&&<div className="pt-attachment"><FileText size={15}/><span>{message.handoff.type}<small>{message.handoff.version}</small></span></div>}
  {workTitle&&message.workId&&<button className="pt-msg-reply" onClick={()=>onFocus?.(message.workId)}>回复此工作</button>}{message.action&&message.nodeId&&<button className="pt-msg-link" onClick={()=>onSelect?.(message.nodeId,message.attemptId)}>{message.action} <ChevronRight size={12}/></button>}
  </div>
 </article>
}
function TimelineEvent({e,run,onSelect}){
  const node=findNode(run,e.nodeId)||run.archivedTickets.find(t=>t.id===e.nodeId);
  const tone={passed:'passed',failed:'failed',unknown:'unknown',question:'waiting',start:'running',retry:'running',rework:'stale',plan:'passed',reconcile:'running'}[e.kind]??'pending';
  if(e.kind==='note')return <div className="m17-user-note"><span>你 · 备注</span><p>{e.text}</p></div>;
  const member=run.teamId?nodeMember(run,node):null;
  return <button className={'m17-event-line '+(e.kind==='failed'?'m17-event-danger':'')} onClick={()=>node&&findNode(run,node.id)&&onSelect(node.id)}><>{member?<MemberAvatar member={member} size={24}/>:<IconFor state={tone} size={14}/>}</><span>{member&&<b>{member.name} · </b>}{node&&<b>{node.name} · </b>}{e.text}{e.handoff&&<em className="m17-event-handoff" title={e.handoff.version}> · 交接：{e.handoff.type}</em>}{e.consumed&&<em className="m17-event-handoff" title={e.consumed.map(r=>r.version).join('、')}> · 接收：{e.consumed.map(r=>r.artifactType).join('＋')}</em>}</span>{e.attemptId&&<small>尝试</small>}{node&&<ChevronRight size={12}/>}</button>
}
function WorkerRow({node,run,selected,onSelect}){
  const execution=executionFor(run,node);
  return <button className={'m17-worker-row '+(selected?'m17-selected':'')} onClick={onSelect}><IconFor state={node.state} size={16}/><div><b>{node.ticketId?node.ticketId+' · ':''}{node.name}</b><small>{node.kind==='group'?(run.plan?.state==='confirmed'?'已确认清单 / 动态展开':run.plan?'候选清单 · 待确认':'待前置产物'):execution?.binding?execution.binding.name+' · '+execution.binding.model+' · '+effortLabel(execution.binding.effort):kinds[node.kind]}</small></div><span className={'m17-worker-label m17-state-'+node.state}>{stateNames[node.state]}</span><ChevronRight size={13}/></button>
}
function AttemptList({node}){
  if(!node.attempts.length)return <p className="m17-muted">尚无执行尝试。</p>;
  return <div className="m17-attempt-list">{[...node.attempts].reverse().map(a=><div className="m17-attempt" key={a.id}><div><b>尝试 {a.ordinal}</b><Pill state={a.stale?'stale':a.status}>{a.stale?'历史证据过期':stateNames[a.status]??a.status}</Pill></div><small>{a.id}</small>{a.sessionId&&<small>会话：{a.sessionId} · 用量未知（合成）</small>}{a.targetVersion&&<small>目标：{a.targetVersion}</small>}{a.result?.artifactVersion&&<small>产物：{a.result.artifactVersion}</small>}{a.result?.errors?.map(e=><small key={e} className="m17-state-failed">{e}</small>)}</div>)}</div>
}
function WorkerDetail({node,run,update,onBack,selectedAttempt,groupMode=false}){
  const execution=executionFor(run,node),attempt=currentAttempt(node),targets=reworkTargets(run,node.id);
  const [target,setTarget]=useState(''),[attemptId,setAttemptId]=useState(selectedAttempt??attempt?.id??'');
  const shownAttempt=node.attempts.find(a=>a.id===attemptId)??attempt; const log=syntheticWorkLog(node,shownAttempt);
  const usable=targets.filter(n=>n.reworks<run.limits.maxRework);
  const selected=usable.find(n=>n.id===target)??usable[0];
  const archived=!findNode(run,node.id);const disabled=run.paused||run.stopped||archived;
  const result=outcome=>update(r=>recordOutcome(r,node.id,attempt?.id,outcome));
  return <div className="m17-worker-detail">
    <button onClick={onBack} className="m17-quiet"><ArrowLeft size={14}/> 返回阶段与任务</button>
    <div className="m17-detail-title">{run.teamId?<MemberAvatar member={nodeMember(run,node)} size={34}/>:<IconFor state={node.state} size={18}/>}<h2>{node.ticketId?node.ticketId+' · ':''}{node.name}</h2></div>
    <Pill state={node.state}>{stateNames[node.state]}</Pill>
    {run.teamId&&<section className="pt-output"><h3>执行过程 <small>合成会话 · M14 时间线</small></h3>{shownAttempt?<><label className="m17-inline-label">执行尝试<select aria-label="执行尝试" value={shownAttempt.id} onChange={e=>setAttemptId(e.target.value)}>{[...node.attempts].reverse().map(a=><option key={a.id} value={a.id}>尝试 {a.ordinal} · {stateNames[a.status]??a.status}{a.stale?' · 历史过期':''}</option>)}</select></label><div className="pt-output-line"><span>会话</span><code>{shownAttempt.sessionId??shownAttempt.id}</code></div>{shownAttempt.handoff?.feedback&&<div className="m17-notice"><b>本次返工依据</b><p>{shownAttempt.handoff.feedback.reason}</p><small>{shownAttempt.handoff.feedback.failedAttemptId}</small></div>}{shownAttempt.result?.feedback&&<p className="m17-notice">{shownAttempt.result.feedback.reason}</p>}<M14RecordedWorkLog key={shownAttempt.id} entries={log.entries} lines={log.lines}/>{shownAttempt.result?.artifactVersion&&<div className="pt-output-file"><FileText size={18}/><span><b>{shownAttempt.result.artifactType}</b><small>{shownAttempt.result.artifactVersion}</small></span></div>}<small>以上为本次尝试的合成事件与命令输出，不调用真实工具。</small></>:<p className="m17-muted">尚未派发；前置满足后才会建立独立会话。</p>}</section>}
    {groupMode&&<div className="pt-detail-caption">任务与交接信息</div>}<dl>
      <dt>节点类型</dt><dd>{node.parentGroupId?'动态 Ticket':kinds[node.kind]}</dd>
      <dt>角色</dt><dd>{roleName(run.configuration.catalog,node.roleId)}</dd>
      {execution?.binding&&<><dt>实际成员</dt><dd>{execution.binding.name}<small>{execution.binding.profile} · {execution.binding.model} · {effortLabel(execution.binding.effort)} · {execution.binding.profileRevision}</small></dd><dt>访问策略</dt><dd>{execution.resources.label}<small>{execution.resources.reason}</small></dd></>}
      <dt>前置依赖</dt><dd>{node.deps.map(id=>findNode(run,id)?.name).join('、')||'无'}</dd>
      {attempt?.workspace&&<><dt>工作区</dt><dd>{attempt.workspace}</dd><dt>输入版本</dt><dd className="m17-version-list">{attempt.inputRefs.map(v=><code key={v}>{v}</code>)}</dd><dt>目标版本</dt><dd>{attempt.targetVersion}</dd></>}
      {node.instructions&&<><dt>任务指令</dt><dd>{node.instructions}</dd></>}
      {node.acceptance&&<><dt>交付验收</dt><dd>{node.acceptance}</dd></>}
      {execution?.skills&&<><dt>角色/成员 Skills</dt><dd>{execution.skills.role.join(' · ')||'无'}</dd><dt>主方法</dt><dd>{execution.skills.primary||'宿主合同'}</dd><dt>辅助方法（同一会话）</dt><dd>{execution.skills.companions.join(' · ')||'无'}</dd><dt>已选条件方法</dt><dd>{execution.skills.selectedOptional.map(c=>c.skill+'：'+c.reason).join('；')||'无'}</dd><dt>项目 Skills</dt><dd>{execution.skills.project.join(' · ')}</dd></>}
      <dt>输入产物合同（合成版本）</dt><dd>{inputArtifactRefs(run,node).map(ref=><div key={ref.producerId}>{ref.ready?'✓':'等待/不匹配'} {ref.artifactType} · {ref.version??'未生成'}</div>)}</dd>{currentAttempt(node)?.planReceipt&&<><dt>封存计划收据</dt><dd>{currentAttempt(node).planReceipt}</dd></>}<dt>输出产物类型</dt><dd>{node.result?.artifactType||node.outputArtifact||'通用产物'}</dd><dt>当前证据</dt><dd>{node.result?.artifactVersion??'无当前通过证据'}</dd>
      {node.decision&&<><dt>决策</dt><dd>{node.decision}</dd></>}
    </dl>
    {node.kind==='quality'&&<div className={'m17-notice '+(node.state==='failed'?'m17-problem':'')}><div><b>宿主自动判定 · {node.gate?.reviewIds?.length?policies[node.gate.policy]:'必要产物检查'}</b><p>无人工通过按钮；{node.gate?.reviewIds?.length?"当前合同指定的成果版本、测试及独立评审缺一不可。":"按当前合同核查必要证据；不宣称已完成独立评审。"}</p>{node.state==='failed'&&inspectGate(run,node).map(e=><p key={e}>{e}</p>)}</div></div>}
    {archived&&<p className="m17-notice">历史任务尝试，只读；不用于当前产物验收。</p>}{!archived&&node.state==='running'&&workerKinds.has(node.kind)&&<div className="m17-detail-actions"><span className="m17-muted">以下仅模拟实际结果回执，不调用 Agent。</span><button className="m17-primary" disabled={run.stopped} onClick={()=>result('pass')}>模拟提交完整证据</button><button disabled={run.stopped} onClick={()=>result('fail')}>模拟业务未通过</button><button disabled={run.stopped} onClick={()=>result('temporary')}>模拟临时失败</button><button disabled={run.stopped} onClick={()=>result('missing')}>模拟缺少证据</button><button disabled={run.stopped} onClick={()=>result('unknown')}>模拟结果未知</button></div>}
    {!archived&&node.state==='waiting'&&<p className="m17-notice">请在主会话确认{node.kind==='group'?'研发任务清单':'业务决定'}，不能在此直接放行。</p>}
    {!archived&&node.state==='unknown'&&<div className="m17-detail-actions"><p>先核实原尝试，不会新建 Worker。</p><button onClick={()=>update(r=>reconcileUnknown(r,node.id,attempt.id,'pass'))}>模拟核实原结果：已完成</button><button onClick={()=>update(r=>reconcileUnknown(r,node.id,attempt.id,'temporary'))}>模拟核实原结果：明确未完成</button></div>}
    {!archived&&node.state==='failed'&&<div className="m17-detail-actions">
      {node.failureKind==='temporary'?<><p>同一输入明确临时失败。已重试 {node.retries}/{run.limits.maxRetries}（合成上限）。</p><button disabled={disabled||node.retries>=run.limits.maxRetries} onClick={()=>update(r=>retry(r,node.id))}>准备重试（合成）</button></>:<><p>业务未通过或证据不足；选择明确的上游/本节点返工目标，旧证据保留且失效。</p>{usable.length?<><label className="m17-inline-label">返工目标<select aria-label="返工目标" value={selected?.id??''} onChange={e=>setTarget(e.target.value)}>{usable.map(n=><option key={n.id} value={n.id}>{n.ticketId?n.ticketId+' · ':''}{n.name}</option>)}</select></label><button className="m17-primary" disabled={disabled} onClick={()=>update(r=>rework(r,node.id,selected.id))}>确认返工（合成）</button></>:<span className="m17-state-failed">无可用返工目标 / 已达演示上限，需决策。</span>}</>}
    </div>}
    <div className="m17-titlebar"><h3>尝试与版本历史</h3><Pill>{node.attempts.length}</Pill></div><AttemptList node={node}/>
    <div className="m17-linked"><MessageSquare size={14}/> {attempt?.sessionId?'关联会话：'+attempt.sessionId:'尚无关联会话'} · 真实跳转待接入</div>
  </div>
}
function EvidenceView({run,onSelect}){
  const quality=run.nodes.find(n=>n.kind==='quality'),hasIntegration=run.nodes.some(n=>n.kind==='integrate'),past=[...allNodes(run),...run.archivedTickets];
  const staleCount=past.flatMap(n=>n.attempts).filter(a=>a.stale).length;
  return <div className="m17-worker-detail"><h2>质量与证据</h2><p>全部为合成记录，不是实际文件、Commit、模型或测试证明。</p>
    <div className="m17-config-card m17-evidence-card"><b>{runStatus(run).startsWith('已完成')?'当前交付条件已满足（合成）':'当前尚未达到交付条件'}</b>{hasIntegration&&<><small>本次专属集成工作树</small><code>{run.integrationWorkspace}</code><small>当前冻结验证版本</small><code>{run.integrationVersion??'尚未集成 / 已失效'}</code></>}{quality&&<><Pill state={quality.state}>{quality.name} · {stateNames[quality.state]}</Pill>{quality.deps.map(id=>{const n=findNode(run,id);return n&&<button key={id} className="m17-artifact m17-evidence-check" onClick={()=>onSelect(id)}><IconFor state={n.state}/><span>{n.name}</span><small>{stateNames[n.state]}</small></button>})}</>}{!hasIntegration&&!quality&&<small>依据流程约定的必要产物及完成边界核对，不使用研发集成版本。</small>}</div>
    {staleCount>0&&<div className="m17-notice m17-warnings"><b>{staleCount} 项旧证据已过期</b><p>保留旧记录，不计入当前版本验收。</p></div>}<h3>当前证据</h3>{allNodes(run).filter(n=>n.result?.artifactVersion&&n.state==='passed').map(n=><button className="m17-artifact" key={n.id} onClick={()=>onSelect(n.id)}><FileText size={15}/><span><b>{n.name}</b><small>{n.result.targetVersion?'目标：'+n.result.targetVersion:n.result.artifactVersion}</small></span><ChevronRight size={13}/></button>)}
    <h3>保留的旧证据 / 失败</h3>{past.flatMap(n=>n.attempts.filter(a=>a.stale||['failed','unknown'].includes(a.status)).map(a=><div key={a.id} className="m17-artifact m17-evidence-old"><FileText size={15}/><span><b>{n.name} · 尝试 {a.ordinal}</b><small>{a.targetVersion??a.result?.artifactVersion??a.id}</small></span><Pill state={a.stale?'stale':a.status}>{a.stale?'已过期':stateNames[a.status]}</Pill></div>))}
    {!past.some(n=>n.attempts.some(a=>a.stale||['failed','unknown'].includes(a.status)))&&<p className="m17-notice">暂无旧证据或失败记录。</p>}
  </div>
}
function Inspector({run,detail,tab,onTab,onSelect,onBack,update,selectedAttempt,groupMode=false}){
  const node=findNode(run,detail)??run.archivedTickets.find(t=>t.id===detail),group=groupNode(run);
  return <aside className="m17-inspector"><nav className="m17-inspector-tabs">{[...(run.teamId?[['members','成员',Users]]:[]),['tasks','任务',ListChecks],['plan','计划',Workflow],['evidence','证据',FileText],['overview','概要',LayoutGrid]].map(([id,name,Icon])=><button key={id} className={tab===id?'m17-tab-active':''} onClick={()=>onTab(id)}><Icon size={14}/>{name}</button>)}</nav>
    <div key={tab+':'+(tab==='tasks'?detail??'list':'')} className="m17-inspector-scroll">
      {tab==='members'&&<><TeamActivities run={run} onSelect={onSelect} grouped={groupMode}/><p className="m17-muted">点击具体工作查看与该 Bot 关联的执行会话。</p></>}
      {tab==='tasks'&&(node?<WorkerDetail key={node.id+':'+(selectedAttempt??'current')} node={node} run={run} update={update} onBack={onBack} selectedAttempt={selectedAttempt} groupMode={groupMode}/>:<><div className="m17-inspector-heading"><h3>阶段与任务</h3><Pill>{run.nodes.filter(n=>n.state==='passed').length}/{run.nodes.length}</Pill></div><div className="m17-stage-list">{run.nodes.map(n=><div key={n.id}><WorkerRow node={n} run={run} onSelect={()=>onSelect(n.id)}/>{n.kind==='group'&&run.tickets.length>0&&<div className="m17-nested-tickets">{run.tickets.map(t=><WorkerRow key={t.id} node={t} run={run} onSelect={()=>onSelect(t.id)}/>)}</div>}</div>)}</div></>)}
      {tab==='plan'&&<div className="m17-worker-detail"><h2>冻结任务计划</h2><p>本次运行的大骨架与实际任务清单分离。</p>{groupMode&&<div className="pt-plan-overview">{run.nodes.map((n,i)=><button key={n.id} className="m17-worker-row" onClick={()=>onSelect(n.id)}><small>{i+1}</small><span><b>{n.name}</b><small>{n.deps.length?"前置："+n.deps.map(id=>findNode(run,id)?.name??id).join("、"):"起点"}</small></span></button>)}</div>}<PlanSummary run={run} onSelect={onSelect}/>{run.planHistory.length>1&&<p className="m17-notice">保留 {run.planHistory.length} 份已确认修订记录。</p>}</div>}
      {tab==='evidence'&&<EvidenceView run={run} onSelect={onSelect}/>}
      {tab==='overview'&&<div className="m17-worker-detail"><h2>运行概要</h2><dl><dt>Run</dt><dd>{run.id}</dd><dt>来源 / 模式</dt><dd>{run.source} / {run.mode}</dd><dt>项目</dt><dd>{run.project}</dd><dt>定义修订</dt><dd>{run.revision}</dd><dt>团队快照</dt><dd>{run.teamName}</dd><dt>运行状态</dt><dd>{runStatus(run)}</dd><dt>计划</dt><dd>{group?run.plan?`R${run.plan.revision} · ${run.plan.state==='confirmed'?'已确认':'草案'}`:'待生成':'无任务组'}</dd><dt>基线</dt><dd>{run.baseVersion}</dd><dt>集成版本</dt><dd>{run.integrationVersion??'未形成 / 已失效'}</dd><dt>资源上限</dt><dd>{run.limits.maxWorkers} Worker / {run.limits.maxTickets} Ticket（合成限额）</dd><dt>派发次数</dt><dd>{runFacts(run).dispatches} / {run.limits.maxDispatches??'未设上限'} · {dispatchLimitReached(run)?'不再派发':'未达限制'}</dd><dt>实际用量</dt><dd>未知 · 非 0；无真实账单或硬金额保证</dd><dt>启动凭证</dt><dd>{run.launchRequest?.prepareId??'历史演示无凭证'}</dd><dt>项目验证入口</dt><dd>{run.projectVerification?({ready:'已就绪（合成）',missing:'待准备候选',stale:'待维护/复验',unapproved:'缺授权'}[run.projectVerification.state]):'不适用'}</dd><dt>权限</dt><dd>仅合成；未授予真实权限</dd><dt>策略知悉</dt><dd>{run.approvedWarnings.length?run.approvedWarnings.length+' 项已记录（合成）':'无提示约束需知悉'}</dd><dt>Bot</dt><dd>{run.botOrigin?run.botOrigin.botName+' · 修订 '+run.botOrigin.botRevision+' · 请求 '+run.botOrigin.requestId:'无 · 独立运行'}</dd><dt>历史配置</dt><dd>定义、团队与已确认任务分工使用冻结快照。</dd></dl></div>}
    </div>
  </aside>
}
export function RunWorkspace({run,update,detail,setDetail,inspectorOpen,setInspectorOpen,currentProfiles,groupMode=false,rightHeader=null,initialAttempt=null}){
  const [tab,setTab]=useState(groupMode?'members':'tasks'),[note,setNote]=useState(''),[selectedAttempt,setSelectedAttempt]=useState(initialAttempt);
  const transcript=useRef(null),stickToTail=useRef(true);
  const pending=run.nodes.filter(n=>n.kind==='decision'&&n.state==='waiting');
  const active=activeWorkers(run);
  const totals=allNodes(run),group=groupNode(run);
  const passed=totals.filter(n=>n.state==='passed'),failed=totals.filter(n=>n.state==='failed'),unknown=totals.filter(n=>n.state==='unknown'),queued=totals.filter(n=>n.state==='queued');
  const planWaiting=group?.state==='waiting'&&run.plan?.state==='draft';
  useLayoutEffect(()=>{
    if(!transcript.current||groupMode&&!stickToTail.current)return;
    const card=transcript.current.querySelector('[data-testid="m17-plan-card"]');
    if(card)card.scrollIntoView({block:'start'});else transcript.current.scrollTop=transcript.current.scrollHeight;
  },[run.id,run.events.length,planWaiting]);
  useEffect(()=>{if(detail)setTab('tasks')},[detail]);
  const select=(id,attemptId)=>{setDetail(id);setSelectedAttempt(attemptId??null);setTab('tasks');setInspectorOpen(true)};
  const showTab=id=>{setTab(id);setDetail(null);setSelectedAttempt(null);setInspectorOpen(true)};
  const send=()=>{if(note.trim()){update(r=>groupMode?addGroupNote(r,note):addNote(r,note));setNote('')}};
  const facts=runFacts(run),finished=runStatus(run).startsWith('已完成');
  return <div className={'m17-run '+(inspectorOpen?'m17-has-inspector':'')}><div className="m17-main-run">
    <header className="m17-run-head"><div className="m17-run-title"><IconFor state={runTone(run)} size={18}/><div><h2>{run.displayName??run.name}</h2><small>{run.project} · {run.teamId?run.mode:run.id} · {run.revision}</small></div><Pill state={runTone(run)}>{runStatus(run)}</Pill></div><div className="m17-run-tools"><button aria-label={run.paused?'继续编排':'暂停编排'} title={run.paused?'继续':'暂停'} disabled={run.stopped||finished} onClick={()=>update(togglePause)}>{run.paused?<Play size={15}/>:<Pause size={15}/>}</button><button title="停止编排" aria-label="停止编排" disabled={run.stopped||finished} onClick={()=>update(stopRun)}><Square size={14}/></button><button title="任务与证据" aria-label="切换详情面板" onClick={()=>setInspectorOpen(!inspectorOpen)}><PanelRight size={16}/></button></div></header>
    <div className="m17-progress">{groupMode?<span>{workProgress(run)}</span>:<><span><b>{run.nodes.filter(n=>n.state==='passed').length}</b> / {run.nodes.length} 阶段</span><div><i style={{width:`${passed.length/totals.length*100}%`}}/></div><span>{facts.active} 运行 · {facts.queued} 排队 · {facts.dependencies} 依赖 · {facts.waiting} 待你{facts.unknown?' · '+facts.unknown+' 未知':''}</span></>}</div>
    {run.teamId&&!groupMode&&<TeamActivities run={run} onSelect={select}/>}
    <div className="m17-transcript" ref={transcript} onScroll={e=>{const el=e.currentTarget;stickToTail.current=el.scrollHeight-el.scrollTop-el.clientHeight<90}}><div className="m17-thread">
      <div className="m17-user-note"><span>你 · 演示任务</span><p>{run.goal}</p></div>
      {!groupMode&&<div className="m17-timeline-intro"><span className="m17-avatar">{run.teamId?<MemberAvatar member={run.configuration.members.find(m=>m.id===run.managerId)}/>:<Workflow size={17}/>}</span><div><b>{run.teamId?run.configuration.members.find(m=>m.id===run.managerId)?.name+' · 负责人':'标准工作流 · 宿主管理'}</b><p>{run.teamName} · {run.revision} · {run.teamId?run.mode:run.source}；按已冻结计划推进。</p>{run.definition.adaptive&&<details><summary>本次阶段选择 · {run.definition.adaptive.skipped.length} 项未采用</summary>{run.definition.adaptive.skipped.map(x=><small key={x.id}>{x.name}：{x.reason}</small>)}</details>}</div></div>}
      {groupMode?run.events.flatMap((e,i)=>groupEventMessages(run,e,i)).map(m=><GroupMessage key={m.key} message={m} run={run} onSelect={select}/>):run.events.map((e,i)=><TimelineEvent key={i} e={e} run={run} onSelect={select}/>)}
      {!run.stopped&&!run.paused&&pending.map(n=><DecisionCard key={n.id} node={n} run={run} update={update} onOpen={()=>select(n.id)}/>)}
      {!run.stopped&&!run.paused&&planWaiting&&<PlanCard run={run} update={update} onSelect={select} currentProfiles={currentProfiles}/>}
      {run.plan?.state==='confirmed'&&<details className="m17-plan-fold"><summary><Lock size={14}/> 已封存计划 R{run.plan.revision} · {run.tickets.filter(n=>n.state==='passed').length}/{run.tickets.length} 完成 <span>查看计划</span></summary><PlanSummary run={run} onSelect={select}/></details>}
      {dispatchLimitReached(run)&&queued.length>0&&<div className="m17-notice m17-warnings">已达派发次数上限 · 已有尝试继续按真实收尾；不再派发新 Worker。</div>}{unknown.length>0&&<div className="m17-notice m17-warnings"><AlertCircle size={15}/> {unknown.length} 项结果未知。请核实同一尝试；不会自动重跑。</div>}
      {failed.length>0&&!run.stopped&&<div className="m17-notice m17-problem"><AlertCircle size={15}/> 有 {failed.length} 项未通过。请查看任务详情，区分临时失败、返工和缺证据。</div>}
      {run.projectVerification&&run.projectVerification.state!=='ready'&&<div className="m17-notice">项目验证入口待准备/复验（合成）。独立验收须等实际候选就绪。</div>}{run.integrationVersion&&<div className="m17-notice m17-integration-banner"><GitBranch size={17}/><div><b>专属集成版本</b><code>{run.integrationVersion}</code><small>后续独立测试与评审均引用此版本；主分支不变。</small></div><button onClick={()=>showTab('evidence')}>查看证据</button></div>}
      {finished&&<div className="m17-complete"><CheckCircle2 size={20}/><div><b>{run.teamId?(run.userAccepted?'你已验收':'负责人已提交交付，等待你验收'):'演示流程已结束'}</b><p>宿主检查当前合成证据后结束，未修改实际代码、未合并用户分支、未发布。</p><button className="m17-quiet" onClick={()=>showTab('evidence')}>查看合成交付记录 <ArrowRight size={14}/></button>{run.teamId&&!run.userAccepted&&<button className="m17-primary" onClick={()=>update(r=>({...r,userAccepted:true,userAcceptedAt:new Date().toISOString()}))}>确认验收</button>}</div></div>}
    </div></div>
    <footer className="m17-compose-area">{!run.teamId&&active.length>0&&<div className="m17-active-dock"><div><Activity size={15}/><b>{active.length} 个 Worker 正在执行（合成）</b></div><div className="m17-chip-set">{active.map(n=><button className="m17-chip" key={n.id} onClick={()=>select(n.id)}><IconFor state="running" size={12}/>{n.name}<ArrowUpRight size={12}/></button>)}</div></div>}
      <div className="m17-composer"><textarea aria-label="补充说明" placeholder={groupMode?"针对「"+run.displayName+"」补充说明…":run.teamId?"给负责人补充说明…":"追加备注，不改变已冻结任务计划或权限"} value={note} disabled={run.stopped} onChange={e=>setNote(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}}/><div><span><ShieldCheck size={13}/> 仅合成 · 计划变更须决策/返工</span><button className="m17-send" disabled={!note.trim()||run.stopped} aria-label="添加合成备注" onClick={send}><Send size={14}/></button></div></div></footer>
  </div>{groupMode?<div className="pt-focused-aside">{rightHeader}{inspectorOpen&&<Inspector run={run} detail={detail} tab={tab} onTab={showTab} onSelect={select} update={update} onBack={()=>setDetail(null)} selectedAttempt={selectedAttempt} groupMode/>}</div>:inspectorOpen&&<Inspector run={run} detail={detail} tab={tab} onTab={showTab} onSelect={select} update={update} onBack={()=>setDetail(null)} selectedAttempt={selectedAttempt}/>}</div>
}

function LaunchReceipt({record,drift,onWithdraw,onExpire,onUnknown,onReconcile,onRestart,onAccept,onOpen}){
  return <section className={'m17-receipt m17-config-card '+(drift||['unknown','rejected'].includes(record.status)?'m17-receipt-alert':'')}>
    <div className="m17-titlebar"><div><b>启动准备记录</b><p>{record.input.definition.name} · {record.input.project} · {record.input.definition.rev}</p></div><Pill state={record.status==='accepted'?'passed':record.status==='rejected'?'failed':'waiting'}>{drift&&record.status==='prepared'?'预检已失效':launchStatusLabel(record)}</Pill></div>
    <p>{record.input.goal}</p><small>请求 {record.requestId} · 凭证 {record.prepareId} · {record.input.origin?'数字员工 '+record.input.origin.botName:'用户手工'}</small>
    {record.status==='prepared'&&<><small>有效期至 {new Date(record.expiresAt).toLocaleTimeString()}（合成）· 未创建 Run</small>{drift&&<p className="m17-state-failed">团队执行配置、已选输入或授权已变化。不能直接启动；须终结原请求，再重新预检。</p>}<div className="m17-actions">{drift&&<button onClick={onAccept}>核实并终结失效请求</button>}<button onClick={onWithdraw}>撤回准备</button><details><summary>合成异常演示</summary><div className="m17-actions"><button onClick={onExpire}>模拟过期</button><button onClick={onUnknown}>模拟回执未知</button></div></details></div></>}
    {record.status==='unknown'&&<><p>结果未知，不能换请求或重复派发。</p><button className="m17-primary" onClick={onReconcile}>核实原请求</button></>}
    {record.status==='rejected'&&<><p>终结拒绝：{record.reason} · 无 Run，可用新请求重新预检。</p><button onClick={onRestart}>重新预检（新请求）</button></>}
    {record.status==='accepted'&&<><p>已接受 · 仅关联同一 Run {record.runId}</p><button className="m17-primary" onClick={onOpen}>打开原运行</button></>}
  </section>;
}
function LaunchHistory({records,onOpen,onRun}){
  return records.length>0&&<><h3>启动准备与收据</h3><div className="m17-history">{records.map(r=><button key={r.key} onClick={()=>onOpen(r)}><Clock3 size={18}/><div><b>{r.input.definition.name}</b><small>{r.input.goal} · {r.input.project}</small><small>{r.requestId} · {r.status==='accepted'?r.runId:'无可用 Run'}</small></div><Pill state={r.status==='accepted'?'passed':r.status==='rejected'?'failed':'waiting'}>{launchStatusLabel(r)}</Pill><ChevronRight size={15}/></button>)}</div></>;
}
export function M17OrchestrationPreview({botStart=null,platform,goBots,openRunId=null,openRequestKey=null,initialScenario='templates',validateBotLaunch,fromTask=null}){
  const scenario=initialScenario;
  const {dark,setDark,library,setLibrary,histories,setHistories,teams,setTeams,catalog,setCatalog,inventoryKey,setInventoryKey,runs,setRuns,loadExamples,launches,prepare,settle,reconcile,simulateUnknown}=platform;
  const initialReceipt=launches.find(x=>x.key===openRequestKey),initialOrigin=initialReceipt?.input.origin??botStart;
  const [page,setPage]=useState(openRunId?'run':(botStart||initialReceipt)?'configure':['running','decision'].includes(scenario)?'run':scenario==='roles'?'roles':scenario==='settings'?'settings':scenario==='empty'?'runs':'templates');
  const [tid,setTid]=useState('feature'),[viewRev,setViewRev]=useState(''),[launchDefinition,setLaunchDefinition]=useState(()=>initialReceipt?structuredClone(initialReceipt.input.definition):botStart?structuredClone(histories[botStart.templateId]?.find(t=>t.revisionNumber===botStart.revisionNumber)??null):null);
  const [launchOrigin,setLaunchOrigin]=useState(initialOrigin);
  const [teamId,setTeamId]=useState(initialReceipt?.teamId??botStart?.teamId??'team-development'),[managedTeamId,setManagedTeamId]=useState(teamId);
  const [returnToConfig,setReturnToConfig]=useState(false),[overrides,setOverrides]=useState(()=>initialReceipt?.input.overrides??emptyOverrides()),[ack,setAck]=useState(!!initialReceipt?.ack);
  const [goal,setGoal]=useState(initialReceipt?.input.goal??botStart?.goal??''),[project,setProject]=useState(initialReceipt?.input.project??botStart?.project??''),[query,setQuery]=useState('');
  const [requestId,setRequestId]=useState(initialReceipt?.requestId??botStart?.requestId??'request-'+crypto.randomUUID().slice(0,8));
  const [editInitial,setEditInitial]=useState(null),[editorKey,setEditorKey]=useState(0);
  const [runId,setRunId]=useState(openRunId??(scenario==='decision'?'demo-01':scenario==='running'?'demo-02':null)),[detail,setDetail]=useState(null),[inspectorOpen,setInspectorOpen]=useState(true);
  const profiles=inventories[inventoryKey].profiles,team=teams.find(t=>t.id===teamId),run=runs.find(r=>r.id===runId);
  const visible=library.filter(x=>(x.name+x.desc+x.tag).includes(query.trim()));
  const current=visible.find(x=>x.id===tid)??visible[0];
  const revisions=current?histories[current.id]??[current]:[];
  const inspected=revisions.find(x=>x.rev===viewRev)??revisions[0];
  const resolved=launchDefinition?resolveConfig(launchDefinition,team,profiles,overrides,catalog):null;
  const originErrors=launchOrigin?[...validateBotLaunch(launchOrigin),...(teamId!==launchOrigin.teamId||project!==launchOrigin.project||goal.trim()!==launchOrigin.goal?['目标、项目或团队绑定已变，须返回 Bot 重新提议']:[])]:[];
  const input=launchDefinition?{definition:launchDefinition,goal,project,origin:launchOrigin,overrides}:null;
  const key=launchKey(sourceFor(launchOrigin),requestId),receipt=launches.find(r=>r.key===key);
  const signature=input?launchSignature(input,team,profiles,catalog):null;
  const drift=!!receipt&&receipt.status==='prepared'&&(receipt.signature!==signature||!!originErrors.length||!!resolved?.errors.length);
  const canPrepare=!!(goal.trim()&&project&&resolved&&!resolved.errors.length&&!originErrors.length&&(!resolved.warnings.length||ack));
  const nav=p=>{setPage(p);setDetail(null)};
  const upsertRole=role=>setCatalog(old=>old.some(r=>r.id===role.id)?old.map(r=>r.id===role.id?role:r):[...old,role]);
  const openRun=id=>{setRunId(id);setInspectorOpen(true);nav('run')};
  const configure=definition=>{setRequestId('request-'+crypto.randomUUID().slice(0,8));setLaunchOrigin(null);setLaunchDefinition(structuredClone(definition));setGoal(fromTask?'任务会话：'+fromTask:'');setProject('');setOverrides(emptyOverrides());setAck(false);setReturnToConfig(false);nav('configure')};
  const edit=initial=>{setEditInitial(initial);setEditorKey(k=>k+1);nav('editor')};
  const duplicate=definition=>edit({...structuredClone(definition),id:'workflow-'+crypto.randomUUID().slice(0,8),name:definition.name+'（副本）',revisionNumber:0,rev:'草稿',tag:'自定义'});
  const saveTemplate=definition=>{
    const existing=histories[definition.id]??[];
    const number=(existing[0]?.revisionNumber??0)+1,t={...structuredClone(definition),tag:'自定义',rev:'v'+number,revisionNumber:number};
    setLibrary(old=>old.some(x=>x.id===t.id)?old.map(x=>x.id===t.id?t:x):[...old,t]);
    setHistories(old=>({...old,[t.id]:[t,...existing]}));setTid(t.id);setViewRev(t.rev);setQuery('');nav('templates');
  };
  const makePreparation=()=>{
    if(!canPrepare||receipt)return;
    const existing=launches.find(r=>r.source===sourceFor(launchOrigin)&&['prepared','unknown'].includes(r.status)&&r.input.goal.trim()===goal.trim()&&r.input.project===project&&r.input.definition.id===launchDefinition.id);
    if(existing){openPreparation(existing);return}
    prepare({key,requestId,prepareId:'prepare-'+crypto.randomUUID().slice(0,8),source:sourceFor(launchOrigin),teamId,input,signature,ack,configuration:resolved.configuration,warnings:resolved.warnings});
  };
  const start=()=>{
    if(!receipt||receipt.status!=='prepared')return;
    const runIdCandidate='demo-'+crypto.randomUUID().slice(0,6);
    const errors=[...originErrors,...(resolved?.errors??[]),...(!canPrepare?['预检输入或知悉未完成']:[])];
    if(drift||errors.length){settle(key,{action:'accept',signature,errors});return}
    const candidate=advance(newRun(receipt.input.definition,receipt.input.goal.trim(),receipt.input.project,receipt.configuration,{id:runIdCandidate,approvedWarnings:receipt.warnings,source:launchOrigin?'M18 · '+launchOrigin.botName+'（Bot 合成）':'用户手工',botOrigin:launchOrigin,launchRequest:{requestId,prepareId:receipt.prepareId}}));
    const result=settle(key,{action:'accept',signature,errors,runId:runIdCandidate});
    if(result?.status==='accepted'){
      if(result.runId===runIdCandidate)setRuns(old=>old.some(r=>r.id===result.runId)?old:[candidate,...old]);
      openRun(result.runId);
    }
  };
  const openPreparation=r=>{
    setRequestId(r.requestId);setLaunchOrigin(r.input.origin??null);setLaunchDefinition(structuredClone(r.input.definition));setGoal(r.input.goal);setProject(r.input.project);setTeamId(r.teamId);setOverrides(structuredClone(r.input.overrides));setAck(r.ack);nav('configure');
  };
  const restartPreparation=()=>{
    if(receipt?.status!=='rejected'||receipt.runId)return;
    if(launchOrigin&&originErrors.length){goBots();return}
    const next='request-'+crypto.randomUUID().slice(0,8);setRequestId(next);if(launchOrigin)setLaunchOrigin({...launchOrigin,requestId:next});setAck(false);
  };
  const changeTeam=id=>{setTeamId(id);setOverrides(emptyOverrides());setAck(false)};
  const update=fn=>setRuns(old=>old.map(r=>r.id===runId?fn(r):r));
  const waiting=runs.filter(runNeedsAttention).length+launches.filter(r=>['prepared','unknown'].includes(r.status)).length;
  return <div className={'m17-root '+(dark?'m17-dark':'')}>
    <nav className="m17-rail" aria-label="WillYou 预览导航"><img src="/assets/app-icon.png" alt="WillYou"/><a href="?preview=m14" title="原有任务工作台" aria-label="原有任务工作台"><Home size={19}/></a><button className="m17-rail-active" onClick={()=>nav('templates')} title="编排" aria-label="编排"><Workflow size={20}/></button><a href="?preview=m16" title="定时任务" aria-label="定时任务"><Clock3 size={20}/></a><button onClick={goBots} title="数字员工 · M18" aria-label="数字员工"><Bot size={20}/></button><div className="m17-rail-end"><button title="切换主题" aria-label="切换主题" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button></div></nav>
    <aside className="m17-side"><div className="m17-brand"><div><span>WillYou</span><h2>编排</h2></div><button className="m17-square" title="新建工作流" aria-label="新建工作流" onClick={()=>edit(null)}><Plus size={19}/></button></div>
      <nav className="m17-side-nav"><button className={page==='settings'?'m17-selected':''} onClick={()=>nav('settings')}><Settings2 size={17}/> 基础设置</button><button className={page==='roles'?'m17-selected':''} onClick={()=>{setReturnToConfig(false);nav('roles')}}><Users size={17}/> 团队与成员</button><button className={['templates','configure','editor'].includes(page)?'m17-selected':''} onClick={()=>nav('templates')}><LayoutGrid size={17}/> 工作流</button><button className={['runs','run'].includes(page)?'m17-selected':''} onClick={()=>nav('runs')}><Clock3 size={17}/> 运行记录</button></nav>
      <section className="m17-side-section"><h3>近期编排 <span>{runs.length}</span></h3>{runs.length?runs.map(r=><div className="m17-recent" key={r.id}><button className={page==='run'&&r.id===runId?'m17-selected':''} onClick={()=>openRun(r.id)}><IconFor state={runTone(r)} size={16}/><span><b>{r.displayName??r.name}</b><small>{r.project} · {runStatus(r)}</small></span></button>{page==='run'&&r.id===runId&&allNodes(r).filter(n=>['running','waiting','failed','unknown'].includes(n.state)).map(n=><button key={n.id} className="m17-subrow" onClick={()=>{setDetail(n.id);setInspectorOpen(true)}}><span className="m17-tree-line"/><IconFor state={n.state} size={13}/><span>{n.name}</span></button>)}</div>):<small>无运行记录</small>}</section>
      <div className="m17-side-note"><Pill state="waiting">{waiting} 项需要你</Pill><p>动态委派继续沿用原任务工作区。</p><a href="?preview=m14">打开任务工作台 <ArrowUpRight size={13}/></a></div>
    </aside>
    <main className="m17-main"><header className="m17-top"><div><Workflow size={15}/><span>编排</span><ChevronRight size={13}/><b>{labels[page]}</b></div><Pill>P0.8 · 仅原型 / 合成数据</Pill></header>
      {page==='settings'&&<div className="m17-scroll"><BasicSettings inventoryKey={inventoryKey} setInventoryKey={id=>{if(JSON.stringify(teamExecutionSnapshot(team,profiles,catalog))!==JSON.stringify(teamExecutionSnapshot(team,inventories[id].profiles,catalog)))setAck(false);setInventoryKey(id)}} onTeam={()=>nav('roles')} onWorkflow={()=>nav('templates')}/></div>}
      {page==='templates'&&<div className="m17-library"><section className="m17-library-list"><div className="m17-library-intro"><span className="m17-kicker">WORKFLOW LIBRARY</span><h1>工作流</h1><p>固定阶段、受控动态任务组和硬质量关卡。可本机复用的专业工作方法。</p>{fromTask&&<p className="m17-notice">来自任务会话：{fromTask}。选择流程后确认目标与项目，不自动启动。</p>}</div><button className="m17-primary m17-new-flow" onClick={()=>edit(null)}><Plus size={15}/> 新建工作流</button><button className="m17-quiet" onClick={loadExamples} disabled={library.some(x=>x.id==='sample-review')&&library.some(x=>x.id==='sample-docs')}>加载扩展示例（合成）</button><label className="m17-search"><Search size={16}/><input aria-label="搜索工作流模板" placeholder="搜索模板" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="清空搜索" onClick={()=>setQuery('')}><X size={14}/></button>}</label>
      {[['软件工程 · 官方候选',visible.filter(x=>x.tag!=='自定义')],['我的工作流',visible.filter(x=>x.tag==='自定义')]].map(([title,list])=><div className="m17-library-group" key={title}><div className="m17-section-label">{title}<span>{list.length}</span></div>{list.map(x=><button className={'m17-template-row '+(current?.id===x.id?'m17-selected':'')} key={x.id} onClick={()=>{setTid(x.id);setViewRev('')}}><div className="m17-template-small-icon"><TemplateGlyph size={18}/></div><div><b>{x.name}</b><small>{x.desc}</small></div><ChevronRight size={15}/></button>)}</div>)}{!visible.length&&<div className="m17-empty">没有匹配模板</div>}<div className="m17-library-note"><MessageSquare size={18}/><div><b>临时多 Agent 协作</b><p>临时任务继续使用原会话动态委派；禅道接入已后置。</p><button className="m17-quiet" onClick={()=>nav('settings')}>查看使用方法 <ArrowUpRight size={13}/></button></div></div></section>{inspected?<TemplateDetail key={inspected.id} template={inspected} catalog={catalog} revisions={revisions} onRevision={setViewRev} onUse={()=>configure(inspected)} onDuplicate={()=>duplicate(inspected)} onEdit={()=>edit(inspected)}/>:<div className="m17-empty">选择一个模板查看详情。</div>}</div>}
      {page==='editor'&&<div className="m17-scroll"><WorkflowEditor key={editorKey} initial={editInitial} catalog={catalog} onUpsertRole={upsertRole} onSave={saveTemplate} onCancel={()=>nav('templates')}/></div>}
      {page==='configure'&&launchOrigin&&!launchDefinition&&<div className="m17-scroll"><section className="m17-config"><h1>无法交接此定义</h1><p>研发经理提交的工作流 ID 或修订不存在，未启动任何运行。请返回 Bot 重新选择已保存定义。</p><button onClick={goBots}>返回数字员工</button></section></div>}{page==='configure'&&resolved&&<div className="m17-scroll"><section className="m17-config m17-config-wide"><button className="m17-quiet" onClick={()=>nav('templates')}><ArrowLeft size={15}/> 返回工作流</button><div className="m17-config-title"><div className="m17-template-icon"><TemplateGlyph size={24}/></div><div><span className="m17-kicker">启动预检{launchOrigin?' · '+launchOrigin.botName+' Bot 交接':''}</span><h1>{launchDefinition.name}</h1><p>{launchDefinition.rev} · {launchDefinition.desc}</p></div></div><section className="m17-preflight-summary"><div><b>{!goal.trim()||!project?'填写目标与项目':drift?'原预检已失效':receipt?.status==='unknown'?'等待核实原请求':receipt?.status==='rejected'?'原请求已终结':receipt?.status==='accepted'?'已接受 · 查看原运行':resolved.errors.length||originErrors.length?'启动前有阻塞':resolved.warnings.length&&!ack?'配置可执行 · 待知悉':'预检配置通过'}</b><small>仅合成检查 · {receipt?.status==='prepared'?'准备凭证已生成':'实际启动须确认准备凭证'}</small></div><div className="m17-summary-counts"><span>{launchDefinition.nodes.length} 阶段</span><span>{Object.values(resolved.configuration.roleBindings).filter(b=>b.name).length}/{Object.keys(resolved.configuration.roleBindings).length} 角色</span><span>{resolved.warnings.length} 提示</span><span>{resolved.errors.length+originErrors.length} 阻塞</span></div></section><h3>本次工作目标</h3><div className="m17-form"><label>工作目标<textarea aria-label="工作目标" readOnly={!!launchOrigin} value={goal} onChange={e=>setGoal(e.target.value)} placeholder={launchDefinition.goal||'请输入目标'}/></label>{launchDefinition.goal&&!launchOrigin&&<button className="m17-quiet" onClick={()=>setGoal(launchDefinition.goal)}>填入合成示例</button>}<label>项目<select aria-label="关联项目" disabled={!!launchOrigin} value={project} onChange={e=>setProject(e.target.value)}><option value="">请选择合成项目</option><option>WillYou 演示项目</option><option>AIS 测试项目</option></select></label></div><div className="m17-compact-policy"><b>运行限制</b><span>并发 {launchDefinition.limits?.maxWorkers??4} · 派发 {launchDefinition.limits?.maxDispatches??'未设'} · 重试 {launchDefinition.limits?.maxRetries??1} · 返工 {launchDefinition.limits?.maxRework??1}</span><small>合成策略；实际用量未知，次数限制只约束后续派发。</small></div>{receipt&&<LaunchReceipt record={receipt} drift={drift} onWithdraw={()=>settle(key,{action:'withdraw'})} onExpire={()=>settle(key,{action:'expire'})} onUnknown={()=>simulateUnknown(key)} onReconcile={()=>reconcile(key)} onRestart={restartPreparation} onAccept={start} onOpen={()=>openRun(receipt.runId)}/>}<h3>执行团队与本机绑定 <span className="m17-muted">{inventories[inventoryKey].label}</span></h3><LaunchTeamConfig template={launchDefinition} teams={launchOrigin?teams.filter(t=>t.id===launchOrigin.teamId):teams} teamId={teamId} lockedTeam={!!launchOrigin} onTeam={changeTeam} profiles={profiles} catalog={catalog} overrides={overrides} onOverride={v=>{setOverrides(v);setAck(false)}} result={resolved} onEdit={()=>{setManagedTeamId(teamId);setReturnToConfig(true);nav('roles')}} ack={ack} onAck={setAck}/>{originErrors.length>0&&<Errors errors={originErrors} title="Bot 交接已失效"/>}{launchOrigin&&<div className="m17-notice">已冻结 Bot / 流程修订、目标、项目与绑定团队；修改绑定须回数字员工。<button onClick={goBots}>返回数字员工</button></div>}<details className="m17-flow-details"><summary>查看流程依赖与关卡</summary><TemplateOutline template={launchDefinition} catalog={catalog}/></details><div className="m17-launch-bar"><span><ShieldCheck size={15}/> 合成启动，不调用真实 Agent 或应用</span><button className="m17-primary" disabled={!canPrepare||!!receipt&&(receipt.status!=='prepared'||drift)} onClick={receipt?start:makePreparation}><Play size={15}/> {receipt?'确认并启动演示':'生成预检凭证'}</button></div></section></div>}
      {page==='roles'&&<div className="m17-scroll"><TeamManager teams={teams} teamId={managedTeamId} onSelect={setManagedTeamId} onChange={v=>{const next=v.find(t=>t.id===teamId);if(JSON.stringify(teamExecutionSnapshot(team,profiles,catalog))!==JSON.stringify(teamExecutionSnapshot(next,profiles,catalog)))setAck(false);setTeams(v)}} profiles={profiles} catalog={catalog} onUpsertRole={upsertRole} onBack={returnToConfig?()=>{setReturnToConfig(false);nav('configure')}:null}/></div>}
      {page==='runs'&&<div className="m17-scroll"><section className="m17-config"><h1>运行记录</h1><p>历史定义、计划与成员快照独立保留。合成内存状态在刷新后重置；不是实际重启恢复。</p><LaunchHistory records={launches} onOpen={openPreparation} onRun={openRun}/><h3>已接受的运行</h3>{runs.length?<div className="m17-history">{runs.map(r=><button key={r.id} onClick={()=>openRun(r.id)}><IconFor state={runTone(r)} size={20}/><div><b>{r.displayName??r.name}</b><small>{r.goal}</small><small>{r.project} · {r.id} · {r.revision} · {r.mode}</small></div><Pill state={runTone(r)}>{runStatus(r)}</Pill><ChevronRight size={16}/></button>)}</div>:<div className="m17-empty">暂无合成运行 <button className="m17-primary" onClick={()=>nav('templates')}>选择工作流</button></div>}</section></div>}
      {page==='run'&&run&&<RunWorkspace key={run.id} run={run} update={update} detail={detail} setDetail={setDetail} inspectorOpen={inspectorOpen} setInspectorOpen={setInspectorOpen} currentProfiles={profiles}/>}
    </main>
  </div>
}
