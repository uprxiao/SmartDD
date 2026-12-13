import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {expect,it,vi} from 'vitest';
import {CodexAppServerInstance} from './codex-app-server';
import {compileManagedContext} from '../managed-context';
import {codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment} from '../codex-managed-mcp-catalog';
import {nativeProbeMcpSource} from '../../bots/native-probe-mcp';
import type {DriverEvent,DriverOpenOptions} from '../driver';

const codex='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const toolNames=['wy_work_context','wy_work_input','wy_work_submit_fixture'];

it('keeps the real governed Codex native environment empty across new and resumed sessions',async()=>{
  const root=process.env.WY_HOST_ONLY_PHYSICAL;
  if(!root?.startsWith('/private/tmp/willyou-codex-host-only-environment.'))throw Error('invalid private runtime');
  expect(sha(readFileSync(codex))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
  const lab=mkdtempSync(join(root,'physical-')),cwd=join(lab,'wd'),home=join(lab,'home'),state=join(home,'.codex');
  for(const dir of [cwd,home,state])mkdirSync(dir,{mode:0o700});
  const spec=compileManagedContext({soul:'Private reviewer',scope:'Generated words only',sop:'Respond with a short line',common:'No business data'});
  const events:Record<string,DriverEvent[]>={},wire:Record<string,{id:string;threadId:string;selected:unknown}[]>={};
  const calls:{phase:string;model:string;bodySha256:string;rolePresent:boolean;toolNames:string[]}[]=[];
  let phase='same-role-seed',outcome='incomplete';
  const carriers:CodexAppServerInstance[]=[];
  const provider=createServer((req,res)=>{void(async()=>{
    if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.authorization||req.method!=='POST'||req.url!=='/v1/responses'){
      res.writeHead(403).end();return;
    }
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>500_000){res.writeHead(413).end();return;}}
    const parsed=JSON.parse(raw),id='fixture_response_'+(calls.length+1);
    const bodyTools=new Set<string>();
    function listTools(tools:unknown){
      if(!Array.isArray(tools))return;
      for(const tool of tools){
        if(typeof tool?.name==='string')bodyTools.add(tool.name);
        if(typeof tool?.type==='string')bodyTools.add(tool.type);
        listTools(tool?.tools);
      }
    }
    listTools(parsed.tools);for(const item of parsed.input??[])listTools(item.additional_tools);
    calls.push({phase,model:parsed.model,bodySha256:sha(raw),rolePresent:(parsed.input??[]).some((i:{role?:string;content?:{text?:string}[]})=>
      i.role==='developer'&&i.content?.some(x=>x.text?.endsWith(spec.instructions))),toolNames:[...bodyTools].sort()});
    const text='Private synthetic result.',part={type:'output_text',text,annotations:[]},item={id:'item_'+id,type:'message',role:'assistant',status:'completed',content:[part]};
    res.writeHead(200,{'content-type':'text/event-stream'});
    const emit=(type:string,value:object)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');
    emit('response.created',{response:{id,object:'response',status:'in_progress',output:[]}});
    emit('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});
    emit('response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}});
    emit('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:text});
    emit('response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text});
    emit('response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part});
    emit('response.output_item.done',{output_index:0,item});
    emit('response.completed',{response:{id,object:'response',status:'completed',model:parsed.model,output:[item],usage:{input_tokens:12,output_tokens:3,total_tokens:15}}});
    res.end();
  })().catch(()=>{if(!res.headersSent)res.writeHead(500);res.end();});});
  function runner(label:string){
    events[label]=[];wire[label]=[];
    const d=new CodexAppServerInstance((command,args,opts)=>{
      const child=spawn(command,args,{...opts,detached:true,stdio:['pipe','pipe','pipe']});
      const observer=createInterface({input:child.stdout});
      observer.on('line',line=>{
        try{
          const data=JSON.parse(line),thread=data.result?.thread;
          if(typeof thread?.id==='string'&&Object.hasOwn(thread,'environments'))wire[label].push({id:String(data.id),threadId:thread.id,selected:thread.environments});
        }catch{/* Discard non-thread diagnostics. */}
      });return child;
    });
    d.on(e=>events[label].push(e));carriers.push(d);return d;
  }
  async function turn(d:CodexAppServerInstance,label:string){
    const operation=await d.startTurn({clientInputId:label,model:'gpt-6.2-sol',effort:'high',tier:'ask',text:'Reply with a short private fixture line.'});
    await vi.waitFor(()=>expect(events[label].find(e=>e.type==='turn.completed'&&e.nativeTurnId===operation.nativeTurnId)).toMatchObject({status:'completed'}),{timeout:8000});
  }
  try{
    provider.listen(0,'127.0.0.1');await once(provider,'listening');const socket=provider.address();if(!socket||typeof socket==='string')throw Error('no local fixture listener');
    writeFileSync(join(state,'config.toml'),`model = "gpt-6.2-sol"\nmodel_provider = "local_fixture"\nmodel_reasoning_effort = "high"\nmodel_context_window = 56000\nmodel_auto_compact_token_limit = 45000\n[model_providers.local_fixture]\nname = "isolated"\nbase_url = "http://127.0.0.1:${socket.port}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n`,{mode:0o600});
    writeFileSync(join(state,'environments.toml'),'include_local = true\ndefault = "local"\n',{mode:0o600});
    const bridge=join(lab,'mcp-bridge.cjs');writeFileSync(bridge,nativeProbeMcpSource,{mode:0o600});
    const mcpArgs=[bridge],env={HOME:home,CODEX_HOME:state,TMPDIR:lab,PATH:'/usr/bin:/bin',LANG:'C.UTF-8',WY_NATIVE_PROBE_PORT:String(socket.port),WY_NATIVE_PROBE_TOKEN:'synthetic-inert-fixture'};
    const existing:DriverOpenOptions={executable:{path:codex,version:'0.173.0'},cwd,env,tier:'ask',readOnly:true,model:'gpt-6.2-sol',managedEffort:'high',managedContext:spec};
    const local=runner('same-role-seed'),initial=await local.open(existing);
    await turn(local,'same-role-seed');await local.close();
    expect(wire['same-role-seed'][0]?.selected).toEqual([expect.objectContaining({environmentId:'local'})]);
    const bridgeConfig=codexHostOnlyBridgeConfig('wy_native_probe',process.execPath,mcpArgs).replace('env={',
      'env={WY_NATIVE_PROBE_PORT='+JSON.stringify(env.WY_NATIVE_PROBE_PORT)+',WY_NATIVE_PROBE_TOKEN='+JSON.stringify(env.WY_NATIVE_PROBE_TOKEN)+',');
    const managed:DriverOpenOptions={...existing,managedContext:spec,extraArgs:['-c',bridgeConfig],
      requiredMcpServers:['wy_native_probe'],managedMcpTools:toolNames,
      mcpServers:{wy_native_probe:{command:process.execPath,args:mcpArgs,env:{...codexHostOnlyBridgeEnvironment}}}};
    phase='governed-new';const fresh=runner('governed-new');const created=await fresh.open(managed);
    expect(created.nativeId).not.toBe(initial.nativeId);expect(wire['governed-new'][0]?.selected).toEqual([]);
    await turn(fresh,'governed-new');await fresh.close();
    phase='governed-resume';const restored=runner('governed-resume');const resumed=await restored.open({...managed,resumeNativeId:initial.nativeId});
    expect(resumed.nativeId).toBe(initial.nativeId);
    expect(wire['governed-resume'].at(-1)).toMatchObject({threadId:initial.nativeId,selected:[]});
    await turn(restored,'governed-resume');await restored.close();
    expect(wire['governed-resume'].at(-1)?.selected).toEqual([]);
    for(const request of calls.slice(1))expect(request.rolePresent).toBe(true);
    expect(calls.map(c=>c.phase)).toEqual(['same-role-seed','governed-new','governed-resume']);
    outcome='passed';
  }finally{
    for(const carrier of carriers)await carrier.close();
    const closed=once(provider,'close');provider.close();provider.closeAllConnections();await closed;
    const saved=Object.fromEntries(Object.entries(events).map(([phase,stream])=>[phase,stream.filter(e=>e.type==='exit'||e.type==='turn.completed'||
      e.type==='native'&&e.name==='host/managed-codex-mcp-catalog')]));
    writeFileSync(join(lab,'result.json'),JSON.stringify({outcome,calls,wire,events:saved},null,2)+'\n');
    for(const stream of Object.values(saved))expect(stream.at(-1)).toEqual({type:'exit',code:0,signal:null});
  }
},40000);
