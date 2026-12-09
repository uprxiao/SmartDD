import {useMemo,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Bot,Copy,History,Plus,Search,Users} from 'lucide-react';
import {Button} from '@renderer/lib/ui/button';
import {Input} from '@renderer/lib/ui/input';
import {Textarea} from '@renderer/lib/ui/textarea';
import {rpc} from '@renderer/lib/ipc';
import type {BotConfigInput} from '@shared/bot-config';
import {botSearchText,useBotAction,useBotMethodDirectory,useBotTemplates,useTeamTemplates,type BotTemplate,type TeamTemplate} from './api';
import {BotConfigEditor,emptyBotConfig} from './config-editor';
import {BotAvatar,Empty,ErrorLine,Field,Loading,NavTabs,Notice,ReferenceIssues,RowLink,SaveButton,Status,botModelLabel,newId} from './common';
import {AiDraftPanel} from './ai-draft';
import {BotTemplateFilters,emptyBotFilter,matchesBotFilter} from './template-filters';
import './style.css';
type TeamConfig=Parameters<typeof rpc.botTeams.createTemplate>[0]['config'];
const pages=[{id:'bots',label:'数字员工'},{id:'teams',label:'团队模板'}] as const;
type Page=typeof pages[number]['id'];
type Mode='view'|'new'|'copy';
export function TeamTemplateForm({initial,templates,readOnly=false,busy,save,startDraft=false}:{startDraft?:boolean;initial?:TeamConfig;templates:BotTemplate[];readOnly?:boolean;busy:boolean;save?:(config:TeamConfig)=>void}){
  const registry=useBotMethodDirectory(),[filter,setFilter]=useState(emptyBotFilter),[ai,setAi]=useState(startDraft),[missing,setMissing]=useState<string[]>([]);
  const [name,setName]=useState(initial?.name??''),[description,setDescription]=useState(initial?.description??''),[slots,setSlots]=useState(initial?.slots??[]),
    [lead,setLead]=useState(initial?.leadSlotId??''),[search,setSearch]=useState(''),[err,setErr]=useState<string|null>(null);
  const add=(t:BotTemplate)=>{const slot={slotId:newId(),templateId:t.id,templateRevisionId:t.revision.id};setSlots(v=>[...v,slot]);if(!lead)setLead(slot.slotId);};
  const remove=(id:string)=>{setSlots(v=>v.filter(s=>s.slotId!==id));if(lead===id)setLead('');};
  const submit=()=>{if(!name.trim()||!slots.length||!slots.some(s=>s.slotId===lead)){setErr('请输入团队名称、明确勾选成员并选择唯一负责人。');return;}
    setErr(null);save?.({name,description,slots,leadSlotId:lead});};
  return <div className="wy-bot-editor">{!readOnly&&<>{!ai&&<Button size="sm" variant="outline" onClick={()=>setAi(true)}>AI 辅助团队草稿</Button>}
    {ai&&<AiDraftPanel kind="team" close={()=>setAi(false)} apply={result=>{
      if(result.kind!=='team')return;const next=result.picked.map(p=>({...p,slotId:newId()}));
      setName(result.candidate.name);setDescription(result.candidate.description);setSlots(next);setLead(next.find(p=>p.templateId===result.candidate.leadTemplateId)?.slotId??'');setMissing(result.candidate.missingRoles);setAi(false);
    }}/>}</>}
    {!!missing.length&&<Notice>草稿缺少实际模板（不会自动创建）：{missing.join('、')}</Notice>}
    <fieldset className="wy-bot-fields" disabled={readOnly||busy}>
    <Field label="团队名称"><Input value={name} onChange={e=>setName(e.target.value)}/></Field>
    <Field label="团队说明"><Textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)}/></Field>
    <div><h3>已选成员（{slots.length}）</h3>{slots.map(s=>{const t=templates.find(t=>t.id===s.templateId);return <div key={s.slotId} className="wy-bot-select-row">
      {t&&<BotAvatar config={t.revision.config} small/>}<span>{t?.revision.config.name??'原模板已缺失'}</span>
      <label><input type="radio" name="wy-team-lead" value={s.slotId} checked={lead===s.slotId} onChange={()=>setLead(s.slotId)}/>负责人</label>
      {!readOnly&&<Button size="sm" type="button" variant="ghost" onClick={()=>remove(s.slotId)}>移除</Button>}
    </div>;})}</div>
    {!readOnly&&<><Field label="添加数字员工"><Input value={search} placeholder="搜索名称、职责或 Skill" onChange={e=>setSearch(e.target.value)}/></Field>
      <BotTemplateFilters configs={templates.map(t=>t.revision.config)} filter={filter} change={setFilter}/><div className="wy-bot-picker">{templates.filter(t=>t.state==='active'&&matchesBotFilter(t.revision.config,filter)&&botSearchText(t.revision.config,registry.data?.items).includes(search.toLowerCase())).map(t=><div key={t.id} className="wy-bot-select-row"><BotAvatar config={t.revision.config} small/><div><strong>{t.revision.config.name}</strong><small>{t.revision.config.description}</small></div><Button type="button" variant="outline" size="sm" onClick={()=>add(t)}>添加</Button></div>)}</div></>}
  </fieldset><ErrorLine error={err}/>{!readOnly&&save&&<div className="wy-bot-save"><SaveButton label="保存团队模板" busy={busy} onClick={submit}/></div>}</div>;
}
function BotTemplateDetail({template,mode,setMode,onSaved}:{template:BotTemplate;mode:Mode;setMode:(v:Mode)=>void;onSaved:(id:string)=>void}){
  const action=useBotAction(),history=useQuery({queryKey:['bots','template-history',template.id],queryFn:()=>rpc.botConfig.templateHistory({templateId:template.id}),retry:false});
  const [revisionId,setRevisionId]=useState<string|null>(null),[editorEpoch,setEditorEpoch]=useState(0),revision=useQuery({queryKey:['bots','template-revision',template.id,revisionId],queryFn:()=>rpc.botConfig.templateRevision({templateId:template.id,revisionId:revisionId!}),enabled:!!revisionId,retry:false});
  const selected=revisionId?revision.data:template,official=template.origin.kind==='official',historical=!!revisionId;
  const readOnly=mode!=='copy'&&(official||historical||template.state==='archived');
  const submit=(config:BotConfigInput,_review:unknown,draftReceiptId?:string)=>void action.run(()=>mode==='copy'?rpc.botConfig.copyTemplate({templateId:template.id,revisionId:selected!.revision.id,config,...(draftReceiptId?{draftReceiptId}:{})}):
    rpc.botConfig.updateTemplate({templateId:template.id,expectedRevisionId:template.revision.id,config}),v=>{setMode('view');setRevisionId(null);onSaved(v.id);});
  return <div className="wy-bot-detail">
    <div className="wy-bot-detail-head"><BotAvatar config={template.revision.config}/><div><h2>{mode==='copy'?'复制为自定义 Bot':template.revision.config.name}</h2><p>{official?'官方模板 · 只读':'自定义模板'} · 当前 V{template.revision.number} · {new Date(template.revision.savedAt).toLocaleString()}</p></div>
      {mode==='view'?<Button type="button" variant="outline" onClick={()=>setMode('copy')}><Copy size={15}/>复制</Button>:<Button type="button" variant="ghost" onClick={()=>setMode('view')}>取消复制</Button>}
    </div>
    <div className="wy-bot-inline"><History size={14}/><select aria-label="模板历史版本" value={revisionId??''} onChange={e=>{setRevisionId(e.target.value||null);setMode('view');}}>
      <option value="">当前 V{template.revision.number}</option>{history.data?.filter(r=>r.id!==template.revision.id).map(r=><option value={r.id} key={r.id}>V{r.number} · {new Date(r.savedAt).toLocaleString()}</option>)}</select>
      {!official&&mode==='view'&&!historical&&<Button type="button" variant="outline" size="sm" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botConfig.setTemplateArchived({templateId:template.id,expectedRevisionId:template.revision.id,expectedState:template.state,archived:template.state==='active'}))}>{template.state==='active'?'归档':'恢复'}</Button>}
    </div>
    {template.origin.kind!=='official'&&template.origin.draftSource&&<Notice>AI 草稿真实来源：{template.origin.draftSource.model} · {template.origin.draftSource.contentDigest.slice(0,14)}；已由用户保存。</Notice>}
    {selected&&<><ReferenceIssues issues={selected.referenceIssues}/><BotConfigEditor key={selected.revision.id+':'+mode+':'+editorEpoch} initial={mode==='copy'?{...selected.revision.config,name:selected.revision.config.name+'（副本）'}:selected.revision.config}
      onSave={submit} onCancel={mode==='view'?()=>{action.clear();setEditorEpoch(v=>v+1);}:undefined} allowAi={mode==='copy'} readOnly={readOnly} busy={action.busy} saveLabel={mode==='copy'?'创建副本':'保存新版本'}/></>}
    {historical&&!selected&&<Loading/>}<ErrorLine error={action.error}/><ErrorLine error={revision.error?.message}/>
  </div>;
}
function TeamTemplateDetail({template,templates,onSaved}:{template:TeamTemplate;templates:BotTemplate[];onSaved:(id:string)=>void}){
  const action=useBotAction(),[copy,setCopy]=useState(false),[historyId,setHistoryId]=useState<string|null>(null),history=useQuery({queryKey:['bots','team-template-history',template.id],queryFn:()=>rpc.botTeams.templateHistory({templateId:template.id}),retry:false});
  const old=useQuery({queryKey:['bots','team-template-revision',template.id,historyId],queryFn:()=>rpc.botTeams.templateRevision({templateId:template.id,revisionId:historyId!}),enabled:!!historyId,retry:false});
  const selected=historyId?old.data:template,official=template.origin.kind==='official';
  return <div className="wy-bot-detail"><div className="wy-bot-detail-head"><div className="wy-bot-team-icon"><Users size={23}/></div><div><h2>{copy?'复制团队模板':template.revision.config.name}</h2><p>{official?'官方模板':'自定义'} · V{template.revision.number} · {new Date(template.revision.savedAt).toLocaleString()}</p></div>
    <Button type="button" variant="outline" onClick={()=>setCopy(v=>!v)}>{copy?'取消复制':'复制模板'}</Button></div>
    <div className="wy-bot-inline"><select aria-label="团队模板历史版本" value={historyId??''} onChange={e=>{setHistoryId(e.target.value||null);setCopy(false);}}><option value="">当前版本</option>{history.data?.filter(r=>r.id!==template.revision.id).map(r=><option value={r.id} key={r.id}>V{r.number}</option>)}</select>
      {!official&&!historyId&&!copy&&<Button type="button" variant="outline" size="sm" onClick={()=>void action.run(()=>rpc.botTeams.setTemplateArchived({templateId:template.id,expectedRevisionId:template.revision.id,expectedState:template.state,archived:template.state==='active'}))}>{template.state==='active'?'归档':'恢复'}</Button>}</div>
    {selected?.revision.config.officialDefaults&&!copy&&<Notice>六岗按需加入；实际项目按所选槽位解析默认复核、用例业务覆盖和 QA 实测条件。未选择的岗位不会被系统暗中创建。</Notice>}
    {selected&&<TeamTemplateForm key={selected.revision.id+copy} templates={templates} initial={copy?{...selected.revision.config,name:selected.revision.config.name+'（副本）',officialDefaults:undefined}:selected.revision.config}
      readOnly={!copy&&(official||!!historyId||template.state==='archived')} busy={action.busy} save={config=>void action.run(()=>copy?rpc.botTeams.createTemplate({config}):rpc.botTeams.updateTemplate({templateId:template.id,expectedRevisionId:template.revision.id,config}),v=>{setCopy(false);setHistoryId(null);onSaved(v.id);})}/>}
    <ErrorLine error={action.error}/><ErrorLine error={old.error?.message}/></div>;
}
export function BotLibrary(){
  const [page,setPage]=useState<Page>('bots'),[search,setSearch]=useState(''),[selectedId,setSelectedId]=useState<string|null>(null),[mode,setMode]=useState<Mode>('view'),[archived,setArchived]=useState(false),[filter,setFilter]=useState(emptyBotFilter);
  const templates=useBotTemplates(),teams=useTeamTemplates(),registry=useBotMethodDirectory(),action=useBotAction();
  const bots=templates.data??[],teamList=teams.data??[],filtered=useMemo(()=>page==='bots'?bots.filter(v=>(archived||v.state==='active')&&matchesBotFilter(v.revision.config,filter)&&botSearchText(v.revision.config,registry.data?.items).includes(search.toLowerCase())):teamList.filter(v=>(archived||v.state==='active')&&(v.revision.config.name+' '+v.revision.config.description).toLowerCase().includes(search.toLowerCase())),[page,bots,teamList,search,archived,registry.data,filter]);
  const selected=filtered.find(t=>t.id===selectedId)??filtered[0],saved=(id:string)=>{setSelectedId(id);setMode('view');setSearch('');};
  return <section className="wy-bots-library" data-testid="bot-library">
    <header className="wy-bot-page-head"><div><h1><Bot size={25}/> Bots</h1><p>管理可复用的数字员工与团队模板。</p></div><Button onClick={()=>{setMode('new');setSelectedId(null);}}><Plus size={15}/> {page==='bots'?'新建 Bot':'新建团队模板'}</Button></header>
    <NavTabs items={pages} current={page} select={v=>{setPage(v);setSelectedId(null);setMode('view');setSearch('');}} label="Bots 管理"/>
    <div className="wy-bot-library-split"><aside className="wy-bot-library-list"><div className="wy-bot-search"><Search size={16}/><Input placeholder="搜索名称、职责、方法" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {page==='bots'&&<BotTemplateFilters configs={bots.map(t=>t.revision.config)} filter={filter} change={setFilter}/>}
      <label className="wy-bot-filter"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>显示归档</label>
      {(templates.isLoading||teams.isLoading)&&<Loading/>}
      {page==='bots'?filtered.map(row=>{const t=row as BotTemplate;return <RowLink key={t.id} label={t.revision.config.name} active={mode!=='new'&&selected?.id===t.id} onClick={()=>{setSelectedId(t.id);setMode('view');}}><BotAvatar config={t.revision.config}/><span><strong>{t.revision.config.name}</strong><small>{t.revision.config.description}</small><small>V{t.revision.number} · {botModelLabel(t.revision.config.model)}</small></span></RowLink>;}):
        filtered.map(row=>{const t=row as TeamTemplate;return <RowLink key={t.id} label={t.revision.config.name} active={mode!=='new'&&selected?.id===t.id} onClick={()=>{setSelectedId(t.id);setMode('view');}}><div className="wy-bot-team-icon"><Users size={22}/></div><span><strong>{t.revision.config.name}</strong><small>{t.revision.config.slots.length} 位成员 · {t.origin.kind==='official'?'官方':'自建'}</small></span></RowLink>;})}
      {!filtered.length&&!templates.isLoading&&!teams.isLoading&&<Empty title="没有匹配模板"/>}
      <ErrorLine error={templates.error?.message||teams.error?.message}/></aside>
      <div className="wy-bot-library-content">
        {mode==='new'?<div className="wy-bot-detail"><div className="wy-bot-inline"><h2>{page==='bots'?'新建数字员工':'新建团队模板'}</h2><Button variant="ghost" onClick={()=>setMode('view')}>取消</Button></div>
          {page==='bots'?<BotConfigEditor initial={emptyBotConfig()} busy={action.busy} allowAi onSave={(config,_review,draftReceiptId)=>void action.run(()=>rpc.botConfig.createTemplate({config,...(draftReceiptId?{draftReceiptId}:{})}),v=>saved(v.id))} saveLabel="创建 Bot"/>:
            <TeamTemplateForm templates={bots} busy={action.busy} save={config=>void action.run(()=>rpc.botTeams.createTemplate({config}),v=>saved(v.id))}/>}<ErrorLine error={action.error}/></div>:
          selected?(page==='bots'?<BotTemplateDetail key={selected.id} template={selected as BotTemplate} mode={mode} setMode={setMode} onSaved={saved}/>:<TeamTemplateDetail key={selected.id} template={selected as TeamTemplate} templates={bots} onSaved={saved}/>):<Empty title="选择或新建模板"/>}
      </div></div>
  </section>;
}
