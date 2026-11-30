import {afterEach,expect,it} from 'vitest';
import Database from 'better-sqlite3';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService,type LaunchResolver} from '@main/core/agent/agent-task-service';
import {ScheduleService} from '@main/core/schedules/service';
import type {AgentWorkspace} from '@main/core/agent/wiring';
import {antigravityAcpDriver} from '@main/core/agent/drivers/antigravity-acp';
import {until} from '@main/core/agent/test-doubles';

const fixturePath=fileURLToPath(new URL('./f38-fake-acp.cjs',import.meta.url));
const clean:Array<()=>Promise<void>>=[];
afterEach(async()=>{for(const c of clean.splice(0))await c();});

it.each(['manual','scheduled'] as const)('E11 actual ACP %s request sees the fixed runtime context and exact original prompt suffix without mutating storage',async trigger=>{
 const root=mkdtempSync(join(tmpdir(),'willyou-f38-acp-fixture-'));
 const db=new Database(':memory:');db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db);
 const runs=new AgentRunService({store,drivers:new Map([['antigravity-acp',antigravityAcpDriver]]),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'local-fixture',pid:process.pid,startedAt:null}});
 const launch:LaunchResolver=async()=>({driverId:'antigravity-acp',executable:{path:process.execPath,version:'1.5.14'},env:{HOME:root,TMPDIR:root,PATH:'/usr/bin:/bin',F38_ROOT:root,ELECTRON_RUN_AS_NODE:'1',GEMINI_API_KEY:'F38-SYNTHETIC-NOT-A-REAL-KEY'},compatibility:{},stateRoot:root,extraArgs:[fixturePath,'--gemini-dir',join(root,'.gemini')],model:'gemini-fixture'});
 const svc=new AgentTaskService({store,runs,resolveLaunch:launch,profileDriver:()=> 'antigravity-acp',userData:root});
 const agent={store,tasks:svc,runs,delegations:{setMode:()=>{}}} as unknown as AgentWorkspace;
 const schedule=new ScheduleService({agent,home:root,userData:root,profile:()=>({available:true,compatibility:'f38-fixture',kind:'antigravity',providerBacked:true,models:['gemini-fixture']}),changed:()=>{}});
 clean.push(async()=>{try{await schedule.stop();await runs.closeAll();}finally{db.close();rmSync(root,{recursive:true,force:true});}});
 schedule.start();
 const prompt='  # 原文\n\n请仅查看本地合成结果。\n';
 const raw={schedule:{type:'interval' as const,minutes:60,zone:'UTC'},config:{title:'F38 ACP fixture',prompt,projectId:null,dirId:null,cwd:root,workspace:'directory' as const,baseRef:null,destination:'reuse' as const,boundTask:null,profileId:'fixture-profile',model:'gemini-fixture',tier:'ask' as const,delegation:false,notifyCompleted:false},grace:60 as const,enabled:false};
 let id:string;
 if(trigger==='manual'){
  const p=await schedule.save(raw);const c=schedule.runNow(p.id,p.revision,'fixture-manual');if(!('run' in c))throw Error('expected occurrence');id=c.run.id;
 }else{
  const p=schedule.store.save({...raw,config:{...raw.config,compatibility:'f38-fixture'},enabled:true},Date.now()-3600000);schedule.tick();
  await until(()=>schedule.store.history(p.id).length===1,5000);id=schedule.store.history(p.id)[0].id;
 }
 const target=join(root,'native-prompts.ndjson');
 await until(()=>existsSync(target),5000);
 await until(()=>schedule.store.run(id)?.status==='completed',5000);
 const row=schedule.store.run(id)!;
 const input=JSON.parse(readFileSync(target,'utf8').trim()) as {type:string;text:string}[];
 // ACP currently serializes injected history and original prompt into one protocol
 // text block. We require original byte-for-byte suffix, and storage remains original.
 const wire=input.map(i=>i.text).join('\n');
 expect(wire).toMatch(/WillYou/);expect(wire).toMatch(/定时|调度|schedule/i);
 expect(wire).toMatch(/结果|汇报|result/i);expect(wire.endsWith(prompt)).toBe(true);
 expect(row.snapshot.config.prompt).toBe(prompt);
 expect(JSON.parse(store.inputForTurn(row.turnId!)!.input_ref).text).toBe(prompt);
 expect(store.items(row.taskId!).find(i=>i.turnId===row.turnId&&i.type==='user_message')?.payload.text).toBe(prompt);
 expect(store.turns(row.taskId!)).toHaveLength(1);
},20000);
