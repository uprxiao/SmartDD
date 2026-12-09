import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {existsSync,realpathSync,lstatSync,writeFileSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {CodexAppServerInstance} from './src/main/core/agent/drivers/codex-app-server';
import {normalizeCodexUsage,codexUsageIncrement,codexUsageSampleFeasible,codexUsageVersion} from './src/main/core/agent/codex-thread-usage';
const root=realpathSync(process.argv[2]??''), mode=process.argv[3];
assert(/^\/private\/tmp\/willyou-dev109-codex-login\.[A-Za-z0-9]+$/.test(root));
const home=join(root,'home'),state=join(root,'state'),cwd=join(root,'work'),tmp=join(root,'tmp'),out=join(root,'probe','result.json');
for(const p of [home,state,cwd,tmp])assert.equal(realpathSync(p),p);
assert(readFileSync(join(root,'post-status.exit'),'utf8').trim()==='0');
assert(readFileSync(join(root,'post-status.txt'),'utf8').trim()==='Logged in using ChatGPT');
assert(!existsSync(out));assert.deepEqual(readdirSync(cwd),[],'Only empty synthetic working directory');
const exe=realpathSync('/Users/liubu/.local/bin/codex'),model='gpt-6.2-sol',effort='high';
if(mode==='--plan'){console.log(JSON.stringify({root,exe,protocolVersion:codexUsageVersion,authorizedExactModel:model,effort,turns:2,onlyPublicInertText:true,readOnly:true,networkForNativeCommands:false,noModelIssued:true}));process.exit(0);}
assert(mode==='--actual-once'&&process.env.WY_DEV109_CODEX_RECEIPTS==='approved-independent-subscription-synthetic-two-turn');
const env={PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,ZDOTDIR:home,CODEX_HOME:state,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data')};
const sha=(v:unknown)=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
const result:any={schema:1,kind:'actual production Codex driver isolated ChatGPT subscription; two benign read-only text turns only; not Bot Work or actual billing proof',startedAt:new Date().toISOString(),root,exe,protocolVersion:codexUsageVersion,model,effort,requestsIssued:0,turns:[],usageObservations:[],safeEventCounts:{},toolAttempt:false,diagnosticCount:0};
const save=()=>writeFileSync(out,JSON.stringify(result,null,2)+'\n',{mode:0o600});save();
const d=new CodexAppServerInstance();
let toolInterrupt:Promise<void>|undefined; let thread:string|undefined; let current:any; let onTerminal:((e:any)=>void)|undefined;
const allowedItem=new Set(['userMessage','agentMessage','reasoning']);
d.on(event=>{
 const e:any=event;const k=e.type;result.safeEventCounts[k]=(result.safeEventCounts[k]??0)+1;
 if(k==='process')result.pid=e.pid;
 else if(k==='session')result.session=e.nativeId;
 else if(k==='diagnostic')result.diagnosticCount++;
 else if(k==='request'||k==='command.output'||k==='node.state'||k==='node.message'){
   result.toolAttempt=true;result.unexpectedKind=k;if(!toolInterrupt)toolInterrupt=d.interrupt().catch(()=>{});save();
 }else if(k==='native'){
   if(e.name==='item/started'){
    const type=e.payload?.item?.type;
    if(typeof type==='string'&&!allowedItem.has(type)){
     result.toolAttempt=true;result.unexpectedItemType=type.slice(0,60);if(!toolInterrupt)toolInterrupt=d.interrupt().catch(()=>{});save();
    }
   }else if(e.name==='thread/tokenUsage/updated'){
    const parsed=normalizeCodexUsage(e.payload);
    result.usageObservations.push({frameSeq:result.usageObservations.length+1,actualRawSha256:sha(e.payload),normalized:parsed,knownThread:parsed?.nativeThreadId===thread});
    save();
   }
 }else if(k==='turn.started'&&current){
   current.start={nativeTurnId:e.nativeTurnId,clientInputId:e.clientInputId,codexUsageStart:e.codexUsageStart??null};save();
 }else if(k==='item.completed'&&current){
   const type=e.itemType;
   if(!allowedItem.has(type)){result.toolAttempt=true;result.unexpectedItemType=String(type).slice(0,60);if(!toolInterrupt)toolInterrupt=d.interrupt().catch(()=>{});}
   if(type==='agentMessage'){
    const text=typeof e.payload?.text==='string'?e.payload.text:null;
    current.finalMessages.push({type,outputSha256:sha(text),matchesMarker:text?.trim()===current.marker,nativeItemId:e.nativeItemId,nativeTurnId:e.nativeTurnId??null});
   }
   save();
 }else if(k==='turn.completed'&&current){
   current.terminal={nativeTurnId:e.nativeTurnId,status:e.status,codexUsageTerminal:e.codexUsageTerminal??null,errorHash:e.error?sha(e.error):null};
   save();onTerminal?.(e);
 }else if(k==='exit'){result.exit={code:e.code,signal:e.signal};save();}
});
const deadline=<T>(work:Promise<T>,ms:number,label:string)=>new Promise<T>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(label+' deadline')),ms);work.then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});});
async function main(){
 try{
  const open=await deadline(d.open({executable:{path:exe,version:codexUsageVersion},cwd,env,tier:'ask',readOnly:true,model,extraArgs:['-c','cli_auth_credentials_store="file"','-c','model="gpt-6.2-sol"','-c','model_reasoning_effort="high"'],hostBusinessInstructions:'Independent inert text-only protocol check. Respond with the exact requested marker and no additional text. Do not access files, invoke a tool, start subagents, or perform any external action.'}),60000,'native open');
  thread=open.nativeId;result.open={nativeId:open.nativeId,confirmed:open.confirmed,nativeSelection:open.nativeSelection??null,defaultModel:open.defaultModel??null,hostInstructions:open.hostBusinessInstructionsInstalled??false};save();
  assert(open.confirmed&&open.nativeSelection?.model===model&&open.nativeSelection.effort===effort,'exact subscription model/effort must be acknowledged before prompt');
  let fallback=false;const models=await deadline(d.modelCatalog(()=>{fallback=true;}),15000,'native catalog');
  const found=models.find(v=>v.id===model);result.catalog={count:models.length,requestedModel:found?{id:found.id,efforts:found.efforts}:null,fallback};save();
  assert(found?.efforts.includes(effort)&&!fallback,'exact current catalog offering without fallback required');
  for(const marker of ['WY-DEV109-A065-ALPHA','WY-DEV109-A065-BETA']){
   assert(!result.toolAttempt);const id=randomUUID();
   current={marker,clientInputId:id,finalMessages:[],issuedAt:new Date().toISOString()};result.turns.push(current);result.requestsIssued++;save();
   const terminal=new Promise<any>(r=>{onTerminal=r;});const input='Reply with exactly '+marker+'. No other text, files, tools, commands or external actions.';
   current.dispatch=await deadline(d.startTurn({clientInputId:id,text:input,model,effort,tier:'ask'}),45000,'native turn issue');save();
   const done=await deadline(terminal,120000,'original native terminal');onTerminal=undefined;
   assert(!result.toolAttempt&&done.status==='completed'&&done.nativeTurnId===current.dispatch.nativeTurnId);
   assert(current.start?.nativeTurnId===current.dispatch.nativeTurnId&&current.start.clientInputId===id&&current.start.codexUsageStart?.nativeThreadId===thread);
   assert(current.terminal?.codexUsageTerminal?.nativeThreadId===thread&&current.terminal.codexUsageTerminal.clientInputId===id);
   assert(current.finalMessages.some((m:any)=>m.matchesMarker&&m.nativeTurnId===current.dispatch.nativeTurnId),'actual original text result must match');
   const frames=result.usageObservations.filter((x:any)=>x.normalized?.nativeTurnId===current.dispatch.nativeTurnId&&x.knownThread);
   assert(frames.length>0&&frames.every((x:any)=>codexUsageSampleFeasible(x.normalized.sample)),'nonempty and feasible native token counters');
   current.frameSequences=frames.map((x:any)=>x.frameSeq);current.lastObserved=frames.at(-1).normalized.sample;
   assert(current.lastObserved.total.totalTokens>0);save();
  }
  const a=result.turns[0].lastObserved,b=result.turns[1].lastObserved;
  result.observedAdjacent={firstTotal:a.total.totalTokens,secondTotal:b.total.totalTokens,secondLast:b.last.totalTokens,totalDelta:b.total.totalTokens-a.total.totalTokens,exactReportedIncrement:codexUsageIncrement(a.total,b),notActualCharge:true};
  result.success=true;
 }catch(e:any){result.failure={category:typeof e?.code==='string'?e.code:e?.name??'Error',messageSha256:sha(String(e?.message??e)),stage:result.requestsIssued===0?'before-turn':result.requestsIssued<=2?'actual-original-turn':'other'};result.success=false;save();}
 finally{
  try{if(result.toolAttempt&&toolInterrupt)await toolInterrupt;if(result.requestsIssued&&current&&!current.terminal)await deadline(d.interrupt(),16000,'original interrupt');}catch{}
  await d.close().catch(()=>{});if(result.pid){try{process.kill(result.pid,0);result.ownedPidExited=false;}catch(e:any){result.ownedPidExited=e?.code==='ESRCH';}}
  result.finishedAt=new Date().toISOString();save();
 }
 console.log(JSON.stringify({success:result.success,failure:result.failure??null,model:result.model,actualNativeSelection:result.open?.nativeSelection??null,requestsIssued:result.requestsIssued,usageFrames:result.usageObservations.length,observedAdjacent:result.observedAdjacent??null,actualExit:result.exit??null,ownedPidExited:result.ownedPidExited??null}));
 if(!result.success||!result.ownedPidExited)process.exitCode=1;
}
void main();
