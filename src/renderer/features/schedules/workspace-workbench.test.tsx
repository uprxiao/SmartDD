// @vitest-environment jsdom
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {EditorView} from '@codemirror/view';
import {ORIG,OPT1,OPT2,REQUIREMENT,RULE,QUESTION,AUTH_TITLE,OLD_PLAN,profiles,QUESTION_REQUEST,AUTH_REQUEST,completed,optimization,makeFixture} from './workbench.test-fixture';
import {ScheduleSidebar,ScheduleWorkspace,scheduleView} from '@renderer/features/schedules/workspace';
const h=vi.hoisted(()=>({fixture:null as any,openTask:vi.fn(),panel:{diffTurn:null as string|null,open:vi.fn()},listeners:new Set<()=>void>()}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{schedule:new Proxy({}, {get:(_obj,key)=>(...args:any[])=>h.fixture.api[key](...args)}),agentTasks:{respond:(...args:any[])=>h.fixture.respond(...args)},agent:{respond:(...args:any[])=>h.fixture.respond(...args)}},events:{on:(_event:any,fn:any)=>{h.listeners.add(fn);return()=>h.listeners.delete(fn);}}}));
vi.mock('@renderer/core/navigation',()=>({navigation:{openAgentTask:h.openTask,navigate:vi.fn()}}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:[]}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:profiles,tools:[],providers:[{id:'local-provider',name:'Synthetic',preset:null,models:[],endpoints:{}}]}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProjectList:()=>({data:[]}),useProject:()=>({data:undefined})}));
vi.mock('@renderer/features/agent-tasks/agent-model-picker',()=>({AgentModelPicker:(props:any)=><select aria-label="测试选择模型" value={props.profileId} disabled={props.disabled||props.locked} onChange={e=>{const p=props.profiles.find((v:any)=>v.profileId===e.target.value)!;props.onPick(p.profileId,p.defaultModel,'medium');}}>{props.profiles.map((p:any)=><option key={p.profileId} value={p.profileId}>{p.name}</option>)}</select>}));
vi.mock('@renderer/features/agent-tasks/agent-task-view',async(importOriginal)=>{const actual=await importOriginal<typeof import('@renderer/features/agent-tasks/agent-task-view')>();return {...actual,ScheduledReply:({text}:{text:string})=><div>{text}</div>};});
vi.mock('@renderer/features/agent-tasks/workspace-panels-store',()=>({panelsFor:()=>h.panel}));
// jsdom lacks browser Range geometry; provide inert measurements only for CodeMirror. Visual layout is tested separately.
if(!Range.prototype.getClientRects)Object.defineProperty(Range.prototype,'getClientRects',{configurable:true,value:()=>[]});
if(!Range.prototype.getBoundingClientRect)Object.defineProperty(Range.prototype,'getBoundingClientRect',{configurable:true,value:()=>new DOMRect()});
let f:ReturnType<typeof makeFixture>;
const btn=(name:string|RegExp)=>screen.getByRole('button',{name});
const findBtn=(name:string|RegExp)=>screen.findByRole('button',{name});
const click=(name:string|RegExp)=>fireEvent.click(btn(name));
const promptView=()=>EditorView.findFromDOM(screen.getByRole('textbox',{name:/提示词/}).closest('.cm-editor') as HTMLElement)!;
const prompt=()=>promptView().state.doc.toString();
const setPrompt=(text:string)=>act(()=>{const view=promptView();view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}});});
const chosenProfile=(id:string)=>fireEvent.change(screen.getByLabelText('测试选择模型'),{target:{value:id}});
const startNew=async(title='未保存 F38',raw=ORIG)=>{render(<ScheduleWorkspace/>);fireEvent.click(await findBtn('新建计划'));fireEvent.change(screen.getByPlaceholderText('例如：每日研发摘要'),{target:{value:title}});setPrompt(raw);};
const currentId=(kind:'optimization'|'trial')=>[...f.records.values()].filter(x=>x.kind===kind).at(-1)?.id as string;
const ensureNotFormal=()=>{expect(f.call('save')).toHaveLength(0);expect(f.call('publishWorkbenchDraft')).toHaveLength(0);expect(f.call('runNow')).toHaveLength(0);};
const beginTrial=async()=>{fireEvent.click(await findBtn(/^(?:试运行|试跑)$/));expect(screen.queryByText(/选择.*调度方式/)).toBeNull();expect(await screen.findByText('正式调度入口：WillYou 内置定时任务')).toBeTruthy();fireEvent.click(await findBtn(/开始试运行|开始试跑/));await waitFor(()=>expect(f.call('startWorkbenchTrial')).toHaveLength([...f.records.values()].filter(r=>r.kind==='trial').length));await waitFor(()=>expect(currentId('trial')).toBeTruthy());return currentId('trial');};
const beginOpt=async()=>{const previous=currentId('optimization');const count=f.call('startWorkbenchOptimization').length;fireEvent.click(await findBtn(/AI 优化/));const start=await findBtn('开始优化');expect(f.call('startWorkbenchOptimization')).toHaveLength(count);fireEvent.click(start);await waitFor(()=>expect(currentId('optimization')).toBeTruthy());await waitFor(()=>expect(currentId('optimization')).not.toBe(previous));return currentId('optimization');};
const notAdoptable=()=>{const b=screen.queryByRole('button',{name:/采用.*启用/});expect(!b||!!(b as HTMLButtonElement).disabled).toBe(true);};
const refresh=async()=>{await act(async()=>{for(const listener of h.listeners)listener();});};
beforeEach(async()=>{vi.clearAllMocks();h.listeners.clear();f=makeFixture();h.fixture=f;scheduleView.open(null);await scheduleView.refresh();});
afterEach(()=>{cleanup();scheduleView.open(null);h.listeners.clear();});

