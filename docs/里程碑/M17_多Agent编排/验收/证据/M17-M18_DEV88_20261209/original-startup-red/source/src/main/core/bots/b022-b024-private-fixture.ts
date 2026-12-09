import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,realpathSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type Database from 'better-sqlite3';
import {acquireBusinessHostOwnership} from '../../db/database-access-gate';
import {registerBusinessHostEpoch} from '../../db/business-host-ownership';
import {openManagedDatabase} from '../../db/managed-client';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {BotWorkService} from './work-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotDistribution} from './official-seeds';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {AgentService} from '../ai/agent-service';
import {SecretsStore} from '../../secrets';
import type {BotConfigInput} from '@shared/bot-config';
const ROOT='/private/tmp/willyou-b022-b024-dev87.SxdrM7', DATA=join(ROOT,'userData'), HOME=join(ROOT,'home'), E=join(ROOT,'evidence'), DB=join(DATA,'smartdd.db');
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
assert.equal(realpathSync(ROOT),ROOT);assert.equal(realpathSync(HOME),HOME);assert.equal(process.env.HOME,HOME);assert.equal(process.env.SMARTDD_USER_DATA,DATA);assert.equal(process.env.ELECTRON_RUN_AS_NODE,'1');assert(!existsSync(DATA));
assert.equal(sha(readFileSync(join(E,'willyou-process-identity'))),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
const put=(n:string,v:unknown)=>writeFileSync(join(E,n+'.json'),JSON.stringify(v,null,2)+'\n',{mode:0o600});
const tableNames=(db:Database.Database)=>db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
const allTables=(db:Database.Database)=>Object.fromEntries(tableNames(db).map(t=>{assert.match(t,/^[A-Za-z0-9_]+$/);const rows=db.prepare('SELECT * FROM "'+t+'"').all().map(x=>JSON.stringify(x)).sort();return[t,{count:rows.length,sha256:sha(JSON.stringify(rows))}]}));
const raw=(db:Database.Database,t:string)=>{assert.match(t,/^[A-Za-z0-9_]+$/);return db.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all();};
const steps:any[]=[];const stage=(name:string,actual:unknown)=>{steps.push({name,passed:true,actual,at:new Date().toISOString()});put('actual-stages',steps)};
const identity=(p:string)=>{assert.equal(realpathSync(p),p);const s=lstatSync(p,{bigint:true});return{path:p,dev:String(s.dev),ino:String(s.ino),nlink:String(s.nlink),bytes:String(s.size)}};
const now=Date.now;
const protectedChanges=['bot_works','bot_work_confirmations','bot_work_events'];
const starterMetadata=['ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'];
const safetyTables=['agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_directory_queue','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_operation_evidence','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_launch_preparations','app_secrets','ai_providers','application_connections','application_project_bindings','application_invocations','agent_requests','agent_intents','agent_pending_cleanup','agent_workspaces','bot_work_decisions','bot_actual_results','bot_group_question_admissions','bot_native_profile_probes','bot_team_execution_snapshots','bot_member_queue_order','bot_private_workspaces'];
async function main(){
 mkdirSync(DATA,{mode:0o700});const processIdentity=reader.read(process.pid);assert(processIdentity);const owner={instanceId:randomUUID(),...processIdentity},gate=await acquireBusinessHostOwnership(DATA,{timeoutMs:1000});let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined,complete=false;
 try{
  client=await openManagedDatabase(DB,{processes:reader});const db=client.sqlite;registerBusinessHostEpoch(db,gate,owner,reader);
  const works=new BotWorkService(db,join(DATA,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}),methods=new OfficialBotMethods(db,DATA),bots=new BotConfigurationService(db,join(DATA,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(bots,now,undefined,works.clock);
  installOfficialBotDistribution(bots,teams,methods);
  // Same qualified-by-nobody local catalog initialization as actual DEV86 A050;
  // this fixture does not detect a native tool, start it or create credentials.
  db.exec("INSERT INTO ai_profiles(id,name,runner,is_default,created_at,updated_at) VALUES('profile-local','B022/B024 isolated no qualification','codex',1,1,2)");
  const migration=migrateAgentProfiles(client.db);assert.deepEqual(migration.migrated,['profile-local']);
  const svc=new AgentService(client.db,new SecretsStore(client.db,{isAvailable:()=>false,encrypt:()=>{throw Error('No credentials')},decrypt:()=>{throw Error('No credentials')}}));
  const known=svc.tools();assert.equal(known.length,1);assert.equal(known[0].login,'none');assert.equal(known[0].installed,false);svc.recordTools(known);
  const configs=svc.configs();assert.equal(configs[0].available,false);assert.equal(configs[0].loggedOut,true);assert.equal(configs[0].homeVisible,false);assert.equal(configs[0].isDefault,false);
  stage('normal-isolated-no-qualification-local-catalogue',{migration,knownUnqualified:svc.tools(),configs,officialDistribution:true,actualDetection:false,secretRead:false});
  const config:BotConfigInput={name:'B022/B024 合成历史本地负责人',description:'仅检查本轮独立需求版本及草案取消历史，不执行任务',avatar:{kind:'initials',color:'#668899'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile-local',model:'isolated-no-execution-fixture',effort:'high'},skills:[],soul:'仅展示独立合成文字及原需求版本。',scope:'没有启动任务、工具、模型或外部业务授权。',sop:'只读原历史；仅准确保留本轮真实用户草案操作。'};
  const t=bots.createTemplate({config});
  function project(label:'P1'|'P2'){
   const projectId=randomUUID(),directoryId=randomUUID(),projectRoot=join(ROOT,'project-'+label.toLowerCase()),name='需求历史 '+label+' 独立项目';
   mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'owned.txt'),'Owned local synthetic '+label+' only.\n',{mode:0o600});
   db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,now(),now());db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,now(),now());
   const slots=[{slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}],team=teams.createTeam({projectId,name:name+' 团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
   return{label,projectId,directoryId,projectRoot,name,teamId:team.id,teamName:team.name,groupId:team.groupId,leadId:team.members[0].id,leadRevisionId:team.members[0].revision.id};
  }
  const p1=project('P1'),p2=project('P2');
  type Project=typeof p1;
  const attachment=(text:string)=>({kind:'upload' as const,name:'原精确合成边界.txt',mime:'text/plain',base64:Buffer.from(text,'utf8').toString('base64')});
  const draft=(p:Project,title:string,markdown:string,criterion:string,attachments:ReturnType<typeof attachment>[]=[])=>works.createDraft({projectId:p.projectId,teamId:p.teamId,origin:{kind:'group',groupId:p.groupId},clientRequestId:randomUUID(),directoryId:p.directoryId,requirement:{title,markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:criterion}],attachments}});
  const scope=(w:ReturnType<typeof draft>)=>({workId:w.id,projectId:w.projectId,teamId:w.teamId,origin:w.origin});
  const orig=draft(p1,'B022 同一工作原需求 V1','B022 V1：仅核两个合成纸盒。\n\n旧边界：不含第三个纸盒。','原 V1 必须保留旧边界两个纸盒。',[attachment('B022 original V1 fixed harmless text: two boxes\n')]);
  const B022=works.reviseRequirement({...scope(orig),expectedRevisionId:orig.requirement.id,requirement:{title:'B022 同一工作当前需求 V2',markdown:'B022 V2：核三个合成纸盒。\n\n当前边界：包含第三个纸盒，不进行任何外部任务。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'当前 V2 必须明确三个纸盒。'}],attachments:[attachment('B022 current V2 fixed harmless text: three boxes\n')]}});
  assert.equal(B022.id,orig.id);assert.equal(B022.state,'draft');assert.equal(B022.run,null);assert.equal(B022.confirmation,null);assert.notEqual(B022.requirement.id,orig.requirement.id);assert.notEqual(B022.requirement.digest,orig.requirement.digest);const history22=works.listRequirements(scope(B022));assert.deepEqual(history22,[B022.requirement,orig.requirement]);
  assert.deepEqual(works.getRequirement({...scope(B022),revisionId:orig.requirement.id}),orig.requirement);assert.deepEqual(works.getRequirement({...scope(B022),revisionId:B022.requirement.id}),B022.requirement);
  // Real production negative I, on the SAME physical B022 draft: exact old
  // version is no valid user confirmation. No new request, attempt or Run.
  const beforeOld=allTables(db);let staleError='';try{works.confirmRequirement({...scope(B022),revisionId:orig.requirement.id,contentDigest:orig.requirement.digest});assert.fail('old requirement must reject');}catch(e){staleError=String(e);}assert(staleError.includes('不能确认取消、过时或摘要不符的需求稿'),staleError);assert.deepEqual(allTables(db),beforeOld);assert.deepEqual(works.getWork(scope(B022)),B022);
  stage('real-immutable-v1-v2-and-stale-v1-confirm-refused',{scope:scope(B022),current:B022,old:orig.requirement,history:history22,staleError,noBusinessDelta:true});
  const B024draft=draft(p1,'B024 本轮待真实确认取消的草案','B024：合成纸盒草案。\n\n本草案只供实际用户确认取消，不会发起任何模型。','草案取消应保留原目标和原历史。');assert.equal(B024draft.state,'draft');assert.equal(B024draft.run,null);
  const oldCancelled=draft(p2,'B024 独立已取消历史对照','B024 P2：独立的已取消合成历史，不是本轮界面取消动作。','确认历史保留且不能继续原草案。');
  const control=works.cancelDraft({...scope(oldCancelled),expectedRevisionId:oldCancelled.requirement.id});assert.equal(control.state,'cancelled');assert.equal(control.run,null);assert.equal(control.confirmation,null);assert.deepEqual(control.requirement,oldCancelled.requirement);assert.deepEqual(works.listRequirements(scope(control)),[oldCancelled.requirement]);
  const beforeCancel=allTables(db);let denyContinue='';try{works.confirmedForLaunch(scope(control));assert.fail('cancelled draft cannot continue');}catch(e){denyContinue=String(e);}assert(denyContinue.includes('工作尚未以当前需求稿明确确认或已受理'));assert.deepEqual(allTables(db),beforeCancel);
  stage('real-draft-and-independent-cancelled-local-history-control',{B024Draft:{scope:scope(B024draft),work:B024draft},independentCancelled:{scope:scope(control),work:control,history:works.listRequirements(scope(control))},cancelledLaunchRefused:denyContinue,preconditionNotUiAction:true,noBusinessDeltaForRefusal:true});
  const tableList=tableNames(db);assert(safetyTables.every(t=>tableList.includes(t)),'required safety table missing');const selected=safetyTables;const safety=Object.fromEntries(selected.map(t=>[t,Number(db.prepare('SELECT count(*) FROM "'+t+'"').pluck().get())]));assert(Object.values(safety).every(n=>n===0),JSON.stringify(safety));
  assert.equal(db.prepare('SELECT count(*) FROM bot_works').pluck().get(),3);assert.equal(db.prepare('SELECT count(*) FROM bot_requirement_revisions').pluck().get(),4);assert.equal(db.prepare('SELECT count(*) FROM bot_work_confirmations').pluck().get(),0);assert.equal(db.prepare('SELECT count(*) FROM business_host_epochs').pluck().get(),1);
  const tables=allTables(db),rawBusiness=Object.fromEntries([...protectedChanges,'bot_requirement_revisions','bot_launch_preparations','bot_work_runs','business_host_epochs','bot_launch_clock','ai_profiles','ai_run_configs','ai_tools','app_settings'].map(t=>[t,raw(db,t)]));
  const rawStartup=Object.fromEntries(starterMetadata.map(t=>[t,raw(db,t)]));
  put('actual-result',{caseIds:['M18-B022','M18-B024'],passed:true,sourceBoundary:'Real production Work requirements, CAS stale-confirm refusal and cancelled history. No actual native/provider/qualification or formal Run. New UI actions not pre-executed.',sourceManifestSHA:'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95',root:ROOT,data:DATA,home:HOME,owner,processIdentity,gateBinding:gate.binding,db:identity(DB),gate:identity(join(DATA,'.business-host-owner.sqlite')),projects:[p1,p2],B022:{scope:scope(B022),work:B022,old:orig.requirement,current:B022.requirement,history:history22,staleError},B024:{scope:scope(B024draft),work:B024draft,history:works.listRequirements(scope(B024draft))},control:{scope:scope(control),work:control,history:works.listRequirements(scope(control)),denyContinue},tables,rawBusiness,rawStartup,starterMetadata,protectedChanges,safety,steps,integrity:db.pragma('quick_check'),foreignKeys:db.pragma('foreign_key_check'),noFormalWorkRun:true,noCredential:true});
  complete=true;
 }finally{client?.close();gate.release();}
 assert(complete);put('worker-closed',{owner,processIdentity,dbClosed:true,gateReleased:true});
}
void main().catch(e=>{put('failure',{identity:reader.read(process.pid),steps,error:String(e?.stack??e)});process.stderr.write(String(e?.stack??e));process.exitCode=1});
