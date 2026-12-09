import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,realpathSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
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
import {providerModelSchema} from '@shared/ai-agents';
import {publicLocalMagpie} from '@shared/ai-provider-presets';
import {SecretsStore} from '../../secrets';
import type {BotConfigInput} from '@shared/bot-config';

const ROOT='/private/tmp/willyou-a051-dev87-E.Akqu8i',DATA=join(ROOT,'userData'),HOME=join(ROOT,'home'),E=join(ROOT,'evidence'),DB=join(DATA,'smartdd.db');
const model='a051-local-ordinary-parallel-fixed',endpoint='http://127.0.0.1:3425/v1',toolPath='/Users/liubu/.local/bin/codex',version='0.173.0';
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
assert.equal(realpathSync(ROOT),ROOT);assert.equal(realpathSync(HOME),HOME);assert.equal(process.env.HOME,HOME);assert.equal(process.env.SMARTDD_USER_DATA,DATA);assert.equal(process.env.ELECTRON_RUN_AS_NODE,'1');assert(!existsSync(DATA));
assert.equal(sha(readFileSync(join(E,'willyou-process-identity'))),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
assert.equal(readFileSync(join(E,'codex-version.txt'),'utf8').trim(),'codex-cli '+version);assert.equal(readFileSync(join(E,'codex-version.exit'),'utf8').trim(),'0');assert.deepEqual(readdirSync(HOME),[]);
const put=(n:string,v:unknown)=>writeFileSync(join(E,n+'.json'),JSON.stringify(v,null,2)+'\n',{mode:0o600});
const raw=(db:Database.Database,t:string)=>{assert.match(t,/^[A-Za-z0-9_]+$/);return db.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all();};
const allTables=(db:Database.Database)=>Object.fromEntries((db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[]).map(t=>{assert.match(t,/^[A-Za-z0-9_]+$/);const rows=db.prepare('SELECT * FROM "'+t+'"').all().map(x=>JSON.stringify(x)).sort();return[t,{count:rows.length,sha256:sha(JSON.stringify(rows))}]}));
const id=(p:string)=>{assert.equal(realpathSync(p),p);const s=lstatSync(p,{bigint:true});return{path:p,dev:String(s.dev),ino:String(s.ino),nlink:String(s.nlink),bytes:String(s.size)}};
const safetyTables=['tasks','agent_tasks','agent_turns','agent_bindings','agent_events','agent_items','agent_directory_queue','agent_delegations','agent_delegation_attempts','capability_runs','capability_run_processes','bot_work_runs','bot_plan_revisions','bot_plan_nodes','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_execution_attempts','bot_operation_evidence','bot_artifacts','bot_artifact_versions','bot_review_receipts','bot_launch_preparations','app_secrets','application_connections','application_project_bindings','application_invocations','agent_requests','agent_intents','agent_pending_cleanup','agent_workspaces','bot_work_decisions','bot_actual_results','bot_group_question_admissions','bot_native_profile_probes','bot_team_execution_snapshots','bot_member_queue_order','bot_private_workspaces'];
async function main(){
 mkdirSync(DATA,{mode:0o700});const processIdentity=reader.read(process.pid);assert(processIdentity);const owner={instanceId:randomUUID(),...processIdentity},gate=await acquireBusinessHostOwnership(DATA,{timeoutMs:1000});let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined,complete=false;
 let secretReads=0,networkCalls=0;
 try{
  client=await openManagedDatabase(DB,{processes:reader});const db=client.sqlite;registerBusinessHostEpoch(db,gate,owner,reader);
  const works=new BotWorkService(db,join(DATA,'bot-work-content'),{now:Date.now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}),methods=new OfficialBotMethods(db,DATA),bots=new BotConfigurationService(db,join(DATA,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(bots,Date.now,undefined,works.clock);
  installOfficialBotDistribution(bots,teams,methods);
  const secrets=new SecretsStore(client.db,{isAvailable:()=>false,encrypt:()=>{secretReads++;throw Error('No credential write')},decrypt:()=>{secretReads++;throw Error('No credential read')}});
  const agents=new AgentService(client.db,secrets),providers=new ProviderService(client.db,secrets,agents,{fetch:async()=>{networkCalls++;throw Error('No provider network during fixture preparation')}});
  agents.recordTool({id:'tool-codex',kind:'codex',executable:toolPath,customPath:toolPath,version,installed:true,login:'none'});
  const allowed=providerModelSchema.parse({id:model,name:'A051 fixed isolated local points',contextWindow:32768,offline:false,availability:{codex:'untested',claude:'untested'},codex:{reasoningLevels:['medium'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}});
  const provider=providers.save({name:'A051 仅本机固定合成响应',preset:'magpie',endpoints:{responses:endpoint},authType:'bearer',key:null,models:[allowed],recommended:{codex:model}});
  assert(publicLocalMagpie(provider.preset,provider.endpoints));assert.deepEqual(provider.endpoints,{responses:endpoint});assert(provider.hasKey);
  const profile=agents.saveConfig({name:'A051 本机公开测试普通配置',toolId:'tool-codex',source:'provider',providerId:provider.id,models:[model],defaultModel:model,homeVisible:true,isDefault:true});
  assert(profile.available&&profile.homeVisible&&profile.source==='provider'&&profile.isDefault);assert.equal(agents.tools()[0].login,'none');
  const connection=providers.runtimeConnection(provider.id,'codex');assert.deepEqual(connection.target.endpoints,{responses:endpoint});assert.equal(connection.target.key,'magpie-codex');
  function project(label:'ordinary'|'independent'){
    const projectId=randomUUID(),directoryId=randomUUID(),path=join(ROOT,label),name=label==='ordinary'?'A051 普通同根独立测试':'A051 独立 Bot 测试项目';
    mkdirSync(path,{mode:0o700});db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,Date.now(),Date.now());db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,path,Date.now(),Date.now());
    return{projectId,directoryId,path,name,physical:id(path)};
  }
  const p=project('ordinary'),other=project('independent');
  const files=['O.txt','Q.txt'].map(name=>{const path=join(p.path,name),initial='A051 original '+name+' fixed synthetic text only.\n';writeFileSync(path,initial,{mode:0o600});return{name,path,initial,expected:'A051 '+name+' exact owned local write\n',physical:id(path),sha256:sha(readFileSync(path))};});
  const otherPath=join(other.path,'independent.txt');writeFileSync(otherPath,'Independent untouched synthetic document.\n',{mode:0o600});
  const config:BotConfigInput={name:'A051 独立 Bot 合成负责人',description:'仅验证独立合法准备请求及明确未资格阻塞；不授予受管原生执行',avatar:{kind:'initials',color:'#668899'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:profile.id,model,effort:'medium'},skills:[],soul:'只做独立合成纸盒需求澄清；未获资格时停止。',scope:'仅独立项目本轮测试；无外部任务、项目写或受管资格。',sop:'宿主资格不成立时保留真实原因，不发行。'};
  const t=bots.createTemplate({config}),slot={slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id};
  const team=teams.createTeam({projectId:other.projectId,name:other.name+' 团队',source:{kind:'custom',slots:[slot],leadSlotId:slot.slotId}});
  const work=works.createDraft({projectId:other.projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:other.directoryId,requirement:{title:'A051 独立合成纸盒准备请求',markdown:'独立本地纸盒需求说明。仅合成数据，不申请外部任务或真实受管模型资格。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'保留独立纸盒说明'}],attachments:[]}});
  assert.equal(work.state,'draft');assert.equal(work.run,null);assert.equal(work.confirmation,null);
  const n=(n:string)=>Number(db.prepare('SELECT count(*) FROM "'+n+'"').pluck().get());
  const counts=Object.fromEntries(safetyTables.map(t=>[t,n(t)]));assert(Object.values(counts).every(v=>v===0));assert.equal(n('ai_providers'),1);assert.equal(db.prepare('SELECT secret_ref FROM ai_providers WHERE id=?').pluck().get(provider.id),null);assert.equal(secretReads,0);assert.equal(networkCalls,0);
  const tables=allTables(db);assert.equal(Object.keys(tables).length,170);
  const rawScope=Object.fromEntries(['projects','project_dirs','bot_works','bot_requirement_revisions','bot_work_events','bot_work_confirmations','ai_providers','ai_profiles','ai_run_configs','ai_tools','business_host_epochs','bot_launch_clock'].map(t=>[t,raw(db,t)]));
  put('actual-seed',{scope:'Fresh actual production preconditions only; one exact ordinary public loopback Codex config; no actual native/provider call, no task or managed qualification. Bot independent known unqualified draft; real request to be done by UI.',sourceManifestSHA:'581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95',root:ROOT,data:DATA,home:HOME,owner,processIdentity,provider:{id:provider.id,preset:provider.preset,endpoints:provider.endpoints,authType:provider.authType,hasKey:provider.hasKey,keyStored:false,model},profile,tool:{id:'tool-codex',path:toolPath,real:realpathSync(toolPath),version,sha:sha(readFileSync(realpathSync(toolPath))),login:'none'},ordinary:p,independent:{...other,teamId:team.id,groupId:team.groupId,teamName:team.name,leadId:team.members[0].id,work,originalFile:{path:otherPath,sha:sha(readFileSync(otherPath)),physical:id(otherPath)}},files,allTables:tables,rawScope,counts,providerNetwork:networkCalls,secretReads,integrity:db.pragma('integrity_check'),foreignKeys:db.pragma('foreign_key_check')});
  complete=true;
 }finally{client?.close();gate.release();}
 assert(complete);put('worker-closed',{owner,processIdentity,dbClosed:true,gateReleased:true});
}
void main().catch(e=>{put('failure',{identity:reader.read(process.pid),error:String(e?.stack??e)});process.stderr.write(String(e?.stack??e));process.exitCode=1;});