describe('F38 R0.2 workbench: real ScheduleWorkspace + explicit fixture RPC',()=>{
  it('UI01 compares saved original and candidate, refines with previous run, cancellation preserves raw Markdown, application is explicit',async()=>{
    await startNew();chosenProfile('claude-text');f.nextOptimizations.push(optimization(OPT1,'整理结构'),optimization(OPT2,'追加失败原因'),optimization(OPT1,'整理结构'));
    const first=await beginOpt();await screen.findByText('整理结构');
    expect(screen.getByLabelText('原提示词内容').textContent).toBe(ORIG);expect(screen.getByLabelText('优化后的提示词内容').textContent).toBe(OPT1);
    click('原文');expect(screen.queryByLabelText('优化后的提示词内容')).toBeNull();expect(screen.getByLabelText('原提示词内容').textContent).toBe(ORIG);click('优化后');expect(screen.queryByLabelText('原提示词内容')).toBeNull();click('对比');
    expect([...f.drafts.values()].at(-1).config).toMatchObject({profileId:'claude-text',model:'fixture-claude',prompt:ORIG});
    fireEvent.change(screen.getByLabelText('追加优化要求'),{target:{value:REQUIREMENT}});click('继续调整');await screen.findByText('追加失败原因');
    expect(f.call('startWorkbenchOptimization').at(-1)?.args.slice(3)).toEqual([REQUIREMENT,first,{profileId:'claude-text',model:'fixture-claude'}]);expect(screen.getByLabelText('优化后的提示词内容').textContent).toBe(OPT2);
    click('取消优化');await waitFor(()=>expect(prompt()).toBe(ORIG));expect(f.call('applyWorkbenchOptimization')).toHaveLength(0);ensureNotFormal();
    const second=await beginOpt();await screen.findByText('整理结构');click('应用优化');await waitFor(()=>expect(prompt()).toBe(OPT1));
    expect(f.call('applyWorkbenchOptimization').at(-1)?.args[2]).toBe(second);ensureNotFormal();
  });
  it.each(['unsupported-agy','codex-text'])('UI02/OPT02 explicitly selects an isolated Claude optimizer while retaining formal %s configuration',async profileId=>{
    await startNew();chosenProfile(profileId);f.nextOptimizations.push(optimization(OPT1,'整理结构'));
    await beginOpt();await screen.findByText('整理结构');
    expect(f.call('startWorkbenchOptimization').at(-1)?.args[5]).toEqual({profileId:'claude-text',model:'fixture-claude'});
    expect([...f.drafts.values()].at(-1).config).toMatchObject({profileId,prompt:ORIG});
    click('取消优化');await waitFor(()=>expect(prompt()).toBe(ORIG));expect(screen.getByLabelText('测试选择模型')).toHaveProperty('value',profileId);
    expect(f.call('startWorkbenchTrial')).toHaveLength(0);ensureNotFormal();expect(f.call('applyWorkbenchOptimization')).toHaveLength(0);
  });
  it('UI03/06 runs an uncommitted draft, confirms separately, and only creates one enabled formal plan after explicit confirmation',async()=>{
    await startNew();f.nextTrials.push(completed('完整试运行报告'));
    const id=await beginTrial();await screen.findByText('完整试运行报告');expect(f.getPlans()).toHaveLength(0);ensureNotFormal();
    expect(f.call('startWorkbenchTrial')[0].args.slice(3)).toEqual(expect.arrayContaining(['directory']));expect([...f.drafts.values()].at(-1).config.prompt).toBe(ORIG);
    click(/采用此版本并启用/);let confirm=await screen.findByRole('alertdialog',{name:'采用此版本并启用'});expect(f.call('publishWorkbenchDraft')).toHaveLength(0);fireEvent.click(within(confirm).getByRole('button',{name:'取消'}));expect(f.call('publishWorkbenchDraft')).toHaveLength(0);await waitFor(()=>expect((btn('采用此版本并启用') as HTMLButtonElement).disabled).toBe(false));
    click(/采用此版本并启用/);confirm=await screen.findByRole('alertdialog',{name:'采用此版本并启用'});fireEvent.click(within(confirm).getByRole('button',{name:'确认'}));await waitFor(()=>expect(f.getPlans()).toHaveLength(1));
    expect(f.call('publishWorkbenchDraft')).toHaveLength(1);expect(f.call('publishWorkbenchDraft')[0].args[2]).toBe(id);expect(f.getPlans()[0]).toMatchObject({enabled:true,config:{prompt:ORIG}});expect(f.call('runNow')).toHaveLength(0);
  });
  it('UI04 requires a deliberate business answer, keeps the same original request, then adds the rule and reruns under independent identity',async()=>{
    await startNew();f.nextTrials.push({status:'waiting',requests:[QUESTION_REQUEST],questionCount:1,current:true,adoptable:false});
    const first=await beginTrial();await screen.findByText((t)=>t.includes(QUESTION));notAdoptable();
    const submit=await findBtn(/提交回答|提交/);expect((submit as HTMLButtonElement).disabled).toBe(true);expect(f.call('respond')).toHaveLength(0);
    const choice=screen.getByRole('radio',{name:new RegExp(RULE)});fireEvent.click(choice);fireEvent.click(submit);await waitFor(()=>expect(f.call('respond')).toHaveLength(1));
    expect(f.call('respond')[0].args.slice(0,3)).toEqual([`task-${first}`,QUESTION_REQUEST.requestId,QUESTION_REQUEST.revision]);expect(JSON.stringify(f.call('respond')[0].args[3])).toContain(RULE);
    f.settle(first,{...completed('经本人回答完成报告'),adoptable:false,questionCount:1,decisions:[{requestId:QUESTION_REQUEST.requestId,question:QUESTION,answer:RULE,rule:RULE}]});await refresh();await screen.findByText('经本人回答完成报告');notAdoptable();
    expect([...f.drafts.values()].at(-1).config.prompt).toBe(ORIG);click(/补入草稿/);await waitFor(()=>expect(prompt()).toContain(RULE));expect(f.call('applyWorkbenchDecision')[0].args.slice(2)).toEqual([first,QUESTION_REQUEST.requestId]);
    f.nextTrials.push(completed('无人干预的重跑报告'));const second=await beginTrial();expect(second).not.toBe(first);await screen.findByText('无人干预的重跑报告');expect(f.detail(second).detail.run.taskId).not.toBe(f.detail(first).detail.run.taskId);expect(await findBtn(/采用.*启用/)).toBeTruthy();ensureNotFormal();
  });
  it('UI05 distinguishes actual permission approval from business questions and exposes exact original task without auto-response',async()=>{
    await startNew();f.nextTrials.push({status:'waiting',requests:[AUTH_REQUEST],approvalCount:1,current:true,adoptable:false});const id=await beginTrial();
    await screen.findByText('等待本人授权或处理');notAdoptable();expect(screen.queryByRole('button',{name:/提交回答|补入草稿/})).toBeNull();expect(f.call('respond')).toHaveLength(0);
    click('查看原待处理请求');await waitFor(()=>expect(h.openTask).toHaveBeenCalled());expect(h.openTask.mock.calls.at(-1)?.[0]).toBe(`task-${id}`);expect(h.openTask.mock.calls.at(-1)?.[2]).toMatchObject({turnId:`turn-${id}`});ensureNotFormal();
  });
  it.each(['partial','failed','unknown'] as const)('UI05 rejects adopting %s even if a progress/result text exists',async status=>{
    await startNew();f.nextTrials.push({status,current:true,adoptable:false,final:`${status} 进度片段`,reason:'未确认最终成果'});const id=await beginTrial();await waitFor(()=>expect(f.detail(id).record.run.id).toBe(id));await screen.findByText(new RegExp('独立试运行 · '+({partial:'部分成功',failed:'失败',unknown:'待核对'} as const)[status]));notAdoptable();ensureNotFormal();
    if(status==='unknown')expect(f.call('startWorkbenchTrial')).toHaveLength(1);
  });
  it('UI06 blocks stale finished evidence even if a prior report was eligible',async()=>{
    await startNew();f.nextTrials.push({...completed('过期前报告'),current:false,adoptable:false});
    await beginTrial();await screen.findByText(/草稿修订.*历史版本/);notAdoptable();ensureNotFormal();
  });
  it('UI07 passes the old plan ID/revision into a separate edited draft without early formal publication',async()=>{
    f.setPlans([OLD_PLAN]);await scheduleView.refresh();render(<ScheduleWorkspace/>);fireEvent.click(screen.getByText(OLD_PLAN.config.title));fireEvent.click(await findBtn('编辑'));setPrompt('F38 修改但不启用');
    f.nextTrials.push(completed('旧计划草稿试跑'));await beginTrial();await screen.findByText('旧计划草稿试跑');
    expect(f.call('saveWorkbenchDraft')[0].args[0]).toMatchObject({basePlanId:OLD_PLAN.id,baseRevision:OLD_PLAN.revision,config:{prompt:'F38 修改但不启用'}});expect(f.getPlans()).toEqual([OLD_PLAN]);ensureNotFormal();
  });
  it('UI02 handles failed, running and stale optimization without changing raw source or bypassing latest result',async()=>{
    await startNew();chosenProfile('claude-text');f.nextOptimizations.push({status:'failed',current:true,adoptable:false,reason:'优化合成失败'}, {status:'running',current:true,adoptable:false});
    await beginOpt();await screen.findByText('优化合成失败');expect((btn('应用优化') as HTMLButtonElement).disabled).toBe(true);click('重试优化');await screen.findByText('等待模型返回…');expect((btn('应用优化') as HTMLButtonElement).disabled).toBe(true);
    const id=currentId('optimization');f.settle(id,{...optimization(OPT2,'迟到旧建议'),current:false});await refresh();await screen.findByText('迟到旧建议');expect(screen.getByText(/旧优化建议只供参考/)).toBeTruthy();expect((btn('应用优化') as HTMLButtonElement).disabled).toBe(true);expect((btn('继续调整') as HTMLButtonElement).disabled).toBe(true);
    click('取消优化');await waitFor(()=>expect(prompt()).toBe(ORIG));expect(f.call('applyWorkbenchOptimization')).toHaveLength(0);ensureNotFormal();
  });
  it('UI06 independently warns before enabling after a failed trial, and only sends allowUnverified upon explicit confirmation',async()=>{
    await startNew();f.nextTrials.push({status:'failed',current:true,adoptable:false,reason:'完整结果未确认'});await beginTrial();await screen.findByText('完整结果未确认');notAdoptable();
    click('返回草稿');await screen.findByRole('dialog');expect(prompt()).toBe(ORIG);click('创建');const dialog=await screen.findByRole('alertdialog',{name:'未经验证的启用'});expect(f.call('publishWorkbenchDraft')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button',{name:'取消'}));await waitFor(()=>expect((btn('创建') as HTMLButtonElement).disabled).toBe(false));expect(f.call('publishWorkbenchDraft')).toHaveLength(0);
    click('创建');const next=await screen.findByRole('alertdialog',{name:'未经验证的启用'});fireEvent.click(within(next).getByRole('button',{name:'确认'}));await waitFor(()=>expect(f.call('publishWorkbenchDraft')).toHaveLength(1));expect(f.call('publishWorkbenchDraft')[0].args.slice(2)).toEqual([null,false,true]);
  });
  it('UI03 lists retained drafts separately and reopens exact stored raw Markdown with no formal plan',async()=>{
    await startNew('仅保留独立草稿');click('保留草稿');await screen.findByRole('heading',{name:'草稿与优化'});expect(screen.getByText('仅保留独立草稿')).toBeTruthy();expect(f.getPlans()).toHaveLength(0);ensureNotFormal();click(/继续编辑/);await screen.findByRole('dialog');expect(prompt()).toBe(ORIG);
  });

});

it('T02/T10 directly tests the saved plan through the existing independent setup and returns to its scoped run history',async()=>{
  f.setPlans([OLD_PLAN]);await scheduleView.refresh();act(()=>scheduleView.open(OLD_PLAN.id));render(<ScheduleWorkspace/>);
  f.nextTrials.push(completed('直接验证当前计划的报告'));
  const dialogName='试运行设置';fireEvent.click(await screen.findByRole('button',{name:'试运行'}));expect(screen.getByLabelText(dialogName)).toBeTruthy();expect(f.call('startWorkbenchTrial')).toHaveLength(0);
  fireEvent.click(await screen.findByRole('button',{name:'开始试运行'}));await screen.findByText('直接验证当前计划的报告');
  const id=currentId('trial');expect(f.call('saveWorkbenchDraft')[0].args[0]).toMatchObject({basePlanId:OLD_PLAN.id,baseRevision:OLD_PLAN.revision,config:{prompt:ORIG}});
  expect(screen.getByText(new RegExp('所属计划：'+OLD_PLAN.config.title))).toBeTruthy();expect(screen.getByRole('button',{name:'返回所属计划'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'返回运行记录'}));await screen.findByRole('tab',{name:'运行记录',selected:true});await waitFor(()=>expect(screen.getByText('试运行', {selector:'.schedule-trigger'})).toBeTruthy());
  expect(f.detail(id).record.run.trigger).toBe('trial');ensureNotFormal();expect(f.getPlans()).toEqual([OLD_PLAN]);
});
