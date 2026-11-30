import {useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft, ChevronRight, FileText, Sparkles} from 'lucide-react';
import {RUN_STATUS,formatDuration,formatRunTime,agentById,permissionLabel,scheduleLabel,WORKSPACES,DESTINATIONS} from './m16-model.mjs';
import {renderPromptMarkdown} from '../../../src/renderer/features/schedules/prompt-markdown';
import {executionSignature} from './m16-trial-model.mjs';

export const draftPlanId = session => session?.publishedPlanId??session?.id??null;
const triggerLabel={scheduled:'定时执行',manual:'立即运行',trial:'试运行'};
const runTime=r=>r.startedAt??r.scheduledFor??r.createdAt??0;
const planName=(state,id)=>state.plans.find(p=>p.id===id)?.name;
const effortName=value=>({low:'低',medium:'中等',high:'高',xhigh:'更高',max:'最高',auto:'自动'}[value]??'执行器默认');
const projectName=(state,id)=>id?state.projects.find(p=>p.id===id)?.name??'原项目不可用':'未关联项目';
export function historyRecords(state,planId=null){
  return [...state.runs.map(r=>({...r,associatedPlanId:r.planId})),...state.workbench.trials.map(r=>({...r,trigger:'trial',associatedPlanId:draftPlanId(state.workbench.sessions[r.draftKey])}))]
    .filter(r=>!planId||r.associatedPlanId===planId)
    .sort((a,b)=>runTime(b)-runTime(a)||b.id.localeCompare(a.id));
}
export function previewVerification(state,plan){
  if(!plan||plan.archived||plan.needsRepair)return null;
  const same=r=>r.signature===executionSignature({...plan,id:r.snapshot.id},state.projects);
  const candidates=[];
  for(const session of Object.values(state.workbench.sessions)){
    if(draftPlanId(session)!==plan.id)continue;
    if(session.publishedPlanId&&session.adoptedTrialId){
      const run=state.workbench.trials.find(r=>r.id===session.adoptedTrialId&&same(r));if(run)candidates.push(run);
    }else if(!session.publishedPlanId){
      const run=state.workbench.trials.find(r=>r.draftKey===session.key&&same(r));if(run)candidates.push(run);
    }
  }
  const latest=candidates.sort((a,b)=>runTime(b)-runTime(a)||b.id.localeCompare(a.id))[0];
  return latest?.status==='completed'&&!latest.questionCount&&!latest.approvalCount?latest:null;
}
const defaults={query:'',plan:'',project:'',trigger:'',status:'',from:'',to:'',page:1,scroll:0,scrollLeft:0};
const dayStart=s=>s?new Date(s+'T00:00:00').getTime():null;
export function HistoryTable({state,planId=null,compact=false}){
  const key=planId??'global',selection=state.historyFilters[key]??defaults;
  const root=useRef(null),tableWrap=useRef(null);
  useLayoutEffect(()=>{const scroller=root.current?.closest('.m16-content');if(scroller&&!compact)scroller.scrollTop=selection.scroll;if(tableWrap.current)tableWrap.current.scrollLeft=selection.scrollLeft??0;},[key,compact]);
  const patch=change=>{state.setHistoryFilters(old=>({...old,[key]:{...(old[key]??defaults),page:1,scroll:0,scrollLeft:0,...change}}));const scroller=root.current?.closest('.m16-content');if(scroller)scroller.scrollTop=0;if(tableWrap.current)tableWrap.current.scrollLeft=0;};
  const rows=historyRecords(state,planId).filter(r=>{
    if(compact)return true;
    const q=selection.query.trim().toLocaleLowerCase(),name=planName(state,r.associatedPlanId)??'未发布计划',project=projectName(state,r.projectId),time=runTime(r);
    return (!q||[name,r.title,project].some(v=>v?.toLocaleLowerCase().includes(q)))&&(!selection.plan||(selection.plan==='unpublished'?!r.associatedPlanId:r.associatedPlanId===selection.plan))&&(!selection.project||(selection.project==='none'?!r.projectId:r.projectId===selection.project))&&(!selection.trigger||selection.trigger===r.trigger)&&(!selection.status||selection.status===r.status)&&(dayStart(selection.from)==null||time>=dayStart(selection.from))&&(dayStart(selection.to)==null||time<new Date(selection.to+'T23:59:59.999').getTime()+1);
  });
  const suffix=id=>{const p=state.plans.find(v=>v.id===id);return p&&state.plans.some(v=>v.id!==p.id&&v.name===p.name&&v.projectId===p.projectId)?' · 编号 '+p.id.slice(-6):''};
  const size=compact?5:50, page=compact?1:Math.min(selection.page,Math.max(1,Math.ceil(rows.length/size)));
  const open=r=>{if(!compact){const scroller=root.current?.closest('.m16-content');state.setHistoryFilters(old=>({...old,[key]:{...(old[key]??defaults),scroll:scroller?.scrollTop??0,scrollLeft:tableWrap.current?.scrollLeft??0}}));}state.openHistoryRecord(r);};
  return <div ref={root} className="m16-unified-history">{!compact&&<div className="m16-history-filters">
    <input aria-label="搜索运行记录" placeholder="搜索计划或项目" value={selection.query} onChange={e=>patch({query:e.target.value})}/>
    {!planId&&<select aria-label="按计划筛选" value={selection.plan} onChange={e=>patch({plan:e.target.value})}><option value="">全部计划</option><option value="unpublished">未发布计划</option>{state.plans.map(p=><option key={p.id} value={p.id}>{p.name} · {projectName(state,p.projectId)}{suffix(p.id)}</option>)}</select>}
    <select aria-label="按项目筛选" value={selection.project} onChange={e=>patch({project:e.target.value})}><option value="">全部项目</option><option value="none">未关联项目</option>{state.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
    <select aria-label="按运行类型筛选" value={selection.trigger} onChange={e=>patch({trigger:e.target.value})}><option value="">全部运行类型</option>{Object.entries(triggerLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    <select aria-label="按状态筛选" value={selection.status} onChange={e=>patch({status:e.target.value})}><option value="">全部状态</option>{Object.entries(RUN_STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    <label>开始日期<input type="date" aria-label="开始日期" value={selection.from} onChange={e=>patch({from:e.target.value})}/></label><label>结束日期<input type="date" aria-label="结束日期" value={selection.to} onChange={e=>patch({to:e.target.value})}/></label><button className="m16-button" onClick={()=>patch(defaults)}>清空筛选</button>
  </div>}
  <div className="m16-history-table-wrap" ref={tableWrap}><table className="m16-history-table"><thead><tr><th>执行时间</th><th>计划名称</th><th>运行类型</th><th>状态</th><th>耗时</th><th><span className="m16-sr-only">操作</span></th></tr></thead><tbody>{rows.slice((page-1)*size,page*size).map(r=><tr key={r.id}><td>{formatRunTime(runTime(r),r.zone)}</td><td><strong>{planName(state,r.associatedPlanId)??'未发布计划'}</strong>{(!r.associatedPlanId||r.title!==planName(state,r.associatedPlanId))&&<small>{r.title}</small>}<small>{projectName(state,r.projectId)}{suffix(r.associatedPlanId)}</small></td><td>{triggerLabel[r.trigger]??r.trigger}</td><td><span className={'m16-run-status '+r.status}><i/>{RUN_STATUS[r.status]??r.status}</span></td><td>{formatDuration(r)}</td><td><button className="m16-text-button" onClick={()=>open(r)}>查看记录<ChevronRight size={14}/></button></td></tr>)}</tbody></table></div>
  {!rows.length&&<div className="m16-empty history">暂无匹配运行记录</div>}
  {!compact&&<footer className="m16-history-paging"><small>共 {rows.length} 条 · 每页 50 条 · 最近执行优先</small><button className="m16-button" disabled={page<=1} onClick={()=>patch({page:page-1})}>上一页</button><span>第 {page} / {Math.max(1,Math.ceil(rows.length/size))} 页</span><button className="m16-button" disabled={page*size>=rows.length} onClick={()=>patch({page:page+1})}>下一页</button></footer>}
  </div>;
}
export function PlanPrompt({value,onEdit}){
  const [expanded,setExpanded]=useState(false);
  return <><div className={'m16-config-markdown schedule-markdown-preview '+(expanded?'expanded':'')} dangerouslySetInnerHTML={{__html:renderPromptMarkdown(value??'')}}/><div className="m16-actions m16-prompt-actions">{(value?.length>400||value?.split('\n').length>7)&&<button className="m16-button" onClick={()=>setExpanded(v=>!v)}>{expanded?'收起提示词':'展开提示词'}</button>}{onEdit&&<button className="m16-button" onClick={onEdit}>编辑提示词</button>}</div></>;
}
export function OptimizationRecord({state,record}){
  const session=state.workbench.sessions[record.draftKey],id=draftPlanId(session);
  return <section className="m16-run-page"><button className="m16-back" onClick={state.backFromRecord}><ArrowLeft size={15}/>返回草稿与优化</button><div className="m16-run-heading"><div><h1>{record.snapshot.context.name||'未命名计划'}</h1><p>AI 优化 · {RUN_STATUS[record.status]??record.status} · {formatRunTime(record.createdAt)}</p></div>{id&&<button className="m16-button" onClick={()=>state.setSelected(id)}>返回所属计划</button>}</div><p className="m16-inline-note">独立文本建议，不计入业务运行记录。{session?.publishedPlanId?'历史草稿，仅供查看和复制。':''}</p><div className="m16-wb-compare split"><article className="m16-wb-compare-doc"><header>原始提示词</header><pre>{record.snapshot.original}</pre></article>{record.candidate&&<article className="m16-wb-compare-doc candidate"><header><Sparkles size={14}/>优化后</header><pre>{record.candidate.markdown}</pre></article>}</div>{record.candidate&&<div className="m16-actions"><button className="m16-button" onClick={()=>navigator.clipboard.writeText(record.candidate.markdown)}>复制优化内容</button></div>}</section>;
}
export function DraftHistory({state,planId=null}){
  const [view,setView]=useState(null),[copied,setCopied]=useState('');
  const sessions=Object.values(state.workbench.sessions).filter(s=>!planId||draftPlanId(s)===planId);
  const stale=s=>!s.publishedPlanId&&!!s.id&&!state.plans.some(p=>p.id===s.id&&!p.archived&&p.revision===s.baseRevision);
  const status=s=>s.publishedPlanId?'已发布的历史版本':stale(s)?'基于旧版本的草稿':'正在编辑的草稿';
  const selected=sessions.find(s=>s.key===view);
  if(selected){
    const d=selected.draft,copy=async value=>{try{await navigator.clipboard.writeText(value);setCopied('已复制')}catch{setCopied('无法复制，请选择文本复制')}};
    return <section className="m16-wb-history-card"><button className="m16-back" onClick={()=>{setView(null);setCopied('')}}><ArrowLeft size={15}/>返回草稿与优化</button><h2>{d.name||'未命名计划'}</h2><p>{status(selected)}{selected.baseRevision!=null?' · 基于版本 '+selected.baseRevision:''}</p><p>旧草稿不会覆盖新版正式计划。</p><section className="m16-detail-card"><h3>草稿配置</h3><dl><dt>所属项目</dt><dd>{projectName(state,d.projectId)}</dd><dt>执行频率</dt><dd>{scheduleLabel(d.schedule)}</dd><dt>智能体</dt><dd>{agentById(d.agent)?.name??'智能体不可用'}</dd><dt>模型</dt><dd>{d.model??'默认模型'}</dd><dt>推理强度</dt><dd>{effortName(d.effort)}</dd><dt>权限</dt><dd>{permissionLabel(d.permission)}</dd><dt>工作区</dt><dd>{WORKSPACES.find(([id])=>id===d.workspace)?.[1]??'现有目录'}</dd><dt>任务去向</dt><dd>{DESTINATIONS.find(([id])=>id===d.destination)?.[1]}</dd></dl></section><PlanPrompt value={d.prompt}/><div className="m16-actions"><button className="m16-button" onClick={()=>copy(d.prompt)}>复制提示词</button><button className="m16-button" onClick={()=>copy(JSON.stringify(d,null,2))}>复制配置</button></div><span role="status">{copied}</span></section>;
  }
  const render=s=><div className="m16-wb-history-row" key={s.key}><FileText size={18}/><div><b>{s.draft.name||'未命名计划'}</b><small>{planName(state,draftPlanId(s))??'未发布计划'} · {status(s)}{s.baseRevision!=null?' · 基于版本 '+s.baseRevision:''}</small></div><button type="button" className="m16-button" onClick={()=>setView(s.key)}>查看草稿</button>{!s.publishedPlanId&&!stale(s)&&<button type="button" className="m16-button" onClick={()=>state.resumeDraft(s.key)}>继续编辑<ChevronRight size={14}/></button>}</div>;
  const opts=(state.workbench.optimizations??[]).filter(r=>sessions.some(s=>s.key===r.draftKey));
  return <section className="m16-trial-history" aria-label="草稿与优化">{!planId&&<div className="m16-page-head"><div><h1>草稿与优化</h1><p>管理未发布草稿、历史版本及独立 AI 优化建议。试运行已统一到运行记录。</p></div><button className="m16-button primary" onClick={state.create}>新建计划</button></div>}
  <section className="m16-wb-history-card"><h2>待处理草稿 <small>{sessions.filter(s=>!s.publishedPlanId).length}</small></h2>{sessions.filter(s=>!s.publishedPlanId).map(render)}{!sessions.some(s=>!s.publishedPlanId)&&<p>暂无待处理草稿</p>}</section>
  <section className="m16-wb-history-card"><h2>已发布的历史版本</h2>{sessions.filter(s=>s.publishedPlanId).map(render)}{!sessions.some(s=>s.publishedPlanId)&&<p>暂无历史草稿</p>}</section>
  <section className="m16-wb-history-card"><h2>AI 优化记录</h2>{opts.map(r=><div key={r.snapshot.id} className="m16-wb-history-row"><Sparkles size={18}/><div><b>{r.snapshot.context.name||'未命名计划'}</b><small>{planName(state,draftPlanId(state.workbench.sessions[r.draftKey]))??'未发布计划'} · {RUN_STATUS[r.status]??r.status}</small></div><button className="m16-button" onClick={()=>state.openOptimizationRecord(r.snapshot.id)}>查看记录</button></div>)}{!opts.length&&<p>暂无 AI 优化记录</p>}</section></section>;
}
