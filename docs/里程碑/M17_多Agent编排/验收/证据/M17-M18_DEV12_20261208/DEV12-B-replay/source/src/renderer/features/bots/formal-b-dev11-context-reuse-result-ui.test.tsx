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

it('B071 B080 explicit original complete method and input reads, same binding reuse and before-effect counts surface exact frozen member/version and real receipt IDs; no native claim',async()=>{
 const user=userEvent.setup(),p=officialPlanFixture(),method=p.methodStore.officialId('tdd'),status=p.methodStore.status(method)!;
 const g=activateOfficial(p,p.doc([p.task('one',p.author,{methods:[{capabilityId:method,packageDigest:status.packageDigest,reason:'精确本任务必要 TDD 原包'}]})]));
 const a=g.reserve('one'),child=g.childFor(a.id,g.author),runs=new AgentRunService({store:g.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'private-only',pid:process.pid,startedAt:null}});
 const admissions=new BotAdmissionService(g.store,new DirectoryQueue(g.store),g.actors,g.plans,g.attempts,g.quality,new BotBudgetService(g.works),'private-no-native');
 const runtime=new BotContextRuntime({store:g.store,runs,actors:g.actors,teams:g.teams,works:g.works,plans:g.plans,attempts:g.attempts,artifacts:g.repo,admissions,officialMethods:g.methodStore,quality:g.quality}),identity=runtime.identity(g.source(child)),originalRole=runtime.staticRole(identity);
 const old=g.teams.getMember({projectId:g.team.projectId,teamId:g.team.id,instanceId:g.author.id});
 const edited=g.teams.updateMember({projectId:g.team.projectId,teamId:g.team.id,instanceId:old.id,expectedRevisionId:old.revision.id,config:{...old.revision.config,name:'Current editor label not the frozen author',soul:'Explicit new current role not adopted into old Work'},review:old.revision.review});
 expect(edited.revision.id).not.toBe(old.revision.id);expect(runtime.staticRole(identity)).toEqual(originalRole);
 const capability={proofId:'fourth-structural-adapter-not-native',proofDigest:sha('fixture'),driverId:'fourth-fixture',executableDigest:sha('fixture-exe'),version:'fixture-1',configurationDigest:sha('fixture-config'),channel:'verified-native-channel' as const,continuity:'controlled-reload' as const,staticProof:sha('fixture-static'),manualCompressionProof:sha('fixture-only-manual'),automaticCompressionProof:sha('fixture-only-auto'),currentReadProof:sha('fixture-read'),effectBoundaryProof:sha('fixture-boundary'),frozenRestoreProof:sha('fixture-restore'),notification:{kind:'none' as const}};
 const c=new ManagedContextController(g.store,{staticRole:()=>runtime.staticRole(identity),transport:()=>describeManagedTransport(originalRole,'verified-native-channel','request-accepted'),capability:()=>capability,current:id=>runtime.current(id),readInput:(id,ref)=>runtime.readInput(id,ref),authorize:()=>true});
 expect(runtime.capability(identity)).toBeNull(); // The actual native production qualification remains absent.
 const first=c.readCurrent(identity),complete:Record<string,{receiptId:string,digest:string,totalBytes:number}>={};
 for(const input of first.inputs){let offset=0;const parts:Buffer[]=[];for(let count=0;count<64;count++){const page=c.readInput(identity,input.ref,offset);parts.push(Buffer.from(page.base64,'base64'));if(page.nextOffset===null){expect(page.mode).toBe('full-read');complete[input.ref]={receiptId:page.receiptId,digest:page.digest,totalBytes:page.totalBytes};break;}offset=page.nextOffset;}
  expect(complete[input.ref]).toBeDefined();const body=Buffer.concat(parts);expect(sha(body)).toBe(input.digest);expect(body.equals(runtime.readInput(identity,input.ref).bytes)).toBe(true);}
 const methodRefs=Object.keys(complete).filter(ref=>ref.startsWith('method:'));const originalMethod=g.methodStore.read(method,status.packageDigest,true);
 expect(methodRefs.sort()).toEqual(['method:'+method+':'+status.packageDigest+':CHECKS.md','method:'+method+':'+status.packageDigest+':SKILL.md']);
 expect(methodRefs.every(ref=>complete[ref].digest===originalMethod.files.find(file=>ref.endsWith(':'+file.name))?.sha256)).toBe(true);
 c.beforeEffect(identity,'submit');const next=c.readCurrent(identity);expect(next.contextReceiptId).not.toBe(first.contextReceiptId);expect(next.digest).toBe(first.digest);
 expect(()=>c.beforeEffect(identity,'submit')).toThrow('尚未实际读取');
 const reused=[];for(const input of next.inputs){if(input.fullReadRequired){let offset=0;while(true){const p=c.readInput(identity,input.ref,offset);if(p.nextOffset===null)break;offset=p.nextOffset;}continue;}const previous=complete[input.ref],operation=c.reuseInput(identity,input.ref,previous.receiptId,previous.digest);expect(operation).toMatchObject({mode:'verified-same-binding-reuse',priorActualReadReceiptId:previous.receiptId,deliveredBytes:0,digest:previous.digest,totalBytes:previous.totalBytes});expect(operation).not.toHaveProperty('base64');reused.push(operation);}
 expect(reused.length).toBeGreaterThan(0);expect(reused.filter(x=>methodRefs.includes(x.ref))).toHaveLength(2);const secondEffect=c.beforeEffect(identity,'submit');
 setupExecution(g as any);await openAttempt(user,g);
 const view=await screen.findByText('角色指令与原交接读取回执');const card=view.closest('details')!;
 await waitFor(()=>expect(card.textContent).toContain(secondEffect));expect(card.open).toBe(true);
 const actual=call('botExecution','attemptContextReceipts',{scope:{...g.scope,workRunId:g.runId},attemptId:a.id});expect(actual).toMatchObject({taskId:child.taskId,runId:child.runId,turnId:child.turnId,bindingId:identity.bindingId,transport:null,unverified:0});
 expect(actual.entries.some((x:any)=>x.receiptId===first.contextReceiptId&&x.source==='current-read')).toBe(true);expect(actual.entries.some((x:any)=>x.receiptId===next.contextReceiptId&&x.source==='current-read')).toBe(true);
 for(const op of reused){const item=actual.entries.find((x:any)=>x.receiptId===op.receiptId);expect(item).toBeDefined();expect(item.fields).toEqual(expect.arrayContaining([{label:'原实际全文回执',text:op.priorActualReadReceiptId},{label:'本轮送达字节',text:'0'},{label:'当前核对摘要',text:op.digest}]));}
 const reuseMethod=reused.find(x=>methodRefs.includes(x.ref))!,reuseUi=within(card).getByText('同绑定原全文回执核摘要复用（非本次全文） · '+reuseMethod.receiptId);await user.click(reuseUi);expect(reuseUi.closest('details')?.open).toBe(true);
 const methodFull=actual.entries.find((x:any)=>x.receiptId===reuseMethod.priorActualReadReceiptId)!;const fullUi=within(card).getByText('实际材料读取 · '+methodFull.receiptId);await user.click(fullUi);expect(fullUi.closest('details')?.open).toBe(true);
 const effectUi=within(card).getByText('受控动作前核验 · '+secondEffect);await user.click(effectUi);expect(effectUi.closest('details')?.open).toBe(true);expect(effectUi.closest('details')?.textContent).toContain('同绑定复用数：'+reused.length);
 expect(card.textContent).toContain('原角色通道接收回执未核');expect(card.textContent).toContain('不以宿主读回执冒充原生自然压缩或模型实际执行证明');
 const memberText=await screen.findByText(new RegExp('冻结实例修订 '+old.revision.id));expect(memberText.textContent).toContain('V'+old.revision.number);expect(memberText.textContent).not.toContain(edited.revision.id);
 record('DEV11-B071-B080-exact-frozen-method-read-and-reuse-ui',{identity,frozen:{oldRevision:old.revision.id,oldName:old.revision.config.name,editedRevision:edited.revision.id,roleDigest:originalRole.roleBundleDigest,memberDisplay:memberText.textContent},originalMethod:{id:method,packageDigest:status.packageDigest,files:methodRefs.map(ref=>({ref,...complete[ref]}))},firstContext:first.contextReceiptId,nextContext:next.contextReceiptId,reused,secondEffect,actual,cardText:card.textContent,attemptListAndDetail:snapshot(),boundary:'actual immutable bytes, production ManagedContextController + real SQLite receipt + scoped production controller/React. Native qualification/authorize are the explicit structural fourth adapter ONLY; no native automatic compression, ACL or actual driver/model.'});
 expect(snapshot()).not.toContain('Current editor label not the frozen author');
},15000);

