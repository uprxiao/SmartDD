import {afterEach,describe,expect,it} from 'vitest';
import Database from 'better-sqlite3';
import {randomUUID} from 'node:crypto';
import {runBundledMigrations} from '@main/db/migrations';
import {newScheduleConfig,type ScheduleRunState} from '@shared/schedule';
import {scheduleHistoryQuerySchema} from '@shared/schedule-history';
import {ScheduleStore} from './store';
import {ScheduleWorkbenchStore} from './workbench-store';
import {queryScheduleHistory} from './run-history';

const instances:Database.Database[]=[];
afterEach(()=>instances.splice(0).forEach(db=>db.close()));
const NOW=Date.UTC(2026,10,30,12);
function make(){
  const db=new Database(':memory:');instances.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const ledger=new ScheduleStore(db),workbench=new ScheduleWorkbenchStore(ledger);
  const config={...newScheduleConfig(),title:'同名计划',prompt:'# 冻结提示词',profileId:'fixture'};
  const planInput={config,schedule:{type:'interval' as const,minutes:60,zone:'UTC'},grace:60 as const,enabled:false};
  const plan=(title='同名计划',projectId:string|null=null)=>ledger.save({...planInput,config:{...config,title,projectId,dirId:projectId?'fixture-dir':null}},NOW-3600000);
  const manual=(p:ReturnType<typeof plan>,time:number,status:ScheduleRunState='completed')=>{
    const claim=ledger.claim(p.id,{now:time,expected:p.revision,trigger:'manual',requestId:randomUUID()});
    if(!('run'in claim))throw Error(claim.kind);
    if(status==='running'||status==='waiting'||status==='unknown'){ledger.begin(claim.run.id,time+1000);ledger.setRunningState(claim.run.id,status);}
    else if(status!=='claimed'){if(status!=='skipped')ledger.begin(claim.run.id,time+1000);ledger.finish(claim.run.id,status as 'completed'|'partial'|'failed'|'skipped'|'stopped',time+2000);}
    return claim.run.id;
  };
  const draft=(p?:ReturnType<typeof plan>)=>workbench.save({...planInput,...(p?{basePlanId:p.id,baseRevision:p.revision,config:p.config,schedule:p.schedule}:{} )},NOW);
  const internal=(d:ReturnType<typeof draft>,kind:'trial'|'optimization',time:number,status:'completed'|'partial'|'failed'='completed')=>{
    const r=workbench.start({draftId:d.id,revision:d.revision,requestId:randomUUID(),kind,signature:'fixture-signature',runtimeConfig:{...d.config,destination:'new',boundTask:null},grace:60,environment:kind==='trial'?'directory':undefined,semantic:'fixture'},time);
    ledger.begin(r.runId,time+1000);ledger.finish(r.runId,status,time+2000);return r.runId;
  };
  return {db,ledger,workbench,planInput,plan,manual,draft,internal,query:(input:Parameters<typeof queryScheduleHistory>[1]={})=>queryScheduleHistory(db,input)};
}

