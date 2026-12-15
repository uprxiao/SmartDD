import {useEffect,useRef,useState} from 'react';
import {Sparkles} from 'lucide-react';
import {Button} from '@renderer/lib/ui/button';
import {Textarea} from '@renderer/lib/ui/textarea';
import {rpc} from '@renderer/lib/ipc';
import {rpcErrorMessage} from '@shared/ipc/rpc';
import {useAgents} from '@renderer/lib/hooks/useAgents';
import {ErrorLine,Field,Notice,newId} from './common';
export type AuthoringDraft=Awaited<ReturnType<typeof rpc.botDrafts.generate>>;
export function AiDraftPanel({kind,apply,close}:{kind:'bot'|'team';apply:(draft:AuthoringDraft)=>void;close:()=>void}){
  const agents=useAgents(),profiles=(agents.data?.configs??[]).filter(p=>p.available&&p.source==='provider'&&p.models.length);
  const [profileId,setProfile]=useState(''),[model,setModel]=useState(''),[prompt,setPrompt]=useState(''),[result,setResult]=useState<AuthoringDraft|null>(null),
    [pending,setPending]=useState(false),[error,setError]=useState<string|null>(null);
  const original=useRef<string|null>(null),applied=useRef(false),mounted=useRef(true);
  const profile=profiles.find(p=>p.id===profileId);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;if(original.current&&!applied.current)void rpc.botDrafts.cancel(original.current).catch(()=>{});};},[]);
  const generate=async()=>{
    if(!profile||!model||!prompt.trim()||pending||original.current)return;
    const id=newId();original.current=id;setPending(true);setError(null);
    try{
      const draft=await rpc.botDrafts.generate({requestId:id,kind,profileId,model,prompt});
      if(mounted.current&&original.current===id)setResult(draft);
    }catch(error){if(mounted.current){setError(rpcErrorMessage(error));}}
    finally{if(mounted.current&&original.current===id)setPending(false);}
  };
  const cancel=async()=>{
    const id=original.current;original.current=null;
    // Retire the preview before waiting for IPC. A late reply must not close a new draft.
    close();
    if(id)try{await rpc.botDrafts.cancel(id);}catch{/* Original result is not adopted or persisted. */}
  };
  return <div className="wy-bot-card wy-bot-ai-draft" data-testid="bot-ai-draft">
    <div className="wy-bot-inline"><h3><Sparkles size={16}/>AI 辅助{kind==='bot'?' Bot':'团队'}草稿</h3><Button size="sm" variant="ghost" onClick={()=>void cancel()}>取消草稿</Button></div>
    <Notice>只向你选择的实际供应商模型发送本次描述及团队模板目录（团队草稿时）。不执行任务或调用工具，不创建项目/员工、授予权限或写入配置。不要填写凭据。</Notice>
    <fieldset disabled={pending||!!result} className="wy-bot-fields">
      <Field label="草稿实际 Profile"><select value={profileId} onChange={e=>{const p=profiles.find(x=>x.id===e.target.value);setProfile(e.target.value);setModel(p?.defaultModel??p?.models[0]??'');}}><option value="">选择已接入供应商</option>{profiles.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></Field>
      <Field label="草稿实际模型"><select value={model} onChange={e=>setModel(e.target.value)}><option value="">选择模型</option>{profile?.models.map(m=><option value={m} key={m}>{m}</option>)}</select></Field>
      <Field label="描述职责与边界"><Textarea rows={4} value={prompt} maxLength={4000} onChange={e=>setPrompt(e.target.value)} placeholder="说明要做什么、哪些工作不做、如何交付"/></Field>
    </fieldset>
    {!profiles.length&&<Notice>当前没有已接入可用供应商 Profile；不自动借用登录账号、改用其他模型或伪造草稿。</Notice>}
    <ErrorLine error={error}/>
    {!result&&<Button type="button" disabled={pending||!!original.current||!profile||!model||!prompt.trim()} onClick={()=>void generate()}>{pending?'等待实际原草稿回执':'生成可核对草稿'}</Button>}
    {result&&<div className="wy-bot-card"><h3>待确认草稿：{result.candidate.name}</h3><small>实际模型 {result.source.model} · 原草稿 {result.source.requestId.slice(0,8)} · 摘要 {result.source.contentDigest.slice(0,12)}</small>
      <pre className="wy-bot-document">{JSON.stringify(result.candidate,null,2)}</pre>
      <Button onClick={()=>{applied.current=true;apply(result);}}>采用此草稿（仍须保存确认）</Button></div>}
  </div>;
}
