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
import {executionFixture,reviewRounds} from '@main/core/bots/formal-b-dev09-quality-fixture';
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

it('B033 confirmation document link is an actual scoped file entry, not merely plain Markdown text',async()=>{
 const user=userEvent.setup(),link='[普通项目资料](docs/spec.md)',team=f.makeTeam('p-a');
 const w=f.works.createDraft({projectId:team.projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:'dir-a',requirement:{title:'确认文档精确入口',markdown:link,workTypeId:null,acceptanceCriteria:[{id:'A1',description:'原资料按根打开'}],attachments:[]}});
 f.works.confirmRequirement({...scopeOf(w),revisionId:w.requirement.id,contentDigest:w.requirement.digest});
 const tasksBefore=f.db.prepare('SELECT count(*) FROM agent_tasks').pluck().get();mount(team);
 const card=await screen.findByTestId('bot-requirement-card'),controls=within(card).queryAllByRole('link').map(el=>({text:el.textContent,href:el.getAttribute('href')}));
 const actualButtons=within(card).queryAllByRole('button').map(el=>el.textContent);record('B033-confirmation-link-ui-observation',{requirement:w.requirement,actualMarkup:card.innerHTML,controls,actualButtons,nav:h.nav.setBotWorkspace.mock.calls,tasksBefore,tasksAfter:f.db.prepare('SELECT count(*) FROM agent_tasks').pluck().get()});
 expect(controls.some(a=>a.text==='普通项目资料')||actualButtons.includes('普通项目资料'),'exact file reference needs a clickable actual routed entry from confirmed document; plain link syntax is not an entry').toBe(true);
});
it('B035 scoped legal local prototype from draft has a usable entry rather than invisible links or an invented task',async()=>{
 const user=userEvent.setup(),url='http://127.0.0.1:17931/private-prototype-fixture',link='[本地合成原型]('+url+')',team=f.makeTeam('p-a'),w=f.works.createDraft({projectId:team.projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:'dir-a',requirement:{title:'普通原型精确入口',markdown:link,workTypeId:null,acceptanceCriteria:[],attachments:[]}});
 const tasksBefore=f.db.prepare('SELECT count(*) FROM agent_tasks').pluck().get();mount(team);
 const card=await screen.findByTestId('bot-requirement-card'),controls=within(card).queryAllByRole('link').map(el=>({text:el.textContent,href:el.getAttribute('href')})),actualButtons=within(card).queryAllByRole('button').map(el=>el.textContent);
 record('B035-draft-local-prototype-link-ui-observation',{requirement:w.requirement,expectedUrl:url,actualMarkup:card.innerHTML,controls,buttons:actualButtons,nav:h.nav.setBotWorkspace.mock.calls,tasksBefore,tasksAfter:f.db.prepare('SELECT count(*) FROM agent_tasks').pluck().get(),boundary:'No link navigation attempted, no endpoint is started or contacted; verifies only local prototype entry affordance at actual renderer'});
 expect(controls.some(a=>a.text==='本地合成原型')||actualButtons.includes('本地合成原型'),'a scoped local legal URL needs an explicit usable link first (runtime owner validity tested separately)').toBe(true);
});
it('B034 B038 actual artifact selector chooses exact V2 and V1 distinct bytes and historical review, no editing affordance',async()=>{
 const user=userEvent.setup(),g=executionFixture(),[old,current]=reviewRounds(g,['FAIL','PASS']);
 setupExecution(g);mount(g.team);await screen.findByRole('heading',{name:'当前计划'});await user.click(workTabs().getByRole('tab',{name:'成果'}));await user.click(await screen.findByRole('button',{name:/out · document/}));
 const selector=await screen.findByLabelText('精确成果版本');await screen.findByRole('option',{name:/V1 .*历史/});
 expect((selector as HTMLSelectElement).value).toBe(current.art.ref.versionId);const detail=selector.closest('.wy-bot-card')!;await within(detail).findByText(new RegExp(current.resultMarker));
 expect(detail.textContent).toContain(current.art.ref.digest);expect(detail.textContent).not.toContain(old.resultMarker);expect(detail.querySelectorAll('input,textarea,[contenteditable=true]')).toHaveLength(0);
 await user.selectOptions(selector,old.art.ref.versionId);await within(detail).findByText(new RegExp(old.resultMarker));await within(detail).findByText('历史成果作为原件只读；不将当前门判决套用到旧版');
 expect(detail.textContent).toContain(old.art.ref.digest);expect(detail.textContent).not.toContain(current.resultMarker);expect(detail.querySelectorAll('input,textarea,[contenteditable=true]')).toHaveLength(0);
 const oldQuality=call('botExecution','artifactQuality',{scope:{...g.scope,workRunId:g.runId},ref:old.art.ref});expect(oldQuality.state).toBe('STALE');
 await user.selectOptions(selector,current.art.ref.versionId);await within(detail).findByText(new RegExp(current.resultMarker));
 record('B034-B038-current-history-real-ui',{old:old.art.ref,current:current.art.ref,oldQuality,content:detail.textContent,artifactRPC:h.rpc.botExecution.artifact.mock.calls,historyRPC:h.rpc.botExecution.artifactHistory.mock.calls,readOnly:true,boundary:'real Markdown version selector, not file diff/image attachment native viewer'});
});
it('B037 actual WAITING until current independent B PASS terminal, then current-version gate reports B exact evidence',async()=>{
 const user=userEvent.setup(),g=executionFixture({nestedReviewer:true}),a=g.reserve('one'),author=g.childFor(a.id,g.author),v=g.publish(a.id,author);g.validation(a.id,author,v.ref);g.finish(a.id,author);
 setupExecution(g);mount(g.team);await screen.findByRole('heading',{name:'当前计划'});await user.click(workTabs().getByRole('tab',{name:'成果'}));await user.click(await screen.findByRole('button',{name:/out · document/}));
 const exact=await screen.findByLabelText('精确成果版本'),detail=exact.closest('.wy-bot-card')!;await waitFor(()=>expect(detail.querySelector('[data-state="NOT_EXECUTED"]')).toBeTruthy());const before=detail.textContent;
 const r=g.reserve('review'),reviewer=g.childFor(r.id,g.reviewer),report=g.publish(r.id,reviewer,'report','review');
 g.validation(r.id,reviewer,report.ref);const {receipt}=g.reviewOutcome(r.id,reviewer,v.ref,report.ref,'PASS');g.finish(r.id,reviewer);
 await client.invalidateQueries({queryKey:['bots']});await waitFor(()=>expect(detail.textContent).toContain(receipt.id));
 expect(detail.textContent).toContain(g.reviewer.id);expect(detail.textContent).toContain(v.ref.versionId);expect(detail.textContent).toContain(report.ref.versionId);
 const service=call('botExecution','artifactQuality',{scope:{...g.scope,workRunId:g.runId},ref:v.ref});expect(service.gates[0].status).toBe('PASS');expect(service.gates[0].reviewerInstanceId).toBe(g.reviewer.id);
 record('B037-current-gate-ui',{before,after:detail.textContent,actual:service,receipt});
});
it('B039 fourth confirmed FAIL needs-you and exact execution fault reason must be visible, not a generic status alone',async()=>{
 const user=userEvent.setup(),g=executionFixture(),rounds=reviewRounds(g,['FAIL','FAIL','FAIL','FAIL']),last=rounds[3];setupExecution(g);mount(g.team);await screen.findByRole('heading',{name:'当前计划'});
 await user.click(filterTabs().getByRole('tab',{name:'需要你'}));await screen.findByRole('heading',{name:g.work.requirement.title});await user.click(workTabs().getByRole('tab',{name:'任务'}));
 const selected=await screen.findByRole('button',{name:/one.*当前尝试 4.*共 4 次/});await user.click(selected);await screen.findByRole('heading',{name:'one · 尝试 4'});await screen.findByText(/当前节点质量判决/);
 const ev=g.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='execution-fault-review-limit'").pluck().get(g.runId);
 const actual=observedControls();record('B039-execution-fault-ui-observation',{rounds:rounds.map(r=>({ref:r.art.ref,receipt:r.receipt.id,verdict:r.receipt.verdict})),event:ev,workState:g.plans.hostRun(g.runId).run.state,actual});
 expect(actual.text).toMatch(/执行故障|三次自动返工|四轮明确失败/);
});
it('B040 actual BLOCKED gate independent of FAIL including target and exact retained proof; result original receipt unknown remains unknown in service',async()=>{
 const user=userEvent.setup(),g=executionFixture(),a=g.reserve('one'),author=g.childFor(a.id,g.author),art=g.publish(a.id,author);g.validation(a.id,author,art.ref);g.finish(a.id,author);
 const r=g.reserve('review'),reviewer=g.childFor(r.id,g.reviewer),report=g.publish(r.id,reviewer,'report','review');g.validation(r.id,reviewer,report.ref);
 const {receipt}=g.reviewOutcome(r.id,reviewer,art.ref,report.ref,'BLOCKED');g.finish(r.id,reviewer);g.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(author.delegationId);
 const unknown=g.results.observe(a.id,{taskId:author.taskId,attemptId:author.agentAttemptId,resultRevision:1});expect(unknown.state).toBe('unknown');
 setupExecution(g);mount(g.team);await screen.findByRole('heading',{name:'当前计划'});await user.click(workTabs().getByRole('tab',{name:'成果'}));await user.click(await screen.findByRole('button',{name:/out · document/}));
 const selector=await screen.findByLabelText('精确成果版本'),detail=selector.closest('.wy-bot-card')!;await waitFor(()=>expect(detail.textContent).toContain(receipt.id));
 expect(detail.querySelector('[data-state="BLOCKED"]')).toBeTruthy();expect(detail.textContent).toContain(art.ref.versionId);expect(detail.textContent).toContain(receipt.dimensions[0].evidenceIds[0]);
 const gate=call('botExecution','artifactQuality',{scope:{...g.scope,workRunId:g.runId},ref:art.ref});expect(gate.gates[0].status).toBe('BLOCKED');
 record('B040-blocked-gate-unknown-original-ui',{actual:detail.textContent,gate,unknown,hasResultDetailRPC:h.rpc.botExecution.results?.mock.calls??[],boundary:'actual BLOCKED quality display; unknown result service retained separately, no native environment or actual transient/permission/budget failure'});
});
