import {expect,it} from 'vitest';
import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {bundledMigrations,runBundledMigrations,runMigrations} from '@main/db/migrations';
import {newScheduleConfig} from '@shared/schedule';
import {ScheduleStore} from './store';
import {ScheduleWorkbenchStore,workbenchExecutionSignature} from './workbench-store';

it('F38 migration preserves existing formal plans and durable draft/independent run receipts across SQLite reopen',()=>{
  const root=mkdtempSync(join(tmpdir(),'willyou-f38-db-')),file=join(root,'fixture.sqlite');
  let db=new Database(file);db.pragma('foreign_keys=ON');
  try{
    const previous=bundledMigrations().filter(m=>m.idx<42);runMigrations(db,previous);
    const id=randomUUID(),now=Date.now(),next=now+60_000,config={...newScheduleConfig(),title:'旧正式计划',prompt:'旧任务',profileId:'fixture'};
    const schedule={type:'interval' as const,minutes:60,zone:'UTC',anchor:now};
    db.prepare('INSERT INTO schedule_plans(id,revision,schedule,config,grace,enabled,next_due,zone,created_at,updated_at) VALUES(?,1,?,?,60,1,?,?,?,?)').run(id,JSON.stringify(schedule),JSON.stringify(config),next,'UTC',now,now);
    runBundledMigrations(db);
    let ledger=new ScheduleStore(db),workbench=new ScheduleWorkbenchStore(ledger);
    const original=ledger.plan(id)!;expect(original.nextDue).toBe(next);
    const content={config:{...config,prompt:'  # 原稿\n\n内容  \n'},schedule,grace:60 as const,enabled:true};
    const draft=workbench.save({...content,basePlanId:id,baseRevision:original.revision});
    const sig=workbenchExecutionSignature(content,{cwd:'/fixture'});
    const input={draftId:draft.id,revision:draft.revision,requestId:'request-fixture',kind:'trial' as const,signature:sig,runtimeConfig:content.config,grace:60 as const,environment:'directory' as const,semantic:'fixture-identity'};
    const run=workbench.start(input);ledger.finish(run.runId,'completed',now+1);
    expect(workbench.start(input).runId).toBe(run.runId);expect(ledger.list()).toEqual([original]);expect(ledger.history(id)).toHaveLength(0);
    db.close();db=new Database(file);db.pragma('foreign_keys=ON');runBundledMigrations(db);
    ledger=new ScheduleStore(db);workbench=new ScheduleWorkbenchStore(ledger);
    expect(workbench.draft(draft.id)).toEqual(draft);expect(workbench.record(run.runId)?.snapshot.config.prompt).toBe(content.config.prompt);
    expect(workbench.record(run.runId)?.run.status).toBe('completed');
    // Recovery of a lost 0042 watermark must neither recreate nor discard data.
    db.prepare('DELETE FROM __drizzle_migrations WHERE created_at>=?').run(bundledMigrations().find(m=>m.idx===42)!.when);
    expect(runBundledMigrations(db)).toEqual(['0042_silent_lord_tyger','0043_skill_collection_targets','0044_bot_templates','0045_bot_teams','0046_bot_work_launch','0047_bot_dynamic_plan','0048_bot_work_execution','0049_bot_admission_budget','0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order','0054_bot_native_profile_probes','0055_business_host_epochs']);
    expect(workbench.draft(draft.id)).toEqual(draft);
    expect(workbench.record(run.runId)?.snapshot.config.prompt).toBe(content.config.prompt);
    expect(workbench.existingRequest(draft.id,input.requestId,input.semantic)?.runId).toBe(run.runId);
    expect(()=>workbench.existingRequest(draft.id,input.requestId,'changed')).toThrow(/请求标识/);
    expect(ledger.list()).toEqual([original]);expect(ledger.nextDue()).toBe(next);
    expect(ledger.plan(run.run.planId)).toBeUndefined();expect(ledger.executionPlan(run.run.planId)?.enabled).toBe(false);
  }finally{db.close();rmSync(root,{recursive:true,force:true});}
});
