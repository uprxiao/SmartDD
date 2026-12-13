import {useEffect,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ArrowUp,MessageCircle} from 'lucide-react';
import type {ProjectDetail} from '@shared/projects';
import {Button} from '@renderer/lib/ui/button';
import {Textarea} from '@renderer/lib/ui/textarea';
import {rpc} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import {type BotWork,type ProjectTeam,useBotAction} from './api';
import {ErrorLine,Notice,Status,fileBase64,newId} from './common';
import {DocumentMarkdown} from './document-markdown';
type Input=Parameters<typeof rpc.botGroup.send>[0];
type Attachment=Extract<Input,{kind:'goal'}>['attachments'][number];
type Message=Awaited<ReturnType<typeof rpc.botGroup.send>>;
type Mode=Input['kind'];
export function GroupMessages({project,team,active,onWork,onAll,readOnly}:{project:ProjectDetail;team:ProjectTeam;active?:BotWork;onWork:(id:string)=>void;onAll:()=>void;readOnly:boolean}){
  const scope={projectId:project.id,teamId:team.id,groupId:team.groupId},key='wy-bot-group-message-original:'+project.id+':'+team.id;
  const [mode,setMode]=useState<Mode>(active?'reply':'question'),[text,setText]=useState(''),[attachments,setAttachments]=useState<Attachment[]>([]),
    [pending,setPending]=useState<string|null>(()=>{try{return localStorage.getItem(key);}catch{return null;}}),[localError,setLocalError]=useState<string|null>(null),
    [older,setOlder]=useState<Message[]>([]),[cursor,setCursor]=useState<number|null>(null),action=useBotAction();
  useEffect(()=>{setMode(active?'reply':'question');setOlder([]);setCursor(null);},[active?.id]);
  const listInput={...scope,...(active?{workId:active.id}:{})},query=useQuery({queryKey:['bots','group-messages',scope,active?.id],queryFn:()=>rpc.botGroup.list(listInput),refetchInterval:3000,retry:false});
  const finish=(v:Message)=>{
    setText('');setAttachments([]);try{localStorage.removeItem(key);setPending(null);}catch{setLocalError('原消息已记录，但无法清理本机键，请继续查询原记录。');}
    if(v.kind==='goal'&&v.workId)onWork(v.workId);else if(v.kind==='question')onAll();
  };
  const send=()=>{
    if(pending||readOnly||action.busy||!text.trim()||mode==='reply'&&!active)return;
    const requestId=newId();
    try{localStorage.setItem(key,requestId);setPending(requestId);setLocalError(null);}
    catch{setLocalError('不能保存原消息请求键，未发送。');return;}
    const common={...scope,requestId,text};
    const input:Input=mode==='goal'?{...common,kind:'goal',directoryId:project.dirs.find(d=>d.isDefault)?.id??project.dirs[0]?.id??null,attachments}:
      mode==='reply'?{...common,kind:'reply',workId:active!.id}:{...common,kind:'question',directoryId:active?.directoryId??project.dirs.find(d=>d.isDefault)?.id??null};
    void action.run(()=>rpc.botGroup.send(input),finish);
  };
  const messageList=[...new Map([...older,...(query.data?.items??[])].map(v=>[v.id,v])).values()].sort((a,b)=>a.sequence-b.sequence),next=older.length?cursor:query.data?.before;
  const faultReports=query.data?.faultReports??[];
  return <section className="wy-bot-card wy-bot-group-messages" data-testid="bot-group-messages">
    <div className="wy-bot-inline"><MessageCircle size={16}/><h3>{active?'当前 Work 消息':'长期群全部消息'}</h3><small>只显示真实已保存消息和原会话回执</small></div>
    {next&&<Button size="sm" variant="ghost" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botGroup.list({...listInput,before:next}),v=>{setOlder(old=>[...v.items,...old]);setCursor(v.before);})}>较早消息</Button>}
    {!messageList.length&&!faultReports.length&&!query.isLoading&&<p className="wy-bot-muted">先与负责人沟通，明确工作目标后开始一个独立 Work。普通问答不会创建执行 Run。</p>}
    <div className="wy-bot-group-feed">{messageList.map(m=><article className="wy-bot-real-message" key={m.id}>
      <div className="wy-bot-inline"><b>你</b><small>{new Date(m.createdAt).toLocaleString()}</small>{m.workId&&!active&&<Button size="sm" variant="ghost" onClick={()=>onWork(m.workId!)}>查看原 Work</Button>}<Status value={m.turnState??m.state}/></div>
      <DocumentMarkdown markdown={m.text} document={{kind:'group',scope:{...scope,requestId:m.requestId},role:'user'}} className="wy-bot-message-text"/><small>原接收目标：{m.recipient.name} · {m.detail}</small>
      {m.reply&&<div className="wy-bot-real-reply"><b>{m.recipient.name} · 原会话回复预览</b><DocumentMarkdown markdown={m.reply.text} document={{kind:'group',scope:{...scope,requestId:m.requestId},role:'reply'}} className="wy-bot-message-text"/></div>}
      {m.taskId&&<Button size="sm" variant="outline" onClick={()=>navigation.openAgentTask(m.taskId!,true)}>查看原负责人会话</Button>}
    </article>)}
      {faultReports.map(report=><article className="wy-bot-real-message" key={report.faultId} data-testid="bot-work-fault-report">
        <div className="wy-bot-inline"><b>{report.memberName} · 执行故障汇报</b><small>{new Date(report.createdAt).toLocaleString()}</small></div>
        <pre className="wy-bot-message-text">{report.text}</pre>
        <small>原复核收据 {report.reviewReceiptId}</small>
        <Button size="sm" variant="outline" onClick={()=>navigation.openAgentTask(report.taskId,true)}>查看原负责人会话</Button>
      </article>)}
    </div>
    {!readOnly&&<><div className="wy-bot-inline" aria-label="消息类型">
      <Button size="sm" variant={mode==='question'?'default':'outline'} onClick={()=>{setMode('question');setAttachments([]);}}>普通问答</Button>
      <Button size="sm" variant={mode==='goal'?'default':'outline'} onClick={()=>setMode('goal')}>发起独立工作</Button>
      {active&&<Button size="sm" variant={mode==='reply'?'default':'outline'} onClick={()=>{setMode('reply');setAttachments([]);}}>回复当前工作</Button>}
    </div>
    {pending?<div className="wy-bot-inline"><Notice>原消息发送结果待核，禁止另发新键。</Notice><Button variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botGroup.receipt({...scope,requestId:pending}),result=>{if(result&&result.state!=='recorded')finish(result);})}>查询原消息</Button></div>:
      <Textarea aria-label="给团队发消息" rows={3} value={text} placeholder={mode==='goal'?'说明一个新的独立目标，不必重复输入':mode==='reply'?'补充当前工作，范围变化仍须确认':'向当前负责人提出普通问题'} onChange={e=>setText(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}}/>}
    {mode==='goal'&&!pending&&<div className="wy-bot-inline"><label>参考资料 <input aria-label="添加本次目标参考资料" type="file" multiple onChange={e=>{
      const values=[...e.target.files??[]];if(values.length+attachments.length>20||values.some(v=>!v.size||v.size>20*1024*1024)){setLocalError('最多 20 项附件、单项不超过 20 MiB');return;}
      void Promise.all(values.map(async f=>({kind:'upload' as const,name:f.name,mime:f.type||'application/octet-stream',base64:await fileBase64(f)}))).then(v=>{setAttachments(old=>[...old,...v]);setLocalError(null);}).catch(()=>setLocalError('参考资料读取失败'));
    }}/></label>{attachments.map((a,i)=><Button key={i} size="sm" variant="outline" onClick={()=>setAttachments(v=>v.filter((_,n)=>n!==i))}>{a.name} ×</Button>)}</div>}
    <div className="wy-bot-inline"><small className="wy-bot-muted">{mode==='goal'?'消息直接形成待澄清草案，不直接授权研发。':'普通沟通不改变已确认权限或启动新 Work。'}</small>
      <Button aria-label="发送给团队" disabled={!!pending||action.busy||!text.trim()} onClick={send}><ArrowUp size={15}/>发送给团队</Button></div></>}
    <ErrorLine error={localError||action.error||query.error?.message}/>
  </section>;
}
