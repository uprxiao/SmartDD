import {afterEach,expect,it} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService,type LaunchResolver} from '@main/core/agent/agent-task-service';
import {ScheduleService} from '@main/core/schedules/service';
import type {AgentWorkspace} from '@main/core/agent/wiring';
import type {AgentDriver} from '@main/core/agent/driver';
import type {ScheduleSave} from '@shared/schedule';
import {until,tick} from '@main/core/agent/test-doubles';
import {optimizationInput} from '@main/core/schedules/workbench-runtime';
import {perfProbe,CANDIDATE,SDK_USAGE,type Script,type PerfProbe} from './f38-perf-native-fixture';

const SONNET='claude-sonnet-4-6',SONNET_OLD='claude-sonnet-4-5',OPUS='claude-opus-4-6',HAIKU='claude-haiku-4-5';
const ORIGINAL='  # 用户业务原稿\n\n- 每次记录真实结果，不擅自修改目录。\n- 最后确认规则：必须保留 ONLY-LAST-RULE。\n';
const FINAL_STATES=['completed','partial','failed','stopped','unknown'];
type Profile={available:boolean;kind:string;compatibility:string;providerBacked:boolean;models:string[];modelOptions:{id:string;name:string;efforts:string[];defaultEffort?:string;resolvedId?:string}[];defaultModel?:string};
function makeProfile(kind:string,defaultModel:string,models:string[]):Profile{return{available:true,kind,compatibility:kind+'-fixture',providerBacked:true,defaultModel,models,modelOptions:models.map(id=>({id,name:id,efforts:['low','medium','high'],defaultEffort:'medium'}))};}
const cleaners:Array<()=>Promise<void>>=[];
afterEach(async()=>{for(const done of cleaners.splice(0))await done();});
function fixture(scripts:Script[],p?:{main?:Profile}){
 const root=mkdtempSync(join(tmpdir(),'willyou-f38-perf-'));
 const path=join(root,'fixture.sqlite');
 const profiles=new Map([['main',p?.main??makeProfile('claude',OPUS,[OPUS,SONNET,HAIKU])],['alternate',makeProfile('claude',HAIKU,[HAIKU,OPUS])],['unsupported',makeProfile('codex','gpt-fixture',['gpt-fixture'])]]);
 const profile=(id:string)=>profiles.get(id)??{available:false,compatibility:'missing',kind:'claude',providerBacked:true,models:[],modelOptions:[]};
 const probes:PerfProbe[]=[];const launches:Parameters<LaunchResolver>[0][]=[];
 let instance:ReturnType<typeof build>;
 function build(){
  const db=new Database(path);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const store=new AgentStore(db);
  const driver:AgentDriver={id:'claude-sdk',command:'fixture',create(){const p=perfProbe(scripts[probes.length]??{});probes.push(p);return p.driver;}};
  const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture-host-'+randomUUID(),pid:process.pid,startedAt:null}});
  const resolveLaunch:LaunchResolver=async i=>{launches.push(i);const p=profile(i.profileId);return{driverId:p.kind==='claude'?'claude-sdk':'codex-app-server',executable:{path:'/synthetic-no-process',version:'2.1.326'},env:{HOME:root,TMPDIR:root,PATH:'/usr/bin:/bin'},stateRoot:root,compatibility:{id:i.profileId},extraArgs:[],model:p.defaultModel}};
  const svc=new AgentTaskService({store,runs,resolveLaunch,profileDriver:id=>profile(id).kind==='claude'?'claude-sdk':'codex-app-server',profileModelSettings:id=>{const p=profile(id);return {defaultModel:p.defaultModel,providerBacked:true,options:p.modelOptions};},userData:root});
  const agent={store,tasks:svc,runs,delegations:{setMode:()=>{}}} as unknown as AgentWorkspace;
  const schedule=new ScheduleService({agent,home:root,userData:root,profile,changed:()=>{}});schedule.start();
  return {db,store,runs,svc,schedule,async close(){await schedule.stop();await runs.closeAll();db.close();}};
 }
 instance=build();
 cleaners.push(async()=>{try{await instance.close();}finally{rmSync(root,{recursive:true,force:true});}});
 const config:ScheduleSave['config']={title:'F38 性能夹具',prompt:ORIGINAL,projectId:null,dirId:null,cwd:root,workspace:'directory',baseRef:null,destination:'new',boundTask:null,profileId:'main',model:OPUS,effort:'high',tier:'ask',delegation:false,notifyCompleted:false};
 const planInput={config,schedule:{type:'daily' as const,time:'09:00',zone:'UTC'},grace:60 as const,enabled:false};
 const waitEnd=async(id:string)=>{await until(()=>FINAL_STATES.includes(instance.schedule.store.run(id)?.status??''),5000);return instance.schedule.workbenchDetail(id);};
 const begin=(draft:any,id:string,selection?:{profileId:string;model?:string;effort?:string},feedback?:string,previous?:string)=>(instance.schedule.startWorkbenchOptimization as any)(draft.id,draft.revision,id,feedback,previous,selection) as Promise<{runId:string}>;
 return {root,path,profiles,probes,launches,planInput,begin,waitEnd,get db(){return instance.db},get store(){return instance.store},get svc(){return instance.svc},get runs(){return instance.runs},get schedule(){return instance.schedule},async restart(){await instance.close();instance=build();}};
}

