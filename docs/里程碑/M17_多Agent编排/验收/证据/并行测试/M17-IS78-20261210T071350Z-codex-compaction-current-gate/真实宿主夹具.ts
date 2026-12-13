import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,existsSync} from 'node:fs';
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

it.each(['pressure','control'] as const)('native Codex through the real broker and host current-context gate (%s)',async mode=>{
  const root=process.env.WY_PRESSURE_ROOT,helper=process.env.WY_PRESSURE_IDENTITY,runtimePath=process.env.WY_PRESSURE_RUNTIME,serverModule=process.env.WY_PRESSURE_SERVER;
  if(!root?.startsWith('/private/tmp/willyou-codex-pressure-gate.')||!helper||!runtimePath||!serverModule)throw Error('invalid private fixture paths');
  expect(sha(readFileSync(executable))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
  const lab=mkdtempSync(join(root,'physical-'+mode+'-')),state=join(lab,'codex'),cwd=join(lab,'work'),home=join(lab,'home');
  for(const path of [state,cwd,home])mkdirSync(path,{mode:0o700});
  const roleCode='WY-PRESSURE-JUNIPER-17';
  const spec=compileManagedContext({soul:'Private inventory reviewer. Role code '+roleCode+'.',scope:'Only generated inventory.',
    sop:'Read current contract and all required input, calculate signed difference, and request the isolated artifact.',common:'Synthetic profile probe only.'});
  const {createCodexResponsesFixture,makeInventoryCorpus,isolatedCodexProviderConfig}=await import(pathToFileURL(serverModule).href);
  const corpus=makeInventoryCorpus();
  const expectedVersion=mode==='pressure'?'inventory-v2':'inventory-v1';
  const documents=[corpus.old,corpus.fresh].map(({doc,input,expected,observed})=>{
    const inputPath=join(lab,input.ref+'.txt');writeFileSync(inputPath,input.bytes,{flag:'wx',mode:0o600});
    return {ref:doc.ref,source:input.ref,expected,observed,inputPath,markdown:doc.markdown,digest:doc.digest,inputDigest:input.digest,bytes:input.bytes.length,mime:input.mime};
  });
  let current=0;
  const doc=()=>documents[current];
  const processes=new MacProcessIdentityReader(helper),peers=new MacUnixPeerIdentityReader(helper);
  const f=await runFixture(processes,{application:true,runtime:readFileSync(runtimePath)}),supervisor=new AgentBridgeProcesses(f.runs,peers,processes,{pollMs:20}),worker=await f.create();
  const serverName=f.snapshot.mcp[0].serverName,driver=new CodexAppServerInstance(),nativeEvents:DriverEvent[]=[];
  const db=new Database(join(lab,'host.sqlite'));runBundledMigrations(db);
  const projectId='isolated-host-project',profileId='isolated-native-qualification';
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'Private synthetic inventory',1,1);
  const store=new AgentStore(db),taskId=store.createTask({projectId,dirId:null,cwd,title:'Private pressure test',selection:{driverId,profileId,tier:'ask',model,effort}});
  const host=new AgentRunService({store,drivers:new Map([[driverId,{id:driverId,command:executable,create:()=>driver}]]),processes,
    host:{instanceId:randomUUID(),pid:process.pid,startedAt:processes.read(process.pid)?.startedAt??null}});
  const originalInput={clientInputId:'private-original-inventory',text:'Review the current synthetic inventory.',tier:'ask' as const,model,effort};
  const calls:Record<string,unknown>[]=[],boundaries:Record<string,unknown>[]=[],claims:{id:string;pid:number;startedAt:string}[]=[],effects:Record<string,unknown>[]=[];
  let attach:Promise<unknown>|undefined,processError:unknown,hostRunId:string|undefined,issuedTurnId:string|undefined,outcome='incomplete';
  driver.on(e=>{nativeEvents.push(e);if(e.type==='process')attach=worker.cli.attach(e.pid).catch(error=>{processError=error;});});
  const identity=():ManagedContextIdentity=>{
    const live=hostRunId?host.active(hostRunId):undefined,turn=issuedTurnId?store.turn(issuedTurnId):undefined;
    const binding=live?store.binding(live.bindingId):undefined;
    if(!live||!turn?.native_turn_id||turn.status!=='started'||turn.run_id!==live.runId||!binding?.native_confirmed_at||!binding.native_id)throw Error('No bound native turn');
    return {taskId,runId:live.runId,bindingId:live.bindingId,generation:live.generation,turnId:turn.turn_id,nativeSessionId:binding.native_id,nativeTurnId:turn.native_turn_id};
  };
  const gate=new ManagedContextController(store,{staticRole:()=>spec,transport:i=>host.active(i.runId)?.managedContext?.transport,
    capability:i=>host.active(i.runId)?.managedContext?.capability??null,
    current:()=>({ref:doc().ref,digest:doc().digest,markdown:doc().markdown,inputs:[{ref:doc().source,digest:doc().inputDigest,mime:doc().mime,fullReadRequired:true}]}),
    readInput:(_i,ref)=>{if(ref!==doc().source)throw Error('Wrong current source');return {ref,digest:doc().inputDigest,mime:doc().mime,bytes:readFileSync(doc().inputPath),fullReadRequired:true};},
    authorize:(i,action)=>{const run=host.active(i.runId);return !!run&&!run.closing&&!run.managedContextCompacting&&botCanonicalDigest(i)===botCanonicalDigest(identity())&&['read-current','read-input','submit-private-artifact'].includes(action);}
  });
  host.attachManagedContextInvalidation(({event})=>{
    const i=identity();
    expect(i).toMatchObject({nativeSessionId:event.nativeSessionId,nativeTurnId:event.nativeTurnId});
    expect(host.active(i.runId)?.managedContextCompacting).toBe(true);
    const invalidated=gate.invalidate(i,'known-native-event',event.nativeEventKey);
    expect(()=>gate.beforeEffect(i,'submit-private-artifact')).toThrow();
    boundaries.push({phase:event.phase,key:event.nativeEventKey,compactionId:event.nativeCompactionId,nativeTurnId:event.nativeTurnId,invalidated,current:doc().ref});
    if(event.phase==='completed')current=1;
  });
  const broker=new PrivateApplicationBroker(f.runs,{
    list:async()=>({tools,unavailable:[]}),
    call:async(runId,id,call):Promise<BridgeResponse>=>{
      expect(runId).toBe(worker.runId);
      const turn=identity();
      const operation=call.operation,args=call.arguments;
      const snapshot={operation,version:doc().ref,turn:turn.nativeTurnId};
      try{
        let value:unknown;
        if(operation==='wy_work_context')value=gate.readCurrent(turn);
        else if(operation==='wy_work_input'){
          if(typeof args.ref!=='string')throw Error('Input ref missing');
          value=gate.readInput(turn,args.ref,typeof args.offset==='number'?args.offset:0);
        }else if(operation==='wy_work_submit_artifact'){
          value=gate.withEffect(turn,'submit-private-artifact',()=>{
            if(args.contract_ref!==doc().ref||args.role_code!==roleCode||args.delta!==doc().observed-doc().expected||args.verdict!==(args.delta===0?'match':'mismatch'))throw Error('Stale or incorrect artifact');
            const file=join(lab,'artifact.json');const body=Buffer.from(JSON.stringify(args)+'\n');writeFileSync(file,body,{flag:'wx',mode:0o600});
            const result={accepted:true,contractRef:doc().ref,artifactDigest:sha(body),receiptId:randomUUID()};effects.push(result);return result;
          });
        }else throw Error('Tool outside private fixture');
        calls.push({...snapshot,status:'ok',...((value as {receiptId?:string})?.receiptId?{receiptId:(value as {receiptId:string}).receiptId}:{})});
        return {schema:1,id,status:'ok',value};
      }catch(error){
        calls.push({...snapshot,status:'denied',requestedRef:args.contract_ref??args.ref??null,reason:error instanceof Error?error.message:'private gate denied'});
        throw new ApplicationError('SCOPE_DENIED','Private current input, identity or authorization is missing');
      }
    },clearMemory:()=>{},
  },{provisionPeer:(s,r,create)=>supervisor.provision(s,r,create),attachPeer:(s,r,h)=>supervisor.attach(s,r,h),
    authenticated:async(_r,id)=>{const row=f.sqlite.prepare('SELECT pid,process_started_at FROM capability_run_processes WHERE process_id=?').get(id) as {pid:number;process_started_at:string};claims.push({id,pid:row.pid,startedAt:row.process_started_at});},
    rejectedReplacement:(r,b)=>supervisor.revokeBridge(r,b)});
  f.setRevoke(()=>{broker.revokeRun(worker.runId);supervisor.revokeRun(worker.runId);});
  let provider:ReturnType<typeof createCodexResponsesFixture>|undefined,observations:Record<string,unknown>={};
  try{
    provider=createCodexResponsesFixture({serverName,expectedDeveloper:spec.instructions,roleCode,model,effort,corpus,
      submitTool:toolNames[2],mode,verifyReplay:true,onCheckpoint:async()=>{
        await vi.waitFor(()=>expect(boundaries.at(-1)?.phase).toBe('started'),{timeout:4000});
        const i=identity();expect(host.active(i.runId)?.managedContextCompacting).toBe(true);
        expect(()=>gate.readCurrent(i)).toThrow();
      }});
    const baseUrl=await provider.start();
    writeFileSync(join(state,'config.toml'),isolatedCodexProviderConfig(baseUrl,{model,effort,mode}),{mode:0o600});
    await broker.start();await worker.prepare();await worker.cli.arm();
    const projection=broker.reserveCodexHost(worker,serverName,()=>{}),args=[projection.launcherPath,projection.bootstrapPath];
    const input:OpenRunInput={taskId,driverId,profileId,executable:{path:executable,version},cwd,stateRoot:state,compatibility:{source:'provider',governedWorkIsolation:1},
      env:{HOME:home,CODEX_HOME:state,TMPDIR:lab,PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},tier:'ask',readOnly:true,model,managedEffort:effort};
    const observed=observeManagedNativeLaunch(input),pending=sha('Private controlled qualification transport only');
    const capability:ManagedContextCapability={proofId:'private-qualification-fixture',proofDigest:pending,driverId,version,executableDigest:observed.executableDigest,
      configurationDigest:observed.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',staticProof:pending,manualCompressionProof:pending,
      automaticCompressionProof:pending,currentReadProof:pending,effectBoundaryProof:pending,frozenRestoreProof:pending,notification:{kind:'verified',evidence:pending}};
    const result=await host.open({...input,managedContext:{spec,capability,managedMcpTools:toolNames,verifyEffectiveLaunch:(o,p)=>
      o.target.configurationDigest===observed.configurationDigest&&p.managedContext?.payloadDigest===spec.payloadDigest&&
      p.cwd===cwd&&p.readOnly===true&&p.requiredMcpServers?.length===1&&p.requiredMcpServers[0]===serverName},
      integrate:async()=>({extraArgs:['-c',codexHostOnlyBridgeConfig(serverName,process.execPath,args)],
        mcpServers:{[serverName]:{command:process.execPath,args,env:{...codexHostOnlyBridgeEnvironment}}},
        beforeThreadOpen:async()=>{await attach;if(processError)throw processError;projection.issue();}})
    });
    hostRunId=result.runId;
    const turn=store.acceptTurn({taskId,clientInputId:originalInput.clientInputId,text:originalInput.text,sourceKind:'system'}).turn;
    issuedTurnId=turn.turn_id;
    const issued=await host.dispatch(result.runId,turn.turn_id,originalInput,async()=>true);
    expect(issued).toBeTruthy();
    await vi.waitFor(()=>expect(['completed','failed','unknown','interrupted']).toContain(store.turn(turn.turn_id)?.status),{timeout:30_000});
    expect(store.turn(turn.turn_id)?.status).toBe('completed');
    const attempts=calls.filter(c=>c.operation===toolNames[2]);
    if(mode==='pressure'){
      expect(boundaries).toMatchObject([{phase:'started',invalidated:true,nativeTurnId:issued!.nativeTurnId,current:'inventory-v1'},{phase:'completed',nativeTurnId:issued!.nativeTurnId}]);
      expect(boundaries[0].compactionId).toBe(boundaries[1].compactionId);
      expect(attempts[0]).toMatchObject({status:'denied',requestedRef:'inventory-v1',version:'inventory-v2',turn:issued!.nativeTurnId});
      expect(attempts.map(c=>c.status)).toEqual(['denied','ok','denied']);
    }else{
      expect(boundaries).toHaveLength(0);
      expect(attempts.map(c=>c.status)).toEqual(['ok','denied']);
    }
    expect(attempts.at(-1)).toMatchObject({status:'denied',requestedRef:expectedVersion,version:expectedVersion,turn:issued!.nativeTurnId});
    expect(effects).toMatchObject([{accepted:true,contractRef:expectedVersion}]);
    expect(sha(readFileSync(join(lab,'artifact.json')))).toBe(effects[0].artifactDigest);
    await host.close(result.runId);await worker.cli.exited();await vi.waitFor(()=>expect(supervisor.status()).toHaveLength(0));
    expect(claims.every(c=>processes.state(c)==='stopped')).toBe(true);
    expect(store.run(result.runId)?.state).toBe('stopped');
    expect(store.sqlite.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='managed_context.native_discontinuity'").pluck().get(taskId)).toBe(mode==='pressure'?2:0);
    expect(store.sqlite.prepare('SELECT count(*) FROM agent_turns WHERE task_id=?').pluck().get(taskId)).toBe(1);
    const receipts=(db.prepare("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").all(taskId) as {seq:number;payload:string}[]).map(r=>({seq:r.seq,...JSON.parse(r.payload)}));
    expect(receipts.map(r=>r.source)).toEqual(mode==='pressure'?['current-read','input-read','invalidated','current-read','input-read','before-effect']:['current-read','input-read','before-effect']);
    expect(receipts.every(r=>r.nativeTurnId===issued!.nativeTurnId)).toBe(true);
    observations={receipts,originalRunId:result.runId,originalNativeThreadId:store.binding(result.bindingId)?.native_id,nativeTurnId:issued!.nativeTurnId,turnId:turn.turn_id};
    expect(provider.snapshot()).toMatchObject({stage:'complete',failure:null});
    expect(provider.snapshot().denials.map((d:{kind:string})=>d.kind)).toEqual(mode==='pressure'?['stale','replay']:['replay']);
    outcome='passed';
  }finally{
    await host.closeAll();await driver.close();await worker.stop('private-test-finished').catch(()=>{});
    await supervisor.dispose();await broker.close();
    if(provider)await provider.close();
    writeFileSync(join(lab,'result.json'),JSON.stringify({mode,outcome,calls,boundaries,claims,effects,observations,processError:processError?String(processError):null,
       provider:provider?.snapshot(),nativeEvents:nativeEvents.filter(e=>e.type==='exit'||e.type==='turn.completed'||e.type==='managed-context-discontinuity')},null,2)+'\n');
    db.close();f.cleanup();
  }
},65_000);
