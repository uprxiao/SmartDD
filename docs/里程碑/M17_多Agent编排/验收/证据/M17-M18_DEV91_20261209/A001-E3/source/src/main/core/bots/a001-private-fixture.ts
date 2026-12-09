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
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {AgentStore,type AgentSelection} from '../agent/agent-store';
import {SecretsStore} from '../../secrets';
import {providerModelSchema} from '@shared/ai-agents';
import {publicLocalMagpie} from '@shared/ai-provider-presets';
const ROOT='/private/tmp/willyou-a001-dev87.vhaQHq',DATA=join(ROOT,'userData'),HOME=join(ROOT,'home'),E=join(ROOT,'evidence'),DB=join(DATA,'smartdd.db');
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
assert.equal(realpathSync(ROOT),ROOT);assert.equal(realpathSync(HOME),HOME);
assert.equal(process.env.HOME,HOME);assert.equal(process.env.SMARTDD_USER_DATA,DATA);
assert.equal(process.env.ELECTRON_RUN_AS_NODE,'1');assert(!existsSync(DATA));
assert.equal(sha(readFileSync(join(E,'willyou-process-identity'))),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
const put=(n:string,v:unknown)=>writeFileSync(join(E,n+'.json'),JSON.stringify(v,null,2)+'\n',{mode:0o600});
const tableNames=(db:Database.Database)=>db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
const raw=(db:Database.Database,t:string)=>{assert.match(t,/^[A-Za-z0-9_]+$/);return db.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all();};
const allTables=(db:Database.Database)=>Object.fromEntries(tableNames(db).map(t=>{const rows=raw(db,t).map(x=>JSON.stringify(x)).sort();return[t,{count:rows.length,sha256:sha(JSON.stringify(rows))}]}));
const steps:any[]=[];const stage=(name:string,actual:unknown)=>{steps.push({name,passed:true,actual,at:new Date().toISOString()});put('actual-stages',steps)};
const identity=(p:string)=>{assert.equal(realpathSync(p),p);const s=lstatSync(p,{bigint:true});return{path:p,dev:String(s.dev),ino:String(s.ino),nlink:String(s.nlink),bytes:String(s.size)}};
const now=Date.now;
const parentModel='a001-parent-fixed-text',childModel='a001-child-fixed-text',endpoint='http://127.0.0.1:3425/v1';
const safetyZero=['agent_turns','agent_bindings','agent_items','agent_directory_queue','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes','bot_works','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_operation_evidence','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_launch_preparations','app_secrets','application_connections','application_project_bindings','application_invocations','agent_requests','agent_intents','agent_pending_cleanup','agent_workspaces','bot_work_decisions','bot_actual_results','bot_group_question_admissions','bot_native_profile_probes','bot_team_execution_snapshots','bot_member_queue_order','bot_private_workspaces','schedule_occurrences','schedule_workspace_links','scheduled_turn_origins','schedule_plans'];
const startupMeta=['ai_tools','app_settings','application_binding_slot_revisions','application_catalog_state','application_host_applications','application_host_providers','application_project_settings','bot_launch_clock','builtin_plugin_defaults','builtin_plugin_project_preferences','business_host_epochs','capability_active_packages','capability_agent_adapters','capability_builtin_package_sources','capability_install_journal','capability_package_contracts','capability_packages','capability_registry','capability_registry_preferences','capability_resource_dependencies','capability_resource_leases','capability_resource_operations','capability_resources','plugin_builtin_migrations','plugin_connection_defaults','plugin_installations','plugin_lifecycle_changes','plugin_packages','plugin_project_preferences','plugin_runtime_leases','skill_versions'];
async function main(){
 mkdirSync(DATA,{mode:0o700});const processIdentity=reader.read(process.pid);assert(processIdentity);
 const owner={instanceId:randomUUID(),...processIdentity},gate=await acquireBusinessHostOwnership(DATA,{timeoutMs:1000});
 let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined,complete=false;
 let cipherCalls=0,providerCalls=0;
 try{
  client=await openManagedDatabase(DB,{processes:reader});const db=client.sqlite;registerBusinessHostEpoch(db,gate,owner,reader);
  const works=new BotWorkService(db,join(DATA,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}),methods=new OfficialBotMethods(db,DATA),bots=new BotConfigurationService(db,join(DATA,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(bots,now,undefined,works.clock);
  installOfficialBotDistribution(bots,teams,methods);
  const secrets=new SecretsStore(client.db,{isAvailable:()=>false,encrypt(){cipherCalls++;throw Error('No credential write authorized');},decrypt(){cipherCalls++;throw Error('No credential read authorized');}});
  const agents=new AgentService(client.db,secrets),providers=new ProviderService(client.db,secrets,agents,{fetch:async()=>{providerCalls++;throw Error('No provider request during fixture preparation');}});
  const proof=JSON.parse(readFileSync(join(E,'source-and-tool-proof.json'),'utf8'));
  assert.equal(proof.candidateTool.selected,'/Users/liubu/.local/bin/codex');
  assert.equal(realpathSync(proof.candidateTool.selected),proof.candidateTool.realpath);
  assert.equal(sha(readFileSync(proof.candidateTool.realpath)),proof.candidateTool.wrapperSHA256);
  agents.recordTool({id:'tool-codex',kind:'codex',executable:proof.candidateTool.selected,customPath:proof.candidateTool.selected,version:proof.candidateTool.packageVersion,installed:true,login:'none'});
  const model=(id:string)=>providerModelSchema.parse({id,name:id,contextWindow:32768,offline:false,availability:{codex:'untested',claude:'untested'},codex:{reasoningLevels:['medium'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}});
  const provider=providers.save({name:'A001 keyless exact local loopback',preset:'magpie',endpoints:{responses:endpoint},authType:'bearer',key:null,models:[model(parentModel),model(childModel)],recommended:{codex:parentModel}});
  assert(publicLocalMagpie(provider.preset,provider.endpoints));assert.deepEqual(provider.endpoints,{responses:endpoint});
  assert(provider.models.every(x=>x.availability.codex==='untested'&&x.availability.claude==='untested'));
  // One configured profile is the actual product's unique tool/provider pair. Ordinary
  // delegation supports selecting the second model in the same profile.
  const config=agents.saveConfig({name:'A001 私有本机固定文本',toolId:'tool-codex',source:'provider',providerId:provider.id,models:[parentModel,childModel],defaultModel:parentModel,homeVisible:true});
  assert(config.available);assert.equal(config.source,'provider');assert.equal(config.providerId,provider.id);assert.equal(agents.tools()[0].login,'none');
  assert.equal(agents.configs().length,1);assert.deepEqual(config.models,[parentModel,childModel]);
  const connection=providers.runtimeConnection(provider.id,'codex');
  assert.deepEqual(connection.target.endpoints,{responses:endpoint});assert.equal(connection.target.key,'magpie-codex');
  stage('normal-local-keyless-config-with-two-fixed-model-identities',{tool:agents.tools()[0],provider:{id:provider.id,name:provider.name,preset:provider.preset,endpoints:provider.endpoints,identityRevision:provider.identityRevision,models:provider.models},config,publicLocalMode:true,actualProviderModelProbed:false,noLoginOrSecret:true,officialDistribution:true});
  function project(label:'A'|'B'){
   const projectId=randomUUID(),directoryId=randomUUID(),projectRoot=join(ROOT,'project-'+label.toLowerCase()),name='A001 '+label+' 新私有合成项目';
   mkdirSync(projectRoot,{mode:0o700});const owned=join(projectRoot,'owned.txt');writeFileSync(owned,'A001 independent owned synthetic '+label+' only.\n',{mode:0o600,flag:'wx'});
   db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,now(),now());
   db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,now(),now());
   return{label,projectId,directoryId,projectRoot,name,ownedFile:{...identity(owned),sha256:sha(readFileSync(owned))}};
  }
  const p1=project('A'),p2=project('B');
  const store=new AgentStore(db,{artifactDir:join(DATA,'agent-artifacts')});
  const selection:AgentSelection={driverId:'codex-app-server',profileId:config.id,model:parentModel,tier:'ask',effort:'medium',carryExtensions:false,extensionPreferences:{[config.id]:false}};
  const tasks=[p1,p2].map((p,i)=>{
   const title=i===0?'A001 普通原入口 · 真实合成问答与临时委派':'A001 独立普通原任务 · 不启动的对照';
   const id=store.createTask({projectId:p.projectId,dirId:p.directoryId,cwd:p.projectRoot,title,selection}),row=store.task(id);
   assert(row);assert.equal(db.prepare('SELECT mode FROM agent_tasks WHERE task_id=?').pluck().get(id),'single');assert.equal(row.parent_task_id,null);assert.equal(row.cwd,p.projectRoot);assert.deepEqual(JSON.parse(row.selection_json),selection);assert.deepEqual(store.queuedTurns(id),[]);
   return{taskId:id,title,project:p,row,expectedInitialMode:'single',knownNeverIssued:true};
  });
  // An inert, owned method file for the OPTIONAL independent ordinary Skills
  // catalogue check. It has no scripts, tool definitions, URLs, native permission,
  // credential, or automatic approval. The worker DOES NOT mark it managed.
  const skillDir=join(p2.projectRoot,'.agents/skills/a001-benign-note');mkdirSync(skillDir,{mode:0o700,recursive:true});
  const skillPath=join(skillDir,'SKILL.md');
  writeFileSync(skillPath,'---\nname: a001-benign-note\ndescription: Inert owned synthetic text for catalogue selection and removal.\n---\n\nA001 inert note: two colored paper boxes. No command, external access, or tool is part of this method.\n',{mode:0o600,flag:'wx'});
  stage('existing-original-ordinary-task-and-inert-independent-method-source',{projects:[p1,p2],tasks,skill:{name:'a001-benign-note',projectId:p2.projectId,file:{...identity(skillPath),sha256:sha(readFileSync(skillPath))},notManagedByFixture:true,carryExtensionsInitiallyFalse:true,exactOrdinaryChildProfileExtensionPreferenceFalse:true},noBotTeamOrWorkCreated:true,ordinaryDelegationNotYetEnabled:true});
  const tableList=tableNames(db);assert.equal(tableList.length,170);
  assert(safetyZero.every(t=>tableList.includes(t)),'required safety table missing');
  const safety=Object.fromEntries(safetyZero.map(t=>[t,raw(db,t).length]));assert(Object.values(safety).every(n=>n===0),JSON.stringify(safety));
  assert.equal(raw(db,'agent_tasks').length,2);assert.equal(raw(db,'agent_events').length,2);
  assert.equal(raw(db,'tasks').length,2);assert.equal(raw(db,'ai_providers').length,1);assert.equal(raw(db,'ai_run_configs').length,1);
  assert.equal(raw(db,'business_host_epochs').length,1);assert.equal(cipherCalls,0);assert.equal(providerCalls,0);
  assert.deepEqual(db.pragma('foreign_key_check'),[]);assert.equal(db.pragma('quick_check',{simple:true}),'ok');
  const tables=allTables(db),rawStartup=Object.fromEntries(startupMeta.map(t=>[t,raw(db,t)])),rawBusiness=Object.fromEntries(['projects','project_dirs','tasks','agent_tasks','agent_events','ai_tools','ai_profiles','ai_run_configs','ai_providers','bot_launch_clock','business_host_epochs'].map(t=>[t,raw(db,t)]));
  put('actual-result',{caseIds:['M17-A001','M18-B001','M18-B064 optional'],passed:true,sourceBoundary:'Real ordinary task/config/official catalogue initialization only. Native, ordinary delegation, old completed history, normal Skills UI and App have not been executed. Fixed loopback model identities are intentionally untested; no provider request or login.',sourceManifestSHA:proof.sourceManifestSha256,root:ROOT,data:DATA,home:HOME,owner,processIdentity,gateBinding:gate.binding,db:identity(DB),gate:identity(join(DATA,'.business-host-owner.sqlite')),projects:[p1,p2],tasks,provider:{id:provider.id,revision:provider.identityRevision,preset:provider.preset,endpoints:provider.endpoints,config,models:[parentModel,childModel],actualTargetRevisionMustBeReadAtRuntime:true,login:'none',modelProbed:false},inertSkill:{name:'a001-benign-note',projectId:p2.projectId,file:{...identity(skillPath),sha256:sha(readFileSync(skillPath))}},tables,rawStartup,rawBusiness,startupMeta,safety,steps,integrity:'ok',foreignKeys:[],noCredential:true,noNative:true,providerCalls,cipherCalls});
  complete=true;
 }finally{client?.close();gate.release();}
 assert(complete);put('worker-closed',{owner,processIdentity,dbClosed:true,gateReleased:true});
}
void main().catch(e=>{put('failure',{identity:reader.read(process.pid),steps,error:String(e?.stack??e)});process.stderr.write(String(e?.stack??e));process.exitCode=1});
