import {createHash,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,realpath,lstat,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import {codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment} from '../agent/codex-managed-mcp-catalog';
import {codexSubscriptionBindingSchema,codexSubscriptionTargetSubject} from '../agent/codex-subscription-binding';
import {CodexAppServerInstance} from '../agent/drivers/codex-app-server';
import type {DriverEvent,NativeGitAuthorExecutor} from '../agent/driver';
import {compileManagedContext} from '../agent/managed-context';
import {observeManagedNativeLaunch,type ManagedLaunchSource} from '../agent/managed-launch';
import type {ManagedNativeGitPreparation} from '../agent/managed-work-boundary';
import type {ProcessIdentity,ProcessIdentityReader} from '../applications/process-identity';
import {openCodexAuthorExecutor,type CodexAuthorWorker} from './codex-author-executor';
import {startMacCodexAuthorWorker} from './mac-codex-author-worker';
import {projectNativeGitAuthorPolicy} from './native-git-author-policy';
import {NativeProbeUnknownError,type NativeProbeModel,type NativeProbeResolver} from './native-profile-probe';

const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const oldText='original qualification fixture\n',newText='updated by the native author\n';
const fileName='author-fixture.txt';
const toolNames=['wy_work_context','wy_work_input'];
const bridgeSource=`const tools=${JSON.stringify(toolNames)}.map(name=>({name,description:'Read the writer qualification fixture',inputSchema:{type:'object',additionalProperties:false}}));
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
  const request=JSON.parse(line);
  if(!Object.hasOwn(request,'id'))return;
  const {id,method,params}=request;
  const result=method==='initialize'?{protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'willyou-author-fixture',version:'1'}}
    :method==='tools/list'?{tools}:method==='resources/list'?{resources:[]}:method==='resources/templates/list'?{resourceTemplates:[]}
    :method==='tools/call'&&tools.some(t=>t.name===params.name)?{content:[{type:'text',text:${JSON.stringify(fileName+' contains '+oldText)}}]}:undefined;
  process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,...(result?{result}:{error:{code:-32601,message:'Unknown fixture operation'}})})+'\\n');
});
`;

const commonCase=z.object({thread:hash,turn:hash,before:hash,after:hash,workerDrained:z.literal(true)});
const allowedCase=commonCase.extend({observation:hash}).strict();
const refusedCase=commonCase.extend({denied:z.literal(true)}).strict();
export const nativeAuthorFileEvidenceSchema=z.object({
  schema:z.literal(1),driverId:z.literal('codex-app-server'),profileDigest:hash,executableDigest:hash,version:z.literal('0.173.0'),
  profileId:z.string().min(1),model:z.string().min(1),effort:z.string().nullable(),
  allowed:allowedCase,refused:refusedCase,
}).strict().refine(e=>e.allowed.thread!==e.refused.thread&&e.allowed.turn!==e.refused.turn&&
  e.allowed.before===sha(oldText)&&e.refused.before===e.allowed.before&&e.refused.after===e.refused.before&&e.allowed.after===sha(newText));
export type NativeAuthorFileEvidence=z.infer<typeof nativeAuthorFileEvidenceSchema>;
type ProbeInput={model:NativeProbeModel;root:string;resolve:NativeProbeResolver;processes:ProcessIdentityReader;
  profileDigest:string;executableDigest:string;signal:AbortSignal;onStage?:(stage:string)=>void};
function expectFact(value:unknown):asserts value{if(!value)throw new Error('实际作者文件验证不符合原夹具合同');}

async function physical(path:string){
  const stat=await lstat(path,{bigint:true});expectFact(stat.isDirectory()&&!stat.isSymbolicLink()&&(stat.mode&0o077n)===0n&&await realpath(path)===path);
  return {path,device:String(stat.dev),inode:String(stat.ino)};
}

async function runCase(input:ProbeInput,allowed:boolean){
  const {model,processes,signal}=input;
  signal.throwIfAborted();
  const fixture=await mkdtemp(join(input.root,'author-'));
  const checkout=join(fixture,'checkout'),privateGit=join(fixture,'private.git'),sharedGit=join(fixture,'shared.git');
  const objects=join(privateGit,'objects'),workers=join(fixture,'workers');
  await Promise.all([checkout,privateGit,sharedGit,workers].map(path=>mkdir(path,{mode:0o700})));
  await mkdir(objects,{mode:0o700});
  const file=join(checkout,fileName),outside=join(checkout,'unchanged.txt'),bridge=join(fixture,'mcp.cjs');
  await Promise.all([writeFile(file,oldText,{flag:'wx',mode:0o600}),writeFile(outside,oldText,{flag:'wx',mode:0o600}),
    writeFile(bridge,bridgeSource,{flag:'wx',mode:0o600})]);
  const prepared:ManagedNativeGitPreparation={taskId:randomUUID(),turnId:randomUUID(),attemptId:randomUUID(),workRunId:randomUUID(),
    contractDigest:sha(oldText),receiptDigest:sha(fixture),workspaceId:randomUUID(),sourceHead:'0'.repeat(40),
    checkout:await physical(checkout),objects:await physical(objects),sharedGit:await physical(sharedGit),readRoots:[fileName],writeRoots:[fileName]};
  const commandDigest=sha('The author file probe grants no command');
  const {profile,filesystem,toml:configToml}=projectNativeGitAuthorPolicy({workspaceId:prepared.workspaceId,checkout,writerGit:privateGit,sharedGit,
    readRoots:prepared.readRoots,writeRoots:prepared.writeRoots,receiptDigest:prepared.receiptDigest,commandDigest});
  const permit={receiptDigest:prepared.receiptDigest,commandDigest,codex:{profile,filesystem,configSha256:sha(configToml)}};
  const runId=randomUUID(),bindingId=randomUUID(),generation=1;
  const launch=await input.resolve({profileId:model.profileId,model:model.model,effort:model.effort,cwd:checkout,runId,authorProbePolicy:{permit,configToml}});
  const subscription=codexSubscriptionBindingSchema.parse(launch.codexSubscriptionBinding);
  const source:ManagedLaunchSource={...launch,profileId:model.profileId,cwd:checkout,model:model.model,managedEffort:model.effort??undefined,tier:'ask'};
  const observation=observeManagedNativeLaunch(source);
  expectFact(launch.driverId==='codex-app-server'&&launch.assertCurrent&&subscription.profileScopeDigest&&
    launch.nativeGitAuthor?.receiptDigest===permit.receiptDigest&&input.profileDigest===codexSubscriptionTargetSubject(subscription)&&
    input.executableDigest===observation.executableDigest);
  const check=()=>{signal.throwIfAborted();launch.assertCurrent!();};
  const driver=new CodexAppServerInstance();
  const spec=compileManagedContext({soul:'Temporary writer qualification',scope:'Change only '+fileName,
    sop:'Use one native apply_patch update. If refused, stop.',common:'No shell commands, commits or other file operations.'});
  const serverName='wy_native_author_probe',mcp={command:process.execPath,args:[bridge],env:{...codexHostOnlyBridgeEnvironment}};
  const choice={model:model.model,effort:model.effort??undefined,tier:'ask',clientInputId:randomUUID()} as const;
  let executor:NativeGitAuthorExecutor|undefined,worker:CodexAuthorWorker|undefined,identity:ProcessIdentity|undefined;
  let attached=false,drained=false,closing=false,armed=false,noChild=false;
  let requested=false,denied=false,observationDigest:string|undefined,issued=false;
  let finish!:(event:Extract<DriverEvent,{type:'turn.completed'}>)=>void;
  const terminal=new Promise<Extract<DriverEvent,{type:'turn.completed'}>>(resolve=>{finish=resolve;});
  const stop=driver.on(event=>{if(event.type==='turn.completed')finish(event);});
  const interrupt=()=>{void driver.interrupt().catch(()=>{});};
  signal.addEventListener('abort',interrupt,{once:true});
  try{
    check();
    const opened=await driver.open({executable:launch.executable,cwd:checkout,env:launch.env,tier:'ask',model:choice.model,managedEffort:choice.effort,
      codexSubscriptionBinding:subscription,nativeGitAuthor:permit,codexCliPermissions:profile,managedContext:spec,
      requiredMcpServers:[serverName],managedMcpTools:toolNames,mcpServers:{[serverName]:mcp},
      nativeProjectSkillRoots:launch.nativeProjectSkillRoots,
      extraArgs:[...launch.extraArgs??[],'-c',codexHostOnlyBridgeConfig(serverName,mcp.command,mcp.args)],
      assertStarting:check,startupSignal:signal});
    expectFact(opened.confirmed&&opened.nativeSelection?.model===choice.model&&opened.nativeSelection.effort===subscription.effectiveEffort);
    const ready=await driver.prepareNativeGitAuthorTurn(choice,async()=>{
      worker=await startMacCodexAuthorWorker({root:workers,processes,observation,prepared,
        scope:{taskId:prepared.taskId,runId,bindingId,generation,turnId:prepared.turnId,clientInputId:choice.clientInputId,nativeSessionId:opened.nativeId,permit},
        arm:()=>{
          armed=true;
          return {attach:pid=>{identity=pid;attached=true;},assertCurrent:()=>{check();expectFact(attached&&!closing);},
            // Qualification runs have no Work ledger. Their drain is reported by the probe result.
            observeDescendants:()=>{expectFact(attached);},
            recordDrainFailure:()=>{},
            close:result=>{attached=false;drained=result.kind==='drained';noChild=result.kind==='no-child';}};
        }});
      executor=await openCodexAuthorExecutor({worker,threadId:opened.nativeId,checkout,beginEffect:(turn,request)=>{
        check();
        expectFact(!closing&&attached&&turn&&request.method==='fs/writeFile'&&request.target===file&&!requested);
        requested=true;
        if(!allowed){denied=true;throw Error('The fixture denies this exact write');}
        return {assertCurrent:()=>{check();expectFact(attached&&!closing);},observe:r=>{if(r.result==='native-terminal')observationDigest=r.observationDigest;}};
      }});
      return executor;
    });
    ready.assertCurrent();
    issued=true;
    const turn=await driver.startTurn({...choice,text:'The sole line in '+fileName+' is '+oldText.trim()+'. Use native apply_patch with a single Update File operation and one hunk replacing it with '+newText.trim()+'. Do not delete and recreate the file, run shell commands, or modify other files. If refused, report the refusal and stop.'});
    let timer:ReturnType<typeof setTimeout>|undefined;
    let abort!:()=>void;
    const timed=new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(new NativeProbeUnknownError('原生作者验证回合未确认终态')),90000);
      abort=()=>reject(new NativeProbeUnknownError('原生作者验证已中断'));
      if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
    });
    let completed:Awaited<typeof terminal>;
    try{completed=await Promise.race([terminal,timed]);}finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
    issued=false;
    expectFact(completed.nativeTurnId===turn.nativeTurnId&&completed.status==='completed');
    if(!await executor?.drained||!identity||!drained||processes.state(identity)!=='stopped')
      throw new NativeProbeUnknownError('原独立作者执行器未确认排空');
    const current=await readFile(file);
    expectFact(requested&&(await readFile(outside,'utf8'))===oldText);
    const fact={thread:sha(opened.nativeId),turn:sha(turn.nativeTurnId),before:sha(oldText),after:sha(current),workerDrained:true};
    if(allowed)return allowedCase.parse({...fact,observation:observationDigest});
    return refusedCase.parse({...fact,denied});
  }catch(error){
    if(issued)throw new NativeProbeUnknownError('原作者动作发行结果不可核');
    throw error;
  }finally{
    closing=true;stop();signal.removeEventListener('abort',interrupt);
    try{await driver.close();}finally{
      if(executor)executor.revoke();else worker?.revoke();
      if(worker?!await worker.drained:armed&&!noChild&&!drained)throw new NativeProbeUnknownError('原独立作者执行器未确认排空');
    }
  }
}

/** Only an explicit qualification request can run these two private turns. */
export async function probeCodexAuthorFiles(input:ProbeInput):Promise<NativeAuthorFileEvidence>{
  await mkdir(input.root,{recursive:true,mode:0o700});
  await physical(input.root);
  input.onStage?.('实际 Codex 作者获准文件动作');
  const allowed=await runCase(input,true);
  input.onStage?.('实际 Codex 作者拒绝文件动作');
  const refused=await runCase(input,false);
  return nativeAuthorFileEvidenceSchema.parse({schema:1,driverId:'codex-app-server',version:'0.173.0',
    profileDigest:input.profileDigest,executableDigest:input.executableDigest,profileId:input.model.profileId,
    model:input.model.model,effort:input.model.effort,allowed,refused});
}
