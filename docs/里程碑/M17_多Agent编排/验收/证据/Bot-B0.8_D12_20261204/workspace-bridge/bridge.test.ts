import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { openDbClient } from '@main/db/client';
import { runBundledMigrations } from '@main/db/migrations';
import { ProjectService } from '@main/core/projects/project-service';
import { SecretsStore } from '@main/secrets';
import { AgentStore } from '@main/core/agent/agent-store';
import { FileSourceResolver } from '@main/core/files/sources';
import { FileRootsService } from '@main/core/files/roots';
import { FileRecoveryStore } from '@main/core/files/recovery-store';
import { FileService } from '@main/core/files/file-service';
import { NativeFileBroker } from '@main/core/files/native-broker';

const sha=(bytes: Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
it('D12 bridge: real AgentStore → scoped native roots → exact same-named artifacts and readonly V1 witness',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'d12-bridge-')));
 const [projectRoot,A,B,history,userdata]=['project','workA','workB','snapshot-v1','userdata'].map(p=>join(base,p));for(const p of [projectRoot,A,B,history,userdata])mkdirSync(p);
 const path='out.md';const contents={A:'work A current V1 中文\n',B:'work B own V1 中文\n',project:'project same name must not substitute\n',newA:'work A new V2 中文\n'};
 writeFileSync(join(projectRoot,path),contents.project);writeFileSync(join(A,path),contents.A);writeFileSync(join(B,path),contents.B);
 writeFileSync(join(history,path),readFileSync(join(A,path)));const frozenHash=sha(readFileSync(join(history,path)));
 const db=openDbClient(join(base,'fixture.sqlite'));const migrations=runBundledMigrations(db.sqlite);
 const projects=new ProjectService(db.db,new SecretsStore(db.db,{isAvailable:()=>false,encrypt:()=>{throw Error('no secret')},decrypt:()=>{throw Error('no secret')}}));
 const p=projects.createProject({name:'D12 bridge fixture',aliases:[],description:'',rulesPath:null},[{label:'project root',path:projectRoot}]);
 const agent=new AgentStore(db.sqlite),selection={driverId:'codex-app-server' as const,profileId:'isolated-fixture',tier:'ask'};
 const ids={A:agent.createTask({projectId:p.id,dirId:null,cwd:A,title:'Work A fixture',selection}),B:agent.createTask({projectId:p.id,dirId:null,cwd:B,title:'Work B fixture',selection})};
 // ONLY a candidate host mapping, not production Bot schema; runtime tasks are real existing persisted AgentStore records.
 db.sqlite.exec('CREATE TABLE fixture_work(id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id), cwd TEXT NOT NULL)');
 const insert=db.sqlite.prepare('INSERT INTO fixture_work VALUES(?,?,?)');insert.run('WA',ids.A,A);insert.run('WB',ids.B,B);
 const broker=new NativeFileBroker(process.env.SMARTDD_FILES_NATIVE_PATH!);const resolver=new FileSourceResolver(db.db);const roots=new FileRootsService(resolver,broker);const service=new FileService(roots,broker,new FileRecoveryStore(broker,userdata,resolver));
 const owner='isolated-window'; const observations: any[]=[];
 function current(work: string){
   const m=db.sqlite.prepare('SELECT task_id,cwd FROM fixture_work WHERE id=?').get(work) as {task_id:string,cwd:string}|undefined;
   if(!m)throw Error('missing actual task mapping; no open');
   const scope={kind:'task' as const,taskId:m.task_id};
   const source=resolver.sources(scope).find(x=>x.kind==='task-cwd'&&x.id===m.task_id&&x.path===m.cwd);
   if(!source)throw Error('missing exact task root; no fallback');
   return {scope,source};
 }
 async function open(work: string){
   const {scope,source}=current(work);const result=await service.openScope(owner,scope);const r=result.roots.find(root=>root.source==='task-cwd'&&root.sourceId===source.id&&root.path===source.path);
   if(!r)throw Error('exact task root unavailable; no fallback');
   const d=await service.open(owner,{lease:r.lease,generation:r.generation,relativePath:path});
   return {scope,r,d,text:Buffer.from((await service.read(owner,d.ref)).base64,'base64').toString()};
 }
 async function content(ref:any){return Buffer.from((await service.read(owner,ref)).base64,'base64').toString()}
 try{
   expect(ids.A).not.toBe(ids.B);
   const a=await open('WA'), b=await open('WB'); expect(a.text).toBe(contents.A);expect(b.text).toBe(contents.B);expect(a.d.documentKey).not.toBe(b.d.documentKey);expect(a.r.lease).not.toBe(b.r.lease);
   observations.push({case:'M1 exact Work→actual AgentTask→task-cwd/native leases same names independent',ids,scopeA:a.scope,scopeB:b.scope,shaA:a.d.revision.hash,shaB:b.d.revision.hash,sourceA:a.r.path,sourceB:b.r.path,documentKeysDifferent:true});
   // Close A only, B remains available. Reopen A from exact same task identity.
   service.closeScope(owner,a.scope);expect(await content(b.d.ref)).toBe(contents.B);const a2=await open('WA');expect(a2.text).toBe(contents.A);expect(a2.scope.taskId).toBe(ids.A);
   observations.push({case:'M2 switch/close/reopen independent',BHash:b.d.revision.hash,AReopenHash:a2.d.revision.hash});
   // Candidate main-only artifact index: taskId validated by normal resolver, snapshot root points to previously sealed V1 bytes.
   // Reuse the actual host-only task-attachment document opener. This method assumes caller has authority; NOT exposing a new IPC.
   const candidateArtifact={work:'WA',taskId:ids.A,version:'V1',digest:frozenHash,root:history,relativePath:path};
   writeFileSync(join(A,path),contents.newA);const a3=await open('WA');expect(a3.text).toBe(contents.newA);
   const lookup=current(candidateArtifact.work);expect(lookup.scope.taskId).toBe(candidateArtifact.taskId);expect(sha(readFileSync(join(candidateArtifact.root,candidateArtifact.relativePath)))).toBe(candidateArtifact.digest);
   const old=await service.openTaskAttachment(owner,candidateArtifact.taskId,{root:candidateArtifact.root,relativePath:candidateArtifact.relativePath,mimeType:'text/markdown'});
   expect(old.sourceReadOnly).toBe(true);expect(old.writable).toBe(false);expect(old.revision.hash).toBe(frozenHash);expect(await content(old.ref)).toBe(contents.A);expect(a3.d.revision.hash).not.toBe(old.revision.hash);
   await expect(service.save(owner,{ref:old.ref,opId:randomUUID(),bufferVersion:1,baseHash:old.revision.hash,base64:Buffer.from('fixture not saved').toString('base64')})).rejects.toMatchObject({code:'PERMISSION'});
   expect(sha(readFileSync(join(history,path)))).toBe(frozenHash);
   observations.push({case:'M3 sealed V1 same filename while live V2, native private-document readOnly and save refused',artifact:candidateArtifact,oldHash:old.revision.hash,liveHash:a3.d.revision.hash,sourceReadOnly:old.sourceReadOnly,writable:old.writable,saveDenied:true});
   expect(()=>current('unaccepted-draft')).toThrow('missing actual task mapping');await expect(service.openScope(owner,{kind:'task',taskId:'missing-task'})).rejects.toMatchObject({code:'MISSING'});
   observations.push({case:'M4 unavailable draft and missing actual task refused',draft:'no mapping',missingTask:'MISSING'});
   // Task B root unavailable; project does have same basename and is still listed but mapping requires exact task root.
   service.closeScope(owner,b.scope);rmSync(B,{recursive:true});await expect(open('WB')).rejects.toThrow('exact task root unavailable');
   observations.push({case:'M5 missing exact task root does not fall through to available project file',projectFileStill:sha(readFileSync(join(projectRoot,path))),blocked:true});
   expect(db.sqlite.pragma('integrity_check',{simple:true})).toBe('ok');
   writeFileSync('/tmp/d12-workspace/bridge/result.json',JSON.stringify({boundary:'Actual production AgentStore, migrations, native resolver/root/file attachment capability and IO; Work/artifact mapping candidate main-only fixture, not actual Bot/IPC/navigation/UI and no live Agent/browser/real user authority. No actual OS immutable filesystem contract.',migrations:migrations.length,integrity:'ok',passed:observations.length,observations},null,2)+'\n')
 } finally { service.closeOwner(owner);await service.watcher.dispose();broker.dispose();db.close();rmSync(base,{recursive:true,force:true}) }
});
