// @vitest-environment jsdom
// Frozen snapshot, test private. Actual renderer + actual registered controllers, SQLite and local files. No native App/model.
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fixture,cleanupFormal,record,sha} from '@main/core/bots/formal-b-fixture';
import {host} from '@main/core/bots/formal-b-next-plan-fixture';
import {planFixture,executionFixture} from '@main/core/bots/formal-b-next-execution-fixture';
import {createBotWorkController} from '@main/core/bots/work-controller';
import {createBotConfigurationController} from '@main/core/bots/controller';
import {createBotTeamController} from '@main/core/bots/team-controller';
import {createBotPlanController} from '@main/core/bots/plan-controller';
import {createBotExecutionController} from '@main/core/bots/execution-controller';
import {createBotControlController} from '@main/core/bots/control-controller';
import {BotPreparationService} from '@main/core/bots/preparation-service';
import {BotActorService} from '@main/core/bots/actor-service';
import {BotPlanService} from '@main/core/bots/plan-service';
import {BotLaunchService} from '@main/core/bots/launch-service';
import {BotBudgetService} from '@main/core/bots/budget-service';
import {AgentStore} from '@main/core/agent/agent-store';
import {DirectoryQueue} from '@main/core/agent/directory-queue';
import {BotAdmissionService} from '@main/core/bots/admission-service';
import {BotWorkControl} from '@main/core/bots/work-control';
import {botLaunchCheckKeys} from '@shared/bot-work';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {BotGroupWorkspace} from './work-group';
import {BotGroupService} from '@main/core/bots/group-service';
import {createBotGroupController} from '@main/core/bots/group-controller';
import {makePreparation} from '@main/core/bots/formal-b-dev08-group-fixture';
const h=vi.hoisted(()=>({rpc:{} as Record<string,any>,nav:{openBotGroup:vi.fn(),openProject:vi.fn(),openAgentTask:vi.fn(),setBotWorkspace:vi.fn()},tasks:[] as any[]}));
vi.mock('@renderer/lib/ipc',()=>({rpc:h.rpc,events:{on:()=>()=>undefined}}));
vi.mock('@renderer/core/navigation',()=>({navigation:h.nav}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProject:(id:string)=>({data:project(id)})}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{get tasks(){return h.tasks;}}}));
let f:ReturnType<typeof fixture>,db:any,client:QueryClient;const handlers=new Map<string,Function>(),event={sender:{id:77}},trusted=(e:any)=>e.sender.id===77;
const project=(id:string)=>({id,name:id,archivedAt:null,dirs:(db.prepare('SELECT id,path FROM project_dirs WHERE project_id=?').all(id) as any[]).map((d,i)=>({...d,isDefault:i===0})),databases:[],servers:[]});
const call=(ns:string,name:string,...args:unknown[])=>handlers.get(ns+'.'+name)!(event,...args);
const bridge=(router:Record<string,any>)=>{registerRPCRouter(router,{handle:(name:string,fn:Function)=>handlers.set(name,fn)} as never);for(const [ns,controller] of Object.entries(router)){h.rpc[ns]={};for(const name of Object.keys(controller))h.rpc[ns][name]=vi.fn(async(...args)=>call(ns,name,...args));}};
const scopeOf=(w:any)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
const plainPrep=()=>{const store=new AgentStore(f.db),actors=new BotActorService(f.works,f.teams,()=>false);return {store,actors,plans:new BotPlanService(f.works,f.teams,actors,f.now,f.methods),prep:new BotPreparationService({store,actors,teams:f.teams,works:f.works,tasks:null as never})};};
function setupPlain(){const p=plainPrep();bridge({botWorks:createBotWorkController(f.works,f.launches,trusted,p.prep),botConfig:createBotConfigurationController(f.bots,trusted),botTeams:createBotTeamController(f.teams,trusted),botPlans:createBotPlanController(p.plans,trusted)});const budget=new BotBudgetService(f.works);h.rpc.botControls={admissions:vi.fn(async()=>[]),budget:vi.fn(async s=>budget.getForUser(s))};return p;}
function setupPlan(x:ReturnType<typeof host>,launches=x.launches){bridge({botWorks:createBotWorkController(f.works,launches,trusted,new BotPreparationService({store:x.store,teams:f.teams,works:f.works,actors:x.actors,tasks:null as never})),botPlans:createBotPlanController(x.plans,trusted)});}
function setupExecution(g:ReturnType<typeof executionFixture>){delete h.rpc.botGroup;db=g.db;const budget=new BotBudgetService(g.works),queue=new DirectoryQueue(g.store),admissions=new BotAdmissionService(g.store,queue,g.actors,g.plans,g.attempts,g.quality,budget,'test-only-no-native'),control=new BotWorkControl(g.works,g.plans,admissions,g.quality);bridge({botWorks:createBotWorkController(g.works,g.replicaLaunch,trusted),botTeams:createBotTeamController(g.teams,trusted),botConfig:createBotConfigurationController(g.bots,trusted),botPlans:createBotPlanController(g.plans,trusted),botExecution:createBotExecutionController({plans:g.plans,attempts:g.attempts,artifacts:g.repo,quality:g.quality,results:g.results},trusted),botControls:createBotControlController({works:g.works,budget,admissions,control},trusted)});}
const mount=(team:any,sourceTaskId?:string)=>{client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});return render(<QueryClientProvider client={client}><BotGroupWorkspace projectId={team.projectId} teamId={team.id} sourceTaskId={sourceTaskId}/></QueryClientProvider>);};
const remount=(team:any,sourceTaskId?:string)=>{cleanup();client?.clear();return mount(team,sourceTaskId);};
const change=(el:HTMLElement,value:string)=>fireEvent.change(el,{target:{value}});
const workTabs=()=>within(screen.getByRole('tablist',{name:'团队工作四页签'}));
const filterTabs=()=>within(screen.getByRole('tablist',{name:'工作状态筛选'}));
const workList=()=>within(screen.getByRole('complementary'));
const row=(name:string)=>workList().getByRole('button',{name:new RegExp(name)});
const allWorks=(team:any)=>f.works.listWorks({projectId:team.projectId,teamId:team.id});
const snapshot=()=>screen.getByTestId('bot-group').textContent!;
function observedControls(){return {inputs:[...screen.getByTestId('bot-group').querySelectorAll('input,textarea,[contenteditable=true]')].map(el=>({tag:el.tagName,label:el.getAttribute('aria-label'),placeholder:el.getAttribute('placeholder'),type:el.getAttribute('type')})),buttons:screen.getAllByRole('button').map(el=>({name:el.getAttribute('aria-label')??el.textContent,disabled:(el as HTMLButtonElement).disabled})),text:snapshot()};}
async function waitGroup(){await screen.findByTestId('bot-group');await screen.findByRole('heading',{name:'团队工作'});}
async function draft(user:ReturnType<typeof userEvent.setup>,title:string,markdown:string,criteria=true){await user.click(await screen.findByRole('button',{name:'新建 Work'}));change(screen.getByLabelText('工作目标 / 标题'),title);change(screen.getByLabelText('需求正文（Markdown）'),markdown);if(criteria)change(screen.getByLabelText('验收条件 1'),'只核已确认业务资料');await user.click(screen.getByRole('button',{name:'保存需求草稿'}));}
beforeEach(()=>{vi.resetAllMocks();localStorage.clear();h.tasks=[];handlers.clear();for(const k of Object.keys(h.rpc))delete h.rpc[k];f=fixture({installMethods:true});db=f.db;setupPlain();});
afterEach(()=>{cleanup();client?.clear();vi.restoreAllMocks();cleanupFormal();});