function actual(f:ReturnType<typeof fixture>,d:ReturnType<ScheduleService['workbenchDetail']>){
 const t=f.store.task(d.record.run.taskId!)!;return JSON.parse(t.selection_json);
}
function details(d:ReturnType<ScheduleService['workbenchDetail']>):any{return d as any;}

it('P01 default optimizer chooses available Sonnet, formal plan/draft remains explicit Opus and trial stays Opus',async()=>{
 const f=fixture([{},{}]);const plan=await f.schedule.save(f.planInput);const draft=f.schedule.saveWorkbenchDraft({...f.planInput,basePlanId:plan.id,baseRevision:plan.revision});
 const a=await f.begin(draft,'P01-opt');const opt=await f.waitEnd(a.runId);
 expect(opt.candidate).toEqual(CANDIDATE);expect(actual(f,opt)).toMatchObject({profileId:'main',model:SONNET});
 expect(opt.record.run.actualConfig?.model).toBe(SONNET);expect(f.probes[0].modelSeen).toEqual([SONNET]);
 expect(details(opt).record.snapshot.optimizer).toMatchObject({profileId:'main',model:SONNET});
 expect(f.schedule.workbench.draft(draft.id)?.config).toMatchObject({profileId:'main',model:OPUS,effort:'high',prompt:ORIGINAL});
 expect(f.schedule.store.plan(plan.id)).toEqual(plan);
 const trial=await f.schedule.startWorkbenchTrial(draft.id,draft.revision,'P01-trial','directory');const t=await f.waitEnd(trial.runId);
 expect(actual(f,t)).toMatchObject({profileId:'main',model:OPUS,effort:'high'});expect(f.probes[1].modelSeen).toEqual([OPUS]);
 expect(f.schedule.history(plan.id)).toHaveLength(0);
 expect(f.schedule.store.plan(plan.id)).toEqual(plan);
});
it('P02 configured default Sonnet wins over another available Sonnet',async()=>{
 const f=fixture([{}],{main:makeProfile('claude',SONNET,[OPUS,SONNET_OLD,SONNET,HAIKU])});
 const draft=f.schedule.saveWorkbenchDraft(f.planInput);const a=await f.begin(draft,'P02');const d=await f.waitEnd(a.runId);
 expect(actual(f,d).model).toBe(SONNET);expect(f.probes[0].modelSeen).toEqual([SONNET]);
});
it('P03 profile without any available Sonnet falls back within the same profile, never another profile',async()=>{
 const f=fixture([{}],{main:makeProfile('claude',HAIKU,[OPUS,HAIKU])});
 const draft=f.schedule.saveWorkbenchDraft(f.planInput);const a=await f.begin(draft,'P03');const d=await f.waitEnd(a.runId);
 expect(actual(f,d)).toMatchObject({profileId:'main',model:HAIKU});
 expect(f.probes[0].modelSeen).toEqual([HAIKU]);
});
it('P04 explicit alternate Claude/Haiku/high and subsequent Opus/low, latest candidate CAS; same request with changed selection is rejected',async()=>{
 const f=fixture([{},{}]);const draft=f.schedule.saveWorkbenchDraft(f.planInput);
 const selected={profileId:'alternate',model:HAIKU,effort:'high'};
 const a=await f.begin(draft,'P04',selected);expect(await f.begin(draft,'P04',selected)).toEqual(a);
 await expect(f.begin(draft,'P04',{profileId:'main',model:OPUS,effort:'low'})).rejects.toThrow();
 const d=await f.waitEnd(a.runId);
 expect(actual(f,d)).toMatchObject(selected);expect(d.record.run.actualConfig).toMatchObject(selected);expect(f.probes[0].modelSeen).toEqual([HAIKU]);expect(f.probes[0].effortSeen).toContain('high');
 expect(details(d).record.snapshot.optimizer).toMatchObject(selected);expect(d.canApply).toBe(true);
 const second={profileId:'main',model:OPUS,effort:'low'};const b=await f.begin(draft,'P04-next',second,'追加失败说明',a.runId);const e=await f.waitEnd(b.runId);
 expect(actual(f,e)).toMatchObject(second);expect(details(e).record.snapshot.optimizer).toMatchObject(second);expect(f.probes[1].modelSeen).toEqual([OPUS]);expect(f.probes[1].effortSeen).toContain('low');
 expect(f.schedule.workbenchDetail(a.runId).canApply).toBe(false);expect(()=>f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,a.runId)).toThrow();
 const applied=f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,b.runId);
 expect(applied.config).toMatchObject({profileId:'main',model:OPUS,effort:'high',prompt:CANDIDATE.prompt});
 expect(f.schedule.list()).toHaveLength(0);
});
it('P05 explicit unsupported profile or unavailable model rejects before task creation',async()=>{
 const f=fixture([{}]);const d=f.schedule.saveWorkbenchDraft(f.planInput);
 await expect(f.begin(d,'bad-provider',{profileId:'unsupported',model:'gpt-fixture'})).rejects.toThrow();
 await expect(f.begin(d,'bad-model',{profileId:'alternate',model:'nonexistent-unavailable-fixture'})).rejects.toThrow();
 await expect(f.begin(d,'bad-effort',{profileId:'alternate',model:HAIKU,effort:'xhigh'})).rejects.toThrow(/推理|档位/);
 expect(f.probes).toHaveLength(0);expect(f.schedule.listWorkbench().runs).toHaveLength(0);expect(f.store.listTasks()).toHaveLength(0);
});
it('P06 completed optimizer candidate becomes stale when its actual alternate profile compatibility changes, remains viewable',async()=>{
 const f=fixture([{}]);const draft=f.schedule.saveWorkbenchDraft(f.planInput);
 const a=await f.begin(draft,'P06',{profileId:'alternate',model:HAIKU,effort:'low'});const d=await f.waitEnd(a.runId);
 expect(d.canApply).toBe(true);f.profiles.get('alternate')!.compatibility='changed-alt-identity';
 const stale=f.schedule.workbenchDetail(a.runId);
 expect(stale.candidate).toEqual(CANDIDATE);expect(stale.current).toBe(false);expect(stale.canApply).toBe(false);
 expect(()=>f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,a.runId)).toThrow();
});
it('P07 streamed text metrics are precisely scoped, native SDK timing/token values preserved and persisted without live text',async()=>{
 const first='FIRST-ONLY-LIVE-PERF-6fab8b6c',second='SECOND-LIVE-PERF-93a84af1',foreign='FOREIGN-ORDINARY-TASK-F3fbb';
 const f=fixture([{gated:true,stream:true,usage:true,first,second,childResult:true},{stream:true,usage:true,first:foreign,second:'NEVER-COUNT-ME'}]);
 const draft=f.schedule.saveWorkbenchDraft(f.planInput);const a=await f.begin(draft,'P07',{profileId:'main',model:SONNET});
 await until(()=>f.probes[0]?.firstEmitted??false,5000);
 await until(()=>details(f.schedule.workbenchDetail(a.runId)).optimizationProgress?.preview?.includes(first)??false,5000);
 const initial=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 expect(initial.preview).toBe(first);expect(initial.previewTruncated).toBe(false);
 expect(initial.turnStartedAt).toEqual(expect.any(Number));expect(initial.turnEndedAt).toBeNull();
 const row=f.schedule.store.run(a.runId)!;const agentRunId=f.store.turn(row.turnId!)!.run_id;
 expect(initial.metrics).toMatchObject({agentRunId,firstTextAt:expect.any(Number),lastTextAt:expect.any(Number),streamedCharacters:first.length});
 expect(initial.metrics.sdkDurationMs).toBeUndefined();expect(initial.metrics.outputTokens).toBeUndefined();
 // Stream preview is ephemeral; never store it as a new text copy in optimizer metrics.
 expect(f.db.serialize().includes(Buffer.from(first))).toBe(false);
 const ordinary=f.svc.create({projectId:null,dirId:null,cwd:f.root,title:'ordinary fixture',profileId:'main',tier:'ask',model:HAIKU});
 const turn=await f.svc.submit(ordinary.taskId,{clientInputId:randomUUID(),text:'ordinary synthetic task',expectedSelectionRevision:1});
 await until(()=>f.store.turn(turn.turnId)?.status==='completed',5000);
 const afterOther=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 expect(afterOther.preview).toBe(first);expect(afterOther.metrics.streamedCharacters).toBe(first.length);
 f.probes[0].release();await f.waitEnd(a.runId);
 const end=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 expect(end.metrics).toMatchObject({agentRunId,streamedCharacters:first.length+second.length,sdkDurationMs:SDK_USAGE.duration_ms,sdkApiDurationMs:SDK_USAGE.duration_api_ms,inputTokens:123,outputTokens:45,cacheReadInputTokens:67,cacheCreationInputTokens:89,sdkTtftMs:111,sdkTtftStreamMs:222,sdkTimeToRequestMs:333});
 expect(end.metrics.firstTextAt).toBe(initial.metrics.firstTextAt);
 expect(end.metrics.lastTextAt).toBeGreaterThanOrEqual(end.metrics.firstTextAt);
 expect(end.turnEndedAt).toBeGreaterThanOrEqual(end.turnStartedAt);
 expect(f.db.serialize().includes(Buffer.from(first))).toBe(false);
 await f.restart();
 const restored=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 expect(restored.metrics).toEqual(end.metrics);expect(restored.turnStartedAt).toBe(end.turnStartedAt);expect(restored.turnEndedAt).toBe(end.turnEndedAt);
 expect(restored.preview).toBe('');expect(restored.previewTruncated).toBe(false);
 expect(f.schedule.workbenchDetail(a.runId).candidate).toEqual(CANDIDATE);
});
it('P08 no stream/native usage means no fabricated first text, duration or token values; real native final candidate still usable',async()=>{
 const f=fixture([{}]);const draft=f.schedule.saveWorkbenchDraft(f.planInput);const a=await f.begin(draft,'P08');const d=await f.waitEnd(a.runId);
 const progress=details(d).optimizationProgress;
 expect(progress).toBeTruthy();expect(progress.preview).toBe('');
 expect(progress.metrics?.firstTextAt).toBeUndefined();expect(progress.metrics?.lastTextAt).toBeUndefined();
 expect(progress.metrics?.streamedCharacters).toBeUndefined();
 for(const field of ['sdkDurationMs','sdkApiDurationMs','inputTokens','outputTokens','cacheReadInputTokens','cacheCreationInputTokens','sdkTtftMs','sdkTtftStreamMs','sdkTimeToRequestMs'])expect(progress.metrics?.[field]).toBeUndefined();
 expect(progress.turnStartedAt).toEqual(expect.any(Number));expect(progress.turnEndedAt).toEqual(expect.any(Number));
 expect(d.candidate).toEqual(CANDIDATE);
});
it('P09 cancelling a gated optimization preserves actual observed first-text metrics, original prompt, history and does not apply a candidate',async()=>{
 const f=fixture([{gated:true,stream:true,first:'CANCEL-ONLY-LIVE-PERF-7dcb9'}]);const draft=f.schedule.saveWorkbenchDraft(f.planInput);const a=await f.begin(draft,'P09');
 await until(()=>details(f.schedule.workbenchDetail(a.runId)).optimizationProgress?.metrics?.firstTextAt!=null,5000);
 const before=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 await f.schedule.stopWorkbench(a.runId);const d=await f.waitEnd(a.runId);
 expect(d.record.run.status).toBe('stopped');expect(d.candidate).toBeNull();expect(d.canApply).toBe(false);
 const progress=details(d).optimizationProgress;expect(progress.metrics.firstTextAt).toBe(before.metrics.firstTextAt);expect(progress.metrics.streamedCharacters).toBe(before.metrics.streamedCharacters);
 expect(f.schedule.workbench.draft(draft.id)?.config.prompt).toBe(ORIGINAL);expect(f.schedule.listWorkbench().runs).toHaveLength(1);
 expect(f.db.serialize().includes(Buffer.from('CANCEL-ONLY-LIVE-PERF-7dcb9'))).toBe(false);
 await f.restart();expect(details(f.schedule.workbenchDetail(a.runId)).optimizationProgress.metrics).toEqual(progress.metrics);
});
it('P10 optimization instruction requests concise steps and 3–5 change notes, preserves long source including trailing important business rule',()=>{
 const f=fixture([{}]);const d=f.schedule.saveWorkbenchDraft({...f.planInput,config:{...f.planInput.config,prompt:('业务步骤与约束说明。\n').repeat(350)+ORIGINAL}});
 const text=optimizationInput(d);const tail=JSON.parse(text.slice(text.lastIndexOf('\n\n')+2));
 expect(tail.prompt).toBe(d.config.prompt);expect(tail.prompt).toContain('ONLY-LAST-RULE');
 // Budget observable instructions independently of the user's potentially long prompt.
 const instructions=text.slice(0,text.lastIndexOf('\n\n'));
 expect(instructions.length).toBeLessThan(700);
 expect(instructions).toMatch(/3\s*[-–—~至到～]\s*5/);
 expect(instructions).toMatch(/(?:精简|简洁|简短|避免冗长|不要冗长|简明)/);
});

