import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {PassThrough} from 'node:stream';
import {expect,it,vi} from 'vitest';
import Database from 'better-sqlite3';
import {runBundledMigrations} from '../../../db/migrations';
import {MacProcessIdentityReader} from '../../applications/process-identity';
import {AgentRunService,type OpenRunInput} from '../agent-run-service';
import {AgentStore} from '../agent-store';
import {observeManagedNativeLaunch} from '../managed-launch';
import type {ManagedContextCapability} from '../managed-context';
import type {DriverEvent} from '../driver';
import {compileManagedContext} from '../managed-context';
import {CodexAppServerInstance} from './codex-app-server';

const executable='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
const model='gpt-6.2-sol';

it.each(['managed-current','managed-foreign','ordinary-current'] as const)('actual native completion with a controlled model-change notification (%s)',async mode=>{
  const root=process.env.WY_SELECTION_ROOT;
  if(!root?.startsWith('/private/tmp/willyou-codex-issuer-change.'))throw Error('incorrect private root');
  expect(sha(readFileSync(executable))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
  const lab=mkdtempSync(join(root,mode+'-')),cwd=join(lab,'cwd'),state=join(lab,'codex'),home=join(lab,'home');
  for(const p of [cwd,state,home])mkdirSync(p,{mode:0o700});
  const role=compileManagedContext({soul:'Private synthetic role.',scope:'Read nothing outside this fixture.',sop:'Return a short synthetic text.',common:'Native selection proof experiment.'});
  const current=mode!=='managed-foreign',managed=mode!=='ordinary-current',invalidated=managed&&current;
  const receipts: DriverEvent[]=[];
  const nativeLine:{threadId:string;turnId:string;sha256:string;status:string}[]=[];
  const injected:{threadId:string;turnId:string;order:string}[]=[];
  const requests:{model:string;roleExact:boolean;effort:string;sha256:string}[]=[];
  const driver=new CodexAppServerInstance((binary,args,options)=>{
    const child=spawn(binary,args,{...options,stdio:['pipe','pipe','pipe'],detached:true});
    const stream=new PassThrough();
    const input=createInterface({input:child.stdout,crlfDelay:Infinity});
    input.on('line',line=>{
      const frame=JSON.parse(line);
      if(frame.method==='turn/completed'&&nativeLine.length===0){
        const {threadId,turn}=frame.params;
        nativeLine.push({threadId,turnId:turn.id,status:turn.status,sha256:sha(line)});
        const targetThread=current?threadId:'isolated-foreign-thread';
        const targetTurn=current?turn.id:'isolated-foreign-turn';
        injected.push({threadId:targetThread,turnId:targetTurn,order:'before original native terminal'});
        stream.write(JSON.stringify({method:'model/rerouted',params:{fromModel:model,toModel:'synthetic-alternate',threadId:targetThread,turnId:targetTurn}})+'\n');
      }
      stream.write(line+'\n');
    });
    input.once('close',()=>stream.end());
    Object.defineProperty(child,'stdout',{value:stream});
    return child;
  });
  driver.on(e=>receipts.push(e));
  const server=createServer((req,res)=>{void(async()=>{
    if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.authorization||req.method!=='POST'||req.url!=='/v1/responses'){
      res.writeHead(403).end();return;
    }
    let raw='';for await(const bytes of req){raw+=bytes;if(raw.length>500_000){res.writeHead(413).end();return;}}
    const body=JSON.parse(raw);
    const roleExact=(body.input??[]).some((i:{role?:string;content?:{text?:string}[]})=>i.role==='developer'&&i.content?.some(x=>x.text?.endsWith(role.instructions)));
    requests.push({model:body.model,roleExact,effort:body.reasoning?.effort,sha256:sha(raw)});
    if(requests.length!==1){res.writeHead(429).end();return;}
    res.writeHead(200,{'content-type':'text/event-stream'});
    const emit=(type:string,data:object)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n');
    const part={type:'output_text',text:'Private calibration complete.',annotations:[]}, item={id:'fixture-item',type:'message',role:'assistant',status:'completed',content:[part]};
    emit('response.created',{response:{id:'fixture-response',object:'response',status:'in_progress',output:[]}});
    emit('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});
    emit('response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}});
    emit('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:part.text});
    emit('response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:part.text});
    emit('response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part});
    emit('response.output_item.done',{output_index:0,item});
    emit('response.completed',{response:{id:'fixture-response',object:'response',status:'completed',model:body.model,output:[item],usage:{input_tokens:10,output_tokens:5,total_tokens:15}}});
    res.end();
  })().catch(()=>{if(!res.headersSent)res.writeHead(500);res.end();});});
  let db:Database.Database|undefined,runs:AgentRunService|undefined;
  let hostFacts:Record<string,unknown>|undefined;
  let result:Record<string,unknown>={mode,outcome:'incomplete'};
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');const endpoint=server.address();
    if(!endpoint||typeof endpoint==='string')throw Error('private listener missing');
    writeFileSync(join(state,'config.toml'),`model = "${model}"\nmodel_reasoning_effort = "high"\nmodel_provider = "private_fixture"\n[model_providers.private_fixture]\nname = "isolated"\nbase_url = "http://127.0.0.1:${endpoint.port}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n`,{mode:0o600});
    const carrier={executable:{path:executable,version:'0.173.0'},cwd,env:{HOME:home,CODEX_HOME:state,TMPDIR:lab,PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},
      tier:'ask' as const,readOnly:true,model,managedEffort:'high'};
    const choice={clientInputId:'private-original-input',model,effort:'high',tier:'ask' as const,text:'Return the private calibration text.'};
    let nativeThreadId:string, turn:{nativeTurnId:string};
    if(invalidated){
      const helper=process.env.WY_SELECTION_NATIVE;if(!helper)throw Error('private native process helper is required');
      db=new Database(join(lab,'private.sqlite'));runBundledMigrations(db);
      const store=new AgentStore(db),driverId='codex-app-server',profileId='private-fixture',projectId='private-origin';
      db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'Private known fixture',1,1);
      const taskId=store.createTask({projectId,dirId:null,cwd,title:'Private managed choice regression',selection:{driverId,profileId,tier:'ask',model,effort:'high'}});
      const input:OpenRunInput={...carrier,taskId,driverId,profileId,stateRoot:state,compatibility:{source:'provider',governedWorkIsolation:1}};
      const observation=observeManagedNativeLaunch(input),pending=sha('private protocol fault injection only');
      const capability:ManagedContextCapability={proofId:'private-protocol-fixture',proofDigest:pending,driverId,version:observation.version,executableDigest:observation.executableDigest,
        configurationDigest:observation.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',staticProof:pending,manualCompressionProof:pending,
        automaticCompressionProof:pending,currentReadProof:pending,effectBoundaryProof:pending,frozenRestoreProof:pending,notification:{kind:'none'}};
      const processes=new MacProcessIdentityReader(helper);
      runs=new AgentRunService({store,drivers:new Map([[driverId,{id:driverId,command:executable,create:()=>driver}]]),processes,
        host:{instanceId:randomUUID(),pid:process.pid,startedAt:processes.read(process.pid)?.startedAt??null}});
      const handle=await runs.open({...input,managedContext:{spec:role,capability,verifyEffectiveLaunch:(observed,options)=>observed.target.configurationDigest===observation.configurationDigest&&options.managedContext?.payloadDigest===role.payloadDigest&&options.cwd===cwd&&!options.mcpServers}});
      const original=store.binding(handle.bindingId);nativeThreadId=original?.native_id??'';
      expect(original?.native_confirmed_at).toBeTruthy();
      const accepted=store.acceptTurn({taskId,clientInputId:choice.clientInputId,text:choice.text,sourceKind:'system'}).turn;
      const start=await runs.dispatch(handle.runId,accepted.turn_id,choice,async()=>true);
      expect(start).toBeTruthy();turn=start!;
      const closed=runs.active(handle.runId)?.ended;
      await vi.waitFor(()=>expect(store.inputForTurn(accepted.turn_id)?.status).toBe('unknown'),{timeout:15_000});
      await closed;
      const terminal=store.inputForTurn(accepted.turn_id)!;
      const sealed=db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-sealed'").pluck().get(taskId);
      const attempts=db.prepare('SELECT COUNT(*) FROM agent_turns WHERE task_id=?').pluck().get(taskId);
      expect(terminal.native_turn_id).toBe(turn.nativeTurnId);expect(terminal.run_id).toBe(handle.runId);
      expect([sealed,attempts]).toEqual([0,1]);expect(store.run(handle.runId)?.state).toBe('stopped');
      hostFacts={status:terminal.status,originalRunId:handle.runId,originalTurnId:accepted.turn_id,originalNativeTurnId:terminal.native_turn_id,usageSeals:sealed,turns:attempts,runState:store.run(handle.runId)?.state};
    }else{
      const opened=await driver.open({...carrier,...(managed?{managedContext:role}:{})});
      nativeThreadId=opened.nativeId;turn=await driver.startTurn(choice);
    }
    await vi.waitFor(()=>expect(receipts.some(e=>e.type==='turn.completed'&&e.nativeTurnId===turn.nativeTurnId)).toBe(true),{timeout:15_000});
    const terminal=receipts.find(e=>e.type==='turn.completed');
    expect(terminal).toMatchObject({nativeTurnId:turn.nativeTurnId,status:invalidated?'unknown':'completed'});
    if(invalidated){
      expect(terminal).not.toHaveProperty('codexUsageTerminal');
      expect(receipts.filter(e=>e.type==='unusable')).toHaveLength(1);
      await expect(driver.startTurn({...choice,clientInputId:'next-input'})).rejects.toThrow('结果待核');
      await expect(driver.command('compact')).rejects.toThrow('结果待核');
    }else expect(receipts.some(e=>e.type==='unusable')).toBe(false);
    expect(nativeLine).toMatchObject([{threadId:nativeThreadId,turnId:turn.nativeTurnId,status:'completed'}]);
    expect(requests).toMatchObject([{model,effort:'high',roleExact:managed}]);
    await driver.close();
    expect(receipts.filter(e=>e.type==='exit')).toEqual([{type:'exit',code:0,signal:null}]);
    result={...result,outcome:'passed',terminal,hostFacts,unusable:receipts.filter(e=>e.type==='unusable'),originalExits:receipts.filter(e=>e.type==='exit')};
  }finally{
    await driver.close();
    await runs?.closeAll();db?.close();
    server.closeAllConnections();if(server.listening)await new Promise<void>(done=>server.close(()=>done()));
    writeFileSync(join(lab,'result.json'),JSON.stringify({...result,nativeLine,injected,requests,listenerClosed:!server.listening},null,2)+'\n');
  }
},40_000);
