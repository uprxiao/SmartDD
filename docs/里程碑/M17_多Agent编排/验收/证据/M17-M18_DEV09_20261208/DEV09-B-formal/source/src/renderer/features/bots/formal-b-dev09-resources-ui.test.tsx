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
import {executionFixture} from '@main/core/bots/formal-b-next-execution-fixture';
import {admissionFixture} from '@main/core/bots/formal-b-dev09-admission-fixture';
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

function setupResource(g:ReturnType<typeof admissionFixture>){db=g.db;delete h.rpc.botGroup;bridge({botWorks:createBotWorkController(g.works,g.replicaLaunch,trusted),botTeams:createBotTeamController(g.teams,trusted),botConfig:createBotConfigurationController(g.bots,trusted),botPlans:createBotPlanController(g.plans,trusted),botExecution:createBotExecutionController({plans:g.plans,attempts:g.attempts,artifacts:g.repo,quality:g.quality,results:g.results},trusted),botControls:createBotControlController({works:g.works,budget:g.budget,admissions:g.admissions,control:g.control},trusted)});}
it('B041 B042 actual accepted W1/2 stable slots visible structurally scoped, waiting does not become needs-you',async()=>{
 const user=userEvent.setup(),g=admissionFixture(),W2=g.makeAccepted('second-dir','受理后的正常资源等待W2',g.team,g.leader);
 const a=g.pendingOriginalLeader(),b=g.pendingAccepted(W2),first=g.claim(a),second=g.claim(b);
 expect(first.granted).toBe(true);expect(second.granted).toBe(false);setupResource(g);mount(g.team);await screen.findByRole('heading',{name:'团队工作'});
 await user.click(await workList().findByRole('button',{name:/Structured acceptance/}));await user.click(workTabs().getByRole('tab',{name:'成员'}));
 await screen.findByText(/本 Work 实际占用 已登记/);const card1=screen.getByText(/本 Work 实际占用 已登记/).closest('.wy-bot-card')!,activeView=card1.textContent;expect(activeView).toContain(g.leader.id);
 await user.click(await workList().findByRole('button',{name:/受理后的正常资源等待W2/}));await user.click(workTabs().getByRole('tab',{name:'成员'}));
 await screen.findByText('stable-member-busy-or-unknown');const card2=screen.getByText('stable-member-busy-or-unknown').closest('.wy-bot-card')!,waiting=card2.textContent;expect(waiting).toContain(g.leader.id);expect(waiting).toContain('原准入待派发：1');expect(waiting).toContain('无已登记占用');
 const text=snapshot();expect(text).not.toContain('单实例并发调整');await user.click(filterTabs().getByRole('tab',{name:'需要你'}));expect(workList().queryByRole('button',{name:/受理后的正常资源等待W2/})).toBeNull();
 record('B041-B042-real-admission-members-ui',{first,second,activeView,waiting,actualScopedRPC:h.rpc.botControls.admissions.mock.calls,ordinaryWaitingNotNeedsYou:true,controls:observedControls(),boundary:'real renderer/SQLite admission; synthetic native readiness; no visual geometry or actual automatic host scheduling'});
});
it('B043 B044 accepted Work budget actual reserved/issued/unknown visibly distinguished; explicit reason adjusts exact Work only through real RPC, unknown retained',async()=>{
 const user=userEvent.setup(),g=admissionFixture(),w=g.pendingOriginalLeader();
 const original=g.budget.savePolicy({...g.originScope,expectedRevisionId:null,policy:{maxManagedTurns:1,estimateLimit:{currency:'USD',maxMicros:80000},hardMoneyLimit:null},reason:'Original isolated budget ceiling'});
 const first=g.claim(w);expect(first.granted).toBe(true);setupResource(g);mount(g.team);await screen.findByRole('heading',{name:'当前计划'});await user.click(await screen.findByRole('button',{name:'工作信息'}));
 const card=(await screen.findByRole('heading',{name:'Work 预算'})).closest('.wy-bot-card')!,ui=within(card);
 await ui.findByText('宿主管理回合：已发行 0 · 已预留 1 · 上限 1');await ui.findByText(/估算：0.00004 USD/);const before=card.textContent;
 const run=g.issue(w);g.usage('actual-original-unknown','unknown');const unknown=g.budget.settle(first.admission!.budgetOperationId!,'actual-original-unknown');g.admissions.markUnknown(w.taskId,w.turnId,'original-unknown');
 await client.invalidateQueries({queryKey:['bots']});await ui.findByText('宿主管理回合：已发行 1 · 已预留 0 · 上限 1');await ui.findByText(/未知操作 1/);await ui.findByText('估算：存在未知 USD');
 const unknownView=card.textContent;expect(card.textContent).not.toContain('实际金额/硬限：0');await user.click(ui.getByRole('button',{name:'调整预算'}));
 const update=ui.getByRole('button',{name:'确认预算调整'});expect((update as HTMLButtonElement).disabled).toBe(true);
 change(ui.getByLabelText('宿主回合上限（留空不限）'),'2');change(ui.getByLabelText('调整原因'),'本人确认增加到2；不重复未知请求');expect((update as HTMLButtonElement).disabled).toBe(false);await user.click(update);
 await ui.findByText('宿主管理回合：已发行 1 · 已预留 0 · 上限 2');const after=g.budget.getForUser(g.originScope);expect(after.policy.policy.maxManagedTurns).toBe(2);expect(after.policy.id).not.toBe(original.policy.id);expect(after.unknownOperations).toBe(1);expect(after.operations.map(o=>o.id)).toEqual([first.admission!.budgetOperationId]);expect(g.claim(w).granted).toBe(false);
 record('B043-B044-actual-budget-adjust-ui',{before,unknownView,afterView:card.textContent,actualBudget:after,unknown,run,originalWorkScope:g.originScope,saveCalls:h.rpc.botControls.saveBudget.mock.calls,originalRequestStillUnknown:true,boundary:'synthetic quote and original unknown receipt, not actual money or provider billing; explicit UI saves actual scoped revision'});
});