it('P11 optional native timing fields reject malformed values but preserve legitimate zero token counts',async()=>{
 const f=fixture([{nativeResult:{duration_ms:-1,duration_api_ms:'fake',ttft_ms:-5,ttft_stream_ms:0,time_to_request_ms:null,usage:{input_tokens:0,output_tokens:-2,cache_read_input_tokens:0,cache_creation_input_tokens:'123fake'}}}]);
 const draft=f.schedule.saveWorkbenchDraft(f.planInput);const r=await f.begin(draft,'P11');const d=await f.waitEnd(r.runId);
 const m=details(d).optimizationProgress.metrics;
 expect(m.sdkDurationMs).toBeUndefined();expect(m.sdkApiDurationMs).toBeUndefined();expect(m.sdkTtftMs).toBeUndefined();expect(m.sdkTimeToRequestMs).toBeUndefined();
 expect(m.sdkTtftStreamMs).toBe(0);expect(m.inputTokens).toBe(0);expect(m.cacheReadInputTokens).toBe(0);expect(m.outputTokens).toBeUndefined();expect(m.cacheCreationInputTokens).toBeUndefined();
});
it('P12 pre-optimizer-selection history and candidate snapshot still load and remain compatible',async()=>{
 const f=fixture([{}]);const draft=f.schedule.saveWorkbenchDraft(f.planInput);
 const r=await f.begin(draft,'P12',{profileId:'main',model:OPUS,effort:'high'});await f.waitEnd(r.runId);
 const {compatibility:_compat,notifyCompleted:_notify,...config}=draft.config;
 const oldHash=createHash('sha256').update(JSON.stringify([config,draft.schedule])).digest('hex');
 const legacySignature=createHash('sha256').update(JSON.stringify([oldHash,f.profiles.get('main')!.compatibility,draft.config.model??f.profiles.get('main')!.defaultModel??null])).digest('hex');
 f.db.prepare("UPDATE schedule_workbench_runs SET snapshot=json_remove(snapshot,'$.optimizer'),signature=? WHERE run_id=?").run(legacySignature,r.runId);
 await f.restart();
 const legacy=f.schedule.workbenchDetail(r.runId);
 expect(legacy.candidate).toEqual(CANDIDATE);expect(f.schedule.listWorkbench().runs.some(x=>x.runId===r.runId)).toBe(true);expect(legacy.current).toBe(true);expect(legacy.canApply).toBe(true);
 const applied=f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,r.runId);
 expect(applied.config.prompt).toBe(CANDIDATE.prompt);
});
it('P13 native alias resolved to default Sonnet is eligible ahead of available Opus, without changing formal selection',async()=>{
 const main=makeProfile('claude','default',['default',OPUS,SONNET_OLD]);
 main.modelOptions[0]={...main.modelOptions[0],name:'Default',resolvedId:SONNET};
 const f=fixture([{}],{main});const draft=f.schedule.saveWorkbenchDraft(f.planInput);
 const r=await f.begin(draft,'P13');const d=await f.waitEnd(r.runId);
 expect(actual(f,d).model).toBe('default');expect(f.probes[0].modelSeen).toEqual(['default']);
 expect(f.schedule.workbench.draft(draft.id)?.config.model).toBe(OPUS);
});

