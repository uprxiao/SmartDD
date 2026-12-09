import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,realpathSync,rmSync,renameSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {it,expect,vi} from 'vitest';
import {ResourceStore} from '@main/core/applications/resource-store';
import {acquireDatabaseAccess,type DatabaseAccessLease} from '@main/db/database-access-gate';
import {MigrationJournals} from '@main/db/migration-journal';
import {coordinateMigrations} from '@main/db/migration-coordinator';
import {assertNoForeignDatabaseHolders} from '@main/db/database-holder-preflight';
import {bundledMigrations,runMigrations,planMigrations} from '@main/db/migrations';
import {ProjectService} from '@main/core/projects/project-service';
import {SecretsStore} from '@main/secrets';
import {AgentStore} from '@main/core/agent/agent-store';
import * as schema from '@main/db/schema';
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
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

it('D14 actual maintenance gate+verified backup+precommit and committed recovery for D13 candidate migration, real project path move',async()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'d14-maintenance-'))),loc=join(root,'smartdd.db'),projectRoot=join(root,'project-old'),newRoot=join(root,'project-new');mkdirSync(projectRoot);
 let db=new Database(loc),lease:DatabaseAccessLease|undefined;const facts:any[]=[];
 const emit=(test:string,detail:any)=>facts.push({test,detail});
 const reopen=()=>{db.close();db=new Database(loc);db.pragma('foreign_keys=ON');db.pragma('journal_mode=WAL');};
 const business=()=>{const orm=drizzle(db,{schema});return new ProjectService(orm,new SecretsStore(orm,{isAvailable:()=>false,encrypt:()=>{throw Error('no secret')},decrypt:()=>{throw Error('no secret')}}));};
 const store=()=>new ResourceStore(db,root);
 const migration=[...base(),candidate];
 const go=(checks=async()=>{})=>coordinateMigrations({store:store(),lease:lease!,migrations:migration,buildId:'D14-candidate-'+candidate.hash.slice(0,12),assertNoForeignHolders:async()=>{await assertNoForeignDatabaseHolders(loc);await checks();}});
 try{
  db.pragma('foreign_keys=ON');db.pragma('journal_mode=WAL');runMigrations(db,base());const projects=business();const p=projects.createProject({name:'fixture',aliases:[],description:'',rulesPath:null},[{label:'root',path:projectRoot}]);const ag=new AgentStore(db);const task=ag.createTask({projectId:p.id,dirId:p.dirs[0].id,cwd:projectRoot,title:'history',selection:{driverId:'codex-app-server',profileId:'fixture',tier:'ask'}});const old=db.prepare('SELECT * FROM tasks WHERE id=?').get(task);
  const normal=await acquireDatabaseAccess(root,'shared');try{await expect(acquireDatabaseAccess(root,'maintenance',{timeoutMs:120})).rejects.toThrow('仍有宿主');}finally{normal.release();}
  lease=await acquireDatabaseAccess(root,'maintenance');await expect(acquireDatabaseAccess(root,'shared',{timeoutMs:120})).rejects.toThrow('仍有宿主');emit('actual maintenance excludes ordinary access',{blockedBothDirections:true});
  let calls=0;await expect(go(async()=>{if(++calls===2)throw Error('D14 precommit interrupt');})).rejects.toThrow('D14 precommit interrupt');
  const j=new MigrationJournals(store(),lease).list()[0];expect(j.state).toBe('backed-up');expect(planMigrations(db,migration).pending).toHaveLength(1);const backup=join(root,'backups/m10',j.backup!.operationId,'smartdd.db');expect(sha(readFileSync(backup))).toBe(j.backup!.sha256);const copy=new Database(backup,{readonly:true});try{expect(copy.pragma('integrity_check',{simple:true})).toBe('ok');expect(copy.prepare('SELECT * FROM tasks WHERE id=?').get(task)).toEqual(old);expect(planMigrations(copy,base()).pending).toEqual([]);}finally{copy.close();}
  emit('real verified backup and precommit interrupt',{operation:j.operationId,backupSHA:j.backup!.sha256,priorMigrations:base().length,oldTaskPreserved:true});
  lease.release();lease=undefined;reopen();lease=await acquireDatabaseAccess(root,'maintenance');const original=MigrationJournals.prototype.completeFromDatabase;vi.spyOn(MigrationJournals.prototype,'completeFromDatabase').mockImplementationOnce(()=>{throw Error('D14 committed mirror interrupt')}).mockImplementation(original);
  await expect(go()).rejects.toThrow('D14 committed mirror interrupt');expect(planMigrations(db,migration).pending).toEqual([]);expect(db.prepare('SELECT maintenance_state FROM capability_store_state').get()).toEqual({maintenance_state:'pending'});db.exec("INSERT INTO research_template VALUES('retained-after-commit',1)");
  lease.release();lease=undefined;reopen();lease=await acquireDatabaseAccess(root,'maintenance');expect(await go()).toEqual([]);expect(new MigrationJournals(store(),lease).list()).toHaveLength(1);expect(new MigrationJournals(store(),lease).read(j.operationId).state).toBe('complete');expect(db.prepare('SELECT * FROM research_template').get()).toEqual({id:'retained-after-commit',current_rev:1});expect(()=>planMigrations(db,base())).toThrow('更新版本');expect(db.prepare('SELECT * FROM tasks WHERE id=?').get(task)).toEqual(old);emit('actual committed mirror recovery no replay',{sameOperation:true,preservedPostCommit:true,oldClientRejected:true});
  db.prepare('INSERT INTO research_team VALUES(?,?)').run('team-id',p.id);const memoryRoot=join(root,'host-memory',p.id);mkdirSync(memoryRoot,{recursive:true});writeFileSync(join(memoryRoot,'record.json'),'synthetic private memory');renameSync(projectRoot,newRoot);const moved=business().updateDir(p.dirs[0].id,{label:'moved',path:newRoot});expect(moved.path).toBe(newRoot);expect(business().getProject(p.id).dirs[0].id).toBe(p.dirs[0].id);expect(db.prepare('SELECT project_id FROM research_team WHERE id=?').get('team-id')).toEqual({project_id:p.id});expect(readFileSync(join(memoryRoot,'record.json'),'utf8')).toBe('synthetic private memory');expect(db.prepare('SELECT * FROM tasks WHERE id=?').get(task)).toEqual(old);expect(db.pragma('foreign_key_check')).toEqual([]);expect(db.pragma('integrity_check',{simple:true})).toBe('ok');emit('real project directory move retains IDs/history; candidate host memory independent of checkout',{projectId:p.id,dirId:moved.id,historyPathNotRewritten:true,integrity:'ok'});
  writeFileSync('/tmp/d14-root/evidence/migration-results.json',JSON.stringify({facts,boundary:'existing real maintenance gate, migration coordinator, verified backup, SQLite, ProjectService and AgentStore; test-only candidate DDL, interruptions via controlled exceptions, not final product migration'},null,2)+'\n');
 }finally{vi.restoreAllMocks();db.close();lease?.release();rmSync(root,{recursive:true,force:true});}
});
