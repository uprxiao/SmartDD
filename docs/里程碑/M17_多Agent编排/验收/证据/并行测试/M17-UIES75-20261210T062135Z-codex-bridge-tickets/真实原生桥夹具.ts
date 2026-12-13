import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {expect,it,vi} from 'vitest';
import type {BridgeTool,BridgeResponse} from '@shared/application-bridge';
import {CodexAppServerInstance} from '../agent/drivers/codex-app-server';
import {compileManagedContext} from '../agent/managed-context';
import {codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment} from '../agent/codex-managed-mcp-catalog';
import type {DriverEvent} from '../agent/driver';
import {MacProcessIdentityReader} from './process-identity';
import {MacUnixPeerIdentityReader} from './unix-peer-identity';
import {AgentBridgeProcesses} from './agent-bridge-processes';
import {PrivateApplicationBroker} from './private-broker';
import {runFixture} from './__tests__/run-fixture';

const hash=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const executeLane=['wy_work_context','wy_work_input'];
const toolDefinitions:BridgeTool[]=executeLane.map(name=>({name,description:'Synthetic host fixture',inputSchema:{type:'object',additionalProperties:false},
  outputSchema:{type:'object'},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},contractMajor:1}));
it('actual Codex catalogue bridges and runtime child get separate broker tickets',async()=>{
  const base=process.env.WY_HOST_BRIDGE_PHYSICAL,helper=process.env.WY_HOST_BRIDGE_IDENTITY,runtimePath=process.env.WY_HOST_BRIDGE_RUNTIME;
  if(!base?.startsWith('/private/tmp/willyou-codex-bridge-children.')||!helper||!runtimePath)throw Error('wrong private source');
  expect(hash(readFileSync(binary))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
  const lab=mkdtempSync(join(base,'physical-')),state=join(lab,'codex'),cwd=join(lab,'work'),home=join(lab,'home');
  for(const p of [state,cwd,home])mkdirSync(p,{mode:0o700});
  const processes=new MacProcessIdentityReader(helper),peers=new MacUnixPeerIdentityReader(helper);
  const f=await runFixture(processes,{application:true,runtime:readFileSync(runtimePath)}),supervisor=new AgentBridgeProcesses(f.runs,peers,processes,{pollMs:20});
  const driver=new CodexAppServerInstance(),events:DriverEvent[]=[],claims:{bridgeId:string;pid:number;startedAt:string;index:number}[]=[],requests:{kind:string;requestSha256:string}[]=[];
  const effects:{name:string;marker:string}[]=[];const serverName=f.snapshot.mcp[0].serverName;
  const broker=new PrivateApplicationBroker(f.runs,{
    list:async()=>({tools:toolDefinitions,unavailable:[]}),
    call:async(_run,id,call):Promise<BridgeResponse>=>{
      expect(call.operation).toBe('wy_work_context');expect(call.arguments).toEqual({});
      const marker='synthetic_verified_host_result';effects.push({name:call.operation,marker});
      return {schema:1,id,status:'ok',value:{marker}};
    },clearMemory:()=>{},
  },{provisionPeer:(socket,runId,reserve)=>supervisor.provision(socket,runId,reserve),attachPeer:(socket,runId,bridge)=>supervisor.attach(socket,runId,bridge),
    authenticated:async(_runId,bridgeId)=>{
      const row=f.sqlite.prepare('SELECT pid,process_started_at FROM capability_run_processes WHERE process_id=?').get(bridgeId) as {pid:number;process_started_at:string};
      claims.push({bridgeId,pid:row.pid,startedAt:row.process_started_at,index:claims.length});
    },rejectedReplacement:(runId,bridgeId)=>supervisor.revokeBridge(runId,bridgeId)});
  let returnedMarker=false,emitted=false,operationError:unknown;
  const provider=createServer((req,res)=>{void(async()=>{
    if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.authorization||req.method!=='POST'||req.url!=='/v1/responses'){
      res.writeHead(403).end();return;
    }
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>500_000){res.writeHead(413).end();return;}}
    const data=JSON.parse(raw),items=data.input??[];
    returnedMarker||=items.some((p:{type?:string;output?:unknown})=>p.type==='custom_tool_call_output'&&JSON.stringify(p.output).includes('synthetic_verified_host_result'));
    const sendTool=!emitted;emitted=true;
    const responseId='private_response_'+(requests.length+1),itemId='private_item_'+(requests.length+1);
    requests.push({kind:sendTool?'tool':'finish',requestSha256:hash(raw)});
    if(requests.length>4){res.writeHead(429).end();return;}
    res.writeHead(200,{'content-type':'text/event-stream'});
    const emit=(type:string,value:object)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
    emit('response.created',{response:{id:responseId,object:'response',status:'in_progress',output:[]}});
    let item:Record<string,unknown>;
    if(sendTool){
      const code='const result = await tools.mcp__'+serverName+'__wy_work_context({}); text(JSON.stringify(result));';
      item={type:'custom_tool_call',id:itemId,call_id:'private_call_1',namespace:'functions',name:'exec',input:code,status:'completed'};
      emit('response.output_item.added',{output_index:0,item:{...item,input:'',status:'in_progress'}});
      emit('response.custom_tool_call_input.delta',{item_id:itemId,output_index:0,delta:code});
      emit('response.custom_tool_call_input.done',{item_id:itemId,output_index:0,input:code});
    }else{
      const text='Private fixture complete.',part={type:'output_text',text,annotations:[]};
      item={id:itemId,type:'message',role:'assistant',status:'completed',content:[part]};
      emit('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});
      emit('response.content_part.added',{item_id:itemId,output_index:0,content_index:0,part:{...part,text:''}});
      emit('response.output_text.delta',{item_id:itemId,output_index:0,content_index:0,delta:text});
      emit('response.output_text.done',{item_id:itemId,output_index:0,content_index:0,text});
      emit('response.content_part.done',{item_id:itemId,output_index:0,content_index:0,part});
    }
    emit('response.output_item.done',{output_index:0,item});
    emit('response.completed',{response:{id:responseId,object:'response',status:'completed',model:data.model,output:[item],usage:{input_tokens:10,output_tokens:5,total_tokens:15}}});
    res.end();
  })().catch(error=>{operationError=error;if(!res.headersSent)res.writeHead(500);res.end();});});
  const run=await f.create();let attach:Promise<void>|undefined,outcome='incomplete';
  f.setRevoke(()=>{broker.revokeRun(run.runId);supervisor.revokeRun(run.runId);});
  driver.on(e=>{events.push(e);if(e.type==='process')attach=run.cli.attach(e.pid).catch(error=>{operationError=error;});});
  try{
    provider.listen(0,'127.0.0.1');await once(provider,'listening');const socket=provider.address();if(!socket||typeof socket==='string')throw Error('no loopback');
    writeFileSync(join(state,'config.toml'),`model = "gpt-6.2-sol"\nmodel_provider = "local_fixture"\nmodel_reasoning_effort = "high"\n[model_providers.local_fixture]\nname = "isolated"\nbase_url = "http://127.0.0.1:${socket.port}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n`,{mode:0o600});
    await broker.start();await run.prepare();await run.cli.arm();
    const launch=broker.reserveCodexHost(run,serverName,()=>{}),args=[launch.launcherPath,launch.bootstrapPath];
    const spec=compileManagedContext({soul:'Private reviewer',scope:'Generated fixture only',sop:'Request the current synthetic fixture',common:'No business data'});
    const opened=await driver.open({executable:{path:binary,version:'0.173.0'},cwd,
      env:{HOME:home,CODEX_HOME:state,TMPDIR:lab,PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},tier:'ask',readOnly:true,
      model:'gpt-6.2-sol',managedEffort:'high',managedContext:spec,
      extraArgs:['-c',codexHostOnlyBridgeConfig(serverName,process.execPath,args)],managedMcpTools:executeLane,
      requiredMcpServers:[serverName],mcpServers:{[serverName]:{command:process.execPath,args,env:{...codexHostOnlyBridgeEnvironment}}},
      beforeThreadOpen:async()=>{await attach;expect(operationError).toBeUndefined();launch.issue();}});
    expect(opened.nativeId).toBeTruthy();
    const turn=await driver.startTurn({clientInputId:'private-native-bridge',text:'Read the synthetic current fixture and summarize it.',tier:'ask',model:'gpt-6.2-sol',effort:'high'});
    await vi.waitFor(()=>expect(events.find(e=>e.type==='turn.completed'&&e.nativeTurnId===turn.nativeTurnId)).toMatchObject({status:'completed'}),{timeout:8000});
    const catalog=events.filter(e=>e.type==='native'&&e.name==='host/managed-codex-mcp-catalog');expect(catalog).toHaveLength(2);
    expect(operationError).toBeUndefined();expect(returnedMarker).toBe(true);
    expect(effects).toEqual([{name:'wy_work_context',marker:'synthetic_verified_host_result'}]);
    expect(claims.length).toBeGreaterThanOrEqual(3);expect(new Set(claims.map(c=>c.bridgeId)).size).toBe(claims.length);
    expect(new Set(claims.map(c=>c.pid+':'+c.startedAt)).size).toBe(claims.length);
    await driver.close();await run.cli.exited();await vi.waitFor(()=>expect(supervisor.status()).toEqual([]));
    expect(run.signal.aborted).toBe(true);expect(existsSync(launch.bootstrapPath)).toBe(false);
    expect(claims.every(x=>processes.state(x)==='stopped')).toBe(true);
    outcome='passed';
  }finally{
    await driver.close();await broker.close();await supervisor.dispose();
    const ended=once(provider,'close');provider.close();provider.closeAllConnections();await ended;
    const finalRun=f.runs.get(run.runId).state;
    writeFileSync(join(lab,'result.json'),JSON.stringify({outcome,claims,requests,returnedMarker,effects,finalRun,
      processRows:f.sqlite.prepare("SELECT process_id,kind,state,pid,process_started_at FROM capability_run_processes WHERE run_id=?").all(run.runId),
      nativeEvents:events.filter(e=>e.type==='exit'||e.type==='turn.completed'||e.type==='native'&&(e.name==='host/managed-codex-mcp-catalog'||
       e.name==='item/completed'&&(e.payload as {item?:{type?:string}})?.item?.type==='mcpToolCall'))},null,2)+'\n');
    expect(events.at(-1)).toEqual({type:'exit',code:0,signal:null});
    f.cleanup();
  }
},35000);
