import {useEffect,useMemo,useState} from 'react';
import {AlertCircle,ArrowLeft,Check,ChevronRight,Clock3,FileText,GitBranch,LoaderCircle,MessageCircle,Play,RefreshCw,ShieldCheck,Sparkles} from 'lucide-react';
import {agentById,formatRunTime,permissionLabel,RUN_STATUS,scheduleLabel} from './m16-model.mjs';
import {optimizationAgents,recommendedOptimizer,optimizationCandidate,optimizationSignature,optimizationSnapshot,trialEnvironments,TRIAL_OUTCOMES,SCHEDULE_SOURCE_LABEL} from './m16-trial-model.mjs';
import './m16-workbench.css';

const modelName=(draft)=>agentById(draft.agent)?.models.find(m=>m.id===draft.model)?.name??draft.model;
const agentName=(draft)=>agentById(draft.agent)?.name??'智能体不可用';
const agentLabel=draft=>`${agentName(draft)} · ${modelName(draft)}${draft.effort?' · '+draft.effort:''}`;
const newId=()=>Math.random().toString(36).slice(2,10);

export function PromptOptimizationPanel({draft,projects,onBack,onApply,onRecord}) {
  const agents=optimizationAgents();
  const [optimizer,setOptimizer]=useState(()=>recommendedOptimizer(draft,agents));
  const [snapshot,setSnapshot]=useState(()=>optimizationSnapshot(draft,projects,`opt-${newId()}`,optimizer));
  const [feedback,setFeedback]=useState([]),[instruction,setInstruction]=useState('');
  const [generation,setGeneration]=useState(0),[ready,setReady]=useState(0),[failed,setFailed]=useState(false),[view,setView]=useState('compare');
  const [elapsed,setElapsed]=useState(0);
  const busy=generation>0&&ready!==generation&&!failed;
  const candidate=useMemo(()=>optimizationCandidate(snapshot,feedback),[snapshot,feedback]);
  const stale=generation>0&&optimizationSignature(draft,projects)!==snapshot.signature;
  const selected=agents.find(a=>a.id===optimizer?.agent);
  const selectedModel=selected?.models.find(m=>m.id===optimizer?.model);
  const efforts=selectedModel?.efforts??selected?.efforts??[];
  useEffect(()=>{if(!busy)return;const start=Date.now();setElapsed(0);const clock=setInterval(()=>setElapsed(Date.now()-start),100);const timer=setTimeout(()=>{setElapsed(Date.now()-start);setReady(generation)},950);return()=>{clearTimeout(timer);clearInterval(clock)}},[generation,busy]);
  useEffect(()=>{if(generation)onRecord?.({snapshot,candidate:!busy&&!failed?candidate:null,status:failed?'failed':busy?'running':'completed'});},[generation,ready,failed,snapshot.id]);
  const regenerate=()=>{setSnapshot(optimizationSnapshot(draft,projects,`opt-${newId()}`,optimizer));setFeedback([]);setFailed(false);setElapsed(0);setGeneration(n=>n+1);setView('compare')};
  const leave=()=>{if(busy)onRecord?.({snapshot,candidate:null,status:'stopped'});onBack();};
  const refine=()=>{const text=instruction.trim();if(!text||busy||stale||!optimizer)return;setSnapshot(optimizationSnapshot(draft,projects,`opt-${newId()}`,optimizer));setFeedback(old=>[...old,text]);setInstruction('');setFailed(false);setElapsed(0);setGeneration(n=>n+1);setView('compare')};
  return <section className="m16-workbench-pane m16-optimizer" aria-label="AI 优化建议">
    <div className="m16-workbench-pane-head"><button type="button" className="m16-wb-back" onClick={leave}><ArrowLeft size={15}/>返回提示词</button><span className="m16-wb-badge"><Sparkles size={13}/>AI 优化 · 原型合成</span></div>
    <h3>让 AI 帮你梳理任务</h3><p className="m16-wb-muted">独立整理提示词，不执行原任务；正式任务仍使用 {agentLabel(draft)}。</p>
    <div className="m16-wb-optimizer-model"><div><b>优化模型</b><small>优先推荐已知目录中的 Sonnet，选择后开始，不改变正式任务。</small></div>{optimizer?<><select aria-label="优化智能体" disabled={busy} value={optimizer.agent} onChange={e=>setOptimizer(recommendedOptimizer({agent:e.target.value},agents))}>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><select aria-label="优化模型" disabled={busy} value={optimizer.model} onChange={e=>{const m=selected.models.find(m=>m.id===e.target.value);setOptimizer(o=>({...o,model:m.id,effort:m.defaultEffort??selected.defaultEffort??''}))}}>{selected?.models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>{efforts.length>0&&<select aria-label="优化推理强度" disabled={busy} value={optimizer.effort} onChange={e=>setOptimizer(o=>({...o,effort:e.target.value}))}>{efforts.map(e=><option key={e}>{e}</option>)}</select>}</>:<small>没有可用的 Claude Code 纯文本优化智能体</small>}</div>
    <div className="m16-wb-context"><span title={snapshot.context.name}><FileText size={15}/>{snapshot.context.name||'未命名计划'}</span><span><Clock3 size={15}/>{snapshot.context.frequency}</span><span><ShieldCheck size={15}/>仅整理文本</span></div>
    {stale&&<div className="m16-wb-notice warning"><AlertCircle size={17}/><div><b>计划配置已变化</b><small>此建议对应刚才的原文和配置。重新生成后再应用。</small></div><button type="button" className="m16-button" onClick={regenerate} disabled={busy||!optimizer}>重新整理</button></div>}
    {generation===0?<div className="m16-wb-loading"><Sparkles size={26}/><b>准备优化提示词</b><p>确认优化模型后开始（合成演示），原文保持不变。</p></div>:busy?<div className="m16-wb-loading" role="status"><LoaderCircle size={26} className="m16-wb-spin"/><b>{elapsed<300?'等待模型返回…':'正在生成优化内容…'}</b><p>已耗时 {(elapsed/1000).toFixed(1)} 秒 · 合成演示</p>{elapsed>=300&&<div className="m16-wb-compare-doc candidate m16-wb-stream-demo"><header>实时优化预览 · 尚未校验</header><pre>{candidate.markdown.slice(0,Math.max(1,Math.floor(candidate.markdown.length*Math.min(0.9,elapsed/950))))}</pre></div>}</div>:failed?<div className="m16-wb-loading" role="alert"><AlertCircle size={26}/><b>本次优化请求失败（合成）</b><p>当前提示词未被修改。</p><button type="button" className="m16-button" onClick={regenerate} disabled={!optimizer}><RefreshCw size={14}/>重试优化</button></div>:<>
      <div className="m16-wb-context"><span>本次建议由 {snapshot.optimizer?agentLabel(snapshot.optimizer):'默认模型'} 生成</span><span>已耗时 {(elapsed/1000).toFixed(1)} 秒 · 合成演示（无真实 Token）</span></div>
      <div className="m16-wb-comparison-bar"><b>优化建议 <small>第 {candidate.round} 轮</small></b><div className="m16-wb-segments" aria-label="比较方式">{[['compare','对比'],['original','原文'],['candidate','优化后']].map(([id,label])=><button key={id} type="button" aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</div></div>
      <div className={`m16-wb-compare ${view==='compare'?'split':''}`}>
        {view!=='candidate'&&<div className="m16-wb-compare-doc"><header>原始提示词</header><pre aria-label="原始提示词内容">{snapshot.original}</pre></div>}
        {view!=='original'&&<div className="m16-wb-compare-doc candidate"><header><Sparkles size={14}/>优化后的 Markdown</header><pre aria-label="优化后的提示词内容">{candidate.markdown}</pre></div>}
      </div>
      <div className="m16-wb-summary"><b>本次优化</b><ul>{candidate.changes.map(change=><li key={change}>{change}</li>)}</ul></div>
      <label className="m16-wb-feedback"><span>还想怎样调整？</span><div><input aria-label="追加优化要求" value={instruction} onChange={e=>setInstruction(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();refine()}}} placeholder="例如：不要重复分析上次已汇报的项目"/><button className="m16-button" type="button" disabled={!instruction.trim()||stale||!optimizer} onClick={refine}>继续调整</button></div>{feedback.length>0&&<small>本会话已追加 {feedback.length} 条要求</small>}</label>
    </>}
    <div className="m16-wb-pane-actions">{generation>0&&<details className="m16-wb-demo"><summary>演示控制</summary><button type="button" className="m16-text-button" onClick={()=>setFailed(true)}>模拟优化失败</button></details>}{generation>0&&!busy&&!failed&&<button type="button" className="m16-button" onClick={regenerate} disabled={!optimizer}>重新优化</button>}<button type="button" className="m16-button" onClick={leave}>取消优化</button>{generation===0?<button type="button" className="m16-button primary" onClick={regenerate} disabled={!optimizer}><Sparkles size={15}/>开始优化</button>:<button type="button" className="m16-button primary" disabled={busy||failed||stale} onClick={()=>onApply(candidate.markdown)}><Check size={15}/>应用优化</button>}</div>
  </section>;
}

export function TrialSetupPanel({draft,projects,error,defaultOutcome='completed',active,onBack,onStart,onViewActive}) {
  const config=trialEnvironments(draft,projects);
  const [environment,setEnvironment]=useState(config.defaultId),[outcome,setOutcome]=useState(defaultOutcome);
  const selected=config.options.find(o=>o.id===environment)??config.options.find(o=>o.id===config.defaultId);
  return <section className="m16-workbench-pane m16-trial-setup" aria-label="试运行设置">
    <div className="m16-workbench-pane-head"><button type="button" className="m16-wb-back" onClick={onBack}><ArrowLeft size={15}/>返回提示词</button><span className="m16-wb-badge"><Play size={13}/>试运行 · 原型合成</span></div>
    <h3>先试跑一遍，再正式启用</h3><p className="m16-wb-muted">正式实现将真实调用所选 Agent。试运行即时发起独立测试，不触发正式日程，不推进正式会话。</p>
    {active?<div className="m16-wb-notice warning"><AlertCircle size={18}/><div><b>当前草稿有未结束的试运行</b><small>请查看原记录并收口后，再开始新的试运行。</small></div><button type="button" className="m16-button" onClick={()=>onViewActive(active.id)}>查看原记录</button></div>:null}
    {error&&<div className="m16-wb-notice warning" role="alert"><AlertCircle size={18}/><div><b>请先完善执行配置</b><small>{error}</small></div></div>}
    <dl className="m16-wb-config-summary"><dt>计划名称</dt><dd>{draft.name||'未命名计划'}</dd><dt>智能体</dt><dd>{agentLabel(draft)}</dd><dt>权限</dt><dd>{permissionLabel(draft.permission)}</dd><dt>运行方式</dt><dd>{draft.delegation?'开启多 Agent 委派':'单 Agent'}</dd><dt>正式调度</dt><dd>{SCHEDULE_SOURCE_LABEL}（固定）</dd><dt>正式日程</dt><dd>{scheduleLabel(draft.schedule)} · 本次试跑不改变</dd><dt>会话</dt><dd>独立测试会话，不绑定正式任务</dd></dl>
    <fieldset className="m16-wb-environments"><legend>本次试运行工作区</legend>{config.options.map(option=><label key={option.id} className={`m16-wb-choice ${selected.id===option.id?'selected':''}`}><input type="radio" name="trial-environment" value={option.id} checked={selected.id===option.id} onChange={()=>setEnvironment(option.id)}/><span>{option.id==='worktree'?<GitBranch size={16}/>:<FileText size={16}/>}</span><div><b>{option.label}</b><small title={option.path}>{option.path}</small><p>{option.description}</p></div></label>)}</fieldset>
    {draft.permission==='full'&&<div className="m16-wb-notice warning"><ShieldCheck size={18}/><div><b>本次试运行按完全访问权限执行</b><small>独立测试会话不会限制文件写入；涉及外部操作仍遵守已有审批。当前原型不执行真实操作。</small></div></div>}
    <div className="m16-wb-unattended-note"><MessageCircle size={16}/><div><b>同时验证能否无人值守</b><small>WillYou 负责固定调度，无需询问。仅在缺少必要业务规则时，试跑才允许澄清；正式运行不会替你猜答案或自动审批。</small></div></div>
    <div className="m16-wb-scenario"><label>原型演示结果<select aria-label="原型演示结果" value={outcome} onChange={e=>setOutcome(e.target.value)}>{TRIAL_OUTCOMES.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><small>仅选择合成演示的结果，不是正式 App 的设置项。</small></div>
    <div className="m16-wb-pane-actions"><button type="button" className="m16-button" onClick={onBack}>返回修改</button><button type="button" className="m16-button primary" disabled={!!error||!!active} onClick={()=>onStart(selected.id,outcome)}><Play size={15}/>开始试运行</button></div>
  </section>;
}

export function TrialQuestionCard({run,onAnswer,onSkip}) {
  const [choice,setChoice]=useState(''),[custom,setCustom]=useState('');
  const selected=choice==='custom'?!!custom.trim():!!choice;
  const question=run.question;if(!question)return null;
  return <section className="m16-wb-question" aria-label="Agent 需要你的回答">
    <header><MessageCircle size={19}/><div><h3>需要补充业务规则</h3><small>AskUserQuestion · 试运行第 {run.trialNumber} 次 · 合成</small></div></header>
    <p className="m16-wb-question-title">{question.text}</p><p className="m16-wb-muted">这是影响本轮任务结果、尚未确定的业务规则，不涉及调度方式。你可以明确决定，并将其补入提示词。</p>
    <div className="m16-wb-question-options">{question.options.map((option,i)=><label className={`m16-wb-choice ${choice===option.id?'selected':''}`} key={option.id}><input type="radio" name={`question-${run.id}`} checked={choice===option.id} onChange={()=>setChoice(option.id)}/><span className="m16-wb-number">{i+1}</span><div><b>{option.label}</b><small>{option.detail}</small></div></label>)}</div>
    <label className={`m16-wb-choice ${choice==='custom'?'selected':''}`}><input type="radio" name={`question-${run.id}`} checked={choice==='custom'} onChange={()=>setChoice('custom')}/><input className="m16-wb-custom-answer" aria-label="其他回答" value={custom} placeholder="其他（自己填写）" onFocus={()=>setChoice('custom')} onChange={e=>{setChoice('custom');setCustom(e.target.value)}}/></label>
    <div className="m16-wb-question-actions"><button type="button" className="m16-button" onClick={onSkip}>不回答</button><button type="button" className="m16-button primary" disabled={!selected} onClick={()=>onAnswer({id:choice,text:custom})}>提交回答</button></div>
  </section>;
}
const receiptNames={succeeded:'成功',failed:'失败',unconfirmed:'待核对',waiting:'等待处理',running:'执行中',stopped:'已停止'};
export function TrialReceipts({run}) {
  const counts={succeeded:0,failed:0,unconfirmed:0,running:0,waiting:0,stopped:0};for(const row of run.receipts)counts[row.status]++;
  return <section className="m16-wb-receipts" aria-label="试运行执行回执"><div className="m16-wb-receipt-title"><b>执行回执汇总</b><span>合成演示</span></div><p>{counts.succeeded} 成功 · {counts.failed} 失败 · {counts.unconfirmed} 待核对{counts.running?` · ${counts.running} 执行中`:''}{counts.waiting?` · ${counts.waiting} 等待处理`:''}{counts.stopped?` · ${counts.stopped} 已停止`:''}</p>{run.receipts.map((row,i)=><div className="m16-wb-receipt-row" key={i}><span>{row.label}<small>{row.detail}</small></span><span className={`m16-wb-receipt-status ${row.status}`}>{receiptNames[row.status]}</span></div>)}</section>;
}
