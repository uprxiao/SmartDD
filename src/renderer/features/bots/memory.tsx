import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {BookOpen,History,Plus} from 'lucide-react';
import {Button} from '@renderer/lib/ui/button';
import {Input} from '@renderer/lib/ui/input';
import {Textarea} from '@renderer/lib/ui/textarea';
import {rpc} from '@renderer/lib/ipc';
import type {z} from 'zod';
import type {botMemoryScopeSchema,BotMemoryDraft,BotMemorySource} from '@shared/bot-memory';
import {useBotAction,type MemoryEntry} from './api';
import {Empty,ErrorLine,Field,Loading,Notice,SaveButton,Status,newId} from './common';
type Scope=z.input<typeof botMemoryScopeSchema>;
const blank=():BotMemoryDraft=>({title:'',category:'experience',markdown:''});
const titles:Record<string,string>={experience:'经验',preference:'偏好','project-fact':'项目事实',policy:'规则/政策'};
function MemorySource({source,createdAt,digest}:{source:BotMemorySource;createdAt:number;digest:string}){
  return <div className="wy-bot-memory-source"><small>来源：{source.kind} · {new Date(createdAt).toLocaleString()} · 记忆摘要 {digest}</small>
    {source.kind==='user'&&<small>真实主界面用户明确保存</small>}
    {source.kind==='verified-work'&&<><small>原 WorkRun {source.workRunId} · 成员 {source.sourceMemberId}</small>
      <small>原成果 {source.artifact.artifactId} · 精确 V{source.artifact.ordinal} {source.artifact.versionId}</small>
      <small>成果摘要 {source.artifact.digest} · 原核验凭据 {source.proofId} · {source.proofDigest}</small></>}
    {source.kind==='shared-proposal'&&<><small>批准者：{source.approval==='verified-lead'?'实际负责人（已核授权）':'用户明确批准'} · {source.approval}</small>
      <small>原建议 {source.proposalId} · 私有条目 {source.memoryId} · 来源精确修订 {source.revisionId}</small></>}
  </div>;
}
function MemoryEditor({scope,entry,onClose,readOnly}:{scope:Scope;entry?:MemoryEntry;onClose:()=>void;readOnly:boolean}){
  const [draft,setDraft]=useState(entry?.revision.memory??blank()),[historyOpen,setHistoryOpen]=useState(false),[oldId,setOldId]=useState(''),[requestKey]=useState(newId),action=useBotAction();
  const history=useQuery({queryKey:['bots','memory-history',scope,entry?.id],queryFn:()=>rpc.botMemory.history({...scope,memoryId:entry!.id}),enabled:!!entry&&historyOpen,retry:false});
  const old=history.data?.find(r=>r.id===oldId),shown=oldId?old?.memory:draft;
  return <div className="wy-bot-card wy-bot-memory-edit">
    <div className="wy-bot-inline"><h3>{entry?'记忆 V'+entry.revision.number:'添加记忆'}</h3>{entry&&<Button size="sm" variant="outline" onClick={()=>{setHistoryOpen(v=>!v);setOldId('');}}><History size={14}/>版本</Button>}<Button variant="ghost" size="sm" onClick={onClose}>关闭</Button></div>
    {historyOpen&&entry&&<Field label="历史修订（只读）"><select value={oldId} onChange={e=>setOldId(e.target.value)}><option value="">当前</option>{history.data?.map(r=><option value={r.id} key={r.id}>V{r.number} · {new Date(r.createdAt).toLocaleString()}</option>)}</select></Field>}
    {!shown?<Notice error>原历史版本暂不可读，不以当前版本代替。</Notice>:<fieldset disabled={readOnly||!!oldId||action.busy} className="wy-bot-fields">
      <Field label="标题"><Input value={shown.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></Field>
      <Field label="类型"><select value={shown.category} onChange={e=>setDraft({...draft,category:e.target.value as BotMemoryDraft['category']})}>{Object.entries(titles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="正文（Markdown）" hint="保存经过确认的稳定经验；不写入凭据，不把记忆当作业务权限或验收证据。"><Textarea rows={6} value={shown.markdown} onChange={e=>setDraft({...draft,markdown:e.target.value})}/></Field>
    </fieldset>}
    {entry&&shown&&<MemorySource source={old?.source??entry.revision.source} createdAt={old?.createdAt??entry.revision.createdAt} digest={old?.digest??entry.revision.digest}/>}
    <ErrorLine error={action.error}/>
    {!readOnly&&!oldId&&<div className="wy-bot-inline">
      <SaveButton busy={action.busy} disabled={!draft.title.trim()||!draft.markdown.trim()} onClick={()=>void action.run(()=>entry?rpc.botMemory.revise({...scope,memoryId:entry.id,expectedRevisionId:entry.revision.id,memory:draft}):rpc.botMemory.create({...scope,clientRequestId:requestKey,memory:draft}),onClose)}/>
      {entry&&<Button variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botMemory.setState({...scope,memoryId:entry.id,expectedRevisionId:entry.revision.id,expectedState:entry.state,state:entry.state==='active'?'stopped':'active'}),onClose)}>{entry.state==='active'?'停止使用':'重新启用'}</Button>}
      {entry&&scope.owner.kind==='private'&&entry.state==='active'&&<Button variant="outline" disabled={action.busy} onClick={()=>{if(scope.owner.kind!=='private')return;const sourceInstanceId=scope.owner.instanceId;void action.run(()=>rpc.botMemory.propose({projectId:scope.projectId,teamId:scope.teamId,sourceInstanceId,memoryId:entry.id,revisionId:entry.revision.id,clientRequestId:newId()}),onClose);}}>提议共享</Button>}
    </div>}
  </div>;
}
export function BotMemoryPanel({scope,readOnly=false}:{scope:Scope;readOnly?:boolean}){
  const entries=useQuery({queryKey:['bots','memory',scope],queryFn:()=>rpc.botMemory.list({...scope,includeStopped:true}),retry:false}),proposals=useQuery({queryKey:['bots','memory-proposals',scope.projectId,scope.teamId],queryFn:()=>rpc.botMemory.proposals({projectId:scope.projectId,teamId:scope.teamId}),enabled:scope.owner.kind==='team',retry:false});
  const [edit,setEdit]=useState<MemoryEntry|'new'|null>(null),action=useBotAction();
  return <section className="wy-bot-memory"><div className="wy-bot-inline"><h3><BookOpen size={16}/>{scope.owner.kind==='private'?'私有记忆':'团队记忆'}</h3>
    {!readOnly&&<Button size="sm" variant="outline" onClick={()=>setEdit('new')}><Plus size={14}/>添加</Button>}</div>
    <Notice>{scope.owner.kind==='private'?'本人私有资料不向其他成员默认公开。':'仅已明确发布的团队资料供实际获准成员使用。'} 停止使用保留历史，不是永久擦除。</Notice>
    {entries.isLoading&&<Loading/>}<ErrorLine error={entries.error?.message}/>{!entries.data?.length&&!entries.isLoading&&<Empty title="暂无记忆" icon="file"/>}
    <div className="wy-bot-card-list">{entries.data?.map(e=><button key={e.id} type="button" className="wy-bot-memory-row" onClick={()=>setEdit(e)}>
      <span><strong>{e.revision.memory.title}</strong><small>{titles[e.revision.memory.category]} · V{e.revision.number} · {new Date(e.revision.createdAt).toLocaleString()}</small></span><Status value={e.state}/></button>)}</div>
    {edit&&<MemoryEditor key={typeof edit==='string'?edit:edit.revision.id} scope={scope} readOnly={readOnly} entry={edit==='new'?undefined:edit} onClose={()=>setEdit(null)}/>}
    {scope.owner.kind==='team'&&<div className="wy-bot-proposals"><h3>共享建议</h3>
      {!proposals.data?.length&&<p className="wy-bot-muted">暂无共享建议。</p>}
      {proposals.data?.map(({proposal,source})=><div className="wy-bot-card" key={proposal.id}><div className="wy-bot-inline"><strong>{source.memory.title}</strong><Status value={proposal.state}/></div><small>私有来源精确 V{source.number} · 原成员 {proposal.from_member_id} · 原建议 {proposal.id}</small><pre className="wy-bot-document">{source.memory.markdown}</pre><MemorySource source={source.source} createdAt={source.createdAt} digest={source.digest}/>
        {proposal.state==='published'&&<small>已发布的团队记忆：{proposal.target_memory_id} · {proposal.target_revision_id}（具体批准来源在团队记忆原修订中）</small>}
        {proposal.state==='pending'&&!readOnly&&<div className="wy-bot-inline">
          <Button disabled={action.busy} onClick={()=>void action.run(()=>rpc.botMemory.decideProposal({projectId:scope.projectId,teamId:scope.teamId,proposalId:proposal.id,decision:'publish',target:null}))}>确认发布到团队</Button>
          <Button variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botMemory.decideProposal({projectId:scope.projectId,teamId:scope.teamId,proposalId:proposal.id,decision:'reject',target:null}))}>不同意</Button>
        </div>}</div>)}
      <ErrorLine error={action.error||proposals.error?.message}/></div>}
  </section>;
}