const resultCard=(key:any,id:string)=>screen.getByText(new RegExp('原结果 '+key.attemptId+' · 版本 1 · 收据 '+id)).closest('.wy-bot-card')!;
function markNotified(g:any,a:any,child:any){
 expect(g.finish(a.id,child).status).toBe('NOT_EXECUTED');g.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(child.delegationId);g.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run('2026-12-07T05:12:00.000Z',child.agentAttemptId);
 return {taskId:child.taskId,attemptId:child.agentAttemptId,resultRevision:1};
}
const addNotification=(g:any,child:any,last:string)=>g.store.addHostItem(g.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId:child.delegationId,childTaskId:child.taskId,attemptId:child.agentAttemptId,status:'completed',sourceItemIds:[last],summary:'bounded original preview'});
const longOriginal=()=> 'benign original retained body '+ 'A'.repeat(1100000)+' original end sentinel';
function appendOriginal(store:AgentStore,child:any,nativeKey:string,text:string){return store.upsertItem({taskId:child.taskId,turnId:child.turnId,runId:child.runId,nativeKey,type:'assistant_message',payload:{text},terminalState:'completed'});}

it('B080 actual AgentStore persisted truncated body is not a complete receipt; same original result can recover exact retained bytes without declaring unknown or consumed as success',async()=>{
 const user=userEvent.setup(),g=executionFixture({withReview:false}),a=g.reserve('one'),child=g.childFor(a.id,g.author),artifact=g.publish(a.id,child);
 const retainedStore=new AgentStore(g.db,{artifactDir:join(g.root,'only-private-retained-items')});const text=longOriginal();
 const early=appendOriginal(g.store,child,'first-original',text),last=appendOriginal(g.store,child,'last-original','last exact retained summary');
 const raw=JSON.parse(g.db.prepare('SELECT payload_ref FROM agent_items WHERE task_id=? AND item_id=?').pluck().get(child.taskId,early) as string);expect(raw.storedTruncated).toBe(true);expect(raw.artifact).toBeUndefined();expect(raw.text).not.toBe(text);
 const key=markNotified(g,a,child),authority=new M14ResultAuthority(retainedStore),results=new BotResultService(g.works,g.attempts,authority),consumer={key:'exact-consumer-fixture',kind:'artifact',targetId:artifact.artifactId,inputDigest:artifact.ref.digest};
 const unknown=results.observe(a.id,key);expect(unknown.state).toBe('unknown');expect(()=>results.consume(g.runId,key,consumer)).toThrow('未知');
 setupExecution({...g,results});await openAttempt(user,g);const card=()=>resultCard(key,unknown.id);await waitFor(()=>expect(card().textContent).toContain('原结果待核实（UNKNOWN）'));const unknownUI=card().textContent;
 const notification=addNotification(g,child,last),partial=results.observe(a.id,key);expect(partial.id).toBe(unknown.id);expect(partial.proof.originalDigest).toBe(unknown.proof.originalDigest);expect(partial.state).toBe('received');
 await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain(notification));const partialUI=card().textContent;
 // Simulate exact original body becoming retained by the actual host after an initially incomplete receipt. No command/process/provider invocation.
 const recoveredId=appendOriginal(retainedStore,child,'first-original',text);expect(recoveredId).toBe(early);const originalRaw=retainedStore.readItemBody(child.taskId,early)!;expect(JSON.parse(originalRaw.text).text).toBe(text);const retainedHash=sha(originalRaw.text);
 const full=results.observe(a.id,key),retainedDirect=authority.resolve(g.attempts.row(a.id),key),storedProofStillMatches=authority.verifyRetained(g.attempts.row(a.id),full.proof);
 await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain(notification));
 record('DEV11-B080-actual-truncated-original-result-observation',{key,originalBytes:{bodySha:retainedHash,textBytes:Buffer.byteLength(text),itemId:early,last,revision:originalRaw.revision},initiallyStored:{storedTruncated:raw.storedTruncated,retainedTextLength:raw.text?.length,originalTextLength:text.length,metadataSha:raw.sha256,rawArtifactAbsent:!raw.artifact},notification,unknown,partial,full,retainedDirect,storedProofStillMatches,ui:{unknown:unknownUI,partial:partialUI,afterRetainingOriginal:card().textContent},boundary:'actual M14ResultAuthority, real original marker emitted by AgentStore and actual local retained body disk; only test M14 native ledger is synthetic. No fake positive consumer or external calls.'});
 expect(partial.proof.fullOutput?.complete,'initial original actually lacks complete retained body; must not certify truncated preview as full').toBe(false);expect(partialUI).toContain('完整原件仍待核');expect(full.state).toBe('received');expect(full.proof.fullOutput?.complete).toBe(true);expect(full.proof.fullOutput?.digest).toBe(retainedDirect.fullOutput?.digest);expect(storedProofStillMatches).toBe(true);expect(full.id).toBe(unknown.id);expect(()=>results.consume(g.runId,key,consumer)).toThrow('消费目标');
},20000);

