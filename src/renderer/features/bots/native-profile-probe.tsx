import {useEffect,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Button} from '@renderer/lib/ui/button';
import {rpc} from '@renderer/lib/ipc';
import type {BotNativeProfileTarget} from '@shared/bot-native-profile';
import {botNativeProfileTargetSchema} from '@shared/bot-native-profile';
import {newId,Notice,ErrorLine} from './common';
import {useBotAction} from './api';

/** Explicit consent for actual provider calls. Loading a configuration or
 * rendering this panel never sends paid model traffic. */
export function NativeProfileProbe({target,readOnly}:{target:BotNativeProfileTarget;readOnly:boolean}){
  return <><NativeProfileProbeCard target={target} readOnly={readOnly} author={false}/><NativeProfileProbeCard target={target} readOnly={readOnly} author/></>;
}

function NativeProfileProbeCard({target,readOnly,author}:{target:BotNativeProfileTarget;readOnly:boolean;author:boolean}){
  const valid=botNativeProfileTargetSchema.safeParse(target).success;
  const api=rpc.botNativeProfile;
  const queries=useQueryClient();
  const key=(author?'wy-native-author-probe:':'wy-native-profile-probe:')+target.profileId+':'+target.model+':'+(target.effort??''),[confirm,setConfirm]=useState(false),action=useBotAction();
  const [pending,setPending]=useState<string|null>(()=>{try{return localStorage.getItem(key);}catch{return null;}});
  const query=useQuery({queryKey:author?['bots','native-author-profile',target]:['bots','native-profile',target],
    queryFn:()=>author?api.authorStatus(target):api.status(target),enabled:valid,retry:false,refetchInterval:q=>q.state.data?.state==='running'?1500:false});
  const readerVerified=!author&&query.data?.state==='verified';
  useEffect(()=>{
    if(readerVerified)void queries.invalidateQueries({queryKey:['bots','native-author-profile',target]});
  },[queries,readerVerified,target]);
  const finish=()=>{setConfirm(false);try{localStorage.removeItem(key);setPending(null);}catch{/* retain the original receipt key */}void query.refetch();};
  if(!valid)return null;
  const data=query.data,canStart=!readOnly&&!pending&&!action.busy&&(data?.state==='unverified'||data?.state==='failed');
  if(author&&!pending&&(!data||data.state==='unavailable'))return null;
  const begin=()=>{const requestId=newId();try{localStorage.setItem(key,requestId);setPending(requestId);}catch{return;}
    void action.run(()=>author?api.startAuthor({target,requestId}):api.start({target,requestId}),finish);};
  return <div className="wy-bot-card" data-testid={author?'bot-native-author-probe':'bot-native-profile-probe'}>
    <h3>{author?'作者文件权限':'原生执行资格'}</h3><small>{data?.detail??'正在核对实际 Profile 资格'}</small>
    {data?.proofDigest&&<small title={data.proofDigest}>原回执 {data.proofDigest.slice(0,12)}</small>}
    {pending&&!readOnly&&<Button type="button" size="sm" variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>author?api.authorReceipt({target,requestId:pending}):api.receipt({target,requestId:pending}),finish)}>查询原验证回执</Button>}
    {canStart&&(!confirm?<Button type="button" size="sm" variant="outline" onClick={()=>setConfirm(true)}>{author?'验证作者文件权限':'验证原生能力'}</Button>:<div>
      <Notice>{author?'将使用当前 Codex 订阅验证一次获准写入和一次拒绝写入。验证仅使用临时文件，会产生真实模型调用。':'将使用选择的实际 Profile 进行有界合成资料、自然和手动压缩及恢复验证，产生真实供应商调用，可能计费。不读取项目资料，不授权项目写入或 Skill。'}</Notice>
      <div className="wy-bot-inline"><Button type="button" size="sm" variant="outline" onClick={()=>setConfirm(false)}>取消</Button><Button type="button" size="sm" onClick={begin}>确认实际调用并验证</Button></div>
    </div>)}
    <ErrorLine error={action.error||query.error?.message}/>
  </div>;
}
