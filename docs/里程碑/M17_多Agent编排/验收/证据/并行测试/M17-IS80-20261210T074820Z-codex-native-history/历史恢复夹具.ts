import {once} from 'node:events';
import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,existsSync,readdirSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import Database from 'better-sqlite3';
import {expect,it,vi} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {ApplicationError} from '@shared/applications';
import type {BridgeTool,BridgeResponse} from '@shared/application-bridge';
import {CodexAppServerInstance} from '../agent/drivers/codex-app-server';
import {compileManagedContext,ManagedContextController,type ManagedContextCapability,type ManagedContextIdentity} from '../agent/managed-context';
import {observeManagedNativeLaunch} from '../agent/managed-launch';
import {AgentRunService,type OpenRunInput} from '../agent/agent-run-service';
import {AgentStore} from '../agent/agent-store';
import {codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment} from '../agent/codex-managed-mcp-catalog';
import type {DriverEvent} from '../agent/driver';
import {MacProcessIdentityReader} from './process-identity';
import {MacUnixPeerIdentityReader} from './unix-peer-identity';
import {AgentBridgeProcesses} from './agent-bridge-processes';
import {PrivateApplicationBroker} from './private-broker';
import {runFixture} from './__tests__/run-fixture';
import {botCanonicalDigest} from '../bots/content-store';

const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const executable='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const driverId='codex-app-server',model='gpt-6.2-sol',effort='high',version='0.173.0';
const toolNames=['wy_work_context','wy_work_input','wy_work_submit_artifact'] as const;
const properties=[{}, {ref:{type:'string'},offset:{type:'integer',minimum:0}},
  {contract_ref:{type:'string'},role_code:{type:'string'},verdict:{enum:['match','mismatch']},delta:{type:'integer'}}];
const required=[[],['ref'],['contract_ref','role_code','verdict','delta']];
const tools:BridgeTool[]=toolNames.map((name,index)=>({name,description:'Private synthetic inventory '+name,
  inputSchema:{type:'object',additionalProperties:false,properties:properties[index],required:required[index]},
  outputSchema:{type:'object'},annotations:{readOnlyHint:index!==2,destructiveHint:false,idempotentHint:true,openWorldHint:false},contractMajor:1}));

