import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect,it } from 'vitest';
import type { Runner } from '@shared/types';
import { runBundledMigrations } from '@main/db/migrations';
import * as schema from '@main/db/schema';
import { CapabilityRegistryService, type CapabilityScanContext } from '@main/core/capabilities/capability-registry';
import { SkillProjectionService } from '@main/core/capabilities/skill-projection';

const sha=(b:string|Buffer)=>createHash('sha256').update(b).digest('hex');
const file=(path:string,content:string|Buffer)=>{mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);return path;};
type F={path:string,sha256:string,bytes:string};
const pkg=(dir:string):F[]=> {
 const scan=(base:string,rel=''):F[]=>readdirSync(base,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(x=>{
   const p=join(base,x.name),r=join(rel,x.name);if(x.isDirectory())return scan(p,r);
   if(!x.isFile())throw Error('non-regular package entry');
   const b=readFileSync(p);return[{path:r,sha256:sha(b),bytes:b.toString('base64')}];
 });
 return scan(dir);
};
const pkgDigest=(files:F[])=>sha(JSON.stringify(files.map(x=>[x.path,x.sha256])));
interface Binding {id:string;name:string;version:string;digest:string;conditional:boolean;reason?:string}
interface Intent {attempt:string;bot:string;revision:number;runner:Runner;bindings:Binding[]}
const ledgerDdl=()=>{
 return `CREATE TABLE IF NOT EXISTS d13_attempt(attempt TEXT PRIMARY KEY,bot TEXT NOT NULL,revision INTEGER NOT NULL,runner TEXT NOT NULL,intent_digest TEXT NOT NULL,binding_digest TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS d13_binding(attempt TEXT NOT NULL REFERENCES d13_attempt(attempt),source_id TEXT NOT NULL,name TEXT NOT NULL,version TEXT NOT NULL,digest TEXT NOT NULL,conditional INTEGER NOT NULL,reason TEXT,bytes_json TEXT NOT NULL,PRIMARY KEY(attempt,source_id),UNIQUE(attempt,name));`;
};
it('D13 candidate: real registry selection plus frozen attempt bytes and actual private projections',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'d13-skill-bridge-')));
 const sourceHome=join(root,'source-home'),project=join(root,'project'),dbPath=join(root,'fixture.sqlite');
 mkdirSync(project,{recursive:true});let sqlite=new Database(dbPath);let scoped:Database.Database[]=[];
 const results:any[]=[];
 const assertObs=(label:string,detail:any)=>results.push({label,detail,pass:true});
 try{
  sqlite.pragma('foreign_keys=ON');
  const migrations=runBundledMigrations(sqlite);
  expect(migrations.length).toBeGreaterThanOrEqual(43);
  sqlite.exec(ledgerDdl());
  const context:CapabilityScanContext={runner:'claude',home:sourceHome,stateRoot:join(sourceHome,'.claude'),cwd:project,projectRoot:project,path:''};
  let contexts=[context];
  const db=drizzle(sqlite,{schema});let registry=new CapabilityRegistryService(db,()=>contexts);
  const src=(name:string,text='fixture V1')=>{
    const d=join(sourceHome,'.claude/skills',name);
    return file(join(d,'SKILL.md'),`---\nname: ${name}\ndescription: isolated ordinary workflow fixture\n---\n${text}\n`);
  };
  const a=src('producer'),b=src('reviewer'),c=src('conditional-fix'),u=src('unselected');
  file(join(dirname(a),'reference.md'),'ordinary test contract V1\n');
  registry.scan();registry.adoptAll();
  const selected=()=>registry.selected(project).filter(x=>x.kind==='skill');
  expect(selected().map(x=>x.name).sort()).toEqual(['conditional-fix','producer','reviewer','unselected']);
  // Direct real service has no per-attempt method allowlist. Exercise this baseline
  // in a private projection scope only, not a real Bot.
  const nativeWhole=new SkillProjectionService(db,registry).prepare({runner:'antigravity',home:join(root,'baseline-home'),stateRoot:join(root,'baseline-home/.gemini'),cwd:project,runRoot:join(root,'baseline-run'),nativeLogin:false});
  expect(nativeWhole.privateRoots.map(x=>x.name).sort()).toEqual(['conditional-fix','producer','reviewer','unselected']);
  assertObs('realProjectionBaselineIsCwdAllSelected',{names:nativeWhole.privateRoots.map(x=>x.name).sort()});
  const mk=(name:string,version='source-v1',conditional=false,reason?:string):Binding=>{
    const row=selected().find(r=>r.name===name);if(!row)throw Error('not selected');
    return {id:row.id,name:row.name,version,digest:pkgDigest(pkg(dirname(row.sourcePath))),conditional,reason};
  };
  const ba=mk('producer'),bb=mk('reviewer'),bc=mk('conditional-fix','source-v1',true,'owner approved ordinary defect rework');
  const make=(attempt:string,bot:string,runner:Runner,bindings:Binding[],revision=1):Intent=>({attempt,bot,runner,revision,bindings});
  // Research-only SQLite candidate. Original production registry/adapter source is
  // unchanged. Version label is an explicit pinned fixture source revision, since
  // ordinary registry records do not provide immutable content versions by default.
  const freeze=(intent:Intent,fault=false)=>{
   if(new Set(intent.bindings.map(x=>x.name)).size!==intent.bindings.length)throw Error('duplicate names');
   if(intent.bindings.some(x=>x.conditional&&!x.reason?.trim()))throw Error('conditional must be selected with reason');
   const intentDigest=sha(JSON.stringify(intent));
   return sqlite.transaction(()=>{
     const existing=sqlite.prepare('SELECT * FROM d13_attempt WHERE attempt=?').get(intent.attempt) as any;
     if(existing){if(existing.intent_digest!==intentDigest)throw Error('idempotency conflict');return 'same-receipt';}
     const rows=selected();
     const pending=intent.bindings.map(bind=>{
       const row=rows.find(x=>x.id===bind.id&&x.name===bind.name);
       if(!row)throw Error('missing disabled conflicted or not selected');
       const files=pkg(dirname(row.sourcePath));
       if(pkgDigest(files)!==bind.digest)throw Error('version/digest mismatch');
       return {bind,files};
     });
     const digest=sha(JSON.stringify(intent.bindings));
     sqlite.prepare('INSERT INTO d13_attempt VALUES (?,?,?,?,?,?)').run(intent.attempt,intent.bot,intent.revision,intent.runner,intentDigest,digest);
     if(fault)throw Error('injected transaction rollback');
     for(const {bind,files} of pending)sqlite.prepare('INSERT INTO d13_binding VALUES (?,?,?,?,?,?,?,?)').run(intent.attempt,bind.id,bind.name,bind.version,bind.digest,bind.conditional?1:0,bind.reason??null,JSON.stringify(files));
     return 'frozen';
   })();
  };
  const audit=(key:string)=>sqlite.prepare('SELECT source_id,name,version,digest,conditional,reason,bytes_json FROM d13_binding WHERE attempt=? ORDER BY name').all(key) as any[];
  // Materialize an already frozen record under a fresh private registry's source
  // context, then run real production projection. This is proof of adapter
  // placement and byte-exact method isolation, not native model invocation.
  const materialize=(attempt:string,label:string)=>{
   const row=sqlite.prepare('SELECT * FROM d13_attempt WHERE attempt=?').get(attempt) as any;
   if(!row)throw Error('no attempt');
   const runRoot=join(root,label),stageHome=join(runRoot,'stage-home'),targetHome=join(runRoot,'target-home');
   // A separate project-root boundary is necessary: the existing registry scans
   // ambient task-project skills even if our selected stage-home is private.
   const scopedCwd=join(runRoot,'isolated-cwd');mkdirSync(scopedCwd,{recursive:true});
   const bindings=audit(attempt);
   for(const x of bindings){
     const files=JSON.parse(x.bytes_json) as F[];
     expect(pkgDigest(files)).toBe(x.digest);
     for(const f of files){
       const bytes=Buffer.from(f.bytes,'base64');expect(sha(bytes)).toBe(f.sha256);
       file(join(stageHome,'.claude/skills',x.name,f.path),bytes);
     }
   }
   const childSql=new Database(':memory:');scoped.push(childSql);runBundledMigrations(childSql);
   const childDb=drizzle(childSql,{schema}),childRegistry=new CapabilityRegistryService(childDb,()=>[{runner:'claude',home:stageHome,stateRoot:join(stageHome,'.claude'),cwd:scopedCwd,projectRoot:scopedCwd,path:''}]);
   childRegistry.scan();childRegistry.adoptAll();
   const result=new SkillProjectionService(childDb,childRegistry).prepare({runner:row.runner,home:targetHome,stateRoot:join(targetHome,row.runner==='claude'?'.claude':row.runner==='codex'?'.codex':'.gemini'),cwd:scopedCwd,runRoot,nativeLogin:row.runner==='claude'});
   expect(result.issues).toEqual([]);
   expect(result.references.map(x=>x.name).sort()).toEqual(bindings.map(x=>x.name).sort());
   for(const ref of result.references){
     const expected=bindings.find(x=>x.name===ref.name);
     const resolved=realpathSync(ref.path);
     expect(resolved.startsWith(runRoot+'/')).toBe(true);
     expect(pkgDigest(pkg(dirname(resolved)))).toBe(expected.digest);
   }
   return {runner:row.runner,names:result.references.map(x=>x.name).sort(),bytes:bindings.map(x=>({name:x.name,digest:x.digest,sourceId:x.source_id,version:x.version})),configuredCount:result.configured.length,args:result.args.map(p=>p.startsWith(root)?p.slice(root.length):p)};
  };
  const aIntent=make('A1','bot-A','codex',[ba]),bIntent=make('B1','bot-B','claude',[bb]),gIntent=make('G1','bot-G','antigravity',[bb]);
  expect(freeze(aIntent)).toBe('frozen');expect(freeze(bIntent)).toBe('frozen');expect(freeze(gIntent)).toBe('frozen');
  assertObs('threeActualAdapterProjectionsByAttempt',{A:materialize('A1','A1'),B:materialize('B1','B1'),G:materialize('G1','G1')});
  expect(freeze(make('R1','bot-A','codex',[ba,bc]))).toBe('frozen');
  assertObs('conditionalOnlyExplicitRework',materialize('R1','R1'));
  expect(audit('A1').map(x=>x.name)).toEqual(['producer']);
  expect(()=>freeze(make('no-reason','bot-A','codex',[{...bc,reason:undefined}]))).toThrow('conditional');
  expect(()=>freeze(make('dup','bot-A','codex',[ba,ba]))).toThrow('duplicate');
  expect(()=>freeze(make('fault','bot-A','codex',[ba]),true)).toThrow('rollback');
  expect(sqlite.prepare('SELECT COUNT(*) n FROM d13_attempt WHERE attempt=?').get('fault')).toEqual({n:0});
  expect(audit('fault')).toEqual([]);
  assertObs('failedIntentAndTransactionNoPartialRows',{faultCount:0,conditionalRequiresReason:true,duplicateRejected:true});
  expect(freeze(aIntent)).toBe('same-receipt');
  expect(()=>freeze({...aIntent,bot:'bot-B'})).toThrow('idempotency conflict');
  expect(()=>freeze(make('fake','bot-Z','codex',[{...ba,id:'no-such-id'}]))).toThrow('missing');
  assertObs('exactStableIdAndSameKeyCollision',{sameReceipt:true,wrongIdRejected:true,changedBotRejected:true});
  // Candidate upgrade semantics: source change preserves Registry source identity
  // but changes digest. Historical acceptance remains frozen; fresh attempt with
  // stale pinned bytes is rejected. No old attempt re-dispatch is implied.
  file(a,'---\nname: producer\ndescription: isolated ordinary workflow fixture\n---\nfixture V2\n');
  file(join(dirname(a),'reference.md'),'ordinary test contract V2\n');registry.scan();
  const a2=mk('producer','source-v2');expect(a2.id).toBe(ba.id);expect(a2.digest).not.toBe(ba.digest);
  expect(()=>freeze(make('stale','bot-A','codex',[ba],2))).toThrow('version/digest mismatch');
  expect(freeze(make('A2','bot-A','codex',[a2],2))).toBe('frozen');
  assertObs('sourceMutationAndOldNewRevision',{sourceId:a2.id,old:materialize('A1','A1-history'),new:materialize('A2','A2')});
  registry.setEnabled(bb.id,false);
  expect(()=>freeze(make('disabled','bot-B','claude',[bb],2))).toThrow('missing');
  expect(audit('B1')).toHaveLength(1);
  registry.setEnabled(bb.id,true);
  rmSync(dirname(c),{recursive:true,force:true});registry.scan();
  expect(()=>freeze(make('missing','bot-A','codex',[bc],3))).toThrow('missing');
  // Existing real global/project same-name conflict must block selected()—not a
  // fake conflict model. Keep the unrelated files in the synthetic fixture.
  file(join(project,'.claude/skills/producer/SKILL.md'),'---\nname: producer\ndescription: distinct project fixture\n---\nproject body\n');
  registry.scan();
  expect(registry.list().items.filter(x=>x.name==='producer').some(x=>x.status==='conflict')).toBe(true);
  expect(selected().some(x=>x.id===ba.id)).toBe(false);
  expect(()=>freeze(make('conflict','bot-A','codex',[a2],3))).toThrow('missing');
  assertObs('realRegistryDisableMissingConflict',{disabled:true,missing:true,conflict:true,historyAuditPreserved:true});
  expect(sqlite.pragma('integrity_check',{simple:true})).toBe('ok');
  sqlite.close();sqlite=new Database(dbPath);sqlite.pragma('foreign_keys=ON');runBundledMigrations(sqlite);sqlite.exec(ledgerDdl());
  expect(sqlite.prepare('SELECT COUNT(*) n FROM d13_attempt').get()).toEqual({n:5});
  expect(audit('A1')[0].digest).toBe(ba.digest);expect(audit('A2')[0].digest).toBe(a2.digest);
  assertObs('diskDatabaseReopenOldSnapshot',{history:materialize('A1','restart-history'),attemptCount:5,integrity:sqlite.pragma('integrity_check',{simple:true})});
  writeFileSync('/tmp/d13-skill-audit/bridge/result.json',JSON.stringify({actualMigrations:migrations.length,pass:results.length,observations:results,boundary:'real Registry, SkillProjectionService actual adapters, actual 43 production migrations and real SQLite/files; candidate attempt ledger and byte-copy/exclusion; fixture content and explicit version labels, no model, no native skill execution, no production schema/dispatch changes; history replay is read-only proof, not permission to launch after revocation'},null,2)+'\n');
 }finally{for(const d of scoped)d.close();if(sqlite.open)sqlite.close();rmSync(root,{recursive:true,force:true});}
});
