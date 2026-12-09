import {it,expect} from 'vitest';
import {join} from 'node:path';
import {readFileSync,writeFileSync,realpathSync,mkdirSync,existsSync,lstatSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {openManagedDatabase} from './managed-client';
import {MigrationJournals} from './migration-journal';
import {acquireDatabaseAccess} from './database-access-gate';
import {bundledMigrations,planMigrations} from './migrations';
import {MacProcessIdentityReader} from '../core/applications/process-identity';
import {ResourceStore} from '../core/applications/resource-store';
import {builtinActivationRequired,builtinActivationReport,activateBuiltinDistribution,recoverBuiltinActivation} from '../core/applications/activation-startup';
import {SecretsStore} from '../secrets';
import {ProjectService} from '../core/projects/project-service';
import {migrateAgentProfiles} from '../core/ai/agent-migration';
import {BotConfigurationService} from '../core/bots/configuration-service';
import {BotTeamService} from '../core/bots/team-service';
import {BotWorkService} from '../core/bots/work-service';
import {BotMemoryService} from '../core/bots/memory-service';
import {BotContentStore,botCanonicalDigest} from '../core/bots/content-store';
import {OfficialBotMethods} from '../core/bots/official-methods';
import {installOfficialBotSeeds} from '../core/bots/official-seeds';
import {createBotMemoryController} from '../core/bots/memory-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
it('B052 safe precondition: actual managed startup + current bundled activation + current Bot roots, actual user-created P1/P2 memory and pending histories; no GUI or model',async()=>{
 const D=realpathSync(process.env.WY_B052_PRECONDITION_ROOT!),data=realpathSync(join(D,'userData')),home=realpathSync(join(D,'home')),cli=realpathSync(join(D,'cli-home'));
 const resources=realpathSync(process.env.WY_B052_PACKAGE_RESOURCES!),helper=join(resources,'native','willyou-process-identity'),bundles=join(resources,'capability-bundles');
 expect(resources).toContain('/DEV17-release/mac-arm64/WillYou.app/Contents/Resources');expect(process.env.SMARTDD_USER_DATA).toBe(data);expect(process.env.HOME).toBe(home);expect(process.env.SMARTDD_CLI_HOME).toBe(cli);
 expect(Object.keys(process.env).filter(k=>/(^|_)(API_KEY|AUTH_TOKEN|ACCESS_TOKEN|PASSWORD|SECRET)(_|$)/i.test(k))).toEqual([]);
 const raw=join(data,'smartdd.db'),reader=new MacProcessIdentityReader(helper);
 expect(reader.read(process.pid)?.pid).toBe(process.pid);
 const gatePath=join(data,'.database-access.sqlite');
 const roots={config:join(data,'bot-content'),memory:join(data,'bot-memory-content'),work:join(data,'bot-work-content')};
 let activationCount=0,recoveryCount=0,cipherCalls=0;
 // Same production managed database routes as packaged App (but no main UI).
 const managed=()=>openManagedDatabase(raw,{processes:reader,activationRequired:store=>builtinActivationRequired(store,bundles),
   activate:async(store,lease)=>{activationCount++;return activateBuiltinDistribution(store,lease,bundles)},
   recoverActivation:async(store,lease,id)=>{recoveryCount++;return recoverBuiltinActivation(store,lease,id,bundles)}});
 const cipher={isAvailable:()=>false,encrypt:(_p:string):Buffer=>{cipherCalls++;throw Error('not authorized to access cipher')},decrypt:(_p:Buffer):string=>{cipherCalls++;throw Error('not authorized to access cipher')}};
 const projectRoot=join(D,'projects'),p1Path=join(projectRoot,'P1'),p2Path=join(projectRoot,'P2');mkdirSync(p1Path);mkdirSync(p2Path);
 const marker=(path:string,content:string)=>{const p=join(path,'project-note.md');writeFileSync(p,content,{flag:'wx'});return {file:p,sha:sha(readFileSync(p)),inode:lstatSync(path).ino}};
 const p1Marker=marker(p1Path,'B052 actual own P1 project root; move only this sample'),p2Marker=marker(p2Path,'B052 untouched own P2 unrelated physical project');
 const fileRows=(db:Database.Database)=>db.prepare("SELECT id,owner_kind,owner_id,project_id,content_kind,digest,bytes FROM bot_content_objects ORDER BY owner_kind,owner_id,id").all() as {id:string;owner_kind:string;owner_id:string;project_id:string|null;content_kind:string;digest:string;bytes:number}[];
 const checkObjects=(db:Database.Database)=>fileRows(db).map(r=>{
  const root=r.owner_kind==='work'?roots.work:r.owner_kind==='memory-private'||r.owner_kind==='memory-team'?roots.memory:roots.config;
  const owner={kind:r.owner_kind,id:r.owner_id,projectId:r.project_id};
  const path=join(root,'objects',botCanonicalDigest(owner),r.id),st=lstatSync(path),bytes=readFileSync(path);expect(st.isFile()&&!st.isSymbolicLink()).toBe(true);expect(bytes.length).toBe(r.bytes);expect(sha(bytes)).toBe(r.digest);return {...r,path,sha:sha(bytes)};
 });
 const zeroTables=['agent_tasks','tasks','capability_runs','bot_works','bot_work_runs','bot_admissions','app_secrets','ai_profiles','ai_agent_configs','ai_providers'];
 const emptyCounts=(db:Database.Database)=>Object.fromEntries(zeroTables.filter(t=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)).map(t=>{const count=db.prepare('SELECT count(*) FROM '+t).pluck().get();expect(count).toBe(0);return [t,count]}));
 const assertReady=async(db:Database.Database)=>{
   expect(planMigrations(db,bundledMigrations()).pending).toHaveLength(0);
   const store=new ResourceStore(db,data,undefined,{processes:reader}),report=builtinActivationReport(store,bundles);expect(report.targets).toEqual([]);expect(report.preflight).toBeNull();
   const state=db.prepare('SELECT * FROM capability_store_state WHERE singleton=1').get() as any;expect(state).toMatchObject({maintenance_state:'ready',store_id:store.storeId});
   const operations=db.prepare("SELECT operation_id,kind,state FROM capability_resource_operations ORDER BY operation_id").all() as {state:string}[];
   expect(operations.every(o=>o.state==='committed')).toBe(true);
   const journalLease=await acquireDatabaseAccess(data,'shared');let migrationJournals;try{migrationJournals=new MigrationJournals(store,journalLease).list();expect(migrationJournals).toHaveLength(1);expect(migrationJournals.every(o=>o.state==='complete')).toBe(true)}finally{journalLease.release()}
   expect(db.prepare("SELECT count(*) FROM capability_resource_leases WHERE state<>'released'").pluck().get()).toBe(0);
   expect(db.pragma('foreign_key_check')).toEqual([]);
   const gate=new Database(gatePath,{readonly:true,fileMustExist:true});let binding,gateRaw;try{gateRaw=gate.prepare('SELECT binding FROM database_access_identity WHERE id=1').pluck().get() as string;binding=JSON.parse(gateRaw);expect(binding.root.path).toBe(data);expect(binding.root.ino).toBe(lstatSync(data).ino);expect(binding.gate.ino).toBe(lstatSync(gatePath).ino);expect(gate.pragma('application_id',{simple:true})).toBe(1465470028)}finally{gate.close()}
   return {storeId:store.storeId,storeState:state,operations,migrationJournals,activationReport:report,dbInode:lstatSync(raw).ino,gateInode:lstatSync(gatePath).ino,binding,zeroCounts:emptyCounts(db)};
 };
 let client=await managed(),snapshot:any;
 try{
  const ready=await assertReady(client.sqlite);expect(activationCount).toBe(1);expect(recoveryCount).toBe(0);
  migrateAgentProfiles(client.db);
  const projects=new ProjectService(client.db,new SecretsStore(client.db,cipher));
  const methods=new OfficialBotMethods(client.sqlite,data);const methodInstallation=methods.install();
  const bots=new BotConfigurationService(client.sqlite,roots.config,{officialMethodAvailable:id=>methods.status(id)?.available===true});
  const work=new BotWorkService(client.sqlite,roots.work),teams=new BotTeamService(bots,Date.now,undefined,work.clock);
  const seeds=installOfficialBotSeeds(bots,teams,key=>methods.officialId(key));
  const p1=projects.createProject({name:'B052 UI 专用项目 P1',aliases:[],description:'仅本轮合成普通本地验收',rulesPath:null},[{label:'P1实际工作目录',path:p1Path}]);
  const p2=projects.createProject({name:'B052 UI 对照项目 P2',aliases:[],description:'不可误改独立项目',rulesPath:null},[{label:'P2独立物理目录',path:p2Path}]);
  // A recommendation is permitted only as a retained already-approved
  // official template configuration; never fabricate a new profile or grant.
  const a=bots.getTemplate({templateId:seeds.templateIds[0]}),b=bots.getTemplate({templateId:seeds.templateIds[1]});
  expect(a.origin.kind).toBe('official');expect(b.origin.kind).toBe('official');
  expect(a.revision.config.model.kind).toBe('recommendation');expect(b.revision.config.model.kind).toBe('recommendation');
  const slots=[a,b].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const t1=teams.createTeam({projectId:p1.id,name:'B052 P1 本地记忆团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}}),t2=teams.createTeam({projectId:p2.id,name:'B052 P2 独立记忆团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const m1=t1.members.find(m=>m.id===t1.leadInstanceId)!,m2=t2.members.find(m=>m.id===t2.leadInstanceId)!;
  const scope1={projectId:p1.id,teamId:t1.id,owner:{kind:'private' as const,instanceId:m1.id}},scope2={projectId:p2.id,teamId:t2.id,owner:{kind:'private' as const,instanceId:m2.id}};
  const shared1={projectId:p1.id,teamId:t1.id,owner:{kind:'team' as const}},shared2={projectId:p2.id,teamId:t2.id,owner:{kind:'team' as const}};
  const memories=new BotMemoryService(client.sqlite,roots.memory),handlers=new Map<string,Function>();
  registerRPCRouter({botMemory:createBotMemoryController(memories,e=>e.sender.id===54)},{handle:(n:string,f:Function)=>handlers.set(n,f)} as never);
  const call=(n:string,v:unknown,sender=54)=>handlers.get('botMemory.'+n)!({sender:{id:sender}},v);
  const common={title:'B052 同名并发记忆',category:'experience'},v1=call('create',{...scope1,clientRequestId:'B052-ui-p1-v1',memory:{...common,markdown:'B052 P1 V1 原不可变历史正文。'}});
  const v2=call('revise',{...scope1,memoryId:v1.id,expectedRevisionId:v1.revision.id,memory:{...common,markdown:'B052 P1 V2 当前原正文；两编辑窗口都必须从这一版起。'}});
  const p2entry=call('create',{...scope2,clientRequestId:'B052-ui-p2-v1',memory:{...common,markdown:'B052 P2 独立同名对照：不应被 P1 编辑覆盖。'}});
  const pending=call('propose',{projectId:p1.id,teamId:t1.id,sourceInstanceId:m1.id,memoryId:v2.id,revisionId:v2.revision.id,clientRequestId:'B052-ui-pending-v2-no-approval'});
  expect(pending.state).toBe('pending');expect(call('list',shared1)).toEqual([]);expect(call('list',shared2)).toEqual([]);expect(()=>call('history',{...scope2,memoryId:v1.id})).toThrow('不属于');expect(()=>call('list',scope1,55)).toThrow('仅可信');
  const owner={kind:'memory-private' as const,id:m1.id,projectId:p1.id};
  // Production prepare creates actual unresolved local raw object. No actual
  // crash is inferred from this.UI startup must retain it; never publish it.
  const uncertain=memories.content.prepare(owner,[{kind:'memory',bytes:Buffer.from('B052 UI 前置明确未登记的普通本地未知原件。','utf8')}]);
  const unknownRef=uncertain.objects[0].ref;const unknownPath=join(roots.memory,'objects',botCanonicalDigest(owner),unknownRef.id);
  expect(sha(readFileSync(unknownPath))).toBe(unknownRef.digest);expect(()=>memories.content.read(owner,'memory',unknownRef)).toThrow('未处于有效提交状态');
  const authority={userSource:v2.revision.source,fixtureSender:'actual production controller with synthetic local trusted sender before App launch',actualNativeQualification:false};
  snapshot={root:D,userData:data,home,cliHome:cli,dbFile:raw,packageResources:resources,packageAsarSha:sha(readFileSync(join(resources,'app.asar'))),nativeIdentityHelperSha:sha(readFileSync(helper)),bundlesIndexSha:sha(readFileSync(join(bundles,'index.json'))),roots,ready,methodInstallation,seeds,authority,
    project1:projects.getProject(p1.id),project2:projects.getProject(p2.id),p1Marker,p2Marker,team1:t1,team2:t2,member1:m1,member2:m2,scope1,scope2,shared1,shared2,owner,
    memory1:v2,memory2:p2entry,p1History:call('history',{...scope1,memoryId:v2.id}),p2History:call('history',{...scope2,memoryId:p2entry.id}),pending:call('proposals',{projectId:p1.id,teamId:t1.id}),unresolvedPrecondition:{operation:uncertain,ref:unknownRef,path:unknownPath,sha:sha(readFileSync(unknownPath)),actualJournal:memories.content.unsettled(),note:'real production-created unregistered object; not a crash claim'},
    actualContentRefs:checkObjects(client.sqlite),zeroCounts:emptyCounts(client.sqlite),cipherCalls};
  expect(snapshot.p1History.map((r:any)=>r.id)).toEqual([v2.revision.id,v1.revision.id]);expect(cipherCalls).toBe(0);
  writeFileSync(join(D,'evidence','prepared-state.json'),JSON.stringify(snapshot,null,2));
 }finally{client.close()}
 // Actual managed startup close and fresh reopen same physical root/gate, no
 // compatibility surprises or copied store identity.
 client=await managed();
 try{
  const ready=await assertReady(client.sqlite);expect(ready.dbInode).toBe(snapshot.ready.dbInode);expect(ready.gateInode).toBe(snapshot.ready.gateInode);expect(ready.storeId).toBe(snapshot.ready.storeId);
  expect(activationCount).toBe(1);expect(recoveryCount).toBe(0);
  const methods=new OfficialBotMethods(client.sqlite,data);expect(methods.install()).toBeTruthy();
  const bots=new BotConfigurationService(client.sqlite,roots.config,{officialMethodAvailable:id=>methods.status(id)?.available===true}),work=new BotWorkService(client.sqlite,roots.work),teams=new BotTeamService(bots,Date.now,undefined,work.clock);
  const officialAgain=installOfficialBotSeeds(bots,teams,k=>methods.officialId(k));expect(officialAgain.templateIds).toEqual(snapshot.seeds.templateIds);
  const mem=new BotMemoryService(client.sqlite,roots.memory);expect(teams.getTeam({projectId:snapshot.scope1.projectId,teamId:snapshot.scope1.teamId})).toEqual(snapshot.team1);expect(teams.getTeam({projectId:snapshot.scope2.projectId,teamId:snapshot.scope2.teamId})).toEqual(snapshot.team2);
  expect(mem.list(snapshot.scope1)).toEqual([snapshot.memory1]);expect(mem.list(snapshot.scope2)).toEqual([snapshot.memory2]);expect(mem.history({...snapshot.scope1,memoryId:snapshot.memory1.id})).toEqual(snapshot.p1History);expect(mem.history({...snapshot.scope2,memoryId:snapshot.memory2.id})).toEqual(snapshot.p2History);
  expect(mem.listProposals({projectId:snapshot.scope1.projectId,teamId:snapshot.scope1.teamId})).toEqual(snapshot.pending);expect(mem.list(snapshot.shared1)).toEqual([]);expect(mem.list(snapshot.shared2)).toEqual([]);
  const u=snapshot.unresolvedPrecondition;expect(mem.content.unsettled()).toEqual(u.actualJournal);expect(()=>mem.content.read(snapshot.owner,'memory',u.ref)).toThrow();expect(sha(readFileSync(u.path))).toBe(u.sha);
  // Same actual startup cleanup as main production, only owned kinds: no
  // automatic deletion of the real prepared uncertain object.
  for(const [content,kinds] of [[bots.content,['template','instance','team']],[new BotContentStore(client.sqlite,roots.work),['work']],[mem.content,['memory-private','memory-team']]] as const){expect(content.recoverAborted(kinds)).toEqual([])}
  expect(mem.content.unsettled()).toEqual(u.actualJournal);expect(sha(readFileSync(u.path))).toBe(u.sha);
  const projects=new ProjectService(client.db,new SecretsStore(client.db,cipher));expect(projects.getProject(snapshot.scope1.projectId)).toEqual(snapshot.project1);expect(projects.getProject(snapshot.scope2.projectId)).toEqual(snapshot.project2);
  expect(checkObjects(client.sqlite)).toEqual(snapshot.actualContentRefs);expect(cipherCalls).toBe(0);emptyCounts(client.sqlite);
  writeFileSync(join(D,'evidence','reopen-verification.json'),JSON.stringify({ready,activationCount,recoveryCount,cipherCalls,allPhysicalOriginalsExact:true,modelOrNativeRuns:0,pendingRetained:true,uncertainRetained:true,allCurrentProjectsAndTeamsReadable:true,allLayer:'production local non-GUI managed startup + I, App remains not run'},null,2));
 }finally{client.close()}
},60000);
