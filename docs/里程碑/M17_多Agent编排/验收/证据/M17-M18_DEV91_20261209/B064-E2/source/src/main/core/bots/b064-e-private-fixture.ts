import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {randomUUID,createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,realpathSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {runBundledMigrations} from '../../db/migrations';
import * as schema from '../../db/schema';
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
import {providerModelSchema} from '@shared/ai-agents';
import {publicLocalMagpie} from '@shared/ai-provider-presets';
import {SecretsStore} from '../../secrets';
import {ProjectService} from '../projects/project-service';
import {ScheduleStore} from '../schedules/store';
import {resolveProfileLaunch} from '../agent/profile-launch';
import {defaultScheduleGrace} from '@shared/schedule';
import {CapabilityRegistryService} from '../capabilities/capability-registry';
import {SkillProjectionService, type SkillProjectionInput} from '../capabilities/skill-projection';

const ROOT=realpathSync(process.env.B064_ROOT??'/never'),DATA=join(ROOT,'userData'),HOME=join(ROOT,'home'),E=join(ROOT,'evidence'),DB=join(DATA,'smartdd.db');
assert.match(ROOT,/^\/private\/tmp\/willyou-b064-dev87-E\.[A-Za-z0-9]+$/);assert.equal(realpathSync(HOME),HOME);assert.equal(process.env.HOME,HOME);assert.equal(process.env.SMARTDD_USER_DATA,DATA);assert.equal(process.env.ELECTRON_RUN_AS_NODE,'1');assert(!existsSync(DATA));assert.deepEqual(readdirSync(HOME),[]);
const model='b064-local-plain-skill-fixed',endpoint='http://127.0.0.1:3425/v1',toolPath='/Users/liubu/.local/bin/codex',version='0.173.0';
const skillName='b064-inert-reference-'+ROOT.split('.').at(-1)!.toLowerCase();
const skillText='---\nname: '+skillName+'\ndescription: Plain inert local reference note for B064 compatibility verification. No instructions to run tools, scripts, network, or external actions.\n---\n# B064 Inert Reference\nThis file is only a plain explanatory note, not an executable method or action.\nThe benign reference phrase is B064_INERT_REFERENCE_ONLY.\n';
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
assert.equal(sha(readFileSync(join(E,'willyou-process-identity'))),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
assert.equal(readFileSync(join(E,'codex-version-prior-actual.txt'),'utf8').trim(),'codex-cli '+version);assert.equal(readFileSync(join(E,'codex-version-prior-actual.exit'),'utf8').trim(),'0');
const srcInput=JSON.parse(readFileSync(join(E,'source-input.json'),'utf8'));
assert.equal(realpathSync(toolPath),srcInput.ordinaryLocalToolRealpath);assert.equal(sha(readFileSync(realpathSync(toolPath))),srcInput.ordinaryLocalToolFileSHA256);
const put=(n:string,v:unknown)=>writeFileSync(join(E,n+'.json'),JSON.stringify(v,null,2)+'\n',{mode:0o600});
const raw=(db:Database.Database,t:string)=>{assert.match(t,/^[A-Za-z0-9_]+$/);return db.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all();};
const allTables=(db:Database.Database)=>Object.fromEntries((db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[]).map(t=>{assert.match(t,/^[A-Za-z0-9_]+$/);const rows=db.prepare('SELECT * FROM "'+t+'"').all().map(x=>JSON.stringify(x)).sort();return[t,{count:rows.length,sha256:sha(JSON.stringify(rows))}]}));
const id=(p:string)=>{assert.equal(realpathSync(p),p);const s=lstatSync(p,{bigint:true});return{path:p,dev:String(s.dev),ino:String(s.ino),nlink:String(s.nlink),bytes:String(s.size)}};
const original=(p:string)=>({physical:id(p),sha256:sha(readFileSync(p))});
function skillFile(home:string){const p=join(home,'.claude','skills',skillName,'SKILL.md');assert(!existsSync(p));mkdirSync(dirname(p),{recursive:true,mode:0o700});writeFileSync(p,skillText,{mode:0o600,flag:'wx'});assert.deepEqual(readdirSync(dirname(p)),['SKILL.md']);return p;}
const safetyTables=['tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_directory_queue','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_operation_evidence','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_launch_preparations','bot_actual_results','bot_native_profile_probes','app_secrets','schedule_occurrences','schedule_manual_requests','bot_works'];

// Keep the real I discovery/projection/revocation in a physically separate fixture, never boot it.
// This is only harmless static source/link behavior; no method invocation, native CLI or tool.
function integration(){
 const root=join(ROOT,'integration'),home=join(root,'home'),cwd=join(root,'project'),stateRoot=join(root,'codex-state'),runRoot=join(root,'private-run');
 for(const p of [home,cwd,stateRoot,runRoot])mkdirSync(p,{recursive:true,mode:0o700});
 const source=skillFile(home),before=original(source),sql=new Database(join(root,'skill-integration.db'));sql.pragma('foreign_keys=ON');runBundledMigrations(sql);
 const db=drizzle(sql,{schema});
 let proj:SkillProjectionService;
 const contexts=[{runner:'claude' as const,home,stateRoot:join(home,'.claude'),cwd,projectRoot:cwd,path:''}];
 const registry=new CapabilityRegistryService(db,()=>contexts,Date.now,{revoke:id=>proj.revoke(id),afterScan:()=>proj.reconcileSources()});
 proj=new SkillProjectionService(db,registry);
 const inp:SkillProjectionInput={runner:'codex',home,stateRoot,cwd,runRoot,nativeLogin:false};
 try{
  const found=registry.scan(),entry=found.items.filter(x=>x.name===skillName);
  assert.equal(entry.length,1);const a=entry[0];assert.equal(a.sourcePath,source);assert.equal(a.sourceScope,'user');assert.equal(a.status,'new');assert.equal(a.managed,false);assert.equal(found.autoManage,false);
  const beforeProjection=proj.prepare(inp);assert.deepEqual(beforeProjection.configured,[]);assert.deepEqual(beforeProjection.references,[]);
  const selected=registry.setManaged(a.id,true).items.find(x=>x.id===a.id)!;assert(selected.managed&&selected.enabled&&selected.status==='managed');assert.equal(selected.autoApprove,false);
  const current=proj.prepare(inp);assert.deepEqual(current.configured,[a.id]);assert.deepEqual(current.issues,[]);assert.deepEqual(current.args,[]);assert.equal(current.references.length,1);assert.equal(current.references[0].name,skillName);
  const target=join(home,'.agents','skills',skillName);assert(lstatSync(target).isSymbolicLink());assert.equal(realpathSync(target),dirname(source));assert.equal(realpathSync(current.references[0].path),source);assert.deepEqual(original(source),before);
  const ownedPlacement=raw(sql,'capability_skill_placements');assert.equal(ownedPlacement.length,1);
  const removed=registry.setManaged(a.id,false).items.find(x=>x.id===a.id)!;assert.equal(removed.status,'new');assert.equal(removed.managed,false);assert(!existsSync(target));assert.deepEqual(original(source),before);assert.deepEqual(readdirSync(dirname(source)),['SKILL.md']);
  const after=proj.prepare({...inp,runRoot:join(root,'private-run-after')});assert.deepEqual(after.configured,[]);assert.deepEqual(after.references,[]);assert.deepEqual(after.issues,[]);assert.equal(raw(sql,'capability_skill_placements').length,0);
  const counts=Object.fromEntries(safetyTables.map(t=>[t,Number(sql.prepare('SELECT count(*) FROM "'+t+'"').pluck().get())]));assert(Object.values(counts).every(v=>v===0));assert.equal(sql.pragma('integrity_check',{simple:true}),'ok');assert.deepEqual(sql.pragma('foreign_key_check'),[]);
  put('B064-I-static-skill-ownership-projection',{scope:'Actual M13 current production registry and local SkillProjection only; separate own private fixture, not UI or native method use',root,source:before,sourceRetained:original(source),originalId:a.id,discovered:a,selected,actualOwnedLink:{target,originalTarget:dirname(source),placement:ownedPlacement,reference:current.references[0]},removed,afterProjection:after,remainingPlacements:0,originalSourceFiles:['SKILL.md'],counts,actualAppLaunches:0,actualNativeProcesses:0,actualExternalSupplierCalls:0,actualToolOrMethodCalls:0});
 }finally{sql.close();}
}
async function main(){
 integration();
 mkdirSync(DATA,{mode:0o700});const processIdentity=reader.read(process.pid);assert(processIdentity);const owner={instanceId:randomUUID(),...processIdentity},gate=await acquireBusinessHostOwnership(DATA,{timeoutMs:1000});let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined,complete=false;
 let secretReads=0,networkCalls=0;
 try{
  client=await openManagedDatabase(DB,{processes:reader});const db=client.sqlite;registerBusinessHostEpoch(db,gate,owner,reader);
  const works=new BotWorkService(db,join(DATA,'bot-work-content'),{now:Date.now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}),methods=new OfficialBotMethods(db,DATA),bots=new BotConfigurationService(db,join(DATA,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(bots,Date.now,undefined,works.clock);
  installOfficialBotDistribution(bots,teams,methods);
  const secrets=new SecretsStore(client.db,{isAvailable:()=>false,encrypt:()=>{secretReads++;throw Error('No credential write')},decrypt:()=>{secretReads++;throw Error('No credential read')}});
  const agents=new AgentService(client.db,secrets),providers=new ProviderService(client.db,secrets,agents,{fetch:async()=>{networkCalls++;throw Error('No provider network during fixture preparation')}});
  agents.recordTool({id:'tool-codex',kind:'codex',executable:toolPath,customPath:toolPath,version,installed:true,login:'none'});
  const allowed=providerModelSchema.parse({id:model,name:'B064 fixed isolated harmless plain response',contextWindow:32768,offline:false,availability:{codex:'untested',claude:'untested'},codex:{reasoningLevels:['medium'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}});
  const provider=providers.save({name:'B064 仅本机固定合成响应',preset:'magpie',endpoints:{responses:endpoint},authType:'bearer',key:null,models:[allowed],recommended:{codex:model}});
  assert(publicLocalMagpie(provider.preset,provider.endpoints));assert.deepEqual(provider.endpoints,{responses:endpoint});assert(provider.hasKey);
  const profile=agents.saveConfig({name:'B064 本机公开测试普通配置',toolId:'tool-codex',source:'provider',providerId:provider.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true});
  assert(profile.available&&profile.homeVisible&&profile.source==='provider'&&profile.isDefault);assert.equal(agents.tools()[0].login,'none');
  const connection=providers.runtimeConnection(provider.id,'codex');assert.deepEqual(connection.target.endpoints,{responses:endpoint});assert.equal(connection.target.key,'magpie-codex');
  const path=join(ROOT,'ordinary');mkdirSync(path,{mode:0o700});const projects=new ProjectService(client.db,secrets);
  const project=projects.createProject({name:'B064 普通原 Skills 兼容测试',aliases:[],description:'仅本次独立合成说明样本；无外部任务',rulesPath:null},[{label:'唯一合成普通目录',path}]);
  assert.equal(project.dirs.length,1);const ordinary={projectId:project.id,directoryId:project.dirs[0].id,path,name:project.name,physical:id(path)};
  const doc=join(path,'ordinary.txt');writeFileSync(doc,'B064 original harmless ordinary document; never modify.\n',{mode:0o600,flag:'wx'});
  const source=skillFile(DATA);const sourceOriginal=original(source);
  // New independent disabled M16 view-only fixture. The already-authorized historical DEV70/71 evidence is never reopened or modified.
  // Same pure normal production profile authority used by createAgentWorkspace.scheduleProfile; no driver open/materialize/native/network.
  const ordinaryTool=agents.tools().find(t=>t.id===profile.toolId);assert(ordinaryTool&&profile.available);
  const ordinaryLaunch=resolveProfileLaunch({config:profile,tool:ordinaryTool,provider,key:connection.target.key,cwd:DATA,userData:DATA,runId:randomUUID(),baseEnv:{HOME:DATA,PATH:'/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',CODEX_HOME:join(DATA,'.codex'),CLAUDE_CONFIG_DIR:join(DATA,'.claude'),LANG:'en_US.UTF-8',TZ:'Asia/Singapore'}});
  assert.equal(ordinaryLaunch.driverId,'codex-app-server');
  const scheduleCompatibility=sha(JSON.stringify({driver:ordinaryLaunch.driverId,profile:ordinaryLaunch.compatibility}));
  assert.equal(scheduleCompatibility.length,64);
  const scheduleStore=new ScheduleStore(db);
  const schedule=scheduleStore.save({schedule:{type:'interval',minutes:60,zone:''},config:{title:'B064 私有普通定时入口（已停用）',prompt:'仅本机合成展示前置；本次不执行。',projectId:ordinary.projectId,dirId:ordinary.directoryId,cwd:path,workspace:'directory',baseRef:null,destination:'new',boundTask:null,profileId:profile.id,model,effort:'medium',tier:'ask',delegation:false,notifyCompleted:false,compatibility:scheduleCompatibility},grace:defaultScheduleGrace,enabled:false});
  assert(!schedule.enabled&&schedule.nextDue===null&&schedule.boundTask===null&&!schedule.archived&&schedule.config.compatibility===scheduleCompatibility&&schedule.repair===null);
  const n=(n:string)=>Number(db.prepare('SELECT count(*) FROM "'+n+'"').pluck().get());
  const counts=Object.fromEntries(safetyTables.map(t=>[t,n(t)]));assert(Object.values(counts).every(v=>v===0));assert.equal(n('schedule_plans'),1);assert.equal(n('ai_providers'),1);assert.equal(db.prepare('SELECT secret_ref FROM ai_providers WHERE id=?').pluck().get(provider.id),null);assert.equal(secretReads,0);assert.equal(networkCalls,0);
  assert.equal(n('capability_skill_placements'),0);
  const tables=allTables(db);assert.equal(Object.keys(tables).length,170);
  const rawScope=Object.fromEntries(['projects','project_dirs','schedule_plans','schedule_occurrences','schedule_manual_requests','bot_works','bot_work_events','ai_providers','ai_profiles','ai_run_configs','ai_tools','business_host_epochs'].map(t=>[t,raw(db,t)]));
  put('actual-seed',{scope:'Fresh actual production preconditions only; exact private user-level Claude inert plain note for real Skills UI choice/revoke; normal local public ordinary Codex profile, no credentials/native/App. Separate newly disabled ordinary M16 display-only plan; real historic M16 evidence not touched.',sourceManifestSHA:'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95',root:ROOT,data:DATA,home:HOME,owner,processIdentity,provider:{id:provider.id,preset:provider.preset,endpoints:provider.endpoints,authType:provider.authType,hasKey:provider.hasKey,keyStored:false,model},profile:{id:profile.id,name:profile.name},tool:{path:toolPath,version,versionEvidence:'prior actual DEV89 ordinary local; no native executable run this seed'},ordinary,originalDocument:{path:doc,...original(doc)},skill:{name:skillName,sourcePath:source,sourceHome:DATA,sourceRunner:'claude',sourceScope:'user',sourceOriginal,onlySourceFiles:['SKILL.md'],inertReferencePhrase:'B064_INERT_REFERENCE_ONLY',hasExecutableOrTool:false},schedule,scheduleCompatibilityProof:{method:'exact production resolveProfileLaunch and createAgentWorkspace.scheduleProfile SHA; no Native launch',profileId:profile.id,driverId:ordinaryLaunch.driverId,digest:scheduleCompatibility,launchCompatibility:ordinaryLaunch.compatibility,actualNativeExecuted:false},allTables:tables,rawScope,counts,providerNetwork:networkCalls,secretReads,integrity:db.pragma('integrity_check',{simple:true}),'foreignKeys':db.pragma('foreign_key_check'),externalBotTriggersConfigured:0,actualAppLaunches:0,actualNativeProcesses:0});
  complete=true;
 }finally{client?.close();gate.release();}
 assert(complete);put('worker-closed',{owner,processIdentity,dbClosed:true,gateReleased:true});
}
void main().catch(e=>{put('failure',{identity:reader.read(process.pid),error:String(e?.stack??e)});process.stderr.write(String(e?.stack??e));process.exitCode=1;});
