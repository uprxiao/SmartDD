import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {existsSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,realpathSync,lstatSync,renameSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import * as schema from '../../db/schema';
import {BotMemoryService} from './memory-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {createBotMemoryController} from './memory-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {ProjectService} from '../projects/project-service';
import {SecretsStore} from '../../secrets';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
it('B052 actual memory stage/materialization/uncommitted SQLite physical crash, confirmed abort cleanup crash, fresh process and real P1 root move with stable project owner and P2 preserved',async()=>{
 const D=realpathSync(process.env.WY_B052_ROOT!),E=join(D,'evidence'),userData=join(D,'userData'),projectRoot=join(D,'projects'),oldProject=join(projectRoot,'P1'),newProject=join(projectRoot,'P1-moved'),p2Path=join(projectRoot,'P2'),storage=join(userData,'bot-memory-content');
 mkdirSync(userData);mkdirSync(projectRoot);mkdirSync(oldProject);mkdirSync(p2Path);
 writeFileSync(join(oldProject,'project-note.md'),'P1 own original physical project bytes');
 writeFileSync(join(p2Path,'project-note.md'),'P2 unrelated self-owned physical original bytes');
 const dbPath=join(userData,'smartdd.db'),db=new Database(dbPath);
 const require=createRequire(import.meta.url),runtime=require('electron'),esbuild=createRequire(require.resolve('vite/package.json'))('esbuild');
 // Place compiled module under private source so only immutable shared node_modules resolve.
 const bundle=resolve('b052-private-generated/production-fixture.cjs');esbuild.buildSync({entryPoints:[resolve('src/main/core/bots/b052-physical.private.entry.ts')],bundle:true,platform:'node',format:'cjs',outfile:bundle,alias:{'@shared':resolve('src/shared')},external:['better-sqlite3','electron']});
 const q:any={userData,storage,db:dbPath,databaseModule:require.resolve('better-sqlite3'),bundle,oldProject,newProject,p2Path,p1Inode:lstatSync(oldProject).ino,p2Inode:lstatSync(p2Path).ino,p1MarkerSha:sha(readFileSync(join(oldProject,'project-note.md'))),p2MarkerSha:sha(readFileSync(join(p2Path,'project-note.md'))),localTrustedSender:54,operations:[]};
 const worker=join(D,'memory-worker.cjs'),children:any[]=[],commands:any[]=[],observations:any={crashStages:[],restarts:[]};
 const put=(p:string,o:any)=>writeFileSync(p,JSON.stringify(o,null,2));
 const json=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
 const rows=(d:Database.Database)=>({entries:d.prepare('SELECT * FROM bot_memories ORDER BY id').all(),revisions:d.prepare('SELECT * FROM bot_memory_revisions ORDER BY id').all(),proposals:d.prepare('SELECT * FROM bot_memory_proposals ORDER BY id').all(),registeredMemory:d.prepare("SELECT * FROM bot_content_objects WHERE content_kind='memory' ORDER BY id").all()});
 function start(mode:string,name:string,overrides:any={}){
   const arg=join(E,name+'-input.json');put(arg,{...q,...overrides});
   const child=spawn(runtime,[worker,mode,arg],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout!.on('data',b=>stdout+=b);child.stderr!.on('data',b=>stderr+=b);
   const complete=new Promise<any>(done=>{child.once('error',err=>done({error:String(err)}));child.once('close',(code,signal)=>done({code,signal}));}).then(r=>{commands.push({mode,name,pid:child.pid,command:[runtime,worker,mode,arg],...r,stdout,stderr});put(join(E,'commands.json'),commands);return r});
   const handle={child,complete};children.push(handle);return handle;
 }
 function outsideDb(fn:(d:Database.Database)=>void){
   const external=new Database(dbPath,{readonly:true,fileMustExist:true});try{fn(external)}finally{external.close()}
 }
 async function crash(mode:string,name:string,overrides:any={}){
   const marker=join(E,name+'-marker.json'),h=start(mode,name,{...overrides,marker});
   const until=Date.now()+7000;while(!existsSync(marker)&&h.child.exitCode===null&&Date.now()<until)await delay(20);
   expect(existsSync(marker)).toBe(true);const m=json(marker),o=m.observed;
   expect(m.pid).toBe(h.child.pid);expect(m.kind).toBe(mode);
   expect(sha(readFileSync(o.raw.file))).toBe(o.ref.digest);
   copyFileSync(o.raw.file,join(E,name+'-original.bin'));
   outsideDb(d=>{
     expect(rows(d)).toEqual(q.baseline.raw);
     const raw=d.prepare('SELECT id,state,manifest_json FROM bot_content_operations WHERE id=?').get(o.operationId) as any;
     expect(raw.state).toBe(mode==='crash-confirmed-abort'?'aborted':'prepared');expect(JSON.parse(raw.manifest_json)).toEqual(o.manifest);
     expect(d.prepare('SELECT count(*) FROM bot_content_objects WHERE id=?').pluck().get(o.ref.id)).toBe(0);
   });
   if(mode==='crash-transaction'){expect(m.dbInTransaction).toBe(true);expect(o.state).toBe('committed');expect(o.insideTransactionPointer).not.toBe(q.baseline.p1[0].revision.id);}
   else {expect(m.dbInTransaction).toBe(false);expect(o.rows).toEqual(q.baseline.raw);}
   if(mode==='crash-stage'||mode==='crash-confirmed-abort'){expect(existsSync(o.stage)).toBe(true);expect(existsSync(o.final)).toBe(false);}else{expect(existsSync(o.stage)).toBe(false);expect(existsSync(o.final)).toBe(true);}
   expect(h.child.kill('SIGKILL')).toBe(true);const result=await h.complete;expect(result).toEqual({code:null,signal:'SIGKILL'});
   expect(existsSync(o.raw.file)).toBe(true);expect(sha(readFileSync(o.raw.file))).toBe(o.ref.digest);
   observations.crashStages.push({name,pid:h.child.pid,mode,marker:m,close:result,rawSha:o.ref.digest});
   if(mode==='crash-confirmed-abort'){q.operations.find((op:any)=>op.operationId===o.operationId).confirmedAbort=true;}
   else q.operations.push({kind:mode,operationId:o.operationId,ref:o.ref,confirmedAbort:false});
   return o;
 }
 async function inspect(mode:string,name:string,overrides:any={}){
   const output=join(E,name+'-observation.json'),h=start(mode,name,{...overrides,observation:output});expect(await h.complete).toEqual({code:0,signal:null});expect(existsSync(output)).toBe(true);
   const o=json(output);expect(o.pid).toBe(h.child.pid);expect(o.after).toEqual(q.baseline);expect(o.physical.dbInode).toBe(q.dbInode);
   if(q.gateInode)expect(o.physical.gateInode).toBe(q.gateInode);else q.gateInode=o.physical.gateInode;
   observations.restarts.push({name,pid:h.child.pid,mode,unknown:o.unsettled,recovered:o.recovered,physical:o.physical});
   return o;
 }
 try{
   db.pragma('journal_mode=WAL');db.pragma('foreign_keys=ON');runBundledMigrations(db);
   const dr=drizzle(db,{schema}),projects=new ProjectService(dr,new SecretsStore(dr,{isAvailable:()=>false,encrypt(){throw Error('no secret operations permitted')},decrypt(){throw Error('no secret operations permitted')}}));
   const p1=projects.createProject({name:'B052 own P1',aliases:[],description:'Own physical project',rulesPath:null},[{label:'P1 source',path:oldProject}]);
   const p2=projects.createProject({name:'B052 own P2',aliases:[],description:'Independent physical project',rulesPath:null},[{label:'P2 source',path:p2Path}]);
   q.p1DirId=p1.dirs[0].id;q.p1Label=p1.dirs[0].label;q.p2Project=p2;
   db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('b052-model-unused','Unused local model ref','codex',1,2);");
   const bots=new BotConfigurationService(db,join(userData,'config-content')),teams=new BotTeamService(bots);
   const template=bots.createTemplate({config:{name:'B052 private memory owner',description:'Unused local profile reference, no native execution',avatar:{kind:'initials',color:'#ffffff'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'b052-model-unused',model:'not-used',effort:null},skills:[],soul:'仅自建本地项目',scope:'仅自己',sop:'独立测试'}});
   const slots=[1,2].map(()=>({slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id}));
   const t1=teams.createTeam({projectId:p1.id,name:'B052 P1 team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}}),t2=teams.createTeam({projectId:p2.id,name:'B052 P2 team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
   q.scope1={projectId:p1.id,teamId:t1.id,owner:{kind:'private',instanceId:t1.members[0].id}};q.scope2={projectId:p2.id,teamId:t2.id,owner:{kind:'private',instanceId:t2.members[0].id}};
   q.shared1={projectId:p1.id,teamId:t1.id,owner:{kind:'team'}};q.shared2={projectId:p2.id,teamId:t2.id,owner:{kind:'team'}};
   q.owner={kind:'memory-private',id:q.scope1.owner.instanceId,projectId:p1.id};
   const memory=new BotMemoryService(db,storage),handlers=new Map<string,Function>();
   registerRPCRouter({botMemory:createBotMemoryController(memory,e=>e.sender.id===q.localTrustedSender)},{handle:(n:string,fn:Function)=>handlers.set(n,fn)} as never);
   const call=(n:string,v:unknown,sender=q.localTrustedSender)=>handlers.get('botMemory.'+n)!({sender:{id:sender}},v);
   const common={title:'Stable identical title',category:'experience'};
   q.original=call('create',{...q.scope1,clientRequestId:'b052-original-p1',memory:{...common,markdown:'P1 original V1 immutable memory bytes'}});
   q.other=call('create',{...q.scope2,clientRequestId:'b052-original-p2',memory:{...common,markdown:'P2 independent original immutable memory bytes'}});
   const action=(body:string,base=q.original.revision.id)=>({...q.scope1,memoryId:q.original.id,expectedRevisionId:base,memory:{...q.original.revision.memory,markdown:body}});
   // Establish V1/V2 historical precondition through the original scoped RPC.
   const v2=call('revise',action('P1 V2 current actual committed memory bytes'));
   expect(v2.revision.source).toEqual({kind:'user',actorRef:'trusted-main-renderer'});
   expect(()=>call('revise',action('stale original V1'))).toThrow('已变化');
   q.pending=call('propose',{projectId:p1.id,teamId:t1.id,sourceInstanceId:q.scope1.owner.instanceId,memoryId:q.original.id,revisionId:v2.revision.id,clientRequestId:'b052-pending-no-approval'});
   q.baseline={p1:call('list',q.scope1),p1History:call('history',{...q.scope1,memoryId:q.original.id}),p2:call('list',q.scope2),p2History:call('history',{...q.scope2,memoryId:q.other.id}),shared1:call('list',q.shared1),shared2:call('list',q.shared2),pending:call('proposals',{projectId:p1.id,teamId:t1.id}),raw:rows(db)};
   expect(q.baseline.p1History.map((x:any)=>x.id)).toEqual([v2.revision.id,q.original.revision.id]);expect(q.pending.state).toBe('pending');expect(q.baseline.shared1).toEqual([]);expect(q.baseline.shared2).toEqual([]);
   expect(()=>call('list',q.scope1,55)).toThrow('仅可信');
   q.p2Project=projects.getProject(p2.id);q.dbInode=lstatSync(dbPath).ino;db.close();
   put(join(E,'baseline.json'),q);
   await crash('crash-stage','stage-only',{revisionAction:action('P1 uncommitted stage-only crash input',v2.revision.id)});await inspect('inspect','restart-stage');
   await crash('crash-materialized','materialized',{revisionAction:action('P1 uncommitted fully materialized crash input',v2.revision.id)});await inspect('inspect','restart-materialized');
   await crash('crash-transaction','inside-transaction',{revisionAction:action('P1 uncommitted SQL update before commit crash input',v2.revision.id)});await inspect('inspect','restart-transaction');
   await crash('crash-confirmed-abort','confirmed-abort-before-unlink');const recovered=await inspect('inspect','restart-confirmed-abort',{abortJustInterrupted:true});expect(recovered.recovered.find((x:any)=>x.id===q.operations[0].operationId)).toEqual({id:q.operations[0].operationId,removed:1,retained:[]});
   // Physical project-root move occurs only after all owned workers closed;
   // memory bytes remain in real userData and project identity stays stable.
   renameSync(oldProject,newProject);expect(!existsSync(oldProject)).toBe(true);expect(lstatSync(newProject).ino).toBe(q.p1Inode);expect(sha(readFileSync(join(newProject,'project-note.md')))).toBe(q.p1MarkerSha);
   const moved=await inspect('move','register-physical-move');
   expect(moved.moved.updated.id).toBe(q.p1DirId);expect(moved.moved.updated.path).toBe(newProject);
   const reopened=await inspect('verify-moved','restart-moved');
   expect(reopened.current1.id).toBe(p1.id);expect(reopened.current2.id).toBe(p2.id);
   expect(reopened.after.pending[0].proposal.id).toBe(q.pending.id);
   expect(reopened.unsettled).toEqual(q.operations.filter((x:any)=>!x.confirmedAbort).map((x:any)=>x.operationId).sort());
   observations.final={sameProjectId:p1.id,sameDirId:q.p1DirId,movedRoot:newProject,p1Inode:q.p1Inode,otherProjectId:p2.id,p2Inode:q.p2Inode,originalActive:v2.revision.id,originalHistorical:q.original.revision.id,pending:q.pending.id,operations:q.operations,unknownRetained:reopened.unsettled,otherProjectUnchanged:true};observations.pass=true;
 }finally{
   if(db.open)db.close();
   for(const h of children){if(h.child.exitCode===null&&h.child.signalCode===null)h.child.kill('SIGKILL');await h.complete}
   put(join(E,'observations.json'),observations);
 }
},50000);