const groupScope=(t:any)=>({projectId:t.projectId,teamId:t.id,groupId:t.groupId});
const groupPane=()=>within(screen.getByTestId('bot-group-messages'));
function attachGroup(proof=false){const p=makePreparation(f,proof);bridge({botGroup:createBotGroupController(p.groups,trusted),botWorks:createBotWorkController(f.works,f.launches,trusted,p.prep)});return p;}
async function sendText(user:ReturnType<typeof userEvent.setup>,text:string){change(groupPane().getByLabelText('给团队发消息'),text);await user.click(groupPane().getByRole('button',{name:'发送给团队'}));}
import {ManagedContextController,describeManagedTransport} from '@main/core/agent/managed-context';
import {BotContextRuntime} from '@main/core/bots/context-runtime';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {officialPlanFixture,activateOfficial} from '@main/core/bots/formal-b-dev09-official-fixture';
import {M14ResultAuthority} from '@main/core/bots/m14-result-authority';
import {BotResultService} from '@main/core/bots/result-service';
import {readFileSync} from 'node:fs';

async function openAttempt(user:ReturnType<typeof userEvent.setup>,g:any,again=false){
 if(again)remount(g.team);else mount(g.team);
 await screen.findByRole('heading',{name:'当前计划'});await user.click(workTabs().getByRole('tab',{name:'任务'}));await user.click(await screen.findByRole('button',{name:/当前尝试 1/}));await screen.findByText('精确版本交接单');
}

