import React,{useMemo,useState} from 'react';
import {ArrowUpRight,ChevronDown,FileText,Search,X,Clock3} from 'lucide-react';
import {M14RecordedWorkLog} from './M14TaskArea.jsx';
import {versionLabel,versionGap} from './project-bot-model.mjs';
import {syntheticWorkLog,groupEventMessages} from './project-group-model.mjs';

function managerEntries(messages,plan,member,session){
 const result=[];
 const push=(kind,fields)=>result.push({id:session+'-'+result.length,kind,...fields});
 push('read',{path:'项目规则与已确认背景',output:'合成资料摘要：遵循项目业务约束、权限和验收规范。未实际读取项目文件。'});
 push('read',{path:'团队能力目录',output:'合成能力目录：按职责、挂载 Skills、Bot 模板修订和实际可用性匹配成员。'});
 push('tool',{name:'grilling'});
 for(const m of messages){
  push('read',{path:(m.who==='user'||m.type==='user'?'用户回复':m.who==='product'?'产品经理沟通':'负责人工作消息'),output:m.text});
  if(m.attachments?.length)push('read',{path:'参考附件',output:m.attachments.join('\n')+'\n仅展示文件名，未解析真实附件。'});
 }
 for(const [i,n] of plan.entries()){
  push('read',{path:'计划 '+(i+1)+' · '+n.name,output:'分工：'+(n.member??n.roleId??'宿主')+'\n依赖：'+(n.deps?.join('、')||'无')+'\n使用当前确认的输入、交接和验收合同。'});
 }
 return result;
}
export function SessionPreview({session,title,member,entries,lines=[],status='合成记录',compact=false,latest}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[limit,setLimit]=useState(12);
 const filtered=useMemo(()=>entries.filter(e=>!query||[e.path,e.output,e.name,e.cmd].join(' ').toLowerCase().includes(query.toLowerCase())),[entries,query]);
 const panel=(full)=> <><header className="pt-session-meta"><div><b>{title}</b><small>{member?.name} · {versionLabel(member?.definitionRevision,member?.definitionAt)} · {status}</small><code>{session}</code>{latest&&member&&<small className={versionGap(member,latest)?'pt-update-badge':''}>当前模板 {versionLabel(latest.revision,latest.updatedAt)} · {versionGap(member,latest)?'本会话落后 '+versionGap(member,latest)+' 版':'本会话使用最新模板'}</small>}</div>{!full&&<button onClick={()=>{setOpen(true);setLimit(12)}}><ArrowUpRight size={14}/> 展开完整会话</button>}</header><div className="pt-session-search"><Search size={15}/><input aria-label="搜索执行记录" placeholder="搜索消息、文件、命令、Skill" value={query} onChange={e=>{setQuery(e.target.value);setLimit(12)}}/><small>{filtered.length} 条事件</small></div>
 {filtered.length?<M14RecordedWorkLog entries={full?filtered.slice(0,limit):filtered.slice(0,8)} lines={full?lines:[]}/>:<p className="pt-muted">没有匹配的执行事件。</p>}{full&&limit<filtered.length&&<button className="pt-show-more" onClick={()=>setLimit(v=>v+12)}><ChevronDown size={14}/> 加载更多 · {Math.min(limit,filtered.length)}/{filtered.length}</button>}{!full&&filtered.length>8&&<button className="pt-show-more" onClick={()=>setOpen(true)}>查看剩余 {filtered.length-8} 条事件</button>}<small>合成时间线 · 模拟公开工作消息、工具事件及结果；非真实执行或内部推理。</small></>;
 return <div className="pt-session">{panel(false)}{open&&<div className="pt-overlay" onMouseDown={e=>e.target===e.currentTarget&&setOpen(false)}><section className="pt-modal pt-full-session" role="dialog" aria-label="完整执行会话"><header><div><h2>完整执行会话</h2><small>同一会话记录 · 展开不会重新执行</small></div><button className="pt-icon" aria-label="关闭完整执行会话" onClick={()=>setOpen(false)}><X size={20}/></button></header><div className="pt-full-session-body">{panel(true)}</div></section></div>}</div>
}
export function ManagerSessionPreview({run,task,messages=[],plan=[],member,definitions=[]}){
 const session=run?.managerSessionId??'manager-session-'+task?.id;
 const m=run?.configuration.members.find(m=>m.id===run.managerId)??member;
 const rows=run?run.events.flatMap((e,i)=>groupEventMessages(run,e,i)).map(e=>({...e,who:e.type==='user'?'user':e.type==='delivery'?'product':'manager'})):messages;
 const stages=run?run.nodes.map(n=>({...n,member:run.configuration.members.find(m=>m.id===run.configuration.nodeBindings[n.id]?.binding?.memberId)?.name})):plan;
 return <SessionPreview session={session} title={(m?.name??"负责人")+" · 协调与需求沟通"} member={m} latest={definitions.find(d=>d.id===m?.definitionId)} entries={managerEntries(rows,stages,m,session)} status={run?'按本次工作记录投影':task?.draft?.stage==='awaiting-confirmation'?'等待业务确认':'需求澄清中'} lines={['计划与成员协作基于同一独立工作记录；不启动新的会话。']}/>
}
export function WorkerSessionPreview({run,node,attempt,definitions=[]}){
 const base=syntheticWorkLog(node,attempt),m=run.configuration.members.find(m=>m.id===attempt.memberId);
 const session=attempt.sessionId;
 const middle=[
  ['read','岗位职责 / SOP.md',m?.sop??node.instructions],
  ['read','任务合同',node.instructions+'\n验收：'+node.acceptance],
  ['read','前置输入与验收标准',attempt.inputRefs?.join('\n')||'本次用户确认基线'],
  ['tool','工作方法：'+(attempt.skillPlan?.primary??'岗位 SOP'),''],
  ['read','阶段范围检查','核对当前任务约定，不超出授权。'],
  ['read','阶段性进展','依据当前输入处理本次专业任务；保存当前成果引用。'],
  ['read','交接准备',node.outputArtifact+' · 输出要求及验收合同']
 ].map(([kind,label,out],i)=>({id:attempt.id+'-detail-'+i,kind,...(kind==='tool'?{name:label}:{path:label,output:out})}));
 return <SessionPreview session={session} title={node.name} member={m} latest={definitions.find(d=>d.id===m?.definitionId)} entries={[...base.entries.slice(0,2),...middle,...base.entries.slice(2)]} lines={base.lines} status={attempt.status}/>
}
