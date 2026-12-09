import { createHash } from 'node:crypto';
import { mkdtempSync,mkdirSync,readFileSync,writeFileSync,renameSync,existsSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test,expect } from 'vitest';
import { openDbClient } from '@main/db/client';
import { bundledMigrations,runMigrations,planMigrations } from '@main/db/migrations';
import { ProjectService } from '@main/core/projects/project-service';
import { SecretsStore } from '@main/secrets';
import { AgentStore } from '@main/core/agent/agent-store';
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const statements=[
 'CREATE TABLE research_team (id TEXT PRIMARY KEY, project_id TEXT NOT NULL UNIQUE REFERENCES projects(id))',
 'CREATE TABLE research_template (id TEXT PRIMARY KEY, current_rev INTEGER NOT NULL)',
 'CREATE TABLE research_template_rev (template_id TEXT NOT NULL REFERENCES research_template(id), rev INTEGER NOT NULL, ts TEXT NOT NULL, digest TEXT NOT NULL, PRIMARY KEY(template_id,rev), UNIQUE(template_id,digest))',
 'CREATE TABLE research_member (id TEXT PRIMARY KEY, team TEXT NOT NULL REFERENCES research_team(id), template TEXT NOT NULL REFERENCES research_template(id), active INTEGER NOT NULL DEFAULT 1, current_rev INTEGER NOT NULL)',
 'CREATE TABLE research_member_rev (member TEXT NOT NULL REFERENCES research_member(id), rev INTEGER NOT NULL, template_id TEXT NOT NULL, template_rev INTEGER NOT NULL, reviewer TEXT REFERENCES research_member(id), PRIMARY KEY(member,rev), FOREIGN KEY(template_id,template_rev) REFERENCES research_template_rev(template_id,rev))',
 'CREATE TABLE research_work (id TEXT PRIMARY KEY, team TEXT NOT NULL REFERENCES research_team(id), task TEXT NOT NULL UNIQUE REFERENCES tasks(id), member TEXT NOT NULL, member_rev INTEGER NOT NULL, memory_snapshot TEXT NOT NULL, FOREIGN KEY(member,member_rev) REFERENCES research_member_rev(member,rev))',
 'CREATE TABLE research_memory (scope TEXT NOT NULL CHECK(scope IN (\'bot\',\'team\')), owner TEXT NOT NULL, key TEXT NOT NULL, current_rev INTEGER NOT NULL, PRIMARY KEY(scope,owner,key))',
 'CREATE TABLE research_memory_rev (scope TEXT NOT NULL, owner TEXT NOT NULL, key TEXT NOT NULL, rev INTEGER NOT NULL, digest TEXT NOT NULL, ts TEXT NOT NULL, source_task TEXT NOT NULL REFERENCES tasks(id), author TEXT NOT NULL REFERENCES research_member(id), path TEXT NOT NULL, PRIMARY KEY(scope,owner,key,rev), FOREIGN KEY(scope,owner,key) REFERENCES research_memory(scope,owner,key))',
 'CREATE TABLE research_memory_pending (id TEXT PRIMARY KEY, scope TEXT NOT NULL, owner TEXT NOT NULL, key TEXT NOT NULL, base_rev INTEGER NOT NULL, rev INTEGER NOT NULL, digest TEXT NOT NULL, stage TEXT NOT NULL, final TEXT NOT NULL, source_task TEXT NOT NULL REFERENCES tasks(id), author TEXT NOT NULL REFERENCES research_member(id), approved INTEGER NOT NULL, UNIQUE(scope,owner,key))'
];
const base=()=>bundledMigrations();
const makeMigration=(sql:string,tag:string)=>({idx:base().length,tag,when:base().at(-1)!.when+1000,sql,hash:sha(sql)});
const candidate=makeMigration(statements.join('\n--> statement-breakpoint\n'),'research_only_bot_memory');
const when='2026-12-04T12:00:00+08:00';
function fixture(){
 const root=mkdtempSync(join(tmpdir(),'d13-memory-'));const location=join(root,'old.sqlite');
 let db=openDbClient(location);runMigrations(db.sqlite,base());const oldCount=base().length;
 const projects=new ProjectService(db.db,new SecretsStore(db.db,{isAvailable:()=>false,encrypt:()=>{throw Error('no secret')},decrypt:()=>{throw Error('no secret')}}));
 const p1=join(root,'p1'),p2=join(root,'p2');mkdirSync(p1);mkdirSync(p2);
 const p=projects.createProject({name:'synthetic p1',aliases:[],description:'',rulesPath:null},[{label:'root',path:p1}]);
 const q=projects.createProject({name:'synthetic p2',aliases:[],description:'',rulesPath:null},[{label:'root',path:p2}]);
 const agent=new AgentStore(db.sqlite),selection={driverId:'codex-app-server' as const,profileId:'fixture',tier:'ask'};
 const ta=agent.createTask({projectId:p.id,dirId:null,cwd:p1,title:'old A',selection}),tb=agent.createTask({projectId:p.id,dirId:null,cwd:p1,title:'old B',selection}),tc=agent.createTask({projectId:q.id,dirId:null,cwd:p2,title:'old C',selection});
 const oldTask=db.sqlite.prepare('SELECT * FROM tasks WHERE id=?').get(ta);
 const oldJournal=()=>db.sqlite.prepare('SELECT count(*) as n FROM __drizzle_migrations').get() as {n:number};
 const report:any[]=[];
 const attach=()=>{
  const applied=runMigrations(db.sqlite,[...base(),candidate]);expect(applied).toEqual([candidate.tag]);expect(db.sqlite.prepare('SELECT * FROM tasks WHERE id=?').get(ta)).toEqual(oldTask);
  expect(runMigrations(db.sqlite,[...base(),candidate])).toEqual([]);expect(()=>planMigrations(db.sqlite,base())).toThrow(/更新版本/);
  expect(db.sqlite.pragma('foreign_key_check')).toEqual([]);
  report.push({case:'real migration additive/interoperable with historical AgentTask, replay empty, old client rejected',migrations:oldCount,applied,oldTaskId:ta});
  db.sqlite.prepare('INSERT INTO research_team VALUES(?,?)').run('TP',p.id);db.sqlite.prepare('INSERT INTO research_team VALUES(?,?)').run('TQ',q.id);
  db.sqlite.prepare('INSERT INTO research_template VALUES(?,?)').run('tpl',1);db.sqlite.prepare('INSERT INTO research_template_rev VALUES(?,?,?,?)').run('tpl',1,when,sha('template-1'));
  for(const [id,team] of [['A','TP'],['B','TP'],['C','TQ']])db.sqlite.prepare('INSERT INTO research_member VALUES(?,?,?,?,?)').run(id,team,'tpl',1,1);
  for(const [id,reviewer] of [['A','B'],['B','A'],['C',null]])db.sqlite.prepare('INSERT INTO research_member_rev VALUES(?,?,?,?,?)').run(id,1,'tpl',1,reviewer);
 };
 function member(id:string){return db.sqlite.prepare('SELECT * FROM research_member WHERE id=?').get(id) as any}
 function team(id:string){return db.sqlite.prepare('SELECT * FROM research_team WHERE id=?').get(id) as any}
 function require(ok:any,msg:string){if(!ok)throw Error(msg)}
 function assertActor(actor:string,scope:string,owner:string,write:boolean,reviewApproved:boolean){
  const m=member(actor);require(m?.active===1,'inactive or unknown');
  require(scope==='bot'?owner===actor:scope==='team'&&owner===m.team,'scope denied');
  if(write&&scope==='team')require(reviewApproved,'shared proposal not approved');
  return m;
 }
 function sourceCheck(actor:string,task:string){
  const m=member(actor);const t=db.sqlite.prepare('SELECT project_id FROM tasks WHERE id=?').get(task) as any;
  require(t?.project_id===team(m.team).project_id,'invalid task source project');
 }
 function current(scope:string,owner:string,key:string){return (db.sqlite.prepare('SELECT current_rev FROM research_memory WHERE scope=? AND owner=? AND key=?').get(scope,owner,key) as any)?.current_rev??0}
 const memoryRoot=join(root,'.will','research-memory');mkdirSync(memoryRoot,{recursive:true});
 function prepare(actor:string,scope:string,owner:string,key:string,body:string,sourceTask:string,approved:boolean,baseRev:number){
  assertActor(actor,scope,owner,true,approved);sourceCheck(actor,sourceTask);require(current(scope,owner,key)===baseRev,'stale revision');
  // candidate bounded logical keys only. No arbitrary path or executable content.
  require(/^[\w-]+$/.test(key)&&/^[\w-]+$/.test(owner),'bad logical key');
  const id=[scope,owner,key,baseRev+1].join('-'),stage=join(memoryRoot,id+'.stage'),final=join(memoryRoot,id+'.json'),digest=sha(body);
  const existing=db.sqlite.prepare('SELECT * FROM research_memory_pending WHERE scope=? AND owner=? AND key=?').get(scope,owner,key) as any;
  require(!existing,'pending proposal already exists');
  db.sqlite.prepare('INSERT INTO research_memory_pending VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,scope,owner,key,baseRev,baseRev+1,digest,stage,final,sourceTask,actor,1);
  writeFileSync(stage,body,{flag:'wx'});return{id,stage,final,digest};
 }
 function activate(id:string,afterRename=false){
  const j=db.sqlite.prepare('SELECT * FROM research_memory_pending WHERE id=?').get(id) as any;
  require(j?.approved===1,'missing approved proposal');assertActor(j.author,j.scope,j.owner,true,true);sourceCheck(j.author,j.source_task);
  require(current(j.scope,j.owner,j.key)===j.base_rev,'stale revision');
  if(!existsSync(j.final)){require(existsSync(j.stage)&&sha(readFileSync(j.stage))===j.digest,'staged digest mismatch');renameSync(j.stage,j.final)}
  require(sha(readFileSync(j.final))===j.digest,'sealed digest mismatch');
  // fault injection: rename succeeded but current DB pointer has not switched.
  if(afterRename)throw Error('simulated stop between rename and DB activate');
  db.sqlite.transaction(()=>{
   require(current(j.scope,j.owner,j.key)===j.base_rev,'stale under transaction');
   db.sqlite.prepare('INSERT OR IGNORE INTO research_memory(scope,owner,key,current_rev) VALUES(?,?,?,?)').run(j.scope,j.owner,j.key,0);
   db.sqlite.prepare('INSERT INTO research_memory_rev VALUES(?,?,?,?,?,?,?,?,?)').run(j.scope,j.owner,j.key,j.rev,j.digest,when,j.source_task,j.author,j.final);
   db.sqlite.prepare('UPDATE research_memory SET current_rev=? WHERE scope=? AND owner=? AND key=?').run(j.rev,j.scope,j.owner,j.key);
   db.sqlite.prepare('DELETE FROM research_memory_pending WHERE id=?').run(id);
  })();
 }
 function read(actor:string,scope:string,owner:string,key:string,rev?:number){
  assertActor(actor,scope,owner,false,false);
  const r=db.sqlite.prepare('SELECT * FROM research_memory_rev WHERE scope=? AND owner=? AND key=? AND rev=?').get(scope,owner,key,rev??current(scope,owner,key)) as any;
  require(r,'missing record');const content=readFileSync(r.path,'utf8');
  require(sha(content)===r.digest,'memory integrity mismatch');return{content,digest:r.digest,rev:r.rev,sourceTask:r.source_task,scope,owner,key};
 }
 function saveTemplate(content:string){
  return db.sqlite.transaction(()=>{
   const r=db.sqlite.prepare('SELECT * FROM research_template WHERE id=?').get('tpl') as any;
   const prior=db.sqlite.prepare('SELECT rev FROM research_template_rev WHERE template_id=? AND digest=?').get('tpl',sha(content)) as any;
   if(prior?.rev===r.current_rev)return r.current_rev;
   const rev=r.current_rev+1;db.sqlite.prepare('INSERT INTO research_template_rev VALUES(?,?,?,?)').run('tpl',rev,when,sha(content));db.sqlite.prepare('UPDATE research_template SET current_rev=? WHERE id=?').run(rev,'tpl');return rev;
  })();
 }
 function upgradeMember(id:string,expectedMemberRev:number,expectedTemplateRev:number){
  return db.sqlite.transaction(()=>{
   const m=member(id);const base=db.sqlite.prepare('SELECT * FROM research_member_rev WHERE member=? AND rev=?').get(id,m.current_rev) as any;
   const t=db.sqlite.prepare('SELECT current_rev FROM research_template WHERE id=?').get(m.template) as any;
   require(m.current_rev===expectedMemberRev&&t.current_rev===expectedTemplateRev,'upgrade preview drift');
   const rev=m.current_rev+1;db.sqlite.prepare('INSERT INTO research_member_rev VALUES(?,?,?,?,?)').run(id,rev,m.template,t.current_rev,base.reviewer);
   db.sqlite.prepare('UPDATE research_member SET current_rev=? WHERE id=?').run(rev,id);return rev;
  })();
 }
 return {root,location,get db(){return db},oldCount,oldTask,oldJournal,report,attach,prepare,activate,read,current,member,team,saveTemplate,upgradeMember,ta,tb,tc,reopen(){db.close();db=openDbClient(location)},close(){db.close();rmSync(root,{recursive:true,force:true})}};
}

test('D13 real migration rollback leaves existing task and old journal intact; additive schema is candidate only',()=>{
 const f=fixture();
 try{
  const invalid=makeMigration(statements[0]+'\n--> statement-breakpoint\ninvalid statement','research_rollback');
  expect(()=>runMigrations(f.db.sqlite,[...base(),invalid])).toThrow();
  expect(f.oldJournal().n).toBe(f.oldCount);
  expect(f.db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='research_team'").get()).toBeUndefined();
  expect(f.db.sqlite.prepare('SELECT * FROM tasks WHERE id=?').get(f.ta)).toEqual(f.oldTask);
  f.attach();
  expect(f.db.sqlite.pragma('integrity_check',{simple:true})).toBe('ok');
  console.info('D13_MIGRATION_FACTS',JSON.stringify(f.report));
 }finally{f.close()}
});

test('D13 memory scopes, source, approved shared entries, immutable run snapshot, upgrade and verified restart',()=>{
 const f=fixture();const facts:any[]=[];
 try{
  f.attach();
  const a=f.prepare('A','bot','A','pref','A private preference marker',f.ta,false,0);f.activate(a.id);
  const b=f.prepare('B','bot','B','pref','B other private preference',f.tb,false,0);f.activate(b.id);
  const c=f.prepare('C','bot','C','pref','C project private preference',f.tc,false,0);f.activate(c.id);
  expect(()=>f.read('B','bot','A','pref')).toThrow('scope denied');
  expect(()=>f.read('C','bot','A','pref')).toThrow('scope denied');
  expect(()=>f.prepare('A','bot','B','wrong','cannot write',f.ta,false,0)).toThrow('scope denied');
  expect(()=>f.prepare('A','bot','A','source','wrong source project',f.tc,false,0)).toThrow('invalid task source project');
  facts.push({case:'same template distinct private scope, cross project/actor/write/source denied'});
  expect(()=>f.prepare('A','team','TP','rule','unapproved note',f.ta,false,0)).toThrow('shared proposal not approved');
  const shared=f.prepare('A','team','TP','rule','shared project decision v1',f.ta,true,0);f.activate(shared.id);
  const oldA=f.read('A','bot','A','pref'),oldTeam=f.read('A','team','TP','rule');
  expect(f.read('B','team','TP','rule').digest).toBe(oldTeam.digest);
  expect(()=>f.read('C','team','TP','rule')).toThrow('scope denied');
  facts.push({case:'approved team scope seen by A and B, C denied, unapproved proposal denied'});
  // Frozen run context stores immutable references to exact memory content; no model output used for access decisions.
  f.db.sqlite.prepare('INSERT INTO research_work VALUES(?,?,?,?,?,?)').run('work-old','TP',f.ta,'A',1,JSON.stringify([oldA,oldTeam].map(x=>({scope:x.scope,owner:x.owner,key:x.key,rev:x.rev,digest:x.digest}))));
  expect(f.saveTemplate('template-2')).toBe(2);expect(f.saveTemplate('template-3')).toBe(3);expect(f.saveTemplate('template-3')).toBe(3);
  expect(f.member('A').current_rev).toBe(1);
  expect(()=>f.upgradeMember('A',1,2)).toThrow('preview drift');
  expect(f.upgradeMember('A',1,3)).toBe(2);
  expect((f.db.sqlite.prepare('SELECT reviewer FROM research_member_rev WHERE member=? AND rev=?').get('A',2) as any).reviewer).toBe('B');
  expect(f.read('A','bot','A','pref')).toEqual(oldA);
  expect(f.member('B').current_rev).toBe(1);expect(f.member('C').current_rev).toBe(1);
  facts.push({case:'same second incremental template rev; explicit upgrade retains A private memory/B relationship, old work rev frozen'});
  const next=f.prepare('A','bot','A','pref','A updated preference v2',f.ta,false,1);
  expect(()=>f.activate(next.id,true)).toThrow('simulated stop');
  // Real DB close/reopen; old visible before verify/activate. Forward only independently authorized pending digest.
  f.reopen();expect(f.read('A','bot','A','pref')).toEqual(oldA);
  expect(f.current('bot','A','pref')).toBe(1);f.activate(next.id);
  expect(f.read('A','bot','A','pref').rev).toBe(2);expect(f.read('A','bot','A','pref',1)).toEqual(oldA);
  expect(()=>f.prepare('A','bot','A','pref','stale concurrent update',f.ta,false,1)).toThrow('stale revision');
  facts.push({case:'rename-before-commit fault; real DB reopen; verify pending hash and restore old then activate; old revision remains'});
  const change=f.prepare('B','team','TP','rule','shared project decision v2',f.tb,true,1);f.activate(change.id);
  expect(f.read('A','team','TP','rule').rev).toBe(2);
  const frozen=JSON.parse((f.db.sqlite.prepare('SELECT memory_snapshot FROM research_work WHERE id=?').get('work-old') as any).memory_snapshot);
  expect(f.read('A','bot','A','pref',frozen[0].rev).digest).toBe(frozen[0].digest);
  expect(f.read('A','team','TP','rule',frozen[1].rev).digest).toBe(frozen[1].digest);
  expect((f.db.sqlite.prepare('SELECT member_rev FROM research_work WHERE id=?').get('work-old') as any).member_rev).toBe(1);
  facts.push({case:'new shared memory available only future context; frozen work retains original private + team digests'});
  const corrupt=f.prepare('A','bot','A','pref','good bytes',f.ta,false,2);writeFileSync(corrupt.stage,'corrupt bytes');
  expect(()=>f.activate(corrupt.id)).toThrow('digest mismatch');expect(f.current('bot','A','pref')).toBe(2);
  f.db.sqlite.prepare('UPDATE research_member SET active=0 WHERE id=?').run('B');
  expect(()=>f.read('B','team','TP','rule')).toThrow('inactive');
  expect(()=>f.prepare('B','team','TP','rule','revoked write',f.tb,true,2)).toThrow('inactive');
  expect(f.read('A','team','TP','rule').content).toBe('shared project decision v2');
  facts.push({case:'corrupt pending version refused; revoke B current read/write; no effect on A'});
  expect(f.db.sqlite.pragma('foreign_key_check')).toEqual([]);
  expect(f.db.sqlite.pragma('integrity_check',{simple:true})).toBe('ok');
  console.info('D13_MEMORY_FACTS',JSON.stringify({facts,oldTaskIds:[f.ta,f.tb,f.tc],realDbReopened:true,integrity:'ok',boundary:'candidate schema, in-process logical scope/approval not production ACL or OS sandbox; real SQLite migrations+existing AgentTask and actual independent files'}));
  writeFileSync('/tmp/d13-memory/results.json',JSON.stringify({facts,realDbReopened:true,integrity:'ok',boundary:'candidate schema and policy; real migration and actual files, no production Bot/ACL/model'},null,2)+'\n');
 }finally{f.close()}
});
