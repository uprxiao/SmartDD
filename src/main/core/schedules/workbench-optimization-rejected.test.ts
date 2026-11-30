// Actual schedule service + migrated in-memory SQLite. Unsupported profiles must
// be rejected before any ordinary or hidden task/occurrence is created.
import {it,expect,vi} from 'vitest';
import Database from 'better-sqlite3';
import {AgentStore} from '@main/core/agent/agent-store';
import {ScheduleService} from '@main/core/schedules/service';
import {runBundledMigrations} from '@main/db/migrations';
import type {AgentWorkspace} from '@main/core/agent/wiring';
import {newSchedule,newScheduleConfig} from '@shared/schedule';
import {mkdtemp,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const ORIG='# F38 原文\n\n- 输出本机合成状态  \n';
it.each(['codex','antigravity'] as const)('rejects unsupported %s before any task, trial run, model dispatch or plan changes',async kind=>{
 const root=await mkdtemp('/private/tmp/willyou-f38-optimizer-service-');const db=new Database(':memory:');db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const store=new AgentStore(db),create=vi.fn(),kick=vi.fn(),modelCatalog=vi.fn();
 const agent={store,tasks:{create,kick},modelCatalog} as unknown as AgentWorkspace;
 const schedule=new ScheduleService({agent,userData:root,home:root,profile:()=>({available:true,compatibility:'synthetic-profile',kind,providerBacked:true,models:['fixture-model']}),changed:()=>{}});
 try{schedule.start();const draft=schedule.saveWorkbenchDraft({config:{...newScheduleConfig(),title:'不支持优化的 F38 草稿',prompt:ORIG,profileId:'chosen-'+kind,model:'fixture-model'},schedule:newSchedule(),grace:60,enabled:false});
 await expect(schedule.startWorkbenchOptimization(draft.id,draft.revision,randomUUID())).rejects.toThrow(/不能确认纯文本优化.*Claude Code/);
 expect(schedule.listWorkbench().runs).toEqual([]);expect(schedule.store.list()).toEqual([]);expect(store.listTasks(true)).toEqual([]);expect(create).not.toHaveBeenCalled();expect(kick).not.toHaveBeenCalled();expect(modelCatalog).not.toHaveBeenCalled();
 expect(schedule.listWorkbench().drafts[0]).toMatchObject({id:draft.id,config:{prompt:ORIG,profileId:'chosen-'+kind}});
 }finally{await schedule.stop();db.close();await rm(root,{recursive:true,force:true});}
});
