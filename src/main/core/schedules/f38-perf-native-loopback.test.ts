// Opt-in real local CLI + loopback only. Synthetic key, isolated HOME, no online model.
import {expect,it} from 'vitest';
import Database from 'better-sqlite3';
import {mkdtemp,mkdir,rm,realpath,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createServer,type ServerResponse} from 'node:http';
import {once} from 'node:events';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService,type LaunchResolver} from '@main/core/agent/agent-task-service';
import type {AgentWorkspace} from '@main/core/agent/wiring';
import {ScheduleService} from '@main/core/schedules/service';
import {ClaudeSdkInstance} from '@main/core/agent/drivers/claude-sdk';
import {until} from '@main/core/agent/test-doubles';
import {setTimeout as delay} from 'node:timers/promises';
import type {DriverEvent} from '@main/core/agent/driver';

const SONNET='claude-sonnet-4-6',OPUS='claude-opus-4-6';
const key='F38_PERF_LOOPBACK_SYNTHETIC_KEY_NOT_REAL';
const CANDIDATE=JSON.stringify({prompt:'# 合成优化原文\n- 完成只读合成分析。',changes:['整理结构','保留范围','明确汇报']});
const marker='F38-PERF-LOCAL-ONLY-'+randomUUID();
async function respond(res:ServerResponse,model:string,answer:string){
 res.writeHead(200,{'Content-Type':'text/event-stream'});
 const event=(type:string,data:any)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n');
 event('message_start',{message:{id:'m_'+randomUUID(),type:'message',role:'assistant',model,content:[],stop_reason:null,usage:{input_tokens:7,output_tokens:0,cache_creation_input_tokens:2,cache_read_input_tokens:3}}});
 event('content_block_start',{index:0,content_block:{type:'text',text:''}});
 event('content_block_delta',{index:0,delta:{type:'text_delta',text:answer.slice(0,Math.floor(answer.length/2))}});
 await delay(100);
 event('content_block_delta',{index:0,delta:{type:'text_delta',text:answer.slice(Math.floor(answer.length/2))}});
 event('content_block_stop',{index:0});event('message_delta',{delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:11}});
 event('message_stop',{});res.end();
}
it.skipIf(process.env.WY_F38_PERF_NATIVE!=='1')('P14 real Claude native CLI reports actual measured stream and SDK timing/usage scoped to selected Sonnet optimizer',async()=>{
 const root=await mkdtemp('/private/tmp/willyou-f38-perf-native-'),home=join(root,'home'),state=join(home,'.claude'),work=join(root,'work');
 await mkdir(state,{recursive:true});await mkdir(work);await writeFile(join(state,'CLAUDE.md'),'F38 PERF PRIVATE FIXTURE GLOBAL INSTRUCTION');await writeFile(join(work,'CLAUDE.md'),'F38 PERF PRIVATE FIXTURE PROJECT INSTRUCTION');
 const exe=await realpath(execFileSync('/usr/bin/which',['claude'],{encoding:'utf8'}).trim());
 const version=execFileSync(exe,['--version'],{encoding:'utf8'}).trim();
 const requests:{model:string;main:boolean;keyOK:boolean;tools:string[];global:boolean;project:boolean}[]=[];
 const server=createServer(async(req,res)=>{
  try{
   let raw='';for await(const chunk of req)raw+=chunk;if(!req.url?.includes('/messages')){res.writeHead(404).end();return;}
   const body=JSON.parse(raw),main=raw.includes(marker);
   const keyOK=req.headers.authorization==='Bearer '+key||req.headers['x-api-key']===key;
   requests.push({model:body.model,main,keyOK,tools:(body.tools??[]).map((t:any)=>String(t.name??t.type??t.function?.name)),global:raw.includes('F38 PERF PRIVATE FIXTURE GLOBAL INSTRUCTION'),project:raw.includes('F38 PERF PRIVATE FIXTURE PROJECT INSTRUCTION')});
   await respond(res,body.model,main?CANDIDATE:'auxiliary synthetic response');
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
 });
 const db=new Database(join(root,'isolated.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db);
 const driverInstances:ClaudeSdkInstance[]=[];
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',{id:'claude-sdk',command:'claude',create(){const d=new ClaudeSdkInstance();driverInstances.push(d);return d;}}]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'perf-native-local',pid:process.pid,startedAt:null}});
 const nativeEvents:{taskId:string;runId:string;event:DriverEvent}[]=[];
 const unobserve=runs.onLive(e=>nativeEvents.push(e));
 let schedule:ScheduleService|undefined;
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+(server.address() as {port:number}).port;
  const env={HOME:home,PATH:process.env.PATH??'/usr/bin:/bin',TMPDIR:root,USER:'fixture',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',DISABLE_AUTOUPDATER:'1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',CLAUDE_CONFIG_DIR:state,ANTHROPIC_API_KEY:key,ANTHROPIC_AUTH_TOKEN:'',ANTHROPIC_BASE_URL:origin};
  const launch:LaunchResolver=async()=>({driverId:'claude-sdk',executable:{path:exe,version},env,stateRoot:state,compatibility:{},extraArgs:[],model:OPUS});
  const profile=()=>({available:true,kind:'claude',providerBacked:true,compatibility:'fixture',defaultModel:OPUS,models:[OPUS,SONNET],modelOptions:[{id:OPUS,name:OPUS,efforts:[]},{id:SONNET,name:SONNET,efforts:[]}]});
  const svc=new AgentTaskService({store,runs,resolveLaunch:launch,profileDriver:()=> 'claude-sdk',profileModelSettings:()=>({defaultModel:OPUS,providerBacked:true,options:profile().modelOptions}),userData:root});
  const agent={store,runs,tasks:svc,delegations:{setMode:()=>{}}} as unknown as AgentWorkspace;
  schedule=new ScheduleService({agent,home:root,userData:root,profile,changed:()=>{}});schedule.start();
  const draft=schedule.saveWorkbenchDraft({config:{title:'Perf native fixture',prompt:marker+'\n请保留原真实业务规则。',projectId:null,dirId:null,cwd:work,workspace:'directory',baseRef:null,destination:'new',boundTask:null,profileId:'fixture',model:OPUS,tier:'ask',delegation:false,notifyCompleted:false},schedule:{type:'daily',time:'09:00',zone:'UTC'},grace:60,enabled:false});
  const a=await schedule.startWorkbenchOptimization(draft.id,draft.revision,'native-perf');
  await until(()=>['completed','failed','stopped','unknown'].includes(schedule!.store.run(a.runId)?.status??''),30000);
  const d=schedule.workbenchDetail(a.runId),r=d.record.run;
  const progress=(d as any).optimizationProgress;
  const main=requests.filter(x=>x.main);expect(main.length).toBeGreaterThan(0);
  expect(main.every(x=>x.keyOK&&x.model===SONNET&&x.tools.length===0&&!x.global&&!x.project)).toBe(true);
  expect(r.status).toBe('completed');expect(d.candidate).toEqual(JSON.parse(CANDIDATE));
  const owned=nativeEvents.filter(e=>e.taskId===r.taskId&&e.runId===store.turn(r.turnId!)?.run_id);
  const partial=owned.flatMap(e=>e.event.type==='message.delta'?[e.event.text]:[]);
  expect(partial.join('')).toBe(CANDIDATE);
  const actual=[...owned].reverse().find(e=>e.event.type==='native'&&e.event.name==='result'&&!(e.event.payload as any).parent_tool_use_id)?.event as Extract<DriverEvent,{type:'native'}>;
  expect(actual).toBeDefined();const result=actual.payload as any;
  expect(progress.metrics.streamedCharacters).toBe(CANDIDATE.length);expect(progress.metrics.firstTextAt).toEqual(expect.any(Number));expect(progress.metrics.lastTextAt).toBeGreaterThanOrEqual(progress.metrics.firstTextAt);
  for(const [native,metric] of [['duration_ms','sdkDurationMs'],['duration_api_ms','sdkApiDurationMs'],['ttft_ms','sdkTtftMs'],['ttft_stream_ms','sdkTtftStreamMs'],['time_to_request_ms','sdkTimeToRequestMs']])if(typeof result[native]==='number')expect(progress.metrics[metric]).toBe(result[native]);
  for(const [native,metric] of [['input_tokens','inputTokens'],['output_tokens','outputTokens'],['cache_read_input_tokens','cacheReadInputTokens'],['cache_creation_input_tokens','cacheCreationInputTokens']])if(typeof result.usage?.[native]==='number')expect(progress.metrics[metric]).toBe(result.usage[native]);
  // Persist only explicitly harmless synthetic evidence (not prompt/response text or raw headers).
  if(process.env.WY_F38_PERF_NATIVE_OUT)await writeFile(process.env.WY_F38_PERF_NATIVE_OUT,JSON.stringify({version,requests,metrics:progress.metrics,started:progress.turnStartedAt,ended:progress.turnEndedAt,nativeResult:{duration_ms:result.duration_ms,duration_api_ms:result.duration_api_ms,ttft_ms:result.ttft_ms,ttft_stream_ms:result.ttft_stream_ms,time_to_request_ms:result.time_to_request_ms,usage:result.usage},partialChunks:partial.length,streamedCharacters:CANDIDATE.length},null,2));
 }finally{unobserve();await schedule?.stop();await runs.closeAll();if(server.listening){server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}db.close();await rm(root,{recursive:true,force:true});}
},45000);
