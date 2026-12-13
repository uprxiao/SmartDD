import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {root,bundle,verifyPackage,ownPrivate,within,cliString,approvedCli,fileSha,sha} from './guards.mjs';
import {expression} from './geometry.mjs';
import {queries,snapshot,classifySpontaneous} from './observe.mjs';
import {project} from './seed.mjs';

const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const ownJson=path=>readJson(ownPrivate(path,true));
const sqliteMigrations=source=>{
  const db=new DatabaseSync(':memory:');
  const drizzle=join(source,'drizzle');
  const list=readJson(join(drizzle,'meta/_journal.json')).entries;
  for(const {tag} of list){
    const sql=readFileSync(join(drizzle,tag+'.sql'),'utf8');
    db.exec(sql);
  }
  return {db,count:list.length};
};
export async function check({source,expressions}){
  const fixture=project('offline-with-c');
  assert.throws(()=>ownPrivate('/private/tmp/willyou-parent-delivery-real.pidp0wl2/proof',false));
  assert.throws(()=>within(root+'/../willyou-parent-delivery-real.pidp0wl2',root,false));
  assert.throws(()=>ownPrivate(join(root,'node_modules'),false));
  assert.throws(()=>verifyPackage('/private/tmp/willyou-parent-delivery-build.7jq79w9_'));
  assert.throws(()=>cliString('/unbound-daily-profile'));
  assert.equal(cliString(approvedCli),approvedCli);
  for(const f of expressions)new Script(expression(f));
  const {db,count}=sqliteMigrations(source);
  try{
    const statements=Object.entries(queries);
    for(const [,sql] of statements)db.prepare(sql).all(...(sql.includes('?')?[randomUUID()]:[]));
    const bad={runId:randomUUID(),workId:randomUUID(),projectId:randomUUID(),teamId:randomUUID()};
    assert.throws(()=>snapshot((name,params)=>db.prepare(queries[name]).all(...params),bad),/only actual original Work/);
    const sqlId=randomUUID();
    db.exec('PRAGMA foreign_keys=OFF');
    db.prepare(`INSERT INTO bot_work_runs
      (id,work_id,project_id,team_id,launch_id,launch_receipt_id,confirmation_id,requirement_revision_id,requirement_digest,snapshot_id,
       current_plan_revision_id,current_plan_digest,state,version,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
       .run(bad.runId,bad.workId,bad.projectId,bad.teamId,sqlId,sqlId,sqlId,sqlId,'a'.repeat(64),sqlId,sqlId,'a'.repeat(64),'running',1,1);
    const observed=snapshot((name,params)=>db.prepare(queries[name]).all(...params),bad);
    assert.deepEqual(observed.handoffs,[]);assert.deepEqual(observed.results,[]);assert.equal(observed.work.id,bad.runId);
    assert.throws(()=>snapshot((name,params)=>db.prepare(queries[name]).all(...params),{...bad,projectId:randomUUID()}));
    const wrong={row:{item_id:randomUUID(),task_id:randomUUID(),turn_id:randomUUID(),run_id:randomUUID(),terminal_state:'failed'},
      body:{name:'wy_work_input',input:{ref:'artifact:'+randomUUID()},output:'旧版不允许'},bodyDigest:sha('control ignores missing exact actual bindings')};
    assert.deepEqual(classifySpontaneous({attempts:[],versions:[]},[wrong]),[]);
    const a={node_key:'independent-review',id:randomUUID(),member_id:randomUUID(),agent_task_id:wrong.row.task_id,agent_turn_id:wrong.row.turn_id,
      agent_run_id:wrong.row.run_id};
    const matching={id:wrong.body.input.ref.slice(9),node_key:'intake-note',ref:{versionId:wrong.body.input.ref.slice(9)}};
    assert.deepEqual(classifySpontaneous({attempts:[a],versions:[matching]},[{...wrong,body:{...wrong.body,output:'普通结果'}}]),[]);
    const positive=classifySpontaneous({attempts:[a],versions:[matching]},[wrong]);
    assert.equal(positive.length,1);
    assert.equal(positive[0].nativeWriteDenialProven,false);
    return console.log(JSON.stringify({status:'offline-ready',baseline:bundle,pathGuards:6,sqliteMigrations:count,
      exactSnapshotQueries:statements.length,compiledExpressions:expressions.length,behavioralControls:6,fixture,actualAppStarted:false}));
  }finally{db.close();}
}
export async function verifyClosed({mark,build,nativeIdentity}){
  const m=ownJson(mark);assert.deepEqual(m.build,build);assert(mark===join(root,'i330-'+m.tag+'.json'));
  assert(m.runtime.startsWith(join(root,'runtime-'+m.tag+'.')));ownPrivate(m.runtime,false);
  const current=ownJson(join(m.runtime,'evidence/owned-app-result.json'));
  assert.deepEqual(current.build,build);assert.equal(current.runtime,m.runtime);
  assert.equal(current.normalClosure,join(m.runtime,'evidence/actual-original-normal-closure.json'));
  const cl=ownJson(current.normalClosure);assert.equal(fileSha(current.normalClosure),current.normalClosureSha256);
  assert.deepEqual(cl.build,build);assert.equal(cl.runtime,m.runtime);
  const db=ownPrivate(join(m.runtime,'userData/smartdd.db'),true);assert.equal(db,cl.dbFile);assert.equal(cl.userData,join(m.runtime,'userData'));
  assert.deepEqual(cl.cleanup.exit,{pid:current.owned.identity.pid,code:0,signal:null});
  assert.equal(cl.cleanup.quitAcknowledged,true);
  assert.equal(nativeIdentity(cl.cleanup.exit.pid).state,'stopped');
  assert(Object.keys(cl.cleanup.ports).length>=2&&Object.values(cl.cleanup.ports).every(s=>s==='ECONNREFUSED'));
  assert(cl.cleanup.stoppedNative.every(p=>p.after.state==='stopped'));
  assert(['-wal','-shm','-journal'].every(suffix=>!existsSync(db+suffix)));
  const st=statSync(db);assert.deepEqual({device:st.dev,inode:st.ino},cl.dataIdentity);assert.equal(fileSha(db),cl.databaseSha256);
  assert.deepEqual(project(m.tag),cl.fixtureUnchanged);
  const value=JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json',pathToFileURL(db).href+'?mode=ro&immutable=1','PRAGMA quick_check'],
    {encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',HOME:m.runtime,LC_ALL:'C'}}));
  assert.deepEqual(value,[{quick_check:'ok'}]);
  return {status:'verified-closed-original',exit:cl.cleanup.exit,activity:cl.activity,dbHash:cl.databaseSha256,
    sourceClosures:{caseA085:current.outcomes?.a085??false,caseA026:current.outcomes?.a026??false},formalComplete:false};
}