it('P15 preview is bounded and unicode-safe, but measured streamed character count remains exact and no live text is stored',async()=>{
 const first='A'.repeat(15999)+'😀'+'BOUNDARY-SECOND-PART-PRIVATE-FIXTURE';
 const second='AFTER-TRUNCATION-MEASURE-ALL';
 const f=fixture([{gated:true,stream:true,usage:true,first,second}]);const draft=f.schedule.saveWorkbenchDraft(f.planInput);
 const a=await f.begin(draft,'P15');
 await until(()=>details(f.schedule.workbenchDetail(a.runId)).optimizationProgress?.previewTruncated===true,5000);
 const active=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 expect(active.previewTruncated).toBe(true);
 expect(active.preview.length).toBe(15999);expect(active.preview).toBe('A'.repeat(15999)); // Never cut the UTF-16 pair.
 expect(active.metrics.streamedCharacters).toBe(first.length);
 expect(f.db.serialize().includes(Buffer.from('BOUNDARY-SECOND-PART-PRIVATE-FIXTURE'))).toBe(false);
 f.probes[0].release();await f.waitEnd(a.runId);
 const end=details(f.schedule.workbenchDetail(a.runId)).optimizationProgress;
 expect(end.metrics.streamedCharacters).toBe(first.length+second.length);
 expect(end.preview).toBe('');
});
it('P16 explicit supported optimizer may intentionally differ from a non-Claude formal model; omission never silently switches profile',async()=>{
 const f=fixture([{}]);const draft=f.schedule.saveWorkbenchDraft({...f.planInput,config:{...f.planInput.config,profileId:'unsupported',model:'gpt-fixture',effort:undefined}});
 await expect(f.begin(draft,'P16-no-choice')).rejects.toThrow(/纯文本|Claude/);
 expect(f.probes).toHaveLength(0);
 const a=await f.begin(draft,'P16-explicit',{profileId:'alternate',model:HAIKU});const d=await f.waitEnd(a.runId);
 expect(d.candidate).toEqual(CANDIDATE);expect(actual(f,d)).toMatchObject({profileId:'alternate',model:HAIKU});
 const applied=f.schedule.applyWorkbenchOptimization(draft.id,draft.revision,a.runId);
 expect(applied.config).toMatchObject({profileId:'unsupported',model:'gpt-fixture',prompt:CANDIDATE.prompt});
 expect(f.schedule.list()).toHaveLength(0);expect(f.probes[0].modelSeen).toEqual([HAIKU]);
});