describe('read-only schedule run history',()=>{
  it('T02/T03/T05 keeps formal, immediate and trial distinct, uses IDs despite same names, excludes optimization and links published drafts',()=>{
    const f=make(),a=f.plan(),b=f.plan();
    const ar=f.manual(a,NOW),br=f.manual(b,NOW+1),ad=f.draft(a),at=f.internal(ad,'trial',NOW+2),opt=f.internal(ad,'optimization',NOW+3);
    const un=f.draft(),ut=f.internal(un,'trial',NOW+4);
    const scheduled=f.ledger.save({...f.planInput,enabled:true},NOW-3600000);
    const s=f.ledger.claim(scheduled.id,{now:NOW,expected:scheduled.revision,trigger:'scheduled'});
    expect(s.kind).toBe('claimed');
    const sr='run'in s?s.run.id:'';
    f.ledger.finish(sr,'completed',NOW+1);
    const global=f.query();expect(global.rows.map(r=>r.runId)).not.toContain(opt);
    expect(global.total).toBe(5);expect(global.rows.find(r=>r.runId===ut)).toMatchObject({planId:null,trigger:'trial',snapshotTitle:'同名计划'});
    expect(f.query({planId:a.id}).rows.map(r=>r.runId)).toEqual([at,ar]);
    expect(f.query({planId:b.id}).rows.map(r=>r.runId)).toEqual([br]);
    expect(f.query({trigger:'scheduled'}).rows.map(r=>r.runId)).toEqual([sr]);
    expect(f.query({planId:null}).rows.map(r=>r.runId)).toEqual([ut]);
    expect(f.ledger.history(a.id).map(r=>r.id)).toEqual([ar]);expect(f.ledger.history(b.id).map(r=>r.id)).toEqual([br]);expect(f.ledger.history(a.id)).not.toContainEqual(expect.objectContaining({trigger:'trial'}));
    const published=f.workbench.publish(un.id,un.revision,ut,d=>f.ledger.save({config:d.config,schedule:d.schedule,grace:d.grace,enabled:false},NOW+5));
    expect(f.query({planId:published.id}).rows.map(r=>r.runId)).toEqual([ut]);expect(f.query({planId:null}).total).toBe(0);expect(f.ledger.history(published.id)).toEqual([]);
    const renamed=f.ledger.save({...f.planInput,id:a.id,revision:a.revision,config:{...a.config,title:'更名计划'}},NOW+10);
    expect(f.query({planId:renamed.id}).rows.every(r=>r.planName==='更名计划'&&r.snapshotTitle==='同名计划')).toBe(true);
    expect(f.query({query:'更名'}).rows.map(r=>r.planId)).toEqual([a.id,a.id]);
    expect(f.query({query:'同名'}).rows.map(r=>r.runId)).toEqual(expect.arrayContaining([ar,at]));
    expect(f.workbench.record(at)?.snapshot.config.prompt).toBe('# 冻结提示词');
  });
  it('T06/T08 applies filters before paging, stable descending order, and explicit inclusive/exclusive time bounds',()=>{
    const f=make(),projectId=randomUUID(),p=f.plan('Alpha',projectId),q=f.plan('Beta');
    f.db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'项目甲',NOW,NOW);
    const ids:string[]=[];
    for(let i=0;i<57;i++)ids.push(f.manual(p,NOW+i*3000,i%2?'partial':'completed'));
    const other=f.manual(q,NOW+999999,'waiting');
    const first=f.query(),second=f.query({page:2});
    expect(first).toMatchObject({page:1,pageSize:50,total:58});expect(first.rows).toHaveLength(50);expect(first.rows[0].runId).toBe(other);
    expect(second.rows).toHaveLength(8);expect(new Set([...first.rows,...second.rows].map(r=>r.runId)).size).toBe(58);
    expect(first.rows.slice(1).map(r=>r.runId)).toEqual(ids.slice(8).reverse());
    expect(f.query({projectId,query:'项目甲',status:'partial',trigger:'manual'}).total).toBe(28);
    expect(f.query({status:'waiting',projectId:null}).rows.map(r=>r.runId)).toEqual([other]);
    expect(f.query({query:'aLpHa',from:NOW+3000+1000,to:NOW+6000+1000}).rows.map(r=>r.runId)).toEqual([ids[1]]);
    expect(f.query({query:'%_'}).total).toBe(0);
    expect(f.query({page:3}).rows).toEqual([]);
    expect(()=>f.query({from:NOW,to:NOW})).toThrow();
    expect(()=>scheduleHistoryQuerySchema.parse({pageSize:101})).toThrow();
    expect(()=>scheduleHistoryQuerySchema.parse({trigger:'optimization'})).toThrow();
  });
  it('T09/T10/T12 never writes the ledger, ignores notification delivery, and retained archived plans remain queryable',()=>{
    const f=make(),p=f.plan('归档与通知'),d=f.draft(p),id=f.manual(p,NOW),trial=f.internal(d,'trial',NOW+4000,'failed');
    f.db.prepare('INSERT INTO schedule_notification_events(key,plan_id,run_id,status,created_at) VALUES(?,?,?,?,?)').run('receipt',p.id,id,'completed',NOW);
    const before=f.db.prepare('SELECT * FROM schedule_occurrences ORDER BY id').all();
    const initial=f.query();f.db.prepare("DELETE FROM schedule_notification_events WHERE key='receipt'").run();
    expect(f.query()).toEqual(initial);
    f.ledger.archive(p.id,p.revision,NOW+5000);expect(f.query({planId:p.id}).rows.map(r=>r.runId)).toEqual([trial,id]);
    expect(f.ledger.history(p.id).map(r=>r.id)).toEqual([id]);expect(f.db.prepare('SELECT * FROM schedule_occurrences ORDER BY id').all()).toEqual(before);
    expect(f.ledger.plan(f.workbench.record(trial)!.run.planId)).toBeUndefined();expect(f.ledger.executionPlan(f.workbench.record(trial)!.run.planId)?.enabled).toBe(false);
  });
});
