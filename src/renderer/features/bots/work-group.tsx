import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {observer} from 'mobx-react-lite';
import {ArrowRight,BookOpen,Ellipsis,FileText,MessageCircle,Plus,Settings2,Users} from 'lucide-react';
import {Button} from '@renderer/lib/ui/button';
import {Input} from '@renderer/lib/ui/input';
import {Textarea} from '@renderer/lib/ui/textarea';
import {rpc} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import {agentTasksStore} from '@renderer/core/agent-tasks-store';
import {useProject} from '@renderer/lib/hooks/useProjects';
import type {ProjectDetail} from '@shared/projects';
import {botRequirementInputSchema,type BotWorkSource} from '@shared/bot-work';
import {botPlanNodeKey,botPlanOutputKey,type BotPlanQualityCheck} from '@shared/bot-plan';
import type {BotTeamRules} from '@shared/bot-config';
import type {z} from 'zod';
import {useBotAction,useBotTypes,useTeamWorks,type BotWork,type ProjectTeam} from './api';
import {BotAvatar,Empty,ErrorLine,Field,Loading,NavTabs,Notice,ReferenceIssues,RowLink,SaveButton,Status,botModelLabel,fileBase64,newId} from './common';
import {GroupMessages} from './group-messages';
import {DocumentMarkdown} from './document-markdown';
import {botAttachmentScope,panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';
import './style.css';
type OriginInput=Parameters<typeof rpc.botWorks.get>[0];
type RunScope=Parameters<typeof rpc.botExecution.attempts>[0];
type Requirement=z.input<typeof botRequirementInputSchema>;
type Attachment=Requirement['attachments'][number];
const attachmentAccessLabel=(access?:'verification-only'|'verification-recipe')=>
  access==='verification-recipe'?'验证配方':access==='verification-only'?'独立验证专用':null;
type LaunchReceipt=Awaited<ReturnType<typeof rpc.botWorks.prepare>>;
type Artifact=Awaited<ReturnType<typeof rpc.botExecution.artifact>>;
type Attempt=Awaited<ReturnType<typeof rpc.botExecution.attempts>>[number];
const workTabs=[{id:'plan',label:'计划'},{id:'tasks',label:'任务'},{id:'members',label:'成员'},{id:'artifacts',label:'成果'}] as const;
type Tab=typeof workTabs[number]['id'];
const workScope=(w:BotWork)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin as OriginInput['origin']});
const runScope=(w:BotWork):RunScope=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:w.run!.id});
const workStatus=(w:BotWork)=>w.run?.state??w.state;
const prepLabel:Record<string,string>={work:'原工作',lead:'负责人',profile:'本机目标',methods:'必要方法',directory:'工作目录','role-and-access':'实际角色与权限'};
const rejectionLabel:Record<string,string>={withdrawn:'原请求已撤回',expired:'原准备已过期','clock-unverified':'原启动时间不可核','requirement-changed':'需求版本已变化','draft-cancelled':'原草案已取消','team-archived':'团队已归档','confirmation-mismatch':'原需求确认不符','configuration-unavailable':'当前团队或目录配置不可用','configuration-drift':'原准备后执行配置或实际事实发生变化，必须重新预检','preflight-blocked':'当前实际准入存在硬性受阻','source-unavailable':'原工作入口不可用'};
function DraftEditor({project,team,work,sourceTaskId,onSaved,onClose}:{
  project:ProjectDetail;team:ProjectTeam;work?:BotWork;sourceTaskId?:string|null;onSaved:(w:BotWork)=>void;onClose:()=>void;
}){
  const sourceTask=sourceTaskId?agentTasksStore.tasks.find(t=>t.taskId===sourceTaskId):undefined;
  const base=work?.requirement,[requestKey]=useState(newId),[title,setTitle]=useState(base?.title??sourceTask?.title??''),[markdown,setMarkdown]=useState(base?.markdown??''),
    [typeId,setTypeId]=useState<string|null>(base?.workTypeId??null),[criteria,setCriteria]=useState<NonNullable<Requirement['acceptanceCriteria']>>(base?.acceptanceCriteria??[{id:'AC1',description:''}]),
    [directoryId,setDirectoryId]=useState<string|null>(work?work.directoryId:sourceTaskId?sourceTask?.dirId??null:project.dirs.find(d=>d.isDefault)?.id??project.dirs[0]?.id??null),
    [attachments,setAttachments]=useState<Attachment[]>(base?.attachments.map(attachment=>({kind:'retained',attachment}))??[]),
    [error,setError]=useState<string|null>(null),action=useBotAction(),types=useBotTypes();
  const addAttachments=(input:HTMLInputElement,access?:'verification-only'|'verification-recipe')=>{
    const files=Array.from(input.files??[]);input.value='';
    if(files.some(f=>f.size>20*1024*1024||!f.size)){setError('单个附件大小必须在 0–20 MiB');return;}
    if(access==='verification-recipe'&&files.some(f=>!f.name.toLowerCase().endsWith('.json')||f.size>512*1024)){
      setError('验证配方须为 512 KiB 内的 JSON 文件');return;
    }
    void Promise.all(files.map(async file=>({kind:'upload' as const,name:file.name,mime:access==='verification-recipe'?'application/json':file.type||'application/octet-stream',
      ...(access?{access}:{}),base64:await fileBase64(file)}))).then(v=>setAttachments(a=>[...a,...v])).catch(()=>setError('附件读取失败'));
  };
  const hasRecipe=attachments.some(a=>(a.kind==='upload'?a:a.attachment).access==='verification-recipe');
  const save=()=>{
    const requirement=botRequirementInputSchema.safeParse({title,markdown,workTypeId:typeId,acceptanceCriteria:criteria,attachments});
    if(!requirement.success){setError(requirement.error.issues[0]?.message??'需求不完整');return;}
    if(!criteria.length){setError('请添加明确可判定的验收条件');return;}
    if(sourceTaskId&&!sourceTask){setError('原任务身份未加载，请返回原任务后重试。');return;}
    setError(null);
    if(work?.state==='accepted'&&work.run)void action.run(()=>rpc.botWorks.proposeRequirementChange({...workScope(work),expectedRevisionId:work.requirement.id,expectedRunVersion:work.run!.version,clientRequestId:requestKey,requirement:requirement.data}),()=>onSaved(work));
    else if(work)void action.run(()=>rpc.botWorks.reviseRequirement({...workScope(work),expectedRevisionId:work.requirement.id,requirement:requirement.data}),onSaved);
    else{
      const uploaded=requirement.data.attachments.filter((a):a is Extract<Attachment,{kind:'upload'}>=>a.kind==='upload');
      const origin:OriginInput['origin']=sourceTaskId?{kind:'task',taskId:sourceTaskId}:{kind:'group',groupId:team.groupId};
      void action.run(()=>rpc.botWorks.createDraft({projectId:project.id,teamId:team.id,origin,clientRequestId:requestKey,directoryId,requirement:{...requirement.data,attachments:uploaded}}),onSaved);
    }
  };
  return <div className="wy-bot-card wy-bot-draft" data-testid="bot-work-draft">
    <div className="wy-bot-inline"><h3>{work?.state==='accepted'?'提出正式 Work 的新需求版本':work?'修订需求确认稿':'发起新 Work'}</h3><Button variant="ghost" size="sm" onClick={onClose}>取消</Button></div>
    {work?.state==='accepted'&&<Notice>提出变更只暂停此 Work 的后续新派发。原确认与旧成果保留；只有你确认候选精确版本且原执行安全收尾，Host 才使用新需求重新核计划。</Notice>}
    {sourceTaskId&&<Notice>原 Agent 任务：{sourceTask?.title??sourceTaskId}。保留其真实身份和目录，确认前不转移运行权。</Notice>}
    <fieldset className="wy-bot-fields" disabled={action.busy}>
      <Field label="工作目标 / 标题"><Input value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：完善工作流中的任务提醒"/></Field>
      {!work&&<Field label="项目工作目录"><select value={directoryId??''} disabled={!!sourceTaskId} onChange={e=>setDirectoryId(e.target.value||null)}><option value="">未选择</option>{project.dirs.map(d=><option key={d.id} value={d.id}>{d.path}</option>)}</select></Field>}
      <Field label="工作类型"><select value={typeId??''} onChange={e=>setTypeId(e.target.value||null)}><option value="">未分类，按实际需求判断</option>{types.data?.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      <Field label="需求正文（Markdown）"><Textarea rows={10} value={markdown} onChange={e=>setMarkdown(e.target.value)} placeholder="目标、包含/不包含、业务规则、约束及必要背景"/></Field>
      <div><h3>验收条件</h3>{criteria.map((c,i)=><div key={i} className="wy-bot-inline wy-bot-ac">
        <Input aria-label={'验收编号 '+(i+1)} value={c.id} onChange={e=>setCriteria(v=>v.map((x,j)=>j===i?{...x,id:e.target.value}:x))}/>
        <Input aria-label={'验收条件 '+(i+1)} value={c.description} onChange={e=>setCriteria(v=>v.map((x,j)=>j===i?{...x,description:e.target.value}:x))} placeholder="可判定的预期行为"/>
        <Button size="sm" variant="ghost" disabled={criteria.length===1} onClick={()=>setCriteria(v=>v.filter((_,j)=>j!==i))}>移除</Button></div>)}
        <Button size="sm" variant="outline" onClick={()=>setCriteria(v=>{let n=1;while(v.some(c=>c.id==='AC'+n))n++;return [...v,{id:'AC'+n,description:''}];})}><Plus size={14}/>添加验收条件</Button>
      </div>
      <div><h3>附件</h3>{attachments.map((a,i)=>{
        const file=a.kind==='upload'?a:a.attachment;
        return <div className="wy-bot-inline" key={i}><FileText size={14}/><span>{file.name}</span>{file.access&&<small>{attachmentAccessLabel(file.access)}</small>}
          <Button variant="ghost" size="sm" onClick={()=>setAttachments(v=>v.filter((_,j)=>i!==j))}>移除</Button></div>;
      })}
        <Field label="需求附件"><input type="file" multiple aria-label="添加需求附件" onChange={e=>addAttachments(e.currentTarget)}/></Field>
        <Field label="独立验证材料"><input type="file" multiple aria-label="添加独立验证材料" onChange={e=>addAttachments(e.currentTarget,'verification-only')}/></Field>
        <Field label="验证配方"><input type="file" accept=".json,application/json" disabled={hasRecipe} aria-label="添加验证配方" onChange={e=>addAttachments(e.currentTarget,'verification-recipe')}/></Field>
      </div>
    </fieldset>
    <ErrorLine error={error||action.error}/><SaveButton label={work?.state==='accepted'?'提交待确认范围变更':'保存需求草稿'} busy={action.busy} onClick={save}/>
  </div>;
}
function RequirementCard({work,project,team,readOnly,onUpdate}:{work:BotWork;project:ProjectDetail;team:ProjectTeam;readOnly:boolean;onUpdate:(w:BotWork)=>void}){
  const [edit,setEdit]=useState(false),[openRevision,setOpenRevision]=useState(false),[historyId,setHistoryId]=useState<string|null>(null),action=useBotAction(),scope=workScope(work);
  const materials=useQuery({queryKey:['bots','preparation-materials',work.projectId,work.teamId,work.id],
    queryFn:()=>rpc.botWorks.preparationMaterials(scope),retry:false,
    refetchInterval:work.state==='draft'?2500:false});
  const history=useQuery({queryKey:['bots','requirement-history',work.id],queryFn:()=>rpc.botWorks.requirementHistory(scope),enabled:openRevision,retry:false});
  const change=useQuery({queryKey:['bots','pending-requirement-change',work.id],queryFn:()=>rpc.botWorks.pendingRequirementChange(scope),enabled:work.state==='accepted'&&typeof rpc.botWorks.pendingRequirementChange==='function',refetchInterval:2000,retry:false});
  const shown=historyId?history.data?.find(r=>r.id===historyId):work.requirement;
  if(edit)return <DraftEditor project={project} team={team} work={work} onClose={()=>setEdit(false)} onSaved={w=>{onUpdate(w);setEdit(false);}}/>;
  const canEdit=!readOnly&&['draft','confirmed'].includes(work.state);
  const canPropose=!readOnly&&work.state==='accepted'&&!!work.run&&!['delivered','failed','cancelled'].includes(work.run.state)&&typeof rpc.botWorks.proposeRequirementChange==='function';
  return <div className="wy-bot-card wy-bot-requirement" data-testid="bot-requirement-card">
    <div className="wy-bot-inline"><h3>需求确认稿 {shown?'· V'+shown.number:'· 原历史暂不可读'}</h3><Status value={work.state}/>
      <Button size="sm" variant="ghost" onClick={()=>{setOpenRevision(v=>!v);setHistoryId(null);}}>历史</Button></div>
    {openRevision&&<Field label="需求修订"><select value={historyId??''} onChange={e=>setHistoryId(e.target.value||null)}><option value="">当前 V{work.requirement.number}</option>{history.data?.filter(r=>r.id!==work.requirement.id).map(r=><option key={r.id} value={r.id}>V{r.number}</option>)}</select></Field>}
    {!shown?<Notice error>原需求版本暂不可读，不以当前版本代替。</Notice>:<><h4>{shown.title}</h4><DocumentMarkdown markdown={shown.markdown} document={{kind:'requirement',scope:{...scope,revisionId:shown.id}}}/>
    <ErrorLine error={materials.error?.message}/>
    {!materials.isError&&materials.data?.filter(m=>m.requirementRevisionId===shown.id||m.summaryRevisions?.includes(shown.id)).map(m=>
      <details className="wy-bot-card" key={m.requestId}>
        <summary>{m.memberName} · {m.template==='requirements'?'需求建议稿':'原型建议稿'}</summary>
        <p>{m.instruction}</p>
        {m.sent?.map(n=><div key={n.requestId}>
          <small>{n.kind==='question'?'补问':n.kind==='answer'?'答复':'交接给'} {n.recipient}{n.material&&' · '+n.material.digest.slice(0,14)}</small>
          <p>{n.text}</p>
        </div>)}
        {m.result?<><small>原件摘要 {m.result.digest.slice(0,14)} · 仅供确认参考</small>
          <pre className="wy-bot-document">{m.result.markdown}</pre></>:<p className="wy-bot-muted">{m.state==='failed'?'准备任务已结束，未提交建议稿':m.state==='blocked'?'执行结果待核实，请查看原准备会话':'尚无提交的建议稿'}</p>}
        <Button size="sm" variant="ghost" onClick={()=>navigation.openAgentTask(m.taskId,true)}>查看准备会话</Button>
      </details>)}
    <div className="wy-bot-ac-list"><strong>实际验收条件</strong>{shown.acceptanceCriteria.map(c=><div key={c.id}><b>{c.id}</b><span>{c.description}</span></div>)}</div>
    {!!shown.attachments.length&&<div className="wy-bot-file-list">{shown.attachments.map(a=><div key={a.content.id}>
      <Button size="sm" variant="ghost" aria-label={'打开需求 V'+shown.number+' 附件 '+a.name+'（只读）'} onClick={()=>{
        const taskId=work.origin.kind==='task'?work.origin.taskId:null;
        navigation.setBotWorkspace(work.directoryId,taskId,work.id);
        panelsFor(taskId?{kind:'task',taskId}:{kind:'project',projectId:work.projectId}).showAttachment({
          kind:'bot-requirement',request:{...scope,revisionId:shown.id,attachmentId:a.content.id},name:a.name,revisionNumber:shown.number,digest:a.content.digest,selectionKey:newId(),
        });
      }}><FileText size={14}/>{a.name}</Button><small>{a.access&&attachmentAccessLabel(a.access)+' · '}{(a.content.bytes/1024).toFixed(1)} KiB · {a.content.digest.slice(0,12)}</small></div>)}</div>}
    <small className="wy-bot-muted">精确版本：{shown.digest.slice(0,14)} · {new Date(shown.savedAt).toLocaleString()}</small></>}
    {!historyId&&canEdit&&<div className="wy-bot-inline">
      <Button variant="outline" disabled={action.busy} onClick={()=>setEdit(true)}>修改需求</Button>
      {work.state==='draft'&&<Button disabled={action.busy||!work.requirement.acceptanceCriteria.length} onClick={()=>void action.run(()=>rpc.botWorks.confirmRequirement({...scope,revisionId:work.requirement.id,contentDigest:work.requirement.digest}),onUpdate)}>确认此需求版本</Button>}
      <Button variant="ghost" disabled={action.busy} onClick={()=>{if(window.confirm('取消此未受理 Work？原需求和历史会保留。'))void action.run(()=>rpc.botWorks.cancelDraft({...scope,expectedRevisionId:work.requirement.id}),onUpdate);}}>取消工作</Button>
    </div>}
    {!historyId&&canPropose&&change.isSuccess&&!change.data&&<Button variant="outline" disabled={action.busy} onClick={()=>setEdit(true)}>提出范围变更</Button>}
    {change.data&&<div className="wy-bot-card" data-testid="bot-pending-requirement-change"><h3>待本人决定 · 新需求 V{change.data.candidate.number}</h3><Notice>原确认版仍有效；本 Work 暂停新派发，不改变其他 Work。</Notice>
      <h4>{change.data.candidate.title}</h4><DocumentMarkdown markdown={change.data.candidate.markdown} document={{kind:'requirement',scope:{...scope,revisionId:change.data.candidate.id}}}/>
      <div className="wy-bot-ac-list">{change.data.candidate.acceptanceCriteria.map(c=><div key={c.id}><b>{c.id}</b>{c.description}</div>)}</div><small>候选摘要 {change.data.candidateDigest.slice(0,14)}</small>
      {canPropose&&<div className="wy-bot-inline">{(['confirm','reject'] as const).map(decision=><Button key={decision} variant={decision==='confirm'?'default':'outline'} disabled={action.busy} onClick={()=>void action.run(()=>rpc.botWorks.decideRequirementChange({...scope,clientRequestId:change.data!.clientRequestId,candidateRevisionId:change.data!.candidateRevisionId,candidateDigest:change.data!.candidateDigest,decision}),()=>onUpdate(work))}>{decision==='confirm'?'确认新需求版本':'拒绝变更'}</Button>)}</div>}
    </div>}
    <ErrorLine error={action.error||history.error?.message||change.error?.message}/>
  </div>;
}
type LaunchPlan=NonNullable<Awaited<ReturnType<typeof rpc.botPlans.current>>['candidate']>;
function LaunchChecks({checks}:{checks:LaunchReceipt['checks']}){
  return <div className="wy-bot-checklist">{checks.map(check=><div key={check.key}>
    <Status value={check.state}/>
    <div className="wy-bot-check-details">
      <b>{check.key}</b>
      <small>期望行为 <span>{check.expected}</span></small>
      <small>实际结果 <span>{check.actual}</span></small>
      {check.planDiagnostics&&<details>
        <summary>计划诊断（{check.planDiagnostics.length} 项）</summary>
        <ul>{check.planDiagnostics.map(({code,path,message},index)=><li key={index}>
          <code>{code}</code>{path&&<> <code>{path}</code></>}
          <small>{message}</small>
        </li>)}</ul>
      </details>}
    </div>
  </div>)}</div>;
}
function LaunchPanel({work,team,plan,readOnly,onUpdate}:{work:BotWork;team:ProjectTeam;plan?:LaunchPlan|null;readOnly:boolean;onUpdate:()=>void}){
  const scope=workScope(work),action=useBotAction(),history=useQuery({queryKey:['bots','launches',work.id],queryFn:()=>rpc.botWorks.launchHistory(scope),refetchInterval:2000,retry:false}),
    storageKey='wy-bot-launch-original:'+work.projectId+':'+work.teamId+':'+work.id,
    [pendingKey,setPendingKey]=useState<string|null>(()=>{try{return localStorage.getItem(storageKey);}catch{return null;}}),[current,setCurrent]=useState<LaunchReceipt|null>(null),[storageError,setStorageError]=useState<string|null>(null),[explicit,setExplicit]=useState<Record<string,string>>({}),
    [historicalKey,setHistoricalKey]=useState<string|null>(null);
  const stored=(history.data??[]).map(r=>current?.clientRequestId===r.clientRequestId&&r.state==='prepared'&&current.state!=='prepared'?current:r),newest=stored[0];
  // A returned original receipt may precede the query's refresh. Never
  // replace an authoritative terminal history row with a stale prepared one.
  const preferCurrent=!!current&&(!newest||current.clientRequestId===newest.clientRequestId&&newest.state==='prepared'&&current.state!=='prepared'||
    !stored.some(r=>r.clientRequestId===current.clientRequestId)&&current.preparedAt>=newest.preparedAt);
  const latest=preferCurrent?current!:newest,rows=latest?[latest,...stored.filter(r=>r.clientRequestId!==latest.clientRequestId)]:stored;
  if(current&&!rows.some(r=>r.clientRequestId===current.clientRequestId))rows.push(current);
  const receipt=historicalKey?rows.find(r=>r.clientRequestId===historicalKey):latest;
  // Persist the original identity before invoking IPC, not the potentially
  // ambiguous outcome; the host remains authoritative for every receipt.
  const begin=(key:string)=>{
    try{localStorage.setItem(storageKey,key);setPendingKey(key);setStorageError(null);return true;}
    catch{setStorageError('无法持久保存原请求键，已阻止调用。');return false;}
  };
  const settled=(value:LaunchReceipt)=>{
    setCurrent(value);try{localStorage.removeItem(storageKey);setPendingKey(null);setStorageError(null);}
    catch{setStorageError('原请求已返回，暂不能清除本机原键；请仍按原请求核对。');}
    onUpdate();
  };
  const prepare=()=>{
    if(!work.confirmation||!plan?.digest||historicalKey||pendingKey||!history.isSuccess)return;
    const clientRequestId=newId();if(!begin(clientRequestId))return;
    void action.run(()=>rpc.botWorks.prepare({...scope,clientRequestId,requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,
      plan:{id:plan.id,digest:plan.digest!},selectedRoles:Object.entries(explicit).filter(([,value])=>!!value).map(([roleKey,instanceId])=>({roleKey,instanceId})),previousRejectedReceiptId:receipt?.state==='rejected'?receipt.receipt?.id??null:null}),settled);
  };
  const queryOriginal=()=>{if(pendingKey)void action.run(()=>rpc.botWorks.launchReceipt({...scope,clientRequestId:pendingKey}),value=>{
    if(value){settled(value);setHistoricalKey(latest&&value.clientRequestId!==latest.clientRequestId?value.clientRequestId:null);}
  });};
  const settle=(accept:boolean)=>{
    if(historicalKey||!receipt||receipt.state!=='prepared')return;
    const input={...scope,clientRequestId:receipt.clientRequestId,prepareId:receipt.prepareId,intentDigest:receipt.intentDigest};
    if(!begin(receipt.clientRequestId))return;void action.run(()=>accept?rpc.botWorks.accept(input):rpc.botWorks.withdraw(input),settled);
  };
  if(!plan&&!rows.length&&!pendingKey&&!history.error)return null;
  return <div className="wy-bot-card"><h3>启动前核验</h3>
    {(rows.length>1||historicalKey)&&<Field label="启动请求记录"><select value={historicalKey??''} onChange={e=>{setHistoricalKey(e.target.value||null);}}>
      <option value="">当前原请求 {latest?.clientRequestId.slice(0,10)??''}</option>
      {rows.filter(r=>r.clientRequestId!==latest?.clientRequestId||r.clientRequestId===historicalKey).map(r=><option key={r.clientRequestId} value={r.clientRequestId}>原键记录 · {r.clientRequestId.slice(0,10)} · {r.state}</option>)}
      {historicalKey&&!receipt&&<option value={historicalKey}>原历史请求暂不可核</option>}
    </select></Field>}
    {historicalKey&&<Notice>{receipt?'仅查看此精确历史请求；不以历史回执发出新请求。':'原历史请求目前不可核，不以当前记录替代。'}</Notice>}
    {receipt&&<div><div className="wy-bot-inline"><Status value={receipt.state}/><small title={receipt.clientRequestId}>原请求 {receipt.clientRequestId.slice(0,10)}</small></div>
      {receipt.state==='rejected'&&<Notice error>{rejectionLabel[receipt.receipt?.reason??'']??'原预检已终结拒绝；未建立正式 Run'}</Notice>}
      <h4>{receipt.state==='rejected'?'终结时实际诊断':'原准备检查'}</h4>
      <LaunchChecks checks={receipt.state==='rejected'?receipt.settlementChecks??[]:receipt.checks}/>
      {receipt.state==='rejected'&&<details><summary>原准备检查（历史，不代表当前已核）</summary><LaunchChecks checks={receipt.checks}/></details>}
      {receipt.receipt&&<small title={receipt.receipt.id}>原终结回执 {receipt.receipt.id.slice(0,12)} · {receipt.receipt.reason??receipt.receipt.state}</small>}
    </div>}
    {!readOnly&&work.state==='confirmed'&&plan?.state==='validated'&&!historicalKey&&!pendingKey&&receipt?.state!=='prepared'&&receipt?.state!=='accepted'&&<div className="wy-bot-fields">
      <h4>本次显式成员选择（可选）</h4><small>未选沿用已核计划与团队默认；明确选择不同成员须负责人重提匹配计划，不能静默改写原合同。</small>
      {[...new Set(plan.document?.entries.flatMap(e=>e.kind==='task'?[e.roleKey]:e.tickets.map(t=>t.roleKey))??[])].map(role=><Field key={role} label={'本次成员 '+role}>
        <select value={explicit[role]??''} onChange={e=>setExplicit(v=>({...v,[role]:e.target.value}))}><option value="">按已核计划或默认</option>
        {team.members.filter(m=>m.state==='active'&&m.revision.config.roleKeys.includes(role)).map(m=><option key={m.id} value={m.id}>{m.revision.config.name} · {m.id}</option>)}</select></Field>)}
    </div>}
    {pendingKey&&<div className="wy-bot-inline"><Notice>原请求结果待核，不生成新键。</Notice><Button variant="outline" disabled={action.busy} onClick={queryOriginal}>查询原收据</Button></div>}
    {!readOnly&&work.state==='confirmed'&&!historicalKey&&!pendingKey&&plan?.state==='validated'&&<>
      {!history.isSuccess&&!current?<Notice>先读取宿主原启动历史；未核对前不发行新请求。</Notice>:receipt?.state==='prepared'?<div className="wy-bot-inline"><Button disabled={action.busy} onClick={()=>settle(true)}>确认启动</Button><Button variant="outline" disabled={action.busy} onClick={()=>settle(false)}>撤回准备</Button></div>:
        <Button disabled={action.busy||receipt?.state==='accepted'} onClick={prepare}>{receipt?.state==='rejected'?'按原拒绝收据重新预检':'运行启动预检'}</Button>}
    </>}
    <ErrorLine error={storageError||action.error||history.error?.message}/>
  </div>;
}
type RuleFact=BotTeamRules['rules'][number]['when'][number];
const qualityKind={review:'独立评审',test:'实际测试',coverage:'业务覆盖'} as const;
const conditionLabel=(fact:RuleFact)=>{
  switch(fact.kind){
    case 'artifact-type':return '成果类型 (artifact-type)：'+fact.value;
    case 'template-kind':return '模板类型 (template-kind)：'+fact.value;
    case 'change-kind':return '实际变更事实 (change-kind)：'+fact.value;
    case 'work-type':return '工作类型 (work-type)：'+fact.workTypeId;
    case 'member-participation':return '实际成员 (member-participation)：'+fact.instanceId;
  }
};
function PlanQualityContract({checks,rules,sealed,members,owners}:{checks:BotPlanQualityCheck[];rules:ProjectTeam['ruleRevision']|null;sealed:boolean;members:Map<string,string>;owners:Map<string,string>}){
  const member=(id:string)=>members.has(id)?`${members.get(id)} · ${id}`:id;
  return <div className="wy-bot-card" aria-label="计划条件与绑定"><h3>条件检查合同（{checks.length} 项）</h3>
    <p className="wy-bot-muted">这里只显示原计划的质量条件和责任绑定，实际判决仍由宿主 Gate 决定。</p>
    {rules?<small>{sealed?'原冻结规则':'当前规则与候选执行配置一致（未封存）'} R{rules.number} · {rules.id}</small>:
      !!checks.length&&<Notice>{sealed?'原冻结规则待核，不以当前规则替代。':'候选原执行配置待核，不以当前修改后的规则替代。'}</Notice>}
    {checks.map((check,i)=>{
      const b=check.binding,rule=b.kind==='team-rule'?rules?.rules.rules.find(r=>r.id===b.ruleId):undefined;
      const bound=b.kind==='team-rule'?rule?.checks.find(c=>c.key===b.checkKey):undefined;
      const reviewer=botPlanNodeKey(check.reviewer),owner=owners.get(reviewer);
      const title=b.kind==='team-rule'?rule?.name??'原团队规则绑定':b.kind==='member-review'?'成员独立复核绑定':'普通 Bug 评审绑定';
      return <details open={checks.length<=8} key={`${botPlanOutputKey(check.target)}:${i}`} className="wy-bot-review-record"><summary><b>{title}</b></summary>
        <small>目标成果：{botPlanOutputKey(check.target)}</small><small>执行检查的计划节点：{reviewer}{owner?' · '+member(owner):''}</small><small>独立判决维度：{check.dimensions.join('、')}</small>
        {!!check.documentChecks?.length&&<><small>独立确定性文档核对（不代替作者自测或软件实测）</small>
          {check.documentChecks.map(v=><div key={v.dimension} className="wy-bot-review-dimension"><b>{v.dimension}</b><small>{v.check.outputKey} / {v.check.section} · {v.check.match==='equals'?'准确相等':'包含准确文本'}</small>
            <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{v.check.text}</pre></div>)}</>}
        {b.kind==='team-rule'?<><small>绑定 (team-rule)：{b.ruleId} · {b.checkKey}</small>
          {rule&&bound?<><small>规则状态：{rule.enabled?'启用':'停用'} · 适用条件（同时满足）</small>
            {rule.when.map((fact,n)=><small key={n}>{conditionLabel(fact)}</small>)}
            {rule.deferForWorkTypeId&&<small>待真实变更事实核定时可暂缓安排：{rule.deferForWorkTypeId}</small>}
            <small>检查类型：{qualityKind[bound.kind]} · 绑定成员：{bound.memberId?member(bound.memberId):bound.unassignedLabel??'未绑定'}</small>
            {!!bound.independentOf.length&&<small>独立于：{bound.independentOf.map(v=>({author:'作者',tester:'测试者',reviewer:'评审者'}[v])).join('、')}</small>}
            {!!bound.waitForKinds?.length&&<small>必须等待：{bound.waitForKinds.map(v=>qualityKind[v]).join('、')}</small>}
            {!!bound.predecessorKeys.length&&<small>原前置检查：{bound.predecessorKeys.join('、')}</small>}</>:<small>原规则/检查详情未核，不据此推断适用或通过。</small>}</>:
          b.kind==='member-review'?<small>绑定 (member-review)：原作者 {member(b.authorInstanceId)}</small>:<small>绑定 (ordinary-bug-review)：原独立审核成员 {member(b.reviewerInstanceId)}</small>}
      </details>;
    })}
  </div>;
}
function PlanRevisionHistory({scope,currentId}:{scope:Parameters<typeof rpc.botPlans.history>[0];currentId?:string}){
  const [open,setOpen]=useState(false),[selected,setSelected]=useState<string|null>(null);
  const history=useQuery({queryKey:['bots','plan-history',scope.projectId,scope.teamId,scope.workId],queryFn:()=>rpc.botPlans.history(scope),enabled:open,retry:false});
  const detail=useQuery({queryKey:['bots','plan-revision',scope.projectId,scope.teamId,scope.workId,selected],queryFn:()=>rpc.botPlans.get({...scope,revisionId:selected!}),enabled:open&&selected!==null,retry:false});
  const wrongScope=history.data?.some(r=>r.workId!==scope.workId);
  const shown=detail.data?.id===selected&&detail.data?.workId===scope.workId?detail.data:null;
  const deps=(values:Parameters<typeof botPlanNodeKey>[0][])=>values.length?'前置 '+values.map(botPlanNodeKey).join(', '):'无任务前置';
  return <>
    <Button size="sm" variant="outline" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setSelected(null);}}>计划历史</Button>
    {open&&<section className="wy-bot-card" aria-label="原计划修订历史">
      <h3>原计划修订历史</h3><Notice>仅查看原候选、封存合同和诊断；历史不改变当前计划、执行状态或权限，不提供重新启动。</Notice>
      {history.isLoading&&<Loading/>}
      {wrongScope?<Notice error>原计划历史归属不符。</Notice>:history.data&&<div className="wy-bot-fields">
        {!history.data.length&&<Empty title="暂无原计划修订" icon="file"/>}
        {history.data.map(r=><RowLink key={r.id} active={selected===r.id} label={'查看计划 V'+r.ordinal+'（只读）'} onClick={()=>setSelected(r.id)}>
          <span><b>V{r.ordinal}{r.id===currentId?' · 当前版本':''}</b><small>{r.id}</small></span><Status value={r.state}/>
        </RowLink>)}
      </div>}
      {selected!==null&&detail.isLoading&&<Loading/>}
      {selected!==null&&!detail.isLoading&&!shown&&<Notice error>原计划版本暂不可读，不以当前版本代替。</Notice>}
      {shown&&<div className="wy-bot-review-record">
        <div className="wy-bot-inline"><h4>原计划 V{shown.ordinal}</h4><Status value={shown.state}/></div>
        <small>原计划 ID：{shown.id} · 原基础版本：{shown.baseRevisionId??'首次提交'}</small>
        <small>原需求：{shown.requirementRevisionId} · 原需求摘要：{shown.requirementDigest}</small>
        <small>原执行配置摘要：{shown.configDigest}</small>
        <small>原计划摘要：{shown.digest?<code style={{overflowWrap:'anywhere'}}>{shown.digest}</code>:'未核验通过'}</small>
        <small>原提交键：{shown.source.clientRequestId} · 原 Task/Run/Turn：{shown.source.taskId} / {shown.source.runId} / {shown.source.turnId}</small>
        {!!shown.diagnostics.length&&<div><h4>原拒绝诊断</h4>{shown.diagnostics.map((d,i)=><Notice key={i} error>{d.code} · {d.path}：{d.message}</Notice>)}</div>}
        {shown.document&&<div><h4>原计划依赖</h4><p>{shown.document.purpose}</p>{shown.document.stages.map(stage=><div className="wy-bot-review-record" key={stage.id}><b>{stage.title}</b>
          {shown.document!.entries.filter(e=>e.stageId===stage.id).map(e=><div className="wy-bot-review-record" key={e.id}><b>{e.goal}</b><small>{e.id} · {deps(e.dependsOn)}</small>
            {e.kind==='group'&&e.tickets.map(t=><div key={t.id}><b>{t.goal}</b><small>{e.id}/{t.id} · {deps(t.dependsOn)}</small></div>)}</div>)}</div>)}</div>}
        <details><summary>原提交内容（只读）</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(shown.original,null,2)}</pre></details>
      </div>}
      <ErrorLine error={history.error?.message||detail.error?.message}/>
    </section>}
  </>;
}
function PlanningView({work,team,readOnly,onUpdate}:{work:BotWork;team:ProjectTeam;readOnly:boolean;onUpdate:()=>void}){
  const scope={projectId:work.projectId,teamId:work.teamId,workId:work.id},origin=workScope(work),action=useBotAction();
  const plan=useQuery({queryKey:['bots','plan',work.id],queryFn:()=>rpc.botPlans.current(scope),refetchInterval:2000,retry:false});
  const readiness=useQuery({queryKey:['bots','planning-readiness',work.id],queryFn:()=>rpc.botWorks.planningStatus(origin),enabled:['draft','confirmed'].includes(work.state),refetchInterval:3000,retry:false});
  const active=plan.data?.sealed??plan.data?.candidate,stages=active?.document?.stages??[],entries=active?.document?.entries??[];
  const nodes=useQuery({queryKey:['bots','plan-nodes',work.id,work.run?.id,active?.id],queryFn:()=>rpc.botPlans.nodes(runScope(work)),enabled:!!work.run&&!!active,refetchInterval:2000,retry:false});
  const frozen=useQuery({queryKey:['bots','frozen-members',work.id,work.run?.id],queryFn:()=>rpc.botWorks.frozenMembers(workScope(work)),enabled:!!work.run&&typeof rpc.botWorks?.frozenMembers==='function',retry:false});
  const original=work.run&&frozen.data?.executionDigest===active?.configDigest?frozen.data:null;
  const live=!work.run&&team.executionDigest===active?.configDigest?team:null;
  const ruleRevision=original?.ruleRevision??live?.ruleRevision??null;
  const memberNames=new Map<string,string>((original?.members??live?.members.map(m=>({id:m.id,name:m.revision.config.name}))??[]).map(m=>[m.id,m.name]));
  const owners=new Map<string,string>();
  for(const e of entries){if(e.kind==='task')owners.set(e.id,e.ownerInstanceId);else for(const t of e.tickets)owners.set(e.id+'/'+t.id,t.ownerInstanceId);}
  // A concurrent sealed-plan revision must not pair old stage/contracts with new execution states.
  const actualNodes=nodes.data?.length&&nodes.data.every(n=>n.planRevisionId===active?.id)?nodes.data:undefined;
  const count=(stageId?:string)=>entries.filter(e=>!stageId||e.stageId===stageId).reduce((sum,e)=>sum+(e.kind==='task'?1:e.tickets.length),0);
  const originalTurn=readiness.data?.originalTurn;
  const pendingPreparation=originalTurn&&['accepted','dispatching','started'].includes(originalTurn.status);
  return <section className="wy-bot-work-pane">
    <div className="wy-bot-inline"><h3>当前计划</h3>{active&&<Status value={active.state}/>}</div>
    <PlanRevisionHistory scope={scope} currentId={active?.id}/>
    {plan.data?.latest?.state==='rejected'&&plan.data.latest.id!==active?.id&&<div className="wy-bot-card"><div className="wy-bot-inline"><h3>最近拒绝的候选计划 V{plan.data.latest.ordinal}</h3><Status value="rejected"/></div>
      <p className="wy-bot-muted">原合法计划不变；此候选未核验通过，不进入派发。</p>{plan.data.latest.diagnostics.map((d,i)=><Notice key={i} error>{d.path}：{d.message}</Notice>)}</div>}
    {!active&&<div className="wy-bot-card"><Empty title="尚无实际负责人提交的计划" icon="file"><span>确认前只允许准备，宿主核原结果和准入后才建立 Run。</span></Empty>
      {readiness.data&&<div className="wy-bot-checklist">{readiness.data.checks.map(c=><div key={c.key}><Status value={c.state}/><span><b>{prepLabel[c.key]??c.key}</b><small>{c.detail}</small></span></div>)}</div>}
      {originalTurn&&<div className="wy-bot-review-record"><b>原计划准备回合</b><Status value={pendingPreparation?(originalTurn.status==='accepted'?'queued':'running'):originalTurn.status}/>
        {originalTurn.errorCode&&<Notice error>{originalTurn.errorCode==='stream-interrupted'?'供应商响应流中断；原回执已保留。':'原执行器报错；请查看原任务和回执。'}</Notice>}
        {originalTurn.status==='unknown'?<small>原回执待核。先查看原任务，不重新发行，也不解除未知资源占用。</small>:
          !pendingPreparation&&<small>原输入已保留，不自动重新发行。若需继续，可回复当前 Work 的新补充说明，由同一负责人重新读取当前资料并提交候选。</small>}
      </div>}
      {!readOnly&&['draft','confirmed'].includes(work.state)&&<div className="wy-bot-inline">
        {!originalTurn&&<Button disabled={action.busy} onClick={()=>void action.run(()=>rpc.botWorks.startPlanning(origin),()=>void readiness.refetch())}>由负责人准备计划</Button>}
        {readiness.data?.taskId&&<Button variant="outline" onClick={()=>navigation.openAgentTask(readiness.data!.taskId!,true)}>查看原准备任务</Button>}</div>}
      <ErrorLine error={action.error||readiness.error?.message}/>
    </div>}
    {active&&<>
      <p className="wy-bot-muted">V{active.ordinal} · {active.digest?.slice(0,14)??'无有效摘要'} · {active.document?.purpose??'候选未通过核验'}</p>
      {!!active.diagnostics.length&&<div className="wy-bot-card"><h3>计划诊断</h3>{active.diagnostics.map((d,i)=><Notice key={i}>{d.path}：{d.message}</Notice>)}</div>}
      {active.document&&<p className="wy-bot-muted">{stages.length} 个阶段 · {count()} 个{work.run?'封存计划任务节点':'候选任务节点'}</p>}
      {work.run&&!actualNodes&&<Notice>当前封存计划的执行节点状态待核，不采用其他计划版本的节点状态。</Notice>}
      {stages.map(stage=><div className="wy-bot-card" key={stage.id}><div className="wy-bot-inline"><h3>{stage.title}</h3><small>{count(stage.id)} 个计划节点</small></div>
        {actualNodes?.filter(n=>n.stageId===stage.id).map(n=><div className="wy-bot-plan-node" key={n.nodeKey}><span><b>{n.task.goal}</b><small>{n.nodeKey} · {n.dependencies.length?('前置 '+n.dependencies.join(', ')):'无任务前置'}</small></span><small>{memberNames.get(n.task.ownerInstanceId)??'原冻结成员待核'}</small><Status value={n.state}/></div>)}
        {!work.run&&entries.filter(e=>e.stageId===stage.id).map(e=><div className="wy-bot-plan-node" key={e.id}><div><b>{e.goal}</b><small>{e.id} · {e.dependsOn.length?'前置 '+e.dependsOn.map(botPlanNodeKey).join(', '):'无任务前置'}</small>{e.kind==='group'&&<><small>任务组 · {e.tickets.length} 个候选票据</small>{e.tickets.map(t=><small key={t.id}>{e.id}/{t.id} · {t.goal}{t.dependsOn.length?' · 前置 '+t.dependsOn.map(botPlanNodeKey).join(', '):''}</small>)}</>}</div><Status value="validated"/></div>)}</div>)}
      {active.document&&entries.some(e=>(e.kind==='task'?[e]:e.tickets).some(t=>t.access?.paths?.length))&&<div className="wy-bot-card" aria-label="计划项目文件范围"><h3>计划项目文件范围</h3>
        <p className="wy-bot-muted">{work.run?'原封存请求及其实际准入以原预检与当前权限为准。':'以下是逐任务提出的确切路径与操作，不是当前权限；请在实际预检、确认前核对。'}</p>
        {entries.flatMap(e=>(e.kind==='task'?[{node:e.id,task:e}]:e.tickets.map(t=>({node:e.id+'/'+t.id,task:t}))).flatMap(({node,task})=>(task.access?.paths??[]).map(p=><div key={node+':'+p.operation+':'+p.path} className="wy-bot-review-record"><b>{node} · {p.operation==='read'?'只读':'写入请求'}</b>
          <small>{task.access.policyRef==='willyou-host-project-snapshot-read-v1'?'仅本任务已提交冻结版本（实际提交号见预检），不带未提交改动':task.access.policyRef}</small><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{p.path}</pre></div>)))}
      </div>}
      {active.document&&entries.some(e=>(e.kind==='task'?[e]:e.tickets).some(t=>t.validation?.some(v=>v.documentCheck)))&&<div className="wy-bot-card" aria-label="确定性文档验证合同"><h3>确定性文档验证合同</h3>
        <p className="wy-bot-muted">逐条核对实际封存段落和以下原判据；只证明准确文本，不代表其它业务、专业审核或软件实测。</p>
        {entries.flatMap(e=>(e.kind==='task'?[{node:e.id,task:e}]:e.tickets.map(t=>({node:e.id+'/'+t.id,task:t}))).flatMap(({node,task})=>(task.validation??[]).flatMap(v=>v.documentCheck?[<div key={node+':'+v.key} className="wy-bot-review-record"><b>{node} · {v.key}</b>
          <small>{v.expected} · 验收编号：{v.criterionIds.join('、')||'无'}</small>
          <small>{v.documentCheck.outputKey} / {v.documentCheck.section} · {v.documentCheck.match==='equals'?'准确相等':'包含准确文本'}</small><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{v.documentCheck.text}</pre></div>]:[])))}
      </div>}
      {active.document&&<PlanQualityContract key={active.id} checks={active.document.checks} rules={ruleRevision} sealed={!!work.run} members={memberNames} owners={owners}/>}
    </>}
    <LaunchPanel work={work} team={team} plan={plan.data?.candidate??plan.data?.sealed} readOnly={readOnly} onUpdate={onUpdate}/>
    <ErrorLine error={plan.error?.message||nodes.error?.message||frozen.error?.message}/>
  </section>;
}
function TaskAttemptDetail({work,attempt,isLatest}:{work:BotWork;attempt:Attempt;isLatest:boolean}){
  const [searchValue,setSearchValue]=useState(''),[search,setSearch]=useState(''),searchEpoch=useRef(0);
  const scope=runScope(work),handoff=useQuery({queryKey:['bots','handoff',attempt.id],queryFn:()=>rpc.botExecution.handoff({scope,attemptId:attempt.id}),retry:false}),
    gates=useQuery({queryKey:['bots','gates',work.id,attempt.nodeKey],queryFn:()=>rpc.botExecution.gates({scope,nodeKey:attempt.nodeKey}),enabled:isLatest,refetchInterval:2000,retry:false}),
    timeline=useQuery({queryKey:['bots','attempt-timeline',attempt.id,search],queryFn:()=>rpc.botExecution.attemptTimeline({scope,attemptId:attempt.id,query:search||undefined}),enabled:!!attempt.actual.taskId&&typeof rpc.botExecution?.attemptTimeline==='function',refetchInterval:search?false:2000,retry:false}),
    outcomes=useQuery({queryKey:['bots','attempt-outcomes',attempt.id],queryFn:()=>rpc.botExecution.attemptOutcomes({scope,attemptId:attempt.id}),enabled:typeof rpc.botExecution?.attemptOutcomes==='function',refetchInterval:2000,retry:false}),
    results=useQuery({queryKey:['bots','results',work.run?.id],queryFn:()=>rpc.botExecution.results(scope),enabled:typeof rpc.botExecution?.results==='function',refetchInterval:2000,retry:false}),
    budget=useQuery({queryKey:['bots','budget',work.id],queryFn:()=>rpc.botControls.budget(workScope(work)),enabled:!!work.run&&typeof rpc.botControls?.budget==='function',refetchInterval:2000,retry:false}),
    contextReceipts=useQuery({queryKey:['bots','attempt-context-receipts',attempt.id],queryFn:()=>rpc.botExecution.attemptContextReceipts({scope,attemptId:attempt.id}),enabled:!!attempt.actual.taskId&&typeof rpc.botExecution?.attemptContextReceipts==='function',refetchInterval:2000,retry:false}),
    frozen=useQuery({queryKey:['bots','frozen-members',work.id,work.run?.id],queryFn:()=>rpc.botWorks.frozenMembers(workScope(work)),enabled:!!work.run&&typeof rpc.botWorks?.frozenMembers==='function',retry:false}),
    [earlier,setEarlier]=useState<NonNullable<Awaited<ReturnType<typeof rpc.botExecution.attemptTimeline>>['items']>>([]),[before,setBefore]=useState<number|null|undefined>(undefined),[incomplete,setIncomplete]=useState(false),action=useBotAction();
  const [olderContext,setOlderContext]=useState<Awaited<ReturnType<typeof rpc.botExecution.attemptContextReceipts>>['entries']>([]),[contextBefore,setContextBefore]=useState<number|null|undefined>(undefined),[contextUnverified,setContextUnverified]=useState(0);
  const items=[...new Map([...earlier,...(timeline.data?.items??[])].map(v=>[v.itemId,v])).values()].sort((a,b)=>a.ordinal-b.ordinal),cursor=before!==undefined?before:timeline.data?.before;
  const originalResults=results.data?.filter(r=>r.attemptId===attempt.id)??[],member=frozen.data?.members.find(m=>m.id===attempt.memberId&&m.revisionId===attempt.memberRevisionId);
  const originalUsage=(budget.data?.operations??[]).filter(o=>o.workRunId===work.run?.id&&!!attempt.actual.taskId&&
    o.input.taskId===attempt.actual.taskId&&(o.attemptId===attempt.id||
      o.attemptId===null&&!!attempt.actual.turnId&&o.input.turnId===attempt.actual.turnId));
  const contextItems=[...new Map([...olderContext,...(contextReceipts.data?.entries??[])].map(v=>[v.seq,v])).values()].sort((a,b)=>a.seq-b.seq),contextCursor=contextBefore!==undefined?contextBefore:contextReceipts.data?.before;
  const changeSearch=(value:string)=>{searchEpoch.current++;setSearch(value);setEarlier([]);setBefore(undefined);setIncomplete(false);};
  return <div className="wy-bot-card"><div className="wy-bot-inline"><h3>{attempt.nodeKey} · 尝试 {attempt.ordinal}</h3><Status value={attempt.state}/></div>
    {isLatest&&work.run?.requiredMethodBlock?.nodeKey===attempt.nodeKey&&<Notice error>原必需方法包暂不可用。修复原版本后，可在工作信息中重新核验。</Notice>}
    {!isLatest&&<Notice>这是原历史尝试，不显示当前新版的质量结论作为本次判决。</Notice>}
    <p><b>{member?.name??'原冻结成员待核'}</b> · 原合同 {attempt.contractDigest.slice(0,12)} · 输入 {attempt.inputDigest.slice(0,12)}</p>
    <small className="wy-bot-muted">原实际成员 {attempt.memberId} · 冻结实例修订 {attempt.memberRevisionId}{member?' · V'+member.revisionNumber+' / 模板 V'+member.templateVersion+' · '+botModelLabel(member.model):'（模板/模型具体信息待核）'}</small>
    <p className="wy-bot-muted">原操作 {attempt.requestKey}。实际任务：{attempt.actual.taskId??'未受理'}</p>
    {attempt.actual.taskId&&<details className="wy-bot-card"><summary>本次尝试原用量与计量来源</summary>
      {budget.isError?<small>原计量收据暂不可核，未知不记零。</small>:budget.isLoading?<small>正在核对原计量收据。</small>:
        !originalUsage.length&&<small>尚无此原尝试可核计量收据。未知不记零。</small>}
      {originalUsage.map(op=>{
        const conflict=budget.data?.conflictingOperations?.includes(op.id)||op.state==='unknown',usage=op.usage;
        const money=(value:number|null|undefined)=>conflict||value===null||value===undefined||!usage?.currency?'未知':value/1e6+' '+usage.currency;
        return <div key={op.id} className="wy-bot-review-record"><small>原计量操作 {op.id} · 原 Task {op.input.taskId} / Turn {op.input.turnId}</small>
          <p>Profile {op.input.profileId} · 配置模型 {op.input.model}{op.input.effort?' / '+op.input.effort:''}</p>
          {op.attemptId===null&&<small>这是共享的原负责人回合，已在 Work 汇总中仅计一次。</small>}
          <p>客户端估算：{money(usage?.estimateMicros)} · 实际费用：{money(usage?.chargedMicros)} · 已报告 token：{conflict||usage?.tokens===null||usage?.tokens===undefined?'未知':usage.tokens}</p>
          <small>{conflict?'原计量回执异值或不可核，待核。':usage?.source??'尚无原实际计量。'}{usage?.clientEstimate?' · 原 SDK 结果 '+usage.clientEstimate.nativeResultUuid+' · 回执摘要 '+usage.clientEstimate.digest:''}</small>
          {usage?.codexUsage&&<p className="wy-bot-muted">Codex 原生线程 {usage.codexUsage.nativeThreadId} / 原生回合 {usage.codexUsage.nativeTurnId} · {conflict||usage.codexUsage.status==='conflicted'?'原差额待核':usage.codexUsage.status==='known'?'已核观察累计差额':'原差额未知'}（非全部供应商 token 或账单）· 回执摘要 {usage.codexUsage.digest}{usage.codexUsage.previousDigest?' · 原前序端点 '+usage.codexUsage.previousDigest:''}</p>}
          {!!usage?.clientEstimate?.reportedModels.length&&<p className="wy-bot-muted">SDK 累积模型条目：{usage.clientEstimate.reportedModels.map(m=>[m.model,m.canonicalModel&&m.canonicalModel!==m.model?m.canonicalModel:null,m.provider??'提供方未上报',
            m.costBasis==='list'?'列表估算':m.costBasis==='managed'?'托管估算':'价格依据待核'].filter(Boolean).join(' / ')).join('；')}</p>}
        </div>;
      })}
      <small>客户端估算非账单或费用硬限；这里只显示精确原任务、尝试与回合的引用。</small>
    </details>}
    {handoff.data&&<details open><summary>精确版本交接单</summary><DocumentMarkdown markdown={handoff.data.markdown} document={{kind:'handoff',scope,attemptId:attempt.id}}/></details>}
    {attempt.actual.taskId&&contextReceipts.isSuccess&&<details className="wy-bot-card" open={contextItems.length>0}><summary>角色指令与原交接读取回执</summary>
      {contextReceipts.data.transport?<p>实际角色通道 {contextReceipts.data.transport.value.channel} · {contextReceipts.data.transport.driverId} {contextReceipts.data.transport.version} · 原生接收阶段 {contextReceipts.data.transport.value.stage}<br/>
        角色摘要 {contextReceipts.data.transport.value.roleBundleDigest} · 原生资格 {contextReceipts.data.transport.capabilityProofId}</p>:<small>原角色通道接收回执未核；不会从模型名推断角色装配或自动压缩事实。</small>}
      {contextCursor&&<Button variant="ghost" size="sm" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botExecution.attemptContextReceipts({scope,attemptId:attempt.id,before:contextCursor}),v=>{setOlderContext(old=>[...v.entries,...old]);setContextBefore(v.before);setContextUnverified(n=>n+v.unverified);})}>更早原读取回执</Button>}
      {!!(contextUnverified+contextReceipts.data.unverified)&&<Notice>部分原回执身份或正文不可核，不据此证明完整读取/保续。</Notice>}
      {contextItems.map(r=><details key={r.seq}><summary>{r.label} · {r.receiptId}</summary><small>{new Date(r.createdAt).toLocaleString()}</small>
        {r.fields.map((f,i)=><p key={i}><b>{f.label}：</b>{f.text}</p>)}</details>)}
      {!contextItems.length&&<small>未取得此原回合的已核交接读取或动作前回执。</small>}
      <small>不以宿主读回执冒充原生自然压缩或模型实际执行证明。</small></details>}
    {attempt.actual.taskId&&<div className="wy-bot-card wy-bot-attempt-timeline"><h4>本次原会话时间线（只读）</h4>
      {timeline.data?.turnId&&<small>原 Run {timeline.data.runId} · Turn {timeline.data.turnId}</small>}
      <form className="wy-bot-inline" onSubmit={e=>{e.preventDefault();changeSearch(searchValue.trim());}}>
        <Input aria-label="搜索本次会话" value={searchValue} onChange={e=>setSearchValue(e.target.value)} placeholder="搜索本次会话" maxLength={512}/>
        <Button type="submit" variant="outline" size="sm">搜索</Button>{search&&<Button type="button" variant="ghost" size="sm" onClick={()=>{setSearchValue('');changeSearch('');}}>清除搜索</Button>}
      </form>
      {cursor&&<Button variant="ghost" size="sm" disabled={action.busy} onClick={()=>{const epoch=searchEpoch.current;void action.run(()=>rpc.botExecution.attemptTimeline({scope,attemptId:attempt.id,before:cursor,query:search||undefined}),v=>{if(epoch!==searchEpoch.current)return;setEarlier(old=>[...v.items,...old]);setBefore(v.before);setIncomplete(old=>old||v.searchIncomplete);});}}>{search?'继续查找较早条目':'读取较早原条目'}</Button>}
      {search&&(incomplete||timeline.data?.searchIncomplete)&&<Notice>部分原文不可核或已截断，搜索不代表完整原件。</Notice>}
      {!items.length&&<small className="wy-bot-muted">{search?(cursor?'当前搜索页无匹配，可继续向前查找。':'当前可核条目无匹配。'):'本次尚无可核的原生回合条目。'}</small>}
      {items.map(item=><article key={item.itemId} className="wy-bot-real-message"><div className="wy-bot-inline"><b>{item.type}</b><small>{new Date(item.createdAt).toLocaleString()}</small>{item.state&&<Status value={item.state}/>}</div>
        {item.fields?.map((f,i)=><p key={i}><b>{f.label}：</b><span className="wy-bot-timeline-field">{f.text}</span></p>)}
        {item.text&&<pre>{item.text}</pre>}{item.sourceIncomplete?<small>原条目仍未完整或未确认，只显示已留存部分，不能视作完整原件。</small>:item.truncated&&<small>此处为原条目预览；可到原 M14 会话核对可取得的原件。</small>}</article>)}
      <ErrorLine error={timeline.error?.message||action.error}/></div>}
    {attempt.actual.taskId&&<Button variant="outline" onClick={()=>navigation.openAgentTask(attempt.actual.taskId!,true)}>打开原 M14 会话（只读）<ArrowRight size={14}/></Button>}
    <div className="wy-bot-card"><h4>本次成果及复核记录</h4>
      {originalResults.map(r=><div className="wy-bot-card" key={r.id}><small>原结果 {r.proof.key.attemptId} · 版本 {r.proof.key.resultRevision} · 收据 {r.id}</small>
        {r.state==='unknown'?<Notice error>原结果待核实（UNKNOWN）；保持原请求键，不重发、不按已消费或通过处理。</Notice>:
          <><p><Status value={r.state}/>{r.retainedVerified&&r.proof.fullOutput?.complete?' 已登记完整原件收据':' 原结果已接收，完整原件仍待核'}</p><small>{r.proof.receiptRef} · {r.proof.fullOutput?.digest??'原件摘要未核'}</small></>}
        {r.consumer?<small>{r.consumer.kind==='attempt-terminal'?'宿主按原终态归账（非专业或业务通过）':r.consumer.verified?'实际消费收据':'历史消费收据'}{!r.retainedVerified?'（当前原件仍待核）':!r.consumer.verified?'（当前消费依据仍待核）':''} {r.consumer.receiptId} · {r.consumer.key}</small>:<small>未取得实际归账或消费核证，不以通知送达替代。</small>}</div>)}
      {outcomes.isSuccess&&outcomes.isFetchedAfterMount&&outcomes.data.artifacts.map(a=><details key={a.ref.versionId}>
        <summary>{a.outputKey} · V{a.ref.ordinal} · {a.current?'当前版本':'历史版本'} · {a.ref.digest.slice(0,12)}</summary>
        {a.markdown===null?<Notice error>原成果授权已失效，正文不可读。</Notice>:<DocumentMarkdown markdown={a.markdown} document={{kind:'artifact',scope,ref:a.ref}}/>}
      </details>)}
      {outcomes.data?.recordedReviews.map(r=><RecordedReview key={r.id} receipt={r}/>)}
      {outcomes.isSuccess&&!outcomes.data.artifacts.length&&!outcomes.data.recordedReviews.length&&<small className="wy-bot-muted">本次尚无已登记成果或独立复核收据。</small>}
      {isLatest&&gates.data&&<div className="wy-bot-checklist"><div><Status value={gates.data.status}/><span>当前节点质量判决：{gates.data.reason}</span></div>
        {gates.data.gates.map(g=><GateDetails key={g.key} gate={g}/>)}</div>}
    </div>
    <ErrorLine error={handoff.error?.message||gates.error?.message||outcomes.error?.message||contextReceipts.error?.message||results.error?.message||frozen.error?.message}/></div>;
}
function TaskPane({work}:{work:BotWork}){
  const [selected,setSelected]=useState<string|null>(null),[historyId,setHistoryId]=useState<string|null>(null);
  const list=useQuery({queryKey:['bots','attempts',work.id],queryFn:()=>rpc.botExecution.attempts(runScope(work)),enabled:!!work.run,refetchInterval:2000,retry:false});
  const frozen=useQuery({queryKey:['bots','frozen-members',work.id,work.run?.id],queryFn:()=>rpc.botWorks.frozenMembers(workScope(work)),enabled:!!work.run&&typeof rpc.botWorks?.frozenMembers==='function',retry:false});
  const grouped=new Map<string,Attempt[]>();
  for(const v of list.data??[])grouped.set(v.nodeKey,[...(grouped.get(v.nodeKey)??[]),v]);
  for(const v of grouped.values())v.sort((a,b)=>b.ordinal-a.ordinal);
  const selectedGroup=selected?grouped.get(selected):undefined,latest=selectedGroup?.[0],active=historyId?selectedGroup?.find(a=>a.id===historyId):latest;
  return <section className="wy-bot-work-pane"><h3>实际派发与交接</h3>{!list.data?.length&&<Empty title="尚无实际任务回执" icon="file"><span>候选计划和质量检查不冒充已派发任务。</span></Empty>}
    {[...grouped.entries()].map(([nodeKey,attempts])=>{const a=attempts[0],member=frozen.data?.members.find(m=>m.id===a.memberId&&m.revisionId===a.memberRevisionId);return <RowLink key={nodeKey} active={selected===nodeKey} onClick={()=>{setSelected(nodeKey);setHistoryId(null);}}><small>{member?.name??'原冻结成员待核'}</small>
      <span><strong>{a.nodeKey}</strong><small>当前尝试 {a.ordinal} · 共 {attempts.length} 次 · {a.reason}</small></span><Status value={a.state}/></RowLink>;})}
    {selectedGroup&&selectedGroup.length>1&&<Field label="历史尝试"><select value={historyId??''} onChange={e=>setHistoryId(e.target.value||null)}><option value="">当前尝试 {latest?.ordinal}</option>{selectedGroup.slice(1).map(a=><option key={a.id} value={a.id}>原尝试 {a.ordinal} · {a.state}</option>)}</select></Field>}
    {active&&<TaskAttemptDetail key={active.id} work={work} attempt={active} isLatest={active.id===latest?.id}/>}<ErrorLine error={list.error?.message||frozen.error?.message}/></section>;
}
function WaitingAdmissionNotice({reason}:{reason:string|null}){
  if(reason==='required-method-recheck-needed')return <Notice>原必需方法包待重新核验。</Notice>;
  const terminal=reason==='user-terminal-current-directory-unverified'?'同项目手动终端的当前目录尚未核实，原请求继续等待。':
    reason==='user-terminal-resource-conflict'?'手动终端正在占用该工作目录，原请求继续等待。':
    reason==='user-terminal-resource-unverified'?'手动终端的实际目录资源尚未核实，原请求继续等待。':null;
  const resource=reason==='actual-other-native-owner'?'已有普通或其他受管任务正在使用同一工作目录，原请求继续等待。':
    reason==='original-m14-directory-queue-wait'?'同一工作目录已有更早的实际排队请求，原请求按原顺序继续等待。':null;
  const message=terminal??resource;
  return <Notice>{message?<><span>{message}</span><br/><span>{terminal?'请正常结束自己的相关终端，或使用已授权的独立工作目录；不会自动关闭终端。':'现有任务会按原顺序安全结束；不会抢占或自动关闭已有任务。'}</span><br/><small>原宿主判定：{reason}</small></>:reason}</Notice>;
}
function MembersPane({work,team}:{work:BotWork;team:ProjectTeam}){
  const admissions=useQuery({queryKey:['bots','admissions',work.id],queryFn:()=>rpc.botControls.admissions(workScope(work)),refetchInterval:2000,retry:false});
  const frozen=useQuery({queryKey:['bots','frozen-members',work.id,work.run?.id],queryFn:()=>rpc.botWorks.frozenMembers(workScope(work)),enabled:!!work.run,retry:false});
  const actual=work.run?frozen.data?.members:team.members.map(m=>({id:m.id,state:m.state,name:m.revision.config.name,model:m.revision.config.model,revisionNumber:m.revision.number,revisionId:m.revision.id,templateVersion:m.sourceVersion,roleKeys:m.revision.config.roleKeys,review:m.revision.review}));
  if(work.run&&!actual)return <section className="wy-bot-work-pane"><h3>成员与实际资源</h3>{frozen.isLoading?<Loading/>:<Notice error>原 Work 冻结成员版本未核，不显示当前成员替代。</Notice>}<ErrorLine error={frozen.error?.message}/></section>;
  return <section className="wy-bot-work-pane"><h3>成员与实际资源</h3>{work.run&&frozen.data&&<Notice>原 Work 冻结团队 R{frozen.data.configRevision} · {frozen.data.snapshotDigest.slice(0,12)}，不随成员当前编辑改变。</Notice>}
    {actual?.map(m=>{
      const slots=admissions.data?.filter(a=>a.input.memberId===m.id)??[],active=slots.find(s=>s.state==='claimed'||s.state==='unknown');
      const current=team.members.find(v=>v.id===m.id),avatar=current?.revision.config.avatar??{kind:'initials' as const,color:'#167d68'};
      return <div className="wy-bot-card" key={m.id}><div className="wy-bot-inline"><BotAvatar config={{name:m.name,avatar}}/><span><b>{m.name}</b><small>{botModelLabel(m.model)}</small><small title={m.id}>V{m.revisionNumber} · 实例 {m.id}</small></span>
        <Status value={active?.state??m.state}/></div><small>原准入待派发：{slots.filter(s=>s.state==='queued').length} · 本 Work 实际占用 {active?'已登记':'无已登记占用'}</small>
        {slots.filter(s=>s.state==='queued'||s.state==='unknown').map(s=>s.state==='queued'?<WaitingAdmissionNotice key={s.id} reason={s.reason}/>:<Notice key={s.id}>{s.reason}</Notice>)}
        {slots.filter(s=>s.drain?.unknownPrivateDrain).map(s=><Notice key={s.id}>原回合排空时结果仍待核实；只核实该独立执行器的实际资源已释放，不把原业务或预算记为成功。原结果见实际尝试。</Notice>)}
        {!work.run&&current&&<ReferenceIssues issues={current.referenceIssues}/>}</div>;
    })}<ErrorLine error={admissions.error?.message}/></section>;
}
type CurrentGate=Awaited<ReturnType<typeof rpc.botExecution.gates>>['gates'][number];
type ReviewRecord=Awaited<ReturnType<typeof rpc.botExecution.attemptOutcomes>>['recordedReviews'][number];
function RecordedReview({receipt:r}:{receipt:ReviewRecord}){
  return <details className="wy-bot-review-record"><summary>原独立复核收据 · {r.bindingKey} · <Status value={r.verdict}/></summary>
    <Notice>原版历史记录，不作为当前目标的放行依据。</Notice><small>实际成员 {r.reviewerId} · 目标 {r.targetVersionId} · 报告 {r.reportVersionId} · 收据 {r.id}</small>
    {r.dimensions.map(d=><div className="wy-bot-review-dimension" key={d.name}><b>{d.name}</b><Status value={d.verdict}/><small>原证据：{d.evidenceIds.join('、')}</small>
      {d.findings.map(f=><small key={f.id}>{f.id} · {f.location}：{f.description}</small>)}</div>)}
  </details>;
}
function GateDetails({gate:g}:{gate:CurrentGate}){
  const reviewBlocked=g.status==='BLOCKED'&&g.clearFailureCount!==undefined;
  return <div><Status value={g.status} label={reviewBlocked?'待处理 · 审核受阻':undefined}/><span>{g.key}<small>{g.reason} · {g.receiptId??'尚无独立判决'}{g.evidenceIds.length?' · '+g.evidenceIds.join('、'):''}</small>
    {g.reviewerInstanceId&&<small>实际独立成员 {g.reviewerInstanceId} · 目标版本 {g.targetVersionId} · 原报告 {g.reportVersionId}</small>}
    {reviewBlocked&&<small>连续明确失败：{g.clearFailureCount} 次</small>}
    {g.dimensions?.map(d=><span className="wy-bot-review-dimension" key={d.name}><b>{d.name}</b><Status value={d.verdict}/>
      <small>本维度证据：{d.evidenceIds.join('、')||'未执行'}</small>{d.findings.map(f=><small key={f.id}>{f.id} · {f.location}：{f.description}</small>)}</span>)}
  </span></div>;
}
function ArtifactDetail({work,artifact}:{work:BotWork;artifact:Artifact}){
  const query=useQuery({queryKey:['bots','artifact-history',artifact.artifactId],queryFn:()=>rpc.botExecution.artifactHistory({scope:runScope(work),artifactId:artifact.artifactId}),refetchInterval:2000,retry:false}),[version,setVersion]=useState<string>(artifact.ref.versionId);
  const selected=query.isSuccess&&query.isFetchedAfterMount?query.data.find(v=>v.ref.versionId===version):undefined;
  const quality=useQuery({queryKey:['bots','artifact-quality',work.run?.id,version],queryFn:()=>rpc.botExecution.artifactQuality({scope:runScope(work),ref:selected!.ref}),enabled:!!selected&&typeof rpc.botExecution?.artifactQuality==='function',refetchInterval:2000,retry:false});
  return <div className="wy-bot-card"><h3>{selected?.relativePath??artifact.relativePath}</h3><Field label="精确成果版本"><select value={version} onChange={e=>setVersion(e.target.value)}>{(query.data??[artifact]).map(v=><option key={v.ref.versionId} value={v.ref.versionId}>V{v.ref.ordinal} · {v.ref.digest.slice(0,12)} {v.current?'当前':'历史'}</option>)}</select></Field>
    {selected&&<small className="wy-bot-muted">原 Task {selected.source.taskId} · 摘要 {selected.ref.digest}</small>}
    {selected?.markdown===null?<Notice error>原成果授权已失效，正文不可读。</Notice>:selected?<><DocumentMarkdown markdown={selected.markdown} document={{kind:'artifact',scope:runScope(work),ref:selected.ref}}/>
      <div className="wy-bot-inline"><Button variant="outline" size="sm" onClick={()=>{
        const taskId=work.origin.kind==='task'?work.origin.taskId:null,ref=selected.ref;
        navigation.setBotWorkspace(work.directoryId,taskId,work.id);
        panelsFor(taskId?{kind:'task',taskId}:{kind:'project',projectId:work.projectId}).showAttachment({
          kind:'bot-artifact',request:{scope:runScope(work),ref:{artifactId:ref.artifactId,versionId:ref.versionId,ordinal:ref.ordinal,digest:ref.digest}},
          name:selected.relativePath.split('/').at(-1)!,selectionKey:newId(),
        });
      }}>打开成果 V{selected.ref.ordinal} 原件（只读）</Button>
      {selected.gitProof&&<Button variant="outline" size="sm" onClick={()=>{
        const taskId=work.origin.kind==='task'?work.origin.taskId:null,proof=selected.gitProof!;
        navigation.setBotWorkspace(work.directoryId,taskId,work.id);
        const ref=selected.ref;
        panelsFor(taskId?{kind:'task',taskId}:{kind:'project',projectId:work.projectId}).showArtifactDiff({
          scope:runScope(work),ref:{artifactId:ref.artifactId,versionId:ref.versionId,ordinal:ref.ordinal,digest:ref.digest},
          sourceTaskId:selected.source.taskId,baseCommit:proof.baseCommit,commitSha:proof.commitSha,selectionKey:newId(),
        });
      }}>查看成果 V{selected.ref.ordinal} 原版本差异（只读）</Button>}
      </div></>:query.isFetching?<Notice>正在核对原成果授权。</Notice>:<Notice error>原成果版本暂不可读，不以其他版本代替。</Notice>}
    {quality.data&&<div className="wy-bot-checklist"><div><Status value={quality.data.state}/><span>{quality.data.reason}</span></div>
      {quality.data.validation.map(v=><div key={v.key}><Status value={v.status}/><span>{v.key}<small>真实验证证据：{v.evidenceIds.join('、')||'未执行'}</small></span></div>)}
      {quality.data.gates.map(g=><GateDetails key={g.key} gate={g}/>)}</div>}
    {quality.data?.historicalReviews?.map(r=><RecordedReview key={r.id} receipt={r}/>)}
    <ErrorLine error={query.error?.message||quality.error?.message}/></div>;
}
function ArtifactsPane({work}:{work:BotWork}){
  const [selected,setSelected]=useState<Artifact|null>(null),action=useBotAction(),list=useQuery({queryKey:['bots','artifacts',work.id],queryFn:()=>rpc.botExecution.artifacts(runScope(work)),enabled:!!work.run,refetchInterval:2000,retry:false});
  const readiness=useQuery({queryKey:['bots','delivery-readiness',work.run?.id],queryFn:()=>rpc.botExecution.deliveryReadiness(runScope(work)),enabled:!!work.run&&typeof rpc.botExecution?.deliveryReadiness==='function',refetchInterval:2000,retry:false});
  return <section className="wy-bot-work-pane"><h3>成果与精确版本</h3>{!list.data?.length&&<Empty title="暂无已提交真实成果" icon="file"/>}
    {readiness.data&&<div className="wy-bot-card"><h4>当前成果与交付质量判决</h4><Notice>{readiness.data.delivery?.state==='delivered'?'原负责人交付回执及安全收尾已核。':readiness.data.ready?'当前必要质量门与成果版本已核；仍需真实交付回执。':'当前必要成果或质量门尚未齐备，不得交付。'}</Notice>
      <div className="wy-bot-checklist">{readiness.data.nodes.map(n=><div key={n.nodeKey}><Status value={n.status}/><span>{n.nodeKey}<small>{n.reason}</small></span></div>)}</div>
      {!!readiness.data.deferrals?.length&&<><h4>票级延期与最终集成验收</h4><div className="wy-bot-checklist">{readiness.data.deferrals.map(d=><div key={d.nodeKey+':'+d.validationKey}><Status value={d.ready?'verified':'DEFERRED'}/><span>{d.nodeKey} · {d.criterionIds.join('、')}<small>缺项：{d.missing.map(m=>m.path).join('、')}；最终：{d.final.validator.itemId}{d.final.validator.ticketId?'/'+d.final.validator.ticketId:''} · {d.final.validationKey}；{d.ready?'当前集成原测试已核（本票历史非 PASS）':'仍待当前集成实测'}</small>{d.evidenceIds.length>0&&<small>原测试证据：{d.evidenceIds.join('、')}</small>}</span></div>)}</div></>}
      {readiness.data.delivery&&<><h4>原负责人交付汇总 <Status value={readiness.data.delivery.state==='delivered'?'delivered':'waiting'}/></h4><pre className="wy-bot-document">{readiness.data.delivery.summary}</pre><small>原负责人 Task {readiness.data.delivery.source.taskId} · 原交付收据 {readiness.data.delivery.id}</small></>}</div>}
    {list.data?.map(a=><RowLink key={a.ref.versionId} active={selected?.ref.versionId===a.ref.versionId} onClick={()=>void action.run(()=>rpc.botExecution.artifact({scope:runScope(work),ref:a.ref}),setSelected)}><FileText size={19}/><span><strong>{a.outputKey} · {a.artifactType}</strong><small>V{a.ref.ordinal} · {a.ref.digest.slice(0,15)}</small></span></RowLink>)}
    {selected&&<ArtifactDetail key={selected.ref.versionId} work={work} artifact={selected}/>}<ErrorLine error={action.error||list.error?.message||readiness.error?.message}/></section>;
}
function BudgetEditor({work,readOnly}:{work:BotWork;readOnly:boolean}){
  const scope=workScope(work),budget=useQuery({queryKey:['bots','budget',work.id],queryFn:()=>rpc.botControls.budget(scope),refetchInterval:2000,retry:false}),action=useBotAction();
  const [editing,setEditing]=useState(false),[turns,setTurns]=useState(''),[estimate,setEstimate]=useState(''),[hard,setHard]=useState(''),[currency,setCurrency]=useState('USD'),[reason,setReason]=useState('');
  const open=()=>{const p=budget.data?.policy.policy;setTurns(p?.maxManagedTurns?.toString()??'');setEstimate(p?.estimateLimit?String(p.estimateLimit.maxMicros/1e6):'');setHard(p?.hardMoneyLimit?String(p.hardMoneyLimit.maxMicros/1e6):'');setCurrency(p?.estimateLimit?.currency??p?.hardMoneyLimit?.currency??'USD');setReason('');setEditing(true);};
  return <div className="wy-bot-card"><h3>Work 预算</h3>{budget.data&&<>
    <p>宿主管理回合：已发行 {budget.data.usedManagedTurns} · 已预留 {budget.data.reservedManagedTurns} · 上限 {budget.data.policy.policy.maxManagedTurns??'未设置'}</p>
    <small>实际计量未知不记零。未知操作 {budget.data.unknownOperations}。硬金额上限没有真实可强制证明时会受阻。</small>
    {!!budget.data.conflictingOperations?.length&&<Notice error>原计量回执存在异值冲突，保留原账及待核额度：{budget.data.conflictingOperations.join('、')}</Notice>}
    {budget.data.observedUsage&&<div className="wy-bot-review-record">
      <p>已报告客户端估算（非账单）：{budget.data.observedUsage.clientEstimates.totals.length?budget.data.observedUsage.clientEstimates.totals.map(x=>x.knownMicros/1e6+' '+x.currency).join('；'):'尚无可核金额'} · 未知 {budget.data.observedUsage.clientEstimates.unknownOperations} 个原操作</p>
      <p>实际费用：{budget.data.observedUsage.actualCharges.totals.length?budget.data.observedUsage.actualCharges.totals.map(x=>x.knownMicros/1e6+' '+x.currency).join('；'):'尚无可核费用'} · 未知 {budget.data.observedUsage.actualCharges.unknownOperations} 个原操作</p>
      <p>已报告 token：{budget.data.observedUsage.tokens.knownOperations?budget.data.observedUsage.tokens.knownTokens:'尚无可核用量'} · 未知 {budget.data.observedUsage.tokens.unknownOperations} 个原操作</p>
      <small>只汇总原操作可核的报告用量；Codex 观察累计差额与 SDK 客户端计量不是完整供应商账单。</small>
    </div>}
    {budget.data.estimate&&<p>估算：{budget.data.estimate.unknown?'存在未知':String(budget.data.estimate.knownMicros/1e6)} {budget.data.estimate.currency}</p>}
    {budget.data.hard&&<p>实际金额/硬限：{budget.data.hard.unknown?'存在未知':String(budget.data.hard.knownMicros/1e6)} {budget.data.hard.currency}</p>}
  </>}
  {!readOnly&&budget.data&&!editing&&<Button variant="outline" size="sm" onClick={open}>调整预算</Button>}
  {editing&&budget.data&&<div className="wy-bot-fields"><Field label="宿主回合上限（留空不限）"><Input type="number" min={1} value={turns} onChange={e=>setTurns(e.target.value)}/></Field>
    <Field label="币种"><Input value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase())} maxLength={3}/></Field>
    <Field label="估算金额上限（可选）"><Input type="number" min={0} step="0.01" value={estimate} onChange={e=>setEstimate(e.target.value)}/></Field>
    <Field label="硬金额上限（需要实际强制证明）"><Input type="number" min={0} step="0.01" value={hard} onChange={e=>setHard(e.target.value)}/></Field>
    <Field label="调整原因"><Input value={reason} onChange={e=>setReason(e.target.value)}/></Field>
    <SaveButton busy={action.busy} disabled={!reason.trim()} label="确认预算调整" onClick={()=>void action.run(()=>rpc.botControls.saveBudget({...scope,expectedRevisionId:budget.data!.policy.id,
      policy:{maxManagedTurns:turns?Number(turns):null,estimateLimit:estimate?{currency,maxMicros:Math.round(Number(estimate)*1e6)}:null,hardMoneyLimit:hard?{currency,maxMicros:Math.round(Number(hard)*1e6)}:null},reason}),()=>setEditing(false))}/>
  </div>}<ErrorLine error={action.error||budget.error?.message}/></div>;
}
function WorkspaceRetention({work,readOnly}:{work:BotWork;readOnly:boolean}){
  const [checking,setChecking]=useState(false),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[submitted,setSubmitted]=useState(false);
  const [selected,setSelected]=useState<{workspaceId:string;path:string;branch:string|null;workRunId:string;version:number;previewDigest:string;requestId:string}|null>(null);
  const scope=workScope(work),action=useBotAction();
  const retention=useQuery({queryKey:['bots','workspace-retention',work.id],queryFn:()=>rpc.botControls.workspaceRetention(scope),
    enabled:checking&&!!work.run&&typeof rpc.botControls?.workspaceRetention==='function',retry:false,refetchOnWindowFocus:false});
  if(!work.run||typeof rpc.botControls?.workspaceRetention!=='function')return null;
  const label=(s:string)=>s==='eligible'?'默认保留 · 已核可选择':s==='removed'?'原副本已清理':s==='pending'||s==='unknown'?'原清理待核':s==='retained'?'保留原材料':s;
  const reset=()=>{if(action.busy)return;setSelected(null);setSubmitted(false);setReason('');setConfirmed(false);action.clear();};
  return <div className="wy-bot-card"><h3>工作副本保留</h3>
    <small>默认保留全部工作副本。只可清理本人明确选择、已交付且已核实际收尾的独立登记 Git 副本；不清理用户项目目录、未知材料、原失败或审核历史。若原文件会话仍占用副本，请先正常保存、关闭相关会话；若仍占用，可正常退出并重开 WillYou 后重新核对。不自动关闭或丢弃编辑。</small>
    <Button variant="outline" size="sm" disabled={action.busy||retention.isFetching} onClick={()=>{if(!checking)setChecking(true);else void retention.refetch();}}>{checking?'重新核对原副本':'核对工作副本'}</Button>
    {checking&&retention.isLoading&&<Loading/>}
    {retention.data?.items.length===0&&<small>没有属于此 Work 的原独立 Git 工作副本。</small>}
    {retention.data?.items.map(item=><div key={item.workspaceId} className="wy-bot-review-record">
      <b>{item.branch??'原分支待核'} · {label(item.state)}</b><p className="wy-bot-muted">{item.path}</p><small>原工作副本 {item.workspaceId} · Task {item.taskId??'待核'}</small>
      <p>{item.reason}</p>{item.journal&&<small>原本人请求 {item.journal.requestId} · {item.journal.receipt?'原终态回执 '+item.journal.receipt.id+' · '+item.journal.receipt.receiptDigest:'原回执待核，不重复发行'}</small>}
      {!readOnly&&!selected&&item.state==='eligible'&&item.previewDigest&&retention.data?.workRunId&&retention.data.runVersion!==null&&
        <Button variant="outline" size="sm" onClick={()=>{action.clear();setReason('');setConfirmed(false);setSubmitted(false);setSelected({workspaceId:item.workspaceId,path:item.path,
          branch:item.branch,workRunId:retention.data!.workRunId!,version:retention.data!.runVersion!,previewDigest:item.previewDigest!,requestId:newId()});}}>选择清理此独立副本</Button>}
    </div>)}
    {selected&&<div className="wy-bot-fields"><Notice>只撤去以下原登记工作副本，保留分支、提交、任务、原封存成果和审核历史。不会清理其他目录。</Notice>
      <p>{selected.path} · {selected.branch}</p><small>原副本 {selected.workspaceId} · 本人确认键 {selected.requestId}</small>
      {!submitted?<><Field label="清理原因"><Input value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000}/></Field>
        <label className="wy-bot-inline"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>我只确认清理这个独立登记工作副本。</label>
        <div className="wy-bot-inline"><Button variant="outline" onClick={reset}>返回并保留</Button>
          <Button variant="destructive" disabled={action.busy||readOnly||!confirmed||!reason.trim()} onClick={()=>{setSubmitted(true);void action.run(()=>rpc.botControls.cleanupWorkspace({
            ...scope,workRunId:selected.workRunId,workspaceId:selected.workspaceId,expectedVersion:selected.version,previewDigest:selected.previewDigest,
            clientRequestId:selected.requestId,reason,confirm:true}),()=>undefined).finally(()=>void retention.refetch());}}>确认清理此副本</Button></div>
      </>:<><Notice>原清理确认只发行一次，正在核对原物理回执。请勿开启新的清理请求替代它。</Notice>
        <Button variant="outline" disabled={action.busy} onClick={()=>{reset();void retention.refetch();}}>查看原清理结果</Button></>}
    </div>}<ErrorLine error={action.error||retention.error?.message}/>
  </div>;
}
function WorkOverview({work,project,team,readOnly,onUpdate}:{work:BotWork;project:ProjectDetail;team:ProjectTeam;readOnly:boolean;onUpdate:(w?:BotWork)=>void}){
  const [tab,setTab]=useState<Tab>('plan'),[info,setInfo]=useState(false),[reason,setReason]=useState(''),[recovering,setRecovering]=useState<string|null>(null),[recoveryReason,setRecoveryReason]=useState(''),action=useBotAction();
  const faults=useQuery({queryKey:['bots','execution-faults',work.run?.id],queryFn:()=>rpc.botExecution.executionFaults(runScope(work)),enabled:!!work.run&&typeof rpc.botExecution?.executionFaults==='function',refetchInterval:2000,retry:false});
  const [supplementing,setSupplementing]=useState<string|null>(null),[supplementReason,setSupplementReason]=useState('');
  const supplements=useQuery({queryKey:['bots','missing-output-supplements',work.run?.id],queryFn:()=>rpc.botExecution.missingOutputSupplements(runScope(work)),
    enabled:!!work.run&&typeof rpc.botExecution?.missingOutputSupplements==='function',refetchInterval:2000,retry:false});
  const methodBlock=work.run?.requiredMethodBlock,turnLimit=work.run?.turnLimitBlock;
  return <div className="wy-bot-work-detail"><div className="wy-bot-detail-head"><div><h2>{work.requirement.title}</h2><p>Work {work.id.slice(0,12)} · 原需求 V{work.requirement.number}</p></div><Status value={workStatus(work)}/><Button variant="ghost" size="icon-sm" aria-label="工作信息" title="工作信息" aria-expanded={info} onClick={()=>setInfo(v=>!v)}><Ellipsis aria-hidden="true"/></Button></div>
    {turnLimit&&<div className="wy-bot-card">
      <Notice error>待处理 · 模型预算限制。本工作已发行回合 {turnLimit.used}/{turnLimit.limit}，有 {turnLimit.pending} 项派发等待额度。</Notice>
      <Button size="sm" variant="outline" onClick={()=>setInfo(true)}>查看工作预算</Button>
    </div>}
    {methodBlock&&<div className="wy-bot-card">
      <Notice error>{methodBlock.nodeKey} 的必需方法包暂不可用。修复原版本后重新核验，当前工作暂停发行新动作。</Notice>
      <small>方法 {methodBlock.capabilityId} · 冻结包摘要 {methodBlock.packageDigest}</small>
      {!readOnly&&<div className="wy-bot-inline"><Button size="sm" variant="outline" onClick={()=>navigation.openApplications('skills')}>打开技能</Button>
        <Button size="sm" variant="outline" onClick={()=>setInfo(true)}>打开重新核验入口</Button></div>}
    </div>}
    {faults.data?.filter(f=>f.active).map(f=><div className="wy-bot-card" key={f.id}><Notice error>执行故障：{f.affectedNode} · {f.bindingKey} 已连续 {f.failures} 轮明确 FAIL（首次及三次返工后停止自动重试），{f.recoveryState==='authorized'?'本人已授权一次有界返工。':f.recoveryState==='in-progress'?'有界返工已登记，仍须原独立复核。':f.recoveryState==='awaiting-current-review'?'新版须接受当前必要独立复核。':'需要你决定。'}原复核收据 {f.receiptId}</Notice>
      {f.decisionId&&<small>原本人处置 {f.decisionId}；保留历史失败计数。</small>}
      {!readOnly&&work.run&&!['delivered','cancelled','failed'].includes(work.run.state)&&f.recoveryState==='awaiting-user'&&(recovering!==f.id?<Button size="sm" variant="outline" onClick={()=>{setRecoveryReason('');setRecovering(f.id);}}>授权一次有界返工</Button>:<div className="wy-bot-fields"><Notice>只授权原作者针对该具体失败重新提交一次，仍由原独立评审复核新版，不重置计数、改变需求或跳过质量门。</Notice><Field label="明确处置原因"><Input value={recoveryReason} onChange={e=>setRecoveryReason(e.target.value)}/></Field><div className="wy-bot-inline"><Button size="sm" variant="outline" onClick={()=>{setRecovering(null);setRecoveryReason('');}}>返回</Button><SaveButton busy={action.busy} disabled={!recoveryReason.trim()} label="确认本次有界授权" onClick={()=>void action.run(()=>rpc.botControls.decide({...runScope(work),clientRequestId:newId(),expectedVersion:work.run!.version,action:'review-recovery',reviewFaultId:f.id,reason:recoveryReason}),()=>{setRecovering(null);setRecoveryReason('');void faults.refetch();onUpdate();})}/></div><ErrorLine error={action.error}/></div>)}
    </div>)}
    <ErrorLine error={faults.error?.message}/>
    {supplements.data?.map(item=><div className="wy-bot-card" data-testid="bot-missing-output-supplement" key={item.previousAttemptId}>
      <Notice>原任务已安全终态，但缺结构化成果，当前质量仍受阻。{item.nodeKey} · 缺项 {item.missingOutputKeys.join('、')}。</Notice>
      <small>原尝试 {item.previousAttemptId} · 原结果修订 {item.resultRevision}；不计明确审核 FAIL，不覆盖旧收据。</small>
      {item.state==='blocked'?<p>原任务当前的续接权限未核实，暂不能授权补证。</p>:
        item.state==='authorized'?<p>已授权一次原任务补证。不会自动执行；按原工作继续入口推进，仍须提交当前真实成果及通过必要质量门。</p>:
        !readOnly&&work.run&&!['delivered','cancelled','failed'].includes(work.run.state)&&(supplementing!==item.previousAttemptId?
          <Button size="sm" variant="outline" onClick={()=>{setSupplementing(item.previousAttemptId);setSupplementReason('');}}>授权一次原任务补证</Button>:
          <div className="wy-bot-fields"><Notice>仅允许原实际成员在同一任务核对完整原结果并登记当前缺失成果；不重做实现、另建任务、改权限或直接通过。</Notice>
            <Field label="本次明确补证原因"><Input value={supplementReason} onChange={e=>setSupplementReason(e.target.value)}/></Field>
            <div className="wy-bot-inline"><Button size="sm" variant="outline" onClick={()=>{setSupplementing(null);setSupplementReason('');}}>返回</Button>
              <SaveButton busy={action.busy} disabled={!supplementReason.trim()} label="确认本次补证授权" onClick={()=>void action.run(()=>rpc.botControls.decide({...runScope(work),clientRequestId:newId(),expectedVersion:work.run!.version,action:'missing-output-supplement',missingAttemptId:item.previousAttemptId,reason:supplementReason}),()=>{setSupplementing(null);setSupplementReason('');void supplements.refetch();onUpdate();})}/>
            </div><ErrorLine error={action.error}/></div>)}
    </div>)}
    <ErrorLine error={supplements.error?.message}/>
    <RequirementCard work={work} project={project} team={team} readOnly={readOnly} onUpdate={onUpdate}/>
    {info&&<><BudgetEditor work={work} readOnly={readOnly||work.state==='cancelled'}/><WorkspaceRetention key={work.id} work={work} readOnly={readOnly}/>{work.run&&!readOnly&&!['delivered','cancelled','failed'].includes(work.run.state)&&<div className="wy-bot-card"><Field label="控制原因（真实宿主决策）"><Input value={reason} onChange={e=>setReason(e.target.value)}/></Field><div className="wy-bot-inline">{(['pause','continue','cancel'] as const).map((op,i)=><Button key={op} variant="outline" disabled={action.busy||!reason.trim()||(op==='continue'&&!!faults.data?.some(f=>f.recoveryState==='awaiting-user'))} onClick={()=>void action.run(()=>rpc.botControls.decide({...runScope(work),clientRequestId:newId(),expectedVersion:work.run!.version,action:op,reason}),()=>{setReason('');onUpdate();})}>{['暂停',methodBlock?'重新核验并继续':'继续','取消并等待原收尾'][i]}</Button>)}</div><ErrorLine error={action.error}/></div>}</>}
    <NavTabs items={workTabs} current={tab} select={setTab} label="团队工作四页签"/>
    {tab==='plan'&&<PlanningView work={work} team={team} readOnly={readOnly} onUpdate={onUpdate}/>}
    {tab==='tasks'&&<TaskPane work={work}/>}
    {tab==='members'&&<MembersPane work={work} team={team}/>}
    {tab==='artifacts'&&<ArtifactsPane work={work}/>}
  </div>;
}
export const BotGroupWorkspace=observer(function BotGroupWorkspace({projectId,teamId,sourceTaskId}:{projectId:string;teamId:string;sourceTaskId?:string|null}){
  const project=useProject(projectId),team=useQuery({queryKey:['bots','team',projectId,teamId],queryFn:()=>rpc.botTeams.team({projectId,teamId}),retry:false,refetchInterval:3000}),
    works=useTeamWorks(projectId,teamId),[selected,setSelected]=useState<string|null>(null),[allMessages,setAllMessages]=useState(false),[create,setCreate]=useState(false),[filter,setFilter]=useState<'all'|'active'|'needs'>('all');
  const fromTask=sourceTaskId?works.data?.find(w=>w.origin.kind==='task'&&w.origin.taskId===sourceTaskId&&w.state!=='cancelled'):undefined;
  const active=allMessages?undefined:works.data?.find(w=>w.id===selected)??fromTask??(sourceTaskId?undefined:works.data?.[0]);
  const newForSource=!!sourceTaskId&&works.isSuccess&&!fromTask&&!selected;
  const readonly=project.data?.archivedAt!==null||team.data?.state==='archived';
  const chosenDir=active?active.directoryId:project.data?.dirs.find(d=>d.isDefault)?.id??null;
  useEffect(()=>{
    const taskId=active?.origin.kind==='task'?active.origin.taskId:null;
    const panel=panelsFor(taskId?{kind:'task',taskId}:{kind:'project',projectId});
    const attachmentOwner=botAttachmentScope(panel.attachment);
    if(attachmentOwner&&(readonly||attachmentOwner.workId!==active?.id||attachmentOwner.teamId!==teamId))panel.close('attachment',true);
    if(panel.artifactDiff&&(readonly||panel.artifactDiff.scope.workId!==active?.id||panel.artifactDiff.scope.teamId!==teamId))panel.close('diff',true);
    navigation.setBotWorkspace(chosenDir,taskId,readonly?null:active?.id??null);
  },[projectId,chosenDir,active?.id,active?.origin.kind,active?.origin.kind==='task'?active.origin.taskId:null,readonly]);
  const closeOtherAttachment=(workId:string|null)=>{
    const activeTask=active?.origin.kind==='task'?active.origin.taskId:null;
    for(const taskId of new Set([activeTask,navigation.currentBotPanelTaskId??null])){
      const panel=panelsFor(taskId?{kind:'task',taskId}:{kind:'project',projectId});
      const attachmentOwner=botAttachmentScope(panel.attachment);
      if(attachmentOwner&&attachmentOwner.workId!==workId)panel.close('attachment',true);
      if(panel.artifactDiff&&panel.artifactDiff.scope.workId!==workId)panel.close('diff',true);
    }
  };
  const focus=(id:string)=>{closeOtherAttachment(id);setSelected(id);setAllMessages(false);setCreate(false);void works.refetch();};
  const showAll=()=>{closeOtherAttachment(null);setAllMessages(true);setSelected(null);setCreate(false);};
  const onSaved=(work:BotWork)=>focus(work.id);
  if(!team.data||!project.data)return <section className="wy-bot-group"><Loading/><ErrorLine error={team.error?.message||project.error?.message}/></section>;
  const t=team.data,p=project.data;
  const visible=(works.data??[]).filter(w=>filter==='all'||filter==='needs'?(filter==='all'||w.state==='draft'||w.run?.state==='needs-user'||!!w.run?.requiredMethodBlock||!!w.run?.turnLimitBlock):!['cancelled','delivered','failed'].includes(workStatus(w)));
  return <section className="wy-bot-group" data-testid="bot-group"><header className="wy-bot-page-head"><div><h1><MessageCircle size={23}/> {t.name}</h1><p>{p.name} · 长期团队群</p></div>
    <Button size="sm" variant="outline" onClick={()=>navigation.openProject(projectId,'bots')}><Settings2 size={15}/>管理团队</Button>{!readonly&&<Button size="sm" onClick={()=>{closeOtherAttachment(null);setCreate(true);}}><Plus size={15}/>新建 Work</Button>}</header>
    <div className="wy-bot-group-split"><aside className="wy-bot-work-list"><h3>团队工作</h3>{typeof rpc.botGroup?.list==='function'&&<Button size="sm" variant={allMessages?'default':'outline'} onClick={showAll}>全部消息</Button>}<NavTabs items={[{id:'all',label:'全部'},{id:'active',label:'进行中'},{id:'needs',label:'需要你'}]} current={filter} select={setFilter} label="工作状态筛选"/>
      {works.isLoading&&<Loading/>}{!visible.length&&<Empty title="暂无工作" icon="file"/>}
      {visible.map(w=><RowLink active={!create&&w.id===active?.id} key={w.id} onClick={()=>focus(w.id)}><span><strong>{w.requirement.title}</strong><small>{new Date(w.createdAt).toLocaleString()}</small></span><Status value={workStatus(w)}/></RowLink>)}
      <ErrorLine error={works.error?.message}/></aside>
      <div className="wy-bot-group-content">
        {!create&&!newForSource&&typeof rpc.botGroup?.list==='function'&&<GroupMessages project={p} team={t} active={active} onWork={focus} onAll={showAll} readOnly={readonly}/>}
        {(create||newForSource)&&!readonly?<DraftEditor key={sourceTaskId??'new'} project={p} team={t} sourceTaskId={newForSource?sourceTaskId:null} onSaved={onSaved} onClose={()=>{setCreate(false);if(newForSource)navigation.openBotGroup(projectId,teamId);}}/>:
          active?<WorkOverview key={active.id} work={active} project={p} team={t} readOnly={readonly} onUpdate={()=>void works.refetch()}/>:typeof rpc.botGroup?.list==='function'?null:<Empty title="在这里开始一个独立 Work"><span>先整理并确认需求，再由实际负责人制定计划。</span>{!readonly&&<Button onClick={()=>setCreate(true)}><Plus size={15}/>新建工作</Button>}</Empty>}
      </div></div>
  </section>;
});