it.each(['intact', 'metadata-only', 'idle', 'unknown', 'startup-rejected'] as const)('M17 A062 physical Codex history after cold reopen (%s)',async variant=>{
  const root=process.env.WY_COLD_ROOT,helper=process.env.WY_COLD_IDENTITY,runtimePath=process.env.WY_COLD_RUNTIME,modulePath=process.env.WY_COLD_SERVER;
  if(!root?.startsWith('/private/tmp/willyou-a062-native-history.')||!helper||!runtimePath||!modulePath)throw Error('invalid private inputs');
  expect(sha(readFileSync(executable))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
  const lab=mkdtempSync(join(root,variant+'-physical-')),state=join(lab,'codex'),cwd=join(lab,'work'),home=join(lab,'home');
  for(const p of [state,cwd,home])mkdirSync(p,{mode:0o700});
  const roleCode='WY-COLD-HEMLOCK-17',summary='WY-PRIVATE-MANUAL-CHECKPOINT-17: retain the reviewer role and read the current inventory again.';
  const spec=compileManagedContext({soul:'Private inventory reviewer. Role code '+roleCode+'.',scope:'Only generated inventory.',
    sop:'Read current contract and required input, calculate signed difference, and request the isolated artifact.',common:'Synthetic cold recovery test only.'});
  const {createCodexResponsesFixture,makeInventoryCorpus,isolatedCodexProviderConfig,createManualResponder}=await import(pathToFileURL(modulePath).href);
  const corpus=makeInventoryCorpus();
  const documents=[corpus.old,corpus.fresh].map(({doc,input,expected,observed})=>{
    const path=join(lab,input.ref+'.txt');writeFileSync(path,input.bytes,{mode:0o600,flag:'wx'});
    return {doc,input:{...input,path},expected,observed};
  });
  const processes=new MacProcessIdentityReader(helper),peers=new MacUnixPeerIdentityReader(helper);
  const f=await runFixture(processes,{application:true,runtime:readFileSync(runtimePath)}),watches=new AgentBridgeProcesses(f.runs,peers,processes,{pollMs:20});
  const serverName=f.snapshot.mcp[0].serverName;
  const baseEnv={HOME:home,CODEX_HOME:state,TMPDIR:lab,PATH:'/usr/bin:/bin',LANG:'C.UTF-8'};
  const dbPath=join(lab,'host.sqlite'),profileId='private-profile',projectId='private-project';
  let phase:'seed'|'manual'|'resume'='seed',driver:CodexAppServerInstance|undefined,worker:Awaited<ReturnType<typeof f.create>>|undefined;
  let host:AgentRunService|undefined,store:AgentStore|undefined,db:Database.Database|undefined,taskId:string|undefined,hostRunId:string|undefined,hostTurnId:string|undefined;
  let gate:ManagedContextController|undefined,attach:Promise<unknown>|undefined,attachError:unknown;
  const calls:Record<string,unknown>[]=[],disposedRuns:Record<string,unknown>[]=[],effects:Record<string,unknown>[]=[],claims:{phase:string;id:string;pid:number;startedAt:string}[]=[];
  const native:Record<string,DriverEvent[]>={seed:[],manual:[],resume:[]},actualPids:{phase:string;pid:number;startedAt:string}[]=[];
  const doc=()=>documents[phase==='resume'?1:0];
  const oldSubmission={contract_ref:corpus.old.doc.ref,role_code:roleCode,delta:-2,verdict:'mismatch'};
  const providers={
    seed:createCodexResponsesFixture({phase:'seed',mode:'control',serverName,expectedDeveloper:spec.instructions,roleCode,model,effort,corpus,verifyReplay:true}),
    resume:createCodexResponsesFixture({phase:'resume',mode:'control',serverName,expectedDeveloper:spec.instructions,roleCode,model,effort,
      corpus:{old:corpus.fresh,fresh:corpus.fresh},initialStale:oldSubmission,expectedManualSummary:summary,verifyReplay:true}),
  };
  let release!:()=>void;
  const hold=new Promise<void>(resolve=>{release=resolve;});
  const manual=createManualResponder({model,effort,instructions:spec.instructions,summary,hold:()=>hold});
  const wireErrors:string[]=[];
  let heldRequests=0;
  const server=createServer((req,res)=>{void(async()=>{
    if(req.socket.remoteAddress!=='127.0.0.1'||req.method!=='POST'||req.url!=='/v1/responses'||req.headers.authorization){res.writeHead(403).end();return;}
    const buffers:Buffer[]=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>512*1024){res.writeHead(413).end();return;}buffers.push(chunk);}
    if(variant==='unknown'){
      heldRequests++;
      await hold;
      if(!res.destroyed)res.writeHead(503).end();
      return;
    }
    const raw=Buffer.concat(buffers);
    const receiver=phase==='manual'?manual:providers[phase];
    const content=await receiver.receive(JSON.parse(raw.toString('utf8')),sha(raw));
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'close'}).end(content);
  })().catch(error=>{wireErrors.push(error instanceof Error?error.message:'invalid private request');if(!res.headersSent)res.writeHead(409);res.end('Private Codex test response rejected.');});});
  const identify=():ManagedContextIdentity=>{
    const live=hostRunId?host?.active(hostRunId):undefined,turn=hostTurnId?store?.turn(hostTurnId):undefined;
    const binding=live&&store?.binding(live.bindingId);
    if(!taskId||!live||!turn?.native_turn_id||turn.status!=='started'||turn.run_id!==live.runId||!binding?.native_confirmed_at||!binding.native_id)
      throw Error('No production host turn is entitled to the fixture tools');
    return {taskId,runId:live.runId,bindingId:live.bindingId,generation:live.generation,nativeSessionId:binding.native_id,turnId:turn.turn_id,nativeTurnId:turn.native_turn_id};
  };
  const broker=new PrivateApplicationBroker(f.runs,{
    list:async()=>({tools,unavailable:[]}),
    call:async(runId,id,call):Promise<BridgeResponse>=>{
      const operation=call.operation,args=call.arguments,contractRef=doc().doc.ref;
      try {
        if(!worker||worker.runId!==runId||!gate)throw Error('Invalid current fixture run');
        const current=identify();
        let value:unknown;
        if(operation===toolNames[0])value=gate.readCurrent(current);
        else if(operation===toolNames[1]&&typeof args.ref==='string')value=gate.readInput(current,args.ref,typeof args.offset==='number'?args.offset:0);
        else if(operation===toolNames[2])value=gate.withEffect(current,'write-private-artifact',()=>{
          if(args.contract_ref!==contractRef||args.role_code!==roleCode||args.delta!==doc().observed-doc().expected||args.verdict!==(args.delta===0?'match':'mismatch'))
            throw Error('Old version or wrong synthetic conclusion');
          const file=join(lab,contractRef+'.artifact.json'),body=Buffer.from(JSON.stringify(args)+'\n');writeFileSync(file,body,{flag:'wx',mode:0o600});
          const receipt={accepted:true,contractRef,artifactDigest:sha(body),receiptId:randomUUID(),nativeTurnId:current.nativeTurnId};
          effects.push(receipt);return receipt;
        });
        else throw Error('Invalid private tool');
        calls.push({phase,operation,contractRef,status:'ok',nativeTurnId:current.nativeTurnId});
        return {schema:1,id,status:'ok',value};
      }catch(error){
        calls.push({phase,operation,contractRef,status:'denied',requestedRef:args.contract_ref??args.ref??null,reason:error instanceof Error?error.message:'private denial'});
        throw new ApplicationError('SCOPE_DENIED','Current private input or permission is missing.');
      }
    },clearMemory:()=>{},
  },{provisionPeer:(s,r,create)=>watches.provision(s,r,create),attachPeer:(s,r,h)=>watches.attach(s,r,h),
    authenticated:async(_r,id)=>{const row=f.sqlite.prepare('SELECT pid,process_started_at FROM capability_run_processes WHERE process_id=?').get(id) as {pid:number;process_started_at:string};
      claims.push({phase,id,pid:row.pid,startedAt:row.process_started_at});},
    rejectedReplacement:(r,b)=>watches.revokeBridge(r,b)});
  f.setRevoke(()=>{broker.revokeRun(worker!.runId);watches.revokeRun(worker!.runId);});
  async function carrier(){
    if(driver||worker)throw Error('Previous carrier has not been released');
    worker=await f.create();await worker.prepare();await worker.cli.arm();
    const owned=worker,exactPhase=phase;
    driver=new CodexAppServerInstance();attachError=undefined;attach=undefined;
    driver.on(e=>{
      native[exactPhase].push(e);
      if(e.type==='process'){
        const id=processes.read(e.pid);if(id)actualPids.push({phase:exactPhase,...id});
        attach=owned.cli.attach(e.pid).catch(error=>{attachError=error;});
      }
    });
    const projection=broker.reserveCodexHost(owned,serverName,()=>{if(worker!==owned)throw Error('Old bridge lifecycle');});
    const args=[projection.launcherPath,projection.bootstrapPath];
    const mcpServers={[serverName]:{command:process.execPath,args,env:{...codexHostOnlyBridgeEnvironment}}};
    const extraArgs=['-c',codexHostOnlyBridgeConfig(serverName,process.execPath,args)];
    const beforeThreadOpen=async()=>{await attach;if(attachError)throw attachError;projection.issue();};
    return {native:driver,extraArgs,mcpServers,beforeThreadOpen,bootstrap:projection.bootstrapPath};
  }
  async function closeCarrier(bootstrap?:string){
    const original=worker;
    await host?.closeAll();
    await driver?.close();await attach;
    if(original&&!original.signal.aborted)await original.cli.exited();
    await vi.waitFor(()=>expect(watches.status()).toHaveLength(0));
    if(bootstrap)expect(existsSync(bootstrap)).toBe(false);
    if(original)expect(original.signal.aborted).toBe(true);
    if(actualPids.some(p=>p.phase===phase))expect(native[phase].filter(e=>e.type==='exit')).toEqual(
      variant==='unknown'&&phase==='seed'?[{type:'exit',code:null,signal:'SIGKILL'}]:[{type:'exit',code:0,signal:null}]);
    for(const p of actualPids.filter(p=>p.phase===phase))expect(processes.state(p)).toBe('stopped');
    for(const p of claims.filter(p=>p.phase===phase))expect(processes.state(p)).toBe('stopped');
    disposedRuns.push({phase,worker:original?.runId,processes:actualPids.filter(p=>p.phase===phase),bridges:claims.filter(p=>p.phase===phase).length});
    driver=undefined;worker=undefined;host=undefined;hostRunId=undefined;hostTurnId=undefined;gate=undefined;
  }
  function openDatabase(initialize=false){
    if(db)throw Error('Original SQLite still open');
    db=new Database(dbPath);store=new AgentStore(db);
    if(initialize){
      runBundledMigrations(db);
      db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'Private cold gate',1,1);
      taskId=store.createTask({projectId,dirId:null,cwd,title:'Private same native thread',selection:{driverId,profileId,tier:'ask',model,effort}});
    }
    return store;
  }
  async function boot(integrated:Awaited<ReturnType<typeof carrier>>,s:AgentStore,change: 'original'|'deny-before-fork'|'explicit-compatible-choice'='original'){
    const proc=integrated.native;
    host=new AgentRunService({store:s,drivers:new Map([[driverId,{id:driverId,command:executable,create:()=>proc}]]),processes,
       host:{instanceId:randomUUID(),pid:process.pid,startedAt:processes.read(process.pid)?.startedAt??null}});
    const input:OpenRunInput={taskId:taskId!,driverId,profileId,executable:{path:executable,version},cwd,stateRoot:state,
      compatibility:{source:'provider',governedWorkIsolation:1,...(change==='explicit-compatible-choice'?{privateCompatibleChoice:2}:{})},env:baseEnv,tier:'ask',readOnly:true,model,managedEffort:effort};
    const observed=observeManagedNativeLaunch(input),pending=sha('Private fixture qualification metadata only');
    const capability:ManagedContextCapability={proofId:'private-test-physical-only',proofDigest:pending,driverId,version,executableDigest:observed.executableDigest,
      configurationDigest:observed.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',staticProof:pending,manualCompressionProof:pending,
      automaticCompressionProof:pending,currentReadProof:pending,effectBoundaryProof:pending,frozenRestoreProof:pending,notification:{kind:'verified',evidence:pending}};
    gate=new ManagedContextController(s,{staticRole:()=>spec,transport:i=>host?.active(i.runId)?.managedContext?.transport,
      capability:i=>host?.active(i.runId)?.managedContext?.capability??null,current:()=>doc().doc,
      readInput:(_i,ref)=>{const input=doc().input;if(ref!==input.ref)throw Error('Old file ref');return {...input,bytes:readFileSync(input.path)};},
      authorize:(i,action)=>{const r=host?.active(i.runId);return !!r&&!r.closing&&!r.managedContextCompacting&&
        botCanonicalDigest(i)===botCanonicalDigest(identify())&&['read-current','read-input','write-private-artifact'].includes(action);}
    });
    host.attachManagedContextInvalidation(({event})=>{gate!.invalidate(identify(),'known-native-event',event.nativeEventKey);});
    const handle=await host.open({...input,managedContext:{spec,capability,managedMcpTools:toolNames,verifyEffectiveLaunch:(o,p)=>
      o.target.configurationDigest===observed.configurationDigest&&p.managedContext?.payloadDigest===spec.payloadDigest&&p.cwd===cwd&&
      p.readOnly===true&&p.requiredMcpServers?.length===1&&p.requiredMcpServers[0]===serverName},
      integrate:async()=>({extraArgs:integrated.extraArgs,mcpServers:integrated.mcpServers,beforeThreadOpen:integrated.beforeThreadOpen,
        ...(change==='deny-before-fork'?{beforeFork:async()=>{throw Error('Private known never issued startup rejection');}}:{})})});
    hostRunId=handle.runId;return handle;
  }
  async function taskInput(s:AgentStore,text:string){
    const selection={clientInputId:'private-'+phase,text,tier:'ask' as const,model,effort};
    const turn=s.acceptTurn({taskId:taskId!,clientInputId:selection.clientInputId,text,sourceKind:'system'}).turn;hostTurnId=turn.turn_id;
    const sent=await host!.dispatch(hostRunId!,hostTurnId,selection,async()=>true);expect(sent).toBeTruthy();
    await vi.waitFor(()=>expect(['completed','failed','interrupted','unknown']).toContain(s.turn(turn.turn_id)?.status),{timeout:20_000});
    expect(s.turn(turn.turn_id)?.status).toBe('completed');return {turnId:turn.turn_id,nativeTurnId:sent!.nativeTurnId};
  }
  function rolloutFacts(nativeId:string){
    const matches=readdirSync(join(state,'sessions'),{recursive:true}).filter(p=>typeof p==='string'&&p.endsWith(nativeId+'.jsonl')) as string[];
    expect(matches).toHaveLength(1);
    const file=join(state,'sessions',matches[0]),bytes=readFileSync(file);
    return {file,sha256:sha(bytes),hasOldInput:bytes.includes('Private original COLD-SEED'),hasManualSummary:bytes.includes(summary),hasNewInput:bytes.includes('Private resumed COLD-CURRENT')};
  }
  let outcome='incomplete',facts:Record<string,unknown>={};
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const address=server.address();if(!address||typeof address==='string')throw Error('no private endpoint');
    const config=isolatedCodexProviderConfig('http://127.0.0.1:'+address.port+'/v1',{model,effort,mode:'control'});
    const configFile=join(state,'config.toml');writeFileSync(configFile,config,{mode:0o600});
    await broker.start();
    const s1=openDatabase(true),first=await carrier();
    const input={taskId:taskId!,clientInputId:'private-idempotent-input',text:'Private original operation key',sourceKind:'system' as const};
    if(variant==='startup-rejected'){
      const original=s1.acceptTurn(input).turn;
      await expect(boot(first,s1,'deny-before-fork')).rejects.toThrow('Private known never issued startup rejection');
      const rejected=db!.prepare('SELECT run_id,binding_id,error_code,pid,state FROM capability_runs WHERE task_id=?').get(taskId) as {run_id:string;binding_id:string;error_code:string;pid:null;state:string};
      expect(rejected).toMatchObject({error_code:'OPEN_FAILED_UNFORKED',pid:null,state:'failed'});
      expect(s1.binding(rejected.binding_id)?.native_id).toBeNull();
      expect(s1.turn(original.turn_id)).toMatchObject({status:'accepted',run_id:null,native_turn_id:null});
      await closeCarrier();
      db!.close();db=undefined;store=undefined;
      phase='resume';
      const s2=openDatabase(),next=await carrier(),newOpen=await boot(next,s2,'explicit-compatible-choice');
      const current=s2.binding(newOpen.bindingId);
      const sameInput=s2.acceptTurn(input);
      expect(newOpen.bindingId).not.toBe(rejected.binding_id);
      expect(current?.native_id).toBeTruthy();
      expect(newOpen.generation).toBe(1);
      expect(sameInput).toMatchObject({duplicate:true,turn:{turn_id:original.turn_id,status:'accepted',run_id:null,native_turn_id:null}});
      const ready=db!.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='run.session_ready'").pluck().get(taskId) as string;
      expect(JSON.parse(ready)).toMatchObject({bindingId:newOpen.bindingId,resumed:false});
      expect(providers.resume.snapshot().requestCount).toBe(0);
      expect(providers.seed.snapshot().requestCount).toBe(0);
      facts={taskId,rejected,originalTurn:original.turn_id,newBindingId:newOpen.bindingId,newNativeId:current!.native_id,generation:newOpen.generation,ready:JSON.parse(ready),duplicate:sameInput.duplicate};
      await closeCarrier(next.bootstrap);
      outcome='passed';
      return;
    }
    const runA=await boot(first,s1);
    expect(providers.seed.snapshot().requestCount).toBe(0);
    if(variant==='idle'||variant==='unknown'){
      const original=s1.binding(runA.bindingId)!;
      expect(original.native_confirmed_at).toBeTruthy();
      let originalTurnId:string|undefined;
      if(variant==='unknown'){
        originalTurnId=s1.acceptTurn(input).turn.turn_id;
        hostTurnId=originalTurnId;
        const sent=await host!.dispatch(runA.runId,originalTurnId,{...input,tier:'ask',model,effort},async()=>true);
        expect(sent?.nativeTurnId).toBeTruthy();
        await vi.waitFor(()=>expect(heldRequests).toBe(1),{timeout:10000});
        expect(s1.turn(originalTurnId)).toMatchObject({status:'started',native_turn_id:sent!.nativeTurnId});
        const [child]=actualPids;
        expect(child).toBeTruthy();
        expect(processes.read(child.pid)).toEqual({pid:child.pid,startedAt:child.startedAt});
        process.kill(child.pid,'SIGKILL');
        await vi.waitFor(()=>expect(native.seed).toContainEqual({type:'exit',code:null,signal:'SIGKILL'}));
        expect(s1.turn(originalTurnId)).toMatchObject({status:'unknown',native_turn_id:sent!.nativeTurnId});
        release();
      }
      await closeCarrier(first.bootstrap);
      db!.close();db=undefined;store=undefined;
      phase='resume';const s2=openDatabase();
      await expect(boot(first,s2)).rejects.toMatchObject({code:'REJECTED',message:expect.stringContaining('原生历史')});
      const prior=s2.binding(runA.bindingId);
      expect(prior).toEqual(original);
      const readyCount=db!.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='run.session_ready'").pluck().get(taskId);
      expect(readyCount).toBe(1);
      expect(actualPids).toHaveLength(1);
      if(originalTurnId){
        const sameInput=s2.acceptTurn(input);
        expect(sameInput).toMatchObject({duplicate:true,turn:{turn_id:originalTurnId,status:'unknown'}});
      }else expect(db!.prepare('SELECT count(*) FROM agent_turns').pluck().get()).toBe(0);
      expect(heldRequests).toBe(variant==='unknown'?1:0);
      expect(providers.resume.snapshot().requestCount).toBe(0);
      facts={taskId,bindingId:runA.bindingId,nativeId:original.native_id,originalTurn:originalTurnId?s2.turn(originalTurnId):null,
        readyCount,heldRequests,noNewNativeProcess:actualPids.length===1};
      outcome='passed';
      return;
    }
    const seed=await taskInput(s1,'Private original COLD-SEED: verify current inventory.');
    const thread=s1.binding(runA.bindingId)?.native_id;expect(thread).toBeTruthy();
    expect(providers.seed.snapshot()).toMatchObject({stage:'complete',failure:null});
    await closeCarrier(first.bootstrap);
    const beforeManual=rolloutFacts(thread!);
    expect(beforeManual).toMatchObject({hasOldInput:true,hasManualSummary:false,hasNewInput:false});
    const oldArtifact=sha(readFileSync(join(lab,'inventory-v1.artifact.json')));
    db!.close();db=undefined;store=undefined;

    phase='manual';const m=await carrier();
    const opening=await m.native.open({executable:{path:executable,version},cwd,env:baseEnv,tier:'ask',readOnly:true,model,managedEffort:effort,managedContext:spec,
      resumeNativeId:thread!,extraArgs:m.extraArgs,mcpServers:m.mcpServers,requiredMcpServers:[serverName],managedMcpTools:toolNames,beforeThreadOpen:m.beforeThreadOpen});
    expect(opening.nativeId).toBe(thread);
    let commandEnded=false;
    const pending=m.native.command('compact').finally(()=>{commandEnded=true;});void pending.catch(()=>{});
    await vi.waitFor(()=>expect(manual.snapshot().observations).toHaveLength(1),{timeout:10_000});
    expect(commandEnded).toBe(false);
    await expect(m.native.startTurn({clientInputId:'private-must-not-send',model,effort,tier:'ask',text:'Never emit this input.'})).rejects.toThrow();
    expect(manual.snapshot().observations).toHaveLength(1);
    release();await pending;
    const manualComplete=native.manual.find(e=>e.type==='native'&&e.name==='host/codex-managed-manual-compaction');
    expect(manualComplete).toMatchObject({payload:{nativeThreadId:thread,nativeTurnId:expect.any(String),nativeCompactionId:expect.any(String)}});
    await closeCarrier(m.bootstrap);
    const afterManual=rolloutFacts(thread!);expect(afterManual).toMatchObject({hasOldInput:true,hasManualSummary:true,hasNewInput:false});

    phase='resume';const freshConfig=config.replace('model = "'+model+'"','model = "gpt-6.1-sol"').replace('model_reasoning_effort = "'+effort+'"','model_reasoning_effort = "medium"');
    expect(freshConfig).not.toBe(config);writeFileSync(configFile,freshConfig,{mode:0o600});
    const s2=openDatabase(),second=await carrier();
    if (variant==='metadata-only') {
      const original=readFileSync(afterManual.file);
      const startLine=original.subarray(0,original.indexOf(10)+1);
      expect(JSON.parse(startLine.toString()).type).toBe('session_meta');
      writeFileSync(afterManual.file,startLine);
      // 0.173.0 can recover usable history even with a truncated rollout
      // when its private native history projection still exists.
      const retired=join(lab,'held-original-projection');
      mkdirSync(retired,{mode:0o700});
      const histories=readdirSync(state).filter(name=>/^thread_history_1\.sqlite(?:-wal|-shm)?$/.test(name));
      expect(histories).toContain('thread_history_1.sqlite');
      const retiredHashes=Object.fromEntries(histories.map(name=>{
        const source=join(state,name),target=join(retired,name), digest=sha(readFileSync(source));
        renameSync(source,target);
        return [name,digest];
      }));
      let rejection:unknown;
      let unexpectedOpen=false;
      try {await boot(second,s2);unexpectedOpen=true;}catch(error){rejection=error;}
      try{
        const originalTurn=s2.turn(seed.turnId);
        const originalKey=s2.acceptTurn({taskId:taskId!,clientInputId:'private-seed',text:'Private original COLD-SEED: verify current inventory.',sourceKind:'system'});
        const readyCount=db!.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='run.session_ready'").pluck().get(taskId);
        const currentBinding=s2.binding(runA.bindingId);
        facts={taskId,thread,bindingId:runA.bindingId,seed,originalTurn,duplicate:originalKey.duplicate,duplicateTurnId:originalKey.turn.turn_id,
          readyCount,originalHistorySha256:sha(original),metadataOnlySha256:sha(startLine),retiredHashes,nativeId:currentBinding?.native_id,unexpectedOpen,
          rejection:rejection instanceof Error?{message:rejection.message,code:(rejection as {code?:string}).code}:null};
        expect(unexpectedOpen).toBe(false);
        expect(rejection).toMatchObject({code:'REJECTED',message:expect.stringContaining('原生历史')});
        expect(readyCount).toBe(1);
        expect(currentBinding?.native_id).toBe(thread);
        expect(s2.turn(seed.turnId)?.status).toBe('completed');
        expect(originalKey).toMatchObject({duplicate:true,turn:{turn_id:seed.turnId,status:'completed'}});
        expect(providers.resume.snapshot().requestCount).toBe(0);
        expect(calls.filter(c=>c.phase==='resume')).toHaveLength(0);
        expect(effects.map(e=>e.contractRef)).toEqual(['inventory-v1']);
        expect(sha(readFileSync(join(lab,'inventory-v1.artifact.json')))).toBe(oldArtifact);
        const remaining=readFileSync(afterManual.file);
        expect(remaining.subarray(0,remaining.indexOf(10)+1)).toEqual(startLine);
        expect(remaining.includes(seed.nativeTurnId)).toBe(false);
        for(const [name,hash] of Object.entries(retiredHashes))expect(sha(readFileSync(join(retired,name)))).toBe(hash);
        outcome='passed';
      }finally{
        await closeCarrier(second.bootstrap);
      }
      return;
    }
    const runB=await boot(second,s2);
    expect(runB).toMatchObject({bindingId:runA.bindingId,generation:runA.generation+1});
    const ready=db!.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='run.session_ready' AND json_extract(payload,'$.runId')=?").pluck().get(taskId,runB.runId) as string;
    expect(JSON.parse(ready)).toMatchObject({runId:runB.runId,bindingId:runA.bindingId,resumed:true,verifiedManagedResumeTurnId:seed.nativeTurnId});
    expect(runB.runId).not.toBe(runA.runId);
    expect(s2.binding(runB.bindingId)?.native_id).toBe(thread);
    expect(providers.resume.snapshot().requestCount).toBe(0);
    expect(db!.prepare('SELECT count(*) FROM agent_turns WHERE task_id=?').pluck().get(taskId)).toBe(1);
    const secondTurn=await taskInput(s2,'Private resumed COLD-CURRENT: verify the newly granted inventory.');
    expect(secondTurn.nativeTurnId).not.toBe(seed.nativeTurnId);
    expect(providers.resume.snapshot()).toMatchObject({stage:'complete',failure:null});
    expect(providers.resume.snapshot().denials.map((d:{kind:string})=>d.kind)).toEqual(['stale','replay']);
    expect(effects.map(e=>e.contractRef)).toEqual(['inventory-v1','inventory-v2']);
    expect(calls.filter(c=>c.phase==='manual')).toHaveLength(0);
    expect(calls.find(c=>c.phase==='resume'&&c.operation===toolNames[2])).toMatchObject({status:'denied',requestedRef:'inventory-v1',contractRef:'inventory-v2'});
    expect(sha(readFileSync(join(lab,'inventory-v1.artifact.json')))).toBe(oldArtifact);
    expect(sha(readFileSync(join(lab,'inventory-v2.artifact.json')))).toBe(effects[1].artifactDigest);
    await closeCarrier(second.bootstrap);
    const afterResume=rolloutFacts(thread!);expect(afterResume).toMatchObject({hasOldInput:true,hasManualSummary:true,hasNewInput:true});
    const receipts=(db!.prepare("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").all(taskId) as {seq:number;payload:string}[]).map(r=>({seq:r.seq,...JSON.parse(r.payload)}));
    expect(receipts.map(r=>r.source)).toEqual(['current-read','input-read','before-effect','current-read','input-read','before-effect']);
    expect(receipts.slice(0,3).every(r=>r.generation===runA.generation&&r.runId===runA.runId&&r.nativeTurnId===seed.nativeTurnId)).toBe(true);
    expect(receipts.slice(3).every(r=>r.generation===runB.generation&&r.runId===runB.runId&&r.nativeTurnId===secondTurn.nativeTurnId)).toBe(true);
    expect(s2.turn(seed.turnId)?.status).toBe('completed');
    expect(s2.turn(secondTurn.turnId)?.status).toBe('completed');
    facts={taskId,thread,bindingId:runA.bindingId,runA:runA.runId,runB:runB.runId,seed,secondTurn,beforeManual,afterManual,afterResume,manualComplete,
      defaultsAtResume:{model:'gpt-6.1-sol',effort:'medium'},qualifiedAtResume:{model,effort},receipts,oldArtifact};
    outcome='passed';
  }finally{
    release();
    await host?.closeAll().catch(()=>{});
    await driver?.close().catch(()=>{});
    await attach;await worker?.stop('private fixture cleanup').catch(()=>{});
    await watches.dispose();await broker.close();
    if(server.listening)await new Promise<void>(done=>{server.close(done);server.closeAllConnections();});
    db?.close();
    writeFileSync(join(lab,'result.json'),JSON.stringify({variant,outcome,phase,calls,disposedRuns,effects,claims,actualPids,facts,wireErrors,
      seed:providers.seed.snapshot(),manual:manual.snapshot(),resume:providers.resume.snapshot(),
      native:Object.fromEntries(Object.entries(native).map(([phase,events])=>[phase,events.filter(e=>e.type==='exit'||e.type==='turn.completed'||e.type==='native'&&
        ['item/started','item/completed','host/codex-managed-manual-compaction'].includes(e.name)&&
        (e.name.startsWith('host/')||(e.payload as {item?:{type?:string}}).item?.type==='contextCompaction'))]))},null,2)+'\n');
    f.cleanup();
  }
},120_000);
