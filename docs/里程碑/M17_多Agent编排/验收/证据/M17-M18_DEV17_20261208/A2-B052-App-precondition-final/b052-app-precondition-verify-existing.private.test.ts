import {it,expect} from 'vitest';
import {join} from 'node:path';
import {realpathSync,lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {openManagedDatabase} from './managed-client';
import {acquireDatabaseAccess} from './database-access-gate';
import {MigrationJournals} from './migration-journal';
import {bundledMigrations,planMigrations} from './migrations';
import {ResourceStore} from '../core/applications/resource-store';
import {MacProcessIdentityReader} from '../core/applications/process-identity';
import {builtinActivationRequired,builtinActivationReport,activateBuiltinDistribution,recoverBuiltinActivation} from '../core/applications/activation-startup';
import {ProjectService} from '../core/projects/project-service';
import {SecretsStore} from '../secrets';
import {BotConfigurationService} from '../core/bots/configuration-service';
import {BotTeamService} from '../core/bots/team-service';
import {BotWorkService} from '../core/bots/work-service';
import {BotMemoryService} from '../core/bots/memory-service';
import {botCanonicalDigest} from '../core/bots/content-store';
import {OfficialBotMethods,} from '../core/bots/official-methods';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
it('B052 existing exact physical precondition after third diagnostic asar failure: actual same managed root, stable owner and all bytes verified, no provision re-run',async()=>{
 const D=realpathSync(process.env.WY_B052_PRECONDITION_ROOT!),Q=JSON.parse(readFileSync(join(D,'evidence','existing-exact-input.json'),'utf8'));
 const data=realpathSync(Q.userData),resources=realpathSync(Q.packageResources),helper=join(resources,'native/willyou-process-identity'),bundles=join(resources,'capability-bundles');
 expect(D).toBe(Q.root);expect(data).toBe(process.env.SMARTDD_USER_DATA);expect(lstatSync(data).ino).toBe(Q.rootInode);expect(lstatSync(Q.dbFile).ino).toBe(Q.dbInode);expect(lstatSync(join(data,'.database-access.sqlite')).ino).toBe(Q.gateInode);
 expect(sha(readFileSync(helper))).toBe(Q.nativeIdentitySHA256);expect(sha(readFileSync(join(bundles,'index.json')))).toBe(Q.bundleIndexSHA256);
 let activate=0,recover=0,cipherCalls=0;
 const reader=new MacProcessIdentityReader(helper);expect(reader.read(process.pid)?.pid).toBe(process.pid);
 const client=await openManagedDatabase(Q.dbFile,{processes:reader,activationRequired:s=>builtinActivationRequired(s,bundles),activate:async(s,l)=>{activate++;await activateBuiltinDistribution(s,l,bundles)},recoverActivation:async(s,l,id)=>{recover++;await recoverBuiltinActivation(s,l,id,bundles)}});
 try{
  const db=client.sqlite;expect(activate).toBe(0);expect(recover).toBe(0);expect(planMigrations(db,bundledMigrations()).pending).toEqual([]);
  const store=new ResourceStore(db,data,undefined,{processes:reader}),activation=builtinActivationReport(store,bundles);expect(activation.targets).toEqual([]);expect(activation.preflight).toBeNull();
  const state=db.prepare('SELECT * FROM capability_store_state').get() as any;expect(state).toMatchObject({maintenance_state:'ready',store_id:store.storeId});
  const operations=db.prepare('SELECT operation_id,kind,state FROM capability_resource_operations ORDER BY operation_id').all() as any[];expect(operations.every(o=>o.state==='committed')).toBe(true);expect(db.prepare("SELECT count(*) FROM capability_resource_leases WHERE state<>'released'").pluck().get()).toBe(0);
  const lease=await acquireDatabaseAccess(data,'shared');let journals;try{journals=new MigrationJournals(store,lease).list();expect(journals).toHaveLength(1);expect(journals[0].state).toBe('complete')}finally{lease.release()}
  const gate=new Database(join(data,'.database-access.sqlite'),{readonly:true,fileMustExist:true});let binding;try{binding=JSON.parse(gate.prepare('SELECT binding FROM database_access_identity WHERE id=1').pluck().get() as string);expect(binding.root.path).toBe(data);expect(binding.root.ino).toBe(Q.rootInode);expect(binding.gate.ino).toBe(Q.gateInode);expect(gate.pragma('application_id',{simple:true})).toBe(1465470028)}finally{gate.close()}
  const methods=new OfficialBotMethods(db,data),roots={config:join(data,'bot-content'),memory:join(data,'bot-memory-content'),work:join(data,'bot-work-content')},bots=new BotConfigurationService(db,roots.config,{officialMethodAvailable:id=>methods.status(id)?.available===true}),work=new BotWorkService(db,roots.work),teams=new BotTeamService(bots,Date.now,undefined,work.clock),mem=new BotMemoryService(db,roots.memory);
  const projects=new ProjectService(client.db,new SecretsStore(client.db,{isAvailable:()=>false,encrypt(){cipherCalls++;throw Error('not authorized')},decrypt(){cipherCalls++;throw Error('not authorized')}}));
  const entries=(expected:any)=>{
   const proj=projects.getProject(expected.id);expect(proj.name).toBe(expected.name);expect(proj.dirs[0]).toMatchObject({id:expected.dir.id,path:expected.dir.path,label:expected.dir.label,status:{available:true,isDirectory:true,exists:true}});expect(lstatSync(expected.dir.path).ino).toBe(expected.marker.inode);expect(sha(readFileSync(expected.marker.path))).toBe(expected.marker.sha);
   const team=teams.getTeam({projectId:proj.id,teamId:expected.team.id});expect(team).toMatchObject({id:expected.team.id,groupId:expected.team.group_id,leadInstanceId:expected.team.lead_instance_id,name:expected.team.name});expect(team.members).toHaveLength(2);
   const member=team.members.find(m=>m.id===expected.team.lead_instance_id)!;expect(member.revision.config.model.kind).toBe('recommendation');
   const scope={projectId:proj.id,teamId:team.id,owner:{kind:'private' as const,instanceId:member.id}},shared={projectId:proj.id,teamId:team.id,owner:{kind:'team' as const}};
   const current=mem.list(scope);expect(current).toHaveLength(1);expect(current[0]).toMatchObject({id:expected.memory.id,state:'active',revision:{id:expected.memory.current_revision_id,source:{kind:'user',actorRef:'trusted-main-renderer'}}});
   const history=mem.history({...scope,memoryId:expected.memory.id});expect(history).toHaveLength(expected.revisions.length);
   for(const [i,h] of history.entries()){const r=expected.revisions[i],meta=JSON.parse(r.metadata_json);expect(h).toMatchObject({id:r.id,number:r.ordinal,digest:r.digest,source:JSON.parse(r.source_json)});expect(sha(Buffer.from(h.memory.markdown,'utf8'))).toBe(meta.content.digest)}
   expect(mem.list(shared)).toEqual([]);return{project:proj,team,member,scope,shared,current:current[0],history,pending:mem.listProposals({projectId:proj.id,teamId:team.id})};
  };
  const P1=entries(Q.p1),P2=entries(Q.p2);expect(P1.history).toHaveLength(2);expect(P2.history).toHaveLength(1);expect(P1.current.revision.memory.markdown).toBe('B052 P1 V2 当前原正文；两编辑窗口都必须从这一版起。');
  expect(P1.pending).toHaveLength(1);expect(P1.pending[0].proposal).toMatchObject({id:Q.p1.pending[0].id,state:'pending',revision_id:Q.p1.pending[0].revision_id});expect(P2.pending).toEqual([]);expect(()=>mem.history({...P2.scope,memoryId:P1.current.id})).toThrow('不属于');
  const u=Q.unknown,ref=u.objects[0].ref,unknownPath=join(roots.memory,'objects',botCanonicalDigest(u.owner),ref.id);expect(mem.content.unsettled()).toHaveLength(1);expect(mem.content.unsettled()[0].id).toBe(u.operationId);expect(()=>mem.content.read(u.owner,'memory',ref)).toThrow('未处于有效提交状态');expect(sha(readFileSync(unknownPath))).toBe(ref.digest);
  // Same cleanup route as actual App; in a fresh precondition there are no
  // aborted receipts and it must not touch unresolved prepared bytes.
  expect(mem.content.recoverAborted(['memory-private','memory-team'])).toEqual([]);expect(sha(readFileSync(unknownPath))).toBe(ref.digest);
  const objects=(db.prepare("SELECT id,owner_kind,owner_id,project_id,content_kind,digest,bytes FROM bot_content_objects ORDER BY owner_kind,owner_id,id").all() as any[]).map(r=>{
   const root=r.owner_kind==='work'?roots.work:r.owner_kind.startsWith('memory-')?roots.memory:roots.config;
   const path=join(root,'objects',botCanonicalDigest({kind:r.owner_kind,id:r.owner_id,projectId:r.project_id}),r.id),bytes=readFileSync(path);expect(sha(bytes)).toBe(r.digest);expect(bytes.length).toBe(r.bytes);expect(lstatSync(path).isFile()).toBe(true);expect(lstatSync(path).isSymbolicLink()).toBe(false);return {...r,path,actualSHA256:sha(bytes)};
  });
  const counts=Object.fromEntries(['agent_tasks','tasks','capability_runs','bot_works','bot_work_runs','bot_admissions','app_secrets','ai_profiles','ai_agent_configs','ai_providers'].filter(t=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)).map(t=>{const n=db.prepare('SELECT count(*) FROM '+t).pluck().get();expect(n).toBe(0);return [t,n]}));expect(cipherCalls).toBe(0);expect(db.pragma('foreign_key_check')).toEqual([]);
  const official=db.prepare("SELECT COUNT(*) FROM bot_templates WHERE json_extract(origin_json,'$.kind')='official'").pluck().get();expect(official).toBe(6);
  writeFileSync(join(D,'evidence','verified-existing-state.json'),JSON.stringify({root:D,userData:data,home:join(D,'home'),cliHome:join(D,'cli-home'),dbFile:Q.dbFile,packageResources:resources,packageAsarPhysicalSHA256:Q.packageAsarSHA256,roots,binding,storeState:state,operations,journals,activation,activate,recover,objects,counts,cipherCalls,P1,P2,unknown:{manifest:u,ref,path:unknownPath,actualSHA256:sha(readFileSync(unknownPath)),state:'prepared',notRegistered:true},dbInode:lstatSync(Q.dbFile).ino,gateInode:lstatSync(join(data,'.database-access.sqlite')).ino,officialSeedCount:official,scope:'actual production managed startup and read-only service data, local fixture precondition; no app or native model run'},null,2));
 }finally{client.close()}
},30000);
