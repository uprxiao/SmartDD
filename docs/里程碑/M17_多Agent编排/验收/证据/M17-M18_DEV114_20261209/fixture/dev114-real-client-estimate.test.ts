import {test,expect} from 'vitest';
import {createHash,randomBytes,randomUUID,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFileSync,writeFileSync,realpathSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {materializeAgentPlan} from '../ai/agent-launch-files';
import {resolveProfileLaunch} from './profile-launch';
import {AgentStore} from './agent-store';
import {AgentRunService} from './agent-run-service';
import {claudeSdkDriver} from './drivers/claude-sdk';
import {MacProcessIdentityReader,type ProcessIdentity} from '../applications/process-identity';
import {readClaudeEstimateForTurn} from './claude-client-estimate-ledger';
import {observeBotProfile} from '../bots/native-qualification';
import {verifyHardAmountRefused} from './dev114-real-budget-preflight';
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const wait=async<T>(promise:Promise<T>,ms:number)=>{let timer:ReturnType<typeof setTimeout>;return Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('bounded original native wait expired')),ms);})]).finally(()=>clearTimeout(timer!));};
test('DEV114 actual isolated provider profile and original SDK text-only estimate (one bounded generation)',async()=>{
 const cpath=process.env.WY_A066_CONFIG!;const c=JSON.parse(readFileSync(cpath,'utf8')),root=realpathSync(dirname(cpath));
 if(!root.startsWith('/private/tmp/willyou-dev114-estimate.')||!['preflight','live'].includes(c.mode)||c.model!=='claude-opus-5-5'||c.prompt!=='Return only the synthetic label WY-A066-ESTIMATE. No tools.')throw Error('wrong fixture identity');
 const ready=JSON.parse(readFileSync(join(root,'ready.json'),'utf8'));expect(ready.identity).toBe(c.identity);
 const report:any={schema:1,mode:c.mode,identity:c.identity,phase:'preflight',actualExternalProvider:c.mode==='live',syntheticText:true,actualApp:false,realKeyPresentInWorker:false,sourceManifestSha256:c.sourceManifestSha256,nativeEvents:[],requests:0};
 const save=()=>writeFileSync(join(root,'driver-safe-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
 let db:Database.Database|undefined,runs:AgentRunService|undefined,runId:string|undefined,identity:ProcessIdentity|null=null;
 const processes=new MacProcessIdentityReader(c.helper);
 try{
  expect(process.env.RJMODEL_API_KEY).toBeUndefined();expect(process.env.DEEPSEEK_API_KEY).toBeUndefined();
  const work=join(root,'work'),userData=join(root,'userdata'),home=join(root,'home');for(const d of [work,userData,home])mkdirSync(d,{mode:0o700});
  const executable=realpathSync(c.executable),version=execFileSync(executable,['--version'],{cwd:work,env:{HOME:home,PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'},encoding:'utf8',timeout:12000}).trim();
  expect(version).toMatch(/^2\.1\.334(?:\s|$)/);report.actualVersion=version;report.nativeExecutableSHA256=sha(readFileSync(executable));
  db=new Database(join(root,'synthetic-private.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES('synthetic-project','Synthetic isolated profile only',1,1)").run();
  const appDb=drizzle(db,{schema});
  // An ephemeral cipher protects only the locally generated relay token. This
  // fixture does not represent Electron safeStorage or a real account store.
  const privateCipher=randomBytes(32);
  const cipher={isAvailable:()=>true,encrypt:(value:string)=>{const iv=randomBytes(12),crypt=createCipheriv('aes-256-gcm',privateCipher,iv);return Buffer.concat([iv,crypt.update(value,'utf8'),crypt.final(),crypt.getAuthTag()]);},
    decrypt:(bytes:Buffer)=>{const crypt=createDecipheriv('aes-256-gcm',privateCipher,bytes.subarray(0,12));crypt.setAuthTag(bytes.subarray(-16));return Buffer.concat([crypt.update(bytes.subarray(12,-16)),crypt.final()]).toString('utf8');}};
  const secrets=new SecretsStore(appDb,cipher),agents=new AgentService(appDb,secrets),providerService=new ProviderService(appDb,secrets,agents);
  agents.recordTool({id:'estimate-fixture-claude',kind:'claude',executable,version:'2.1.334',installed:true,login:'none'});
  report.phase='provider-connect';save();
  const provider=await providerService.connect({name:'Independent Model Hub relay',preset:null,endpoints:{anthropic:'http://127.0.0.1:'+ready.port},authType:'bearer',key:c.localToken,
    models:[{id:c.model,name:c.model,offline:false,contextWindow:400000,availability:{claude:'untested',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}}],recommended:{claude:c.model}});
  expect(provider.models[0].availability.claude).toBe('available');
  const tool=agents.tools()[0],profile=agents.saveConfig({name:'Independent actual client estimate',toolId:tool.id,source:'provider',providerId:provider.id,models:[c.model],defaultModel:c.model,homeVisible:true,isDefault:true});
  const target={kind:'profile' as const,profileId:profile.id,model:c.model,effort:'high'};
  const observed=observeBotProfile(agents,target);expect(observed.ready).toBe(true);
  const connection=providerService.runtimeConnection(provider.id,'claude');expect(connection.target.key===c.localToken).toBe(true);
  const launch=resolveProfileLaunch({config:profile,tool,provider,key:connection.target.key,cwd:work,userData,runId:randomUUID(),baseEnv:{HOME:home,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost',http_proxy:'http://127.0.0.1:9',https_proxy:'http://127.0.0.1:9',no_proxy:'127.0.0.1,localhost'},model:c.model,governed:true});
  materializeAgentPlan(launch.plan,userData,work);
  writeFileSync(join(root,'scope-witness.json'),JSON.stringify({cwd:work,stateRoot:launch.stateRoot,profileId:profile.id}),{mode:0o600});
  expect(launch.env.HOME).toBe(join(launch.stateRoot,'home'));expect(launch.env.ANTHROPIC_BASE_URL).toBe('http://127.0.0.1:'+ready.port);expect(launch.env.ANTHROPIC_AUTH_TOKEN).toBe(c.localToken);
  expect(launch.env.RJMODEL_API_KEY).toBeUndefined();expect(launch.env.SSH_AUTH_SOCK).toBeUndefined();expect(launch.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE).toBeUndefined();
  report.profile={id:profile.id,providerId:provider.id,providerRevision:provider.identityRevision,toolId:tool.id,model:c.model,effort:'high',currentObservationDigest:observed.digest,origin:'approved-local-relay-to-model-hub',exactProviderModelCheckAvailable:true,preflightSyntheticProvider:c.mode==='preflight',onlyLocalTokenCipherFixture:true};
  const store=new AgentStore(db),taskId=store.createTask({projectId:'synthetic-project',dirId:null,cwd:work,title:'Synthetic estimate',selection:{driverId:'claude-sdk',profileId:profile.id,tier:'ask',model:c.model,effort:'high'}});
  const hostIdentity=processes.read(process.pid);expect(hostIdentity).toBeTruthy();
  runs=new AgentRunService({store,drivers:new Map([['claude-sdk',claudeSdkDriver]]),processes,host:{instanceId:randomUUID(),pid:process.pid,startedAt:hostIdentity!.startedAt}});
  let terminalResolve:(v:any)=>void=()=>{};const terminal=new Promise<any>(r=>{terminalResolve=r;});
  runs.onLive(({event:e})=>{
   if(e.type==='process'){identity=processes.read(e.pid);report.process=identity;}
   if(e.type==='session'){report.nativeSessionId=e.nativeId;writeFileSync(join(root,'session-witness.json'),JSON.stringify({nativeSessionId:e.nativeId}),{mode:0o600});}
   if(e.type==='request')report.requests++;
   if(e.type==='native'&&e.name==='system/init'){const p=e.payload as any;report.init={sessionId:p.session_id,model:p.model,toolCount:Array.isArray(p.tools)?p.tools.length:null,mcpCount:Array.isArray(p.mcp_servers)?p.mcp_servers.length:null};}
   if(e.type==='native'&&e.name==='result'){
    const m=e.payload as any;report.rawResult={keys:Object.keys(m).sort(),subtype:m.subtype,isError:m.is_error,numTurns:m.num_turns,totalCostUsd:typeof m.total_cost_usd==='number'?m.total_cost_usd:null,resultIndex:typeof m.result_index==='number'?m.result_index:null,
      promptIdentityPresent:typeof m.user_message_uuid==='string'||Array.isArray(m.user_message_uuids),models:m.modelUsage&&typeof m.modelUsage==='object'?Object.entries(m.modelUsage).map(([model,value]:[string,any])=>({model,inputTokens:value.inputTokens??null,outputTokens:value.outputTokens??null,cacheReadInputTokens:value.cacheReadInputTokens??null,cacheCreationInputTokens:value.cacheCreationInputTokens??null,costUSD:value.costUSD??null,costBasis:value.costBasis??null})):[]};
   }
   if(e.type==='item.completed'&&e.itemType==='assistant'){const p=e.payload as any;const text=Array.isArray(p.content)?p.content.filter((x:any)=>x.type==='text').map((x:any)=>x.text).join(''):'';report.reply={model:p.model??null,markerOnly:text.trim()==='WY-A066-ESTIMATE',textDigest:sha(text),toolUses:Array.isArray(p.content)?p.content.filter((x:any)=>x.type==='tool_use').length:null};}
   if(e.type==='turn.completed'){report.terminal={nativeTurnId:e.nativeTurnId,status:e.status,clientEstimatePresent:!!e.clientEstimate};terminalResolve(e);}
   if(e.type==='exit')report.exit={code:e.code,signal:e.signal};
  });
  report.phase='native-open';save();
  const run=await wait(runs.open({taskId,driverId:'claude-sdk',profileId:profile.id,executable:{path:executable,version:'2.1.334'},cwd:work,stateRoot:launch.stateRoot,env:launch.env,compatibility:launch.compatibility,model:c.model,tier:'ask',textOnly:true,readOnly:true,settingSources:launch.settingSources,assertCurrent:connection.assertCurrent}),30000);
  runId=run.runId;report.run={runId,taskId,bindingId:run.bindingId,generation:run.generation,originalProfileId:profile.id};
  const clientInputId=randomUUID(),turn=store.acceptTurn({taskId,clientInputId,text:c.prompt,sourceKind:'system'}).turn;
  report.phase='native-dispatch';save();
  const started=await wait(runs.dispatch(runId,turn.turn_id,{clientInputId,text:c.prompt,tier:'ask',model:c.model,effort:'high'}),45000);
  const end=await wait(terminal,90000);
  await new Promise(r=>setTimeout(r,20));
  const terminalSeq=db.prepare("SELECT seq FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=?").pluck().get(taskId,turn.turn_id) as number|undefined;
  report.turn={turnId:turn.turn_id,nativeTurnId:started.nativeTurnId,status:store.turn(turn.turn_id)?.status,terminalSeq};
  const receipt=terminalSeq?readClaudeEstimateForTurn(db,taskId,turn.turn_id,runId,terminalSeq):null;
  report.estimate=receipt?{valid:receipt.valid,conflicted:receipt.conflicted,usage:receipt.usage,receipt:receipt.payload}:null;
  report.actualModelTerminal=end.status;report.phase='observe-finish';
  report.actualClientEstimateProven=c.mode==='live'&&end.status==='completed'&&!!receipt?.valid&&!receipt.conflicted&&Number(receipt?.usage?.estimateMicros)>0&&receipt?.usage?.currency==='USD';
  report.sourceProfileStillExact=agents.configs()[0].id===profile.id&&agents.providers()[0].identityRevision===provider.identityRevision;
  save();
  if(c.mode==='live'){
    expect(end.status).toBe('completed');expect(report.reply?.markerOnly).toBe(true);expect(report.init?.toolCount).toBe(0);expect(report.requests).toBe(0);expect(report.actualClientEstimateProven).toBe(true);
    report.phase='close-original-before-budget';await wait(runs.close(runId),20000);runId=undefined;
    expect(report.exit?.code).toBe(0);expect(identity&&processes.state(identity)).toBe('stopped');
    connection.assertCurrent();report.phase='same-profile-negative-budget';save();
    report.budgetPreflight=await verifyHardAmountRefused({root,agents,store,runs,profile,model:c.model,effort:'high',profileDigest:observed.digest,processes,hostContract:c.hostContract});
    report.phase='all-observations-complete';save();
  }
  else{expect(end.status).toBe('failed');expect(report.init?.toolCount).toBe(0);}
 }catch(error){report.failure={phase:report.phase,name:(error as Error).name,digest:sha(String((error as Error).message))};save();throw error;}
 finally{
  if(runs&&runId)await wait(runs.close(runId),20000).catch(()=>{report.closeUnknown=true;});
  if(identity)report.processAfter=processes.state(identity);
  if(db){report.database={quickCheck:db.pragma('quick_check',{simple:true}),foreignKeyViolations:(db.pragma('foreign_key_check') as unknown[]).length,
    activeRuns:db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get(),workRuns:db.prepare('SELECT count(*) FROM bot_work_runs').pluck().get(),estimateRows:db.prepare("SELECT count(*) FROM agent_events WHERE event_type='turn.client-estimate-observed'").pluck().get()};db.close();}
  const w=join(root,'work');report.workStillEmpty=existsSync(w)&&readdirSync(w).length===0;
  save();
 }
},200000);
