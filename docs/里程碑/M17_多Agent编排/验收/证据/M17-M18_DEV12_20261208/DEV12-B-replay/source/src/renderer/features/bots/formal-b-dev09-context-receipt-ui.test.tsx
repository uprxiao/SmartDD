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
it('B071 B080 actual stored managed-context read receipt from common fourth synthetic adapter must have a scoped view without inventing compression',async()=>{
 const user=userEvent.setup(),g=executionFixture({withReview:false}),a=g.reserve('one'),child=g.childFor(a.id,g.author);
 const runs=new AgentRunService({store:g.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'private-only',pid:process.pid,startedAt:null}});
 const admissions=new BotAdmissionService(g.store,new DirectoryQueue(g.store),g.actors,g.plans,g.attempts,g.quality,new BotBudgetService(g.works),'private-no-native');
 const runtime=new BotContextRuntime({store:g.store,runs,actors:g.actors,teams:g.teams,works:g.works,plans:g.plans,attempts:g.attempts,artifacts:g.repo,admissions}),identity=runtime.identity(g.source(child)),spec=runtime.staticRole(identity);
 const capability={proofId:'explicit-fourth-synthetic-fixture',proofDigest:sha('fixture'),driverId:'fourth-fixture',executableDigest:sha('fixture-exe'),version:'fixture-1',configurationDigest:sha('fixture-config'),channel:'verified-native-channel' as const,continuity:'controlled-reload' as const,staticProof:sha('fixture-static'),manualCompressionProof:sha('fixture-only-manual'),automaticCompressionProof:sha('fixture-only-auto'),currentReadProof:sha('fixture-read'),effectBoundaryProof:sha('fixture-boundary'),frozenRestoreProof:sha('fixture-restore'),notification:{kind:'none' as const}};
 // Explicit structural adapter replaces only native proof; dynamic bytes read from actual production runtime. No call executed.
 const c=new ManagedContextController(g.store,{staticRole:()=>spec,transport:()=>describeManagedTransport(spec,'verified-native-channel','request-accepted'),capability:()=>capability,current:id=>runtime.current(id),readInput:(id,ref)=>runtime.readInput(id,ref),authorize:()=>true});
 const doc=c.readCurrent(identity),refs=runtime.current(identity).inputs;
 for(const input of refs){let offset=0;for(let index=0;index<32;index++){const page=c.readInput(identity,input.ref,offset);if(page.nextOffset===null)break;offset=page.nextOffset;}}
 c.beforeEffect(identity,'submit');
 const receipts=(g.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(child.taskId) as string[]).map(x=>JSON.parse(x));
 expect(receipts.some(x=>x.source==='current-read')).toBe(true);expect(receipts.filter(x=>x.source==='input-read').length).toBeGreaterThanOrEqual(refs.length);expect(receipts.some(x=>x.source==='before-effect')).toBe(true);expect(receipts.every(x=>x.contextEpoch===undefined)).toBe(true);
 setupExecution(g);mount(g.team);await screen.findByRole('heading',{name:'当前计划'});await user.click(workTabs().getByRole('tab',{name:'任务'}));await user.click(await screen.findByRole('button',{name:/当前尝试 1/}));await screen.findByText('精确版本交接单');await screen.findByText(/当前节点质量判决/);
 const detail=observedControls(),found=receipts.some(x=>detail.text.includes(x.receiptId));
 const humanReadable=detail.text.includes('实际读取')||detail.text.includes('原读取回执')||detail.text.includes('角色通道');
 record('B071-B080-actual-managed-context-receipt-ui-observation',{sourceIdentity:identity,roleDigest:spec.roleBundleDigest,document:runtime.current(identity).digest,receipts,actualView:detail,found,hasReadPresentation:humanReadable,boundary:'actual host receipt store via explicit fourth-adapter synthetic capability, current contract/input bytes actual, no native compression or model. No fake epoch shown; only renderer display expected.'});
 expect(found||humanReadable,'actual current-read and per-input original receipts should appear as scoped readable current-state evidence, not a hidden durable event').toBe(true);
});
