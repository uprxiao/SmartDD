import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {expect,it,vi} from 'vitest';
import {CodexAppServerInstance} from './codex-app-server';
import {compileManagedContext} from '../managed-context';
import type {DriverEvent} from '../driver';

const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const digest=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex');
it('real private Codex binds manual compaction before the next launch',async()=>{
  const root=process.env.WY_PHYSICAL_MANUAL_ROOT;
  if(!root?.startsWith('/private/tmp/willyou-managed-manual-compaction.'))throw Error('invalid isolated root');
  expect(digest(readFileSync(binary))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
  const lab=mkdtempSync(join(root,'physical-')),cwd=join(lab,'checkout'),home=join(lab,'home'),state=join(home,'.codex');
  for(const dir of [cwd,home,state])mkdirSync(dir,{mode:0o700});
  const role=compileManagedContext({soul:'You are the privately isolated fixture reviewer.',scope:'Generated data in this test only.',sop:'Return short synthetic text.',common:'Native qualification transport experiment.'});
  const events:DriverEvent[]=[],requests:{path:string;phase:string;roleExact:boolean;sha256:string}[]=[];
  const carrier=new CodexAppServerInstance();carrier.on(e=>events.push(e));
  let phase='seed',release!:()=>void,held=false,finished=false;
  const permission=new Promise<void>(resolve=>{release=resolve;});
  const server=createServer((request,response)=>{
    void(async()=>{
      const path=request.url??'';
      if(request.socket.remoteAddress!=='127.0.0.1'||request.headers.authorization||request.method!=='POST'||!['/v1/responses','/v1/responses/compact'].includes(path)){
        response.writeHead(403).end();return;
      }
      let raw='';for await(const buffer of request){raw+=buffer;if(raw.length>500_000){response.writeHead(413).end();return;}}
      const provider=JSON.parse(raw);
      const exact=(provider.input??[]).some((i:{role?:string;content?:{text?:string}[]})=>i.role==='developer'&&i.content?.some(p=>p.text?.endsWith(role.instructions)));
      requests.push({path,phase,roleExact:exact,sha256:digest(raw)});
      if(requests.length>3){response.writeHead(429).end();return;}
      if(phase==='compaction'){held=true;await permission;}
      const name='response_fixture_'+requests.length;
      const output='Private synthetic '+phase+'.';
      if(path.endsWith('/compact')){
        response.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({id:name,object:'response.compaction',created_at:1,
          output:[{type:'compaction',encrypted_content:'c3ludGhldGljLWNvbXBhY3Rpb24='}],usage:{input_tokens:8,output_tokens:3,total_tokens:11}}));return;
      }
      response.writeHead(200,{'content-type':'text/event-stream'});
      const emit=(type:string,values:object)=>response.write('event: '+type+'\ndata: '+JSON.stringify({type,...values})+'\n\n');
      const part={type:'output_text',text:output,annotations:[]};
      const item={id:'item_'+name,type:'message',role:'assistant',status:'completed',content:[part]};
      emit('response.created',{response:{id:name,object:'response',status:'in_progress',output:[]}});
      emit('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});
      emit('response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}});
      emit('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:output});
      emit('response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:output});
      emit('response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part});
      emit('response.output_item.done',{output_index:0,item});
      emit('response.completed',{response:{id:name,object:'response',status:'completed',model:provider.model,output:[item],usage:{input_tokens:8,output_tokens:3,total_tokens:11}}});
      response.end();
    })().catch(()=>{if(!response.headersSent)response.writeHead(500);response.end();});
  });
  const command={model:'gpt-6.2-sol',effort:'high',tier:'ask' as const};
  let outcome:'incomplete'|'passed'='incomplete',thread:string|undefined;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const socket=server.address();if(!socket||typeof socket==='string')throw Error('no local endpoint');
    writeFileSync(join(state,'config.toml'),`model = "gpt-6.2-sol"\nmodel_provider = "local_fixture"\nmodel_reasoning_effort = "high"\nmodel_context_window = 56000\nmodel_auto_compact_token_limit = 45000\nweb_search = "disabled"\n[model_providers.local_fixture]\nname = "local fixture"\nbase_url = "http://127.0.0.1:${socket.port}/v1"\nwire_api = "responses"\nrequires_openai_auth = false\n`,{mode:0o600});
    const open=await carrier.open({executable:{path:binary,version:'0.173.0'},cwd,
      env:{HOME:home,CODEX_HOME:state,TMPDIR:lab,PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},tier:'ask',readOnly:true,
      model:command.model,managedEffort:command.effort,managedContext:role});
    thread=open.nativeId;
    const seed=await carrier.startTurn({...command,clientInputId:'fixture-seed',text:'Return a short generated warmup.'});
    await vi.waitFor(()=>expect(events.find(e=>e.type==='turn.completed'&&e.nativeTurnId===seed.nativeTurnId)).toMatchObject({status:'completed'}),{timeout:6000});
    phase='compaction';
    const manual=carrier.command('compact').then(()=>{finished=true;return undefined;},(error:Error)=>error);
    await vi.waitFor(()=>expect(held).toBe(true),{timeout:8000});
    expect(finished).toBe(false);
    const next={...command,clientInputId:'fixture-next',text:'Continue after the private compaction.'};
    await expect(carrier.startTurn(next)).rejects.toThrow();
    expect(requests.map(r=>r.phase)).toEqual(['seed','compaction']);
    release();
    expect(await manual).toBeUndefined();
    const proof=events.find(e=>e.type==='native'&&e.name==='host/codex-managed-manual-compaction');
    expect(proof).toMatchObject({payload:{nativeThreadId:thread,nativeTurnId:expect.any(String),nativeCompactionId:expect.any(String)}});
    phase='after';
    const nextTurn=await carrier.startTurn(next);
    await vi.waitFor(()=>expect(events.find(e=>e.type==='turn.completed'&&e.nativeTurnId===nextTurn.nativeTurnId)).toMatchObject({status:'completed'}),{timeout:6000});
    expect(requests.map(r=>r.phase)).toEqual(['seed','compaction','after']);
    expect(requests[0].roleExact).toBe(true);
    expect(requests[2].roleExact).toBe(true);
    outcome='passed';
  }finally{
    release();await carrier.close(); const shutdown=once(server,'close');server.close();server.closeAllConnections();await shutdown;
    const compactEvents=events.filter(e=>e.type==='exit'||e.type==='turn.started'||e.type==='turn.completed'||e.type==='native'&&
      (e.name==='host/codex-managed-manual-compaction'||((e.name==='item/started'||e.name==='item/completed')&&(e.payload as {item?:{type?:string}})?.item?.type==='contextCompaction')));
    writeFileSync(join(lab,'result.json'),JSON.stringify({outcome,thread,requests,compactEvents,held,finished},null,2)+'\n');
    expect(compactEvents.at(-1)).toEqual({type:'exit',code:0,signal:null});
  }
},30000);