it('B080 complete retained disk original is verified and independently displayed; actual M14 notification not by itself consumption; positive UI uses separately declared fixture consumer authority',async()=>{
 const user=userEvent.setup(),g=executionFixture({withReview:false}),a=g.reserve('one'),child=g.childFor(a.id,g.author),artifact=g.publish(a.id,child);
 const retainedStore=new AgentStore(g.db,{artifactDir:join(g.root,'only-private-actual-items')});const text=longOriginal();
 const early=appendOriginal(retainedStore,child,'first-original',text),last=appendOriginal(retainedStore,child,'last-original','last exact retained summary');
 const raw=JSON.parse(g.db.prepare('SELECT payload_ref FROM agent_items WHERE task_id=? AND item_id=?').pluck().get(child.taskId,early) as string);expect(raw.artifact).toBeTruthy();const originalRaw=retainedStore.readItemBody(child.taskId,early)!;expect(JSON.parse(originalRaw.text).text).toBe(text);expect(sha(originalRaw.text)).toBe(raw.artifact.sha256);
 const key=markNotified(g,a,child),authority=new M14ResultAuthority(retainedStore),results=new BotResultService(g.works,g.attempts,authority),consumer={key:'exact-consumer-fixture',kind:'artifact',targetId:artifact.artifactId,inputDigest:artifact.ref.digest};
 const unknown=results.observe(a.id,key);expect(unknown.state).toBe('unknown');expect(()=>results.consume(g.runId,key,consumer)).toThrow('未知');
 const notification=addNotification(g,child,last),full=results.observe(a.id,key);expect(full).toMatchObject({id:unknown.id,state:'received',proof:{receiptRef:notification,originalDigest:unknown.proof.originalDigest,fullOutput:{complete:true}}});expect(authority.verifyRetained(g.attempts.row(a.id),full.proof)).toBe(true);
 expect(()=>results.consume(g.runId,key,consumer)).toThrow('消费目标');setupExecution({...g,results});await openAttempt(user,g);const card=()=>resultCard(key,unknown.id);await waitFor(()=>expect(card().textContent).toContain('已登记完整原件收据'));expect(card().textContent).toContain(full.proof.fullOutput!.digest);expect(card().textContent).toContain('未取得业务消费者实际核证');const fullUI=card().textContent;
 // Synthetic adoption verifier only for the positive renderer branch. The production default above remains objectively fail-closed.
 const adoptionAuthority=new M14ResultAuthority(retainedStore,(row,proof,c)=>row.id===a.id&&proof.fullOutput?.digest===full.proof.fullOutput?.digest&&c.key===consumer.key&&c.kind===consumer.kind&&c.targetId===consumer.targetId&&c.inputDigest===consumer.inputDigest&&g.repo.exact(g.runId,artifact.ref,true).ref.digest===c.inputDigest);
 const adoptionResults=new BotResultService(g.works,g.attempts,adoptionAuthority),consumed=adoptionResults.consume(g.runId,key,consumer);expect(consumed.state).toBe('consumed');expect(consumed.id).toBe(unknown.id);expect(adoptionResults.consume(g.runId,key,consumer)).toEqual(consumed);
 setupExecution({...g,results:adoptionResults});await openAttempt(user,g,true);await waitFor(()=>expect(card().textContent).toContain('实际消费收据 '+consumed.consumer!.receiptId));expect(card().textContent).toContain(consumer.key);expect(card().textContent).toContain('已登记完整原件收据');expect(card().textContent).not.toContain('未取得业务消费者实际核证');
 record('DEV11-B080-original-M14-complete-result-consumer-ui',{key,originalBytes:{bodySha:raw.artifact.sha256,textBytes:Buffer.byteLength(text),itemId:early,last,revision:originalRaw.revision},notification,unknown,full,consumed,ui:{full:fullUI,consumed:card().textContent},boundary:'actual M14ResultAuthority over private SQLite and actual artifact disk; native messages/status ledger synthetic. Successful consumed branch uses explicitly synthetic adoption authority for renderer receipt display only, not production business consumption, which is objectively rejected with default authority.'});
},20000);
