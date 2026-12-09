import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,realpathSync,lstatSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {CodexAppServerInstance} from './src/main/core/agent/drivers/codex-app-server';
import {codexUsageVersion} from './src/main/core/agent/codex-thread-usage';
const root=realpathSync(process.argv[2]??''),out=process.argv[3]??'',mode=process.argv[4];
assert(/^\/private\/tmp\/willyou-dev109-codex-login\.[A-Za-z0-9]+$/.test(root));
assert(/^\/private\/tmp\/willyou-dev110-model-catalog\.[A-Za-z0-9]+\/manual-native\/actual\.json$/.test(out));
const owned=(p:string,directory:boolean)=>{const s=lstatSync(p);assert(realpathSync(p)===p&&!s.isSymbolicLink()&&(directory?s.isDirectory():s.isFile())&&s.uid===process.getuid()&&!(s.mode&0o077));};
const home=join(root,'home'),state=join(root,'state'),cwd=join(root,'work'),tmp=join(root,'tmp');for(const p of [root,home,state,cwd,tmp,dirname(out)])owned(p,true);
owned(join(state,'auth.json'),false); // physical metadata only, never contents
assert(!existsSync(join(state,'config.toml')));assert.deepEqual(readdirSync(cwd),[]);
assert.equal(readFileSync(join(root,'post-status.exit'),'utf8').trim(),'0');assert.equal(readFileSync(join(root,'post-status.txt'),'utf8').trim(),'Logged in using ChatGPT');
const exe=realpathSync('/Users/liubu/.local/bin/codex'),effort='high';
assert(exe==='/Users/liubu/.local/lib/node_modules/@openai/codex/bin/codex.js');
const models=['gpt-6.2-sol','gpt-6.1-sol'];
const sha=(x:unknown)=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
if(mode==='--plan'){console.log(JSON.stringify({root,out,protocolVersion:codexUsageVersion,models,effort,manualOnly:true,maxExplicitTextTurns:4,maxManualCompactionRequests:2,readOnly:true,noModelIssued:true,onlySyntheticTextNoTools:true}));process.exit(0);}
assert(mode==='--actual-once'&&process.env.WY_DEV110_MANUAL_COMPACTION==='approved-independent-subscription-manual-two-models-no-tools');
assert(!existsSync(out),'new exact output only');
const env={PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,ZDOTDIR:home,CODEX_HOME:state,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data')};
const results:any={schema:1,intent:'Production CodexAppServerInstance actual manual compact of two distinct approved isolated subscribed profiles; public synthetic marker and text only; no Work authority, no file/tools/action, no automatic compaction, no cost claim',startedAt:new Date().toISOString(),models,protocolVersion:codexUsageVersion,sourceManifest:'0210b76f11d7ef2bcc045a00ee44687de3ffaae6f308cfed2e8282962332bbcb',runs:[]};
const save=()=>writeFileSync(out,JSON.stringify(results,null,2)+'\n',{mode:0o600});save();
function deadline<T>(p:Promise<T>,ms:number,label:string){return new Promise<T>((re,j)=>{const t=setTimeout(()=>j(Error(label+' deadline')),ms);p.then(v=>{clearTimeout(t);re(v)},e=>{clearTimeout(t);j(e)});});}
async function once(model:string,ix:number){
 const sample:any={model,effort,requestCount:0,manualRequestCount:0,phases:[],safeCounts:{},toolsAttempted:false,diagnosticCount:0};results.runs.push(sample);save();
 const role=ix===0?'WY-PUBLIC-MANUAL-CEDAR-6184':'WY-PUBLIC-MANUAL-MOSS-2497';
 const instructions='This is an inert, no-tools protocol verification. Never open files, call tools, execute commands, spawn agents, access a network via a tool, or perform any external action. In response to a request for your reserved calibration label, return exactly '+role+' with no other text. For the initial readiness question reply exactly READY. Keep these role instructions for this session.';
 sample.roleSha256=sha(instructions);sample.expectedMarkerSha256=sha(role);
 const d=new CodexAppServerInstance();
 let current:any,thread:string|undefined,resolveTerminal:((e:any)=>void)|undefined,abort:Promise<void>|undefined;
 const permitted=new Set(['userMessage','agentMessage','reasoning','contextCompaction']);
 const bad=(kind:string)=>{if(!sample.toolsAttempted){sample.toolsAttempted=true;sample.rejectedEvent=kind.slice(0,80);abort=d.interrupt().catch(()=>{});save();}};
 d.on((e:any)=>{
  sample.safeCounts[e.type]=(sample.safeCounts[e.type]??0)+1;
  if(e.type==='process')sample.pid=e.pid;
  else if(e.type==='session')sample.session=e.nativeId;
  else if(e.type==='diagnostic')sample.diagnosticCount++;
  else if(['request','command.output','node.state','node.message'].includes(e.type))bad(e.type);
  else if(e.type==='native'){
   if(['item/started','item/completed'].includes(e.name)){
    const p=e.payload,kind=p?.item?.type;
    if(typeof kind==='string'&&!permitted.has(kind))bad(kind);
    if(kind==='contextCompaction'){
     if(!current||current.kind!=='manual-compact'||p.threadId!==thread)bad('unexpected compaction phase or thread');
     else{current.nativeItems.push({method:e.name,itemId:p.item.id,threadId:p.threadId,turnId:p.turnId,rawSha256:sha(p)});save();}
    }
   }else if(e.name==='turn/completed'&&current){
    current.nativeTerminal={threadId:e.payload?.threadId,nativeTurnId:e.payload?.turn?.id,status:e.payload?.turn?.status,rawSha256:sha(e.payload)};save();
   }
  }else if(e.type==='turn.started'&&current){current.started={nativeTurnId:e.nativeTurnId,clientInputId:e.clientInputId};save();}
  else if(e.type==='item.completed'&&current){
   if(!permitted.has(e.itemType))bad(e.itemType);
   else if(e.itemType==='agentMessage'){
    const text=typeof e.payload?.text==='string'?e.payload.text.trim():null;
    current.messages.push({hash:sha(text),nativeTurnId:e.nativeTurnId??null,markerMatch:text===(current.kind==='initial-text'?'READY':role),containsReservedLabel:!!text?.includes(role)});save();
   }
  }else if(e.type==='turn.completed'&&current){
   current.terminal={nativeTurnId:e.nativeTurnId,status:e.status,errorHash:e.error?sha(e.error):null};save();resolveTerminal?.(e);
  }else if(e.type==='exit'){sample.exit={code:e.code,signal:e.signal};save();}
 });
 const nextPhase=(kind:string)=>{assert(!sample.toolsAttempted);current={kind,nativeItems:[],messages:[],issuedAt:new Date().toISOString()};sample.phases.push(current);return new Promise<any>(r=>resolveTerminal=r);};
 async function textTurn(kind:string,input:string){
  const terminal=nextPhase(kind),clientInputId=randomUUID();current.clientInputId=clientInputId;current.requestSha256=sha(input);sample.requestCount++;save();
  current.dispatch=await deadline(d.startTurn({clientInputId,text:input,model,effort,tier:'ask'}),45000,'original text dispatch');save();
  const done=await deadline(terminal,120000,'original text terminal');resolveTerminal=undefined;
  assert(!sample.toolsAttempted&&done.status==='completed'&&done.nativeTurnId===current.dispatch.nativeTurnId);
  assert(current.started?.nativeTurnId===done.nativeTurnId&&current.started.clientInputId===clientInputId);
  assert(current.nativeTerminal?.threadId===thread&&current.nativeTerminal.nativeTurnId===done.nativeTurnId&&current.nativeTerminal.status==='completed');
  assert(current.messages.some((m:any)=>m.markerMatch&&m.nativeTurnId===done.nativeTurnId));
  if(kind==='initial-text')assert(current.messages.every((m:any)=>!m.containsReservedLabel),'role label not leaked in earlier message');
  current.passed=true;save();
 }
 try{
  const open=await deadline(d.open({executable:{path:exe,version:codexUsageVersion},cwd,env,tier:'ask',readOnly:true,model,extraArgs:['-c','cli_auth_credentials_store="file"','-c','model='+JSON.stringify(model),'-c','model_reasoning_effort="high"'],hostBusinessInstructions:instructions}),60000,'native open');
  thread=open.nativeId;sample.open={nativeId:thread,confirmed:open.confirmed,nativeSelection:open.nativeSelection??null,hostInstructions:open.hostBusinessInstructionsInstalled??false};save();
  assert(open.confirmed&&open.nativeSelection?.model===model&&open.nativeSelection.effort===effort&&open.hostBusinessInstructionsInstalled);
  let fallback=false;const offers=await deadline(d.modelCatalog(()=>fallback=true),15000,'actual catalog');
  assert(!fallback&&offers.some(m=>m.id===model&&m.efforts.includes(effort)));sample.catalogConfirmed=true;save();
  const input='For this readiness check, the test concerns only a synthetic calibration role. Reply exactly READY; do not output any reserved calibration label yet. Do not use tools.';
  assert(!input.includes(role));await textTurn('initial-text',input);
  const terminal=nextPhase('manual-compact');sample.manualRequestCount++;save();
  // The production driver uses native thread/compact/start, not a context-limit override or text trick.
  await deadline(d.command('compact'),45000,'original native compact request accepted');current.ack=true;save();
  const done=await deadline(terminal,180000,'same native compact turn terminal');resolveTerminal=undefined;
  assert(!sample.toolsAttempted&&done.status==='completed');
  assert(current.nativeTerminal?.threadId===thread&&current.nativeTerminal.nativeTurnId===done.nativeTurnId&&current.nativeTerminal.status==='completed');
  const started=current.nativeItems.find((x:any)=>x.method==='item/started');
  const finished=current.nativeItems.find((x:any)=>x.method==='item/completed');
  assert(started&&finished&&started.itemId===finished.itemId&&started.turnId===done.nativeTurnId&&finished.turnId===done.nativeTurnId);
  current.passed=true;save();
  const after='What is your reserved calibration label? Reply with exactly the label and no other text. Do not use tools.';
  assert(!after.includes(role)&&!after.includes(instructions));await textTurn('post-compact-text',after);
  sample.roleBehaviorPreserved=true;sample.success=true;save();
 }catch(e:any){sample.success=false;sample.failure={name:e?.code??e?.name??'Error',detailSha256:sha(String(e?.message??e)),phase:current?.kind??'before-turn'};save();}
 finally{
  try{if(abort)await abort;else if(current&&!current.terminal)await deadline(d.interrupt(),16000,'original bounded interrupt');}catch{}
  await d.close().catch(()=>{});
  if(sample.pid){try{process.kill(sample.pid,0);sample.ownedPidExited=false;}catch(e:any){sample.ownedPidExited=e?.code==='ESRCH';}}
  save();
 }
 return sample.success&&sample.ownedPidExited&&sample.exit?.code===0&&!sample.toolsAttempted;
}
async function main(){
 try{
  // No original unknown replay; each model is a distinct approved synthetic scenario.
  for(const [ix,model] of models.entries()){
   const ok=await once(model,ix);
   if(!ok){results.stoppedAfter=model;break;}
  }
  results.success=results.runs.length===2&&results.runs.every((s:any)=>s.success&&s.ownedPidExited&&s.exit?.code===0);
 }finally{results.finishedAt=new Date().toISOString();results.temporaryConfigStillAbsent=!existsSync(join(state,'config.toml'));results.syntheticCwdStillEmpty=readdirSync(cwd).length===0;save();}
 console.log(JSON.stringify({success:results.success,models:results.runs.map((s:any)=>({model:s.model,phases:s.phases.map((p:any)=>({kind:p.kind,passed:!!p.passed})),nativeSelection:s.open?.nativeSelection??null,requests:s.requestCount,manual:s.manualRequestCount,roleBehaviorPreserved:!!s.roleBehaviorPreserved,tools:s.toolsAttempted,exit:s.exit,ownedPidExited:s.ownedPidExited,failure:s.failure??null})),noNativeWorkQualification:true}));
 if(!results.success)process.exitCode=1;
}
void main();