const resultCard=(key:any,id:string)=>screen.getByText(new RegExp('原结果 '+key.attemptId+' · 版本 1 · 收据 '+id)).closest('.wy-bot-card')!;
function markNotified(g:any,a:any,child:any){
 expect(g.finish(a.id,child).status).toBe('NOT_EXECUTED');g.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(child.delegationId);g.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',child.agentAttemptId);
 return {taskId:child.taskId,attemptId:child.agentAttemptId,resultRevision:1};
}
const addNotification=(g:any,child:any,last:string)=>g.store.addHostItem(g.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId:child.delegationId,childTaskId:child.taskId,attemptId:child.agentAttemptId,status:'completed',sourceItemIds:[last],summary:'bounded original preview'});
const longOriginal=()=> 'benign original retained body '+ 'A'.repeat(1100000)+' original end sentinel';
function appendOriginal(store:AgentStore,child:any,nativeKey:string,text:string){return store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey,type:'assistant_message',payload:{text},terminalState:'completed'});}

import {renameSync,existsSync,realpathSync} from 'node:fs';

it('B080 authentic retained file loss is current incompleteness, not automatic result success; same-key recovery and separately retained historical consumption survive exact file restoration without a second consume',async()=>{
 const user=userEvent.setup(),g=executionFixture({withReview:false}),a=g.reserve('one'),child=g.childFor(a.id,g.author),artifact=g.publish(a.id,child),artifactRoot=join(g.root,'only-private-integrity-items');
 const retainedStore=new AgentStore(g.db,{artifactDir:artifactRoot}),text=longOriginal(),early=appendOriginal(retainedStore,child,'first-original',text),last=appendOriginal(retainedStore,child,'last-original','last exact retained summary');
 const original=JSON.parse(g.db.prepare('SELECT payload_ref FROM agent_items WHERE task_id=? AND item_id=?').pluck().get(child.taskId,early) as string);expect(original.artifact).toBeTruthy();
 const actualFile=realpathSync(join(artifactRoot,original.artifact.file)),backup=actualFile+'.retained-private-original';expect(actualFile.startsWith(g.root+'/')).toBe(true);expect(sha(readFileSync(actualFile))).toBe(original.artifact.sha256);
 const key=markNotified(g,a,child),authority=new M14ResultAuthority(retainedStore),results=new BotResultService(g.works,g.attempts,authority),consumer={key:'exact-fixture-consumer',kind:'artifact',targetId:artifact.artifactId,inputDigest:artifact.ref.digest};
 const unknown=results.observe(a.id,key);expect(unknown.state).toBe('unknown');const notification=addNotification(g,child,last),full=results.observe(a.id,key);expect(full).toMatchObject({id:unknown.id,state:'received',retainedVerified:true,proof:{receiptRef:notification,fullOutput:{complete:true}}});
 setupExecution({...g,results});await openAttempt(user,g);const card=()=>resultCard(key,full.id);await waitFor(()=>expect(card().textContent).toContain('已登记完整原件收据'));const fullUI=card().textContent;const observed:Record<string,unknown>={};
 // Loss is of our original fixture file itself. No DB mutation/fake proof. The row still has its original receipt.
 renameSync(actualFile,backup);
 try{
  expect(existsSync(actualFile)).toBe(false);expect(()=>retainedStore.readItemBody(child.taskId,early)).toThrow('原文文件丢失');
  const lostView=results.list(g.runId).find(x=>x.id===full.id)!;expect(lostView).toMatchObject({id:full.id,state:'received',retainedVerified:false,proof:{fullOutput:{complete:true}},consumer:null});
  await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('完整原件仍待核'));expect(card().textContent).not.toContain('已登记完整原件收据');const lossHistoricUI=card().textContent;
  const lost=results.observe(a.id,key);expect(lost).toMatchObject({id:full.id,state:'received',retainedVerified:true,proof:{receiptRef:notification,originalDigest:full.proof.originalDigest,fullOutput:{complete:false}},consumer:null});expect(lost.proof.fullOutput!.digest).not.toBe(full.proof.fullOutput!.digest);expect(()=>results.consume(g.runId,key,consumer)).toThrow('必要完整原件缺失');
  await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('完整原件仍待核'));const lossReconciledUI=card().textContent;
  const event=g.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='actual-result-integrity-revised' AND causation_id=?").pluck().get(g.runId,full.id) as string;expect(JSON.parse(event).priorProof).toEqual(full.proof);
  observed.receivedLoss={lostView,lost,event:JSON.parse(event),uiBeforeReconcile:lossHistoricUI,uiAfterReconcile:lossReconciledUI};
 }finally{if(existsSync(backup))renameSync(backup,actualFile);}
 expect(sha(readFileSync(actualFile))).toBe(original.artifact.sha256);const restored=results.observe(a.id,key);expect(restored).toMatchObject({id:full.id,state:'received',retainedVerified:true,proof:{fullOutput:{complete:true,digest:full.proof.fullOutput!.digest}}});
 await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('已登记完整原件收据'));const restoredUI=card().textContent;
 expect(()=>results.consume(g.runId,key,consumer)).toThrow('消费目标'); // production default no actual adoption evidence
 const fixtureAdoption=new M14ResultAuthority(retainedStore,(row,proof,c)=>row.id===a.id&&proof.fullOutput?.digest===restored.proof.fullOutput?.digest&&c.key===consumer.key&&c.kind===consumer.kind&&c.targetId===consumer.targetId&&c.inputDigest===consumer.inputDigest&&g.repo.exact(g.runId,artifact.ref,true).ref.digest===c.inputDigest);
 const adoptionResults=new BotResultService(g.works,g.attempts,fixtureAdoption),consumed=adoptionResults.consume(g.runId,key,consumer);expect(consumed).toMatchObject({id:full.id,state:'consumed',retainedVerified:true});expect(consumed.consumer).toBeTruthy();setupExecution({...g,results:adoptionResults});await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('实际消费收据 '+consumed.consumer!.receiptId));const consumedUI=card().textContent;
 renameSync(actualFile,backup);
 try{
  expect(existsSync(actualFile)).toBe(false);const historic=adoptionResults.observe(a.id,key);expect(historic).toMatchObject({id:full.id,state:'consumed',retainedVerified:false,consumer:consumed.consumer,proof:consumed.proof});
  expect(adoptionResults.list(g.runId).find(x=>x.id===full.id)).toEqual(historic);expect(adoptionResults.consume(g.runId,key,consumer)).toEqual(historic);
  await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('历史消费收据（当前原件仍待核） '+consumed.consumer!.receiptId));expect(card().textContent).toContain('完整原件仍待核');expect(card().textContent).not.toContain('已登记完整原件收据');
  const count=g.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='actual-result-consumed'").pluck().get(g.runId);expect(count).toBe(1);
  observed.consumedLoss={historic,ui:card().textContent,consumptionEventCount:count};
 }finally{if(existsSync(backup))renameSync(backup,actualFile);}
 expect(sha(readFileSync(actualFile))).toBe(original.artifact.sha256);const lastRestore=adoptionResults.observe(a.id,key);expect(lastRestore).toEqual(consumed);await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('已登记完整原件收据'));expect(card().textContent).toContain('实际消费收据 '+consumed.consumer!.receiptId);
 const events=g.db.prepare("SELECT kind,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind LIKE 'actual-result-%' ORDER BY rowid").all(g.runId);
 record('DEV12-B080-actual-integrity-loss-and-consumption-history',{key,original:{itemId:early,sha:original.artifact.sha256,originalBytes:Buffer.byteLength(text),physicalFilename:actualFile},notification,full,fullUI,observed,restored,restoredUI,consumed,consumedUI,lastRestore,lastRestoredUI:card().textContent,events,scope:'actual host persisted M14 result and actual retained file loss/restoration, original exact receipt. Only positive consumption issuance is explicit synthetic fixture adoption authority; production default did not authorize actual consumption. No actual native process/role/external call.'});
},30000);
