// @vitest-environment jsdom
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {EditorView} from '@codemirror/view';
import {ORIG,OPT1,OPT2,REQUIREMENT,SONNET,OPUS,HAIKU,OLD_PLAN,profiles,providers,makeFixture,optimization,completed,type OptimizationProgress} from './workbench-perf.test-fixture';
import {ScheduleWorkspace,scheduleView} from '@renderer/features/schedules/workspace';
import {agentTaskLiveEvent,scheduleChangedEvent} from '@shared/events';
const h=vi.hoisted(()=>({fixture:null as any,profiles:[] as any[],openTask:vi.fn(),panel:{diffTurn:null as string|null,open:vi.fn()},listeners:new Map<string,Set<(data:any)=>void>>() }));
vi.mock('@renderer/lib/ipc',()=>({rpc:{schedule:new Proxy({}, {get:(_obj,key)=>(...args:any[])=>h.fixture.api[key](...args)}),agentTasks:{respond:(...args:any[])=>h.fixture.respond(...args)},agent:{respond:(...args:any[])=>h.fixture.respond(...args)}},events:{on:(event:any,fn:any)=>{const key=event.name;const listeners=h.listeners.get(key)??new Set();listeners.add(fn);h.listeners.set(key,listeners);return()=>listeners.delete(fn);}}}));
vi.mock('@renderer/core/navigation',()=>({navigation:{openAgentTask:h.openTask,navigate:vi.fn()}}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:[]}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:h.profiles,tools:[],providers}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProjectList:()=>({data:[]}),useProject:()=>({data:undefined})}));
// Exercise the real parent component: the mocked shared picker exposes its actual supplied
// profile/model list and calls the same onPick interface. Real picker is separately verified in App.
vi.mock('@renderer/features/agent-tasks/agent-model-picker',()=>({AgentModelPicker:(p:any)=>{
 const current=p.profiles.find((x:any)=>x.profileId===p.profileId),models=current?.models??[];
 return <div aria-label="测试模型选择器"><select aria-label="测试选择智能体" value={p.profileId??''} disabled={p.disabled||p.locked} onChange={e=>{const t=p.profiles.find((x:any)=>x.profileId===e.target.value);p.onPick(t.profileId,t.defaultModel??t.models[0],undefined)}}>{p.profiles.map((item:any)=><option key={item.profileId} value={item.profileId}>{item.name}</option>)}</select><select aria-label="测试选择模型" value={p.model??''} disabled={p.disabled} onChange={e=>p.onPick(p.profileId,e.target.value,p.effort)}><option value="">默认</option>{models.map((id:string)=><option key={id} value={id}>{id}</option>)}</select><select aria-label="测试选择推理强度" disabled={p.disabled} value={p.effort??''} onChange={e=>p.onPick(p.profileId,p.model,e.target.value||undefined)}><option value="">默认</option><option value="low">低</option><option value="medium">中</option><option value="high">高</option></select></div>;
}}));
vi.mock('@renderer/features/agent-tasks/agent-task-view',async(importOriginal)=>{const actual=await importOriginal<typeof import('@renderer/features/agent-tasks/agent-task-view')>();return {...actual,ScheduledReply:({text}:{text:string})=><div>{text}</div>};});
vi.mock('@renderer/features/agent-tasks/workspace-panels-store',()=>({panelsFor:()=>h.panel}));
// CodeMirror needs inert browser geometry in jsdom. Visual layout is tested in the real App.
if(!Range.prototype.getClientRects)Object.defineProperty(Range.prototype,'getClientRects',{configurable:true,value:()=>[]});
if(!Range.prototype.getBoundingClientRect)Object.defineProperty(Range.prototype,'getBoundingClientRect',{configurable:true,value:()=>new DOMRect()});
let f:ReturnType<typeof makeFixture>;
const btn=(name:string|RegExp)=>screen.getByRole('button',{name});
const click=(name:string|RegExp)=>fireEvent.click(btn(name));
const findBtn=(name:string|RegExp)=>screen.findByRole('button',{name});
const select=(label:string,value:string,scope:HTMLElement|Document=document)=>fireEvent.change(within(scope as HTMLElement).getByLabelText(label),{target:{value}});
const picker=(label:string,scope:HTMLElement|Document=document)=>within(scope as HTMLElement).getByLabelText(label) as HTMLSelectElement;
const pane=()=>screen.getByRole('region',{name:'AI 优化建议'});
const optId=()=>[...f.records.values()].filter(x=>x.kind==='optimization').at(-1)?.id as string;
const promptView=()=>EditorView.findFromDOM(screen.getByRole('textbox',{name:/提示词/}).closest('.cm-editor') as HTMLElement)!;
const source=()=>promptView().state.doc.toString();
const setupFormal=async(kind='claude-multi',model=OPUS,effort='high')=>{render(<ScheduleWorkspace/>);fireEvent.click(await findBtn('新建计划'));fireEvent.change(screen.getByPlaceholderText('例如：每日研发摘要'),{target:{value:'F38 性能合成任务'}});act(()=>{const v=promptView();v.dispatch({changes:{from:0,to:v.state.doc.length,insert:ORIG}})});select('测试选择智能体',kind);select('测试选择模型',model);select('测试选择推理强度',effort);};
const enter=async()=>{click('AI 优化');return screen.findByRole('region',{name:'AI 优化建议'});};
const begin=async()=>{fireEvent.click(await findBtn('开始优化'));await waitFor(()=>expect(optId()).toBeTruthy());return optId();};
const emit=async(event:{name:string},payload?:unknown)=>{await act(async()=>{for(const listener of h.listeners.get(event.name)??[])listener(payload);});};
const expectedFormal=()=>expect([...f.drafts.values()].at(-1)?.config).toMatchObject({profileId:'claude-multi',model:OPUS,effort:'high',prompt:ORIG});
const noFormalCall=()=>{expect(f.call('save')).toHaveLength(0);expect(f.call('publishWorkbenchDraft')).toHaveLength(0);expect(f.call('runNow')).toHaveLength(0);};
const noApply=()=>{const b=screen.queryByRole('button',{name:'应用优化'});expect(!b||(b as HTMLButtonElement).disabled).toBe(true);};
const pause=async(ms:number)=>act(async()=>{await new Promise(r=>setTimeout(r,ms));});
const PROG=(values:Partial<OptimizationProgress>={}):OptimizationProgress=>({turnStartedAt:null,turnEndedAt:null,metrics:null,preview:'',previewTruncated:false,...values});
beforeEach(async()=>{vi.clearAllMocks();h.profiles=profiles;h.listeners.clear();f=makeFixture();h.fixture=f;scheduleView.open(null);await scheduleView.refresh();});
afterEach(()=>{cleanup();scheduleView.open(null);h.listeners.clear();});

describe('F38 independent optimizer selection and observable streaming progress',()=>{
 it('PERF-UI01 prepares without dispatch, recommends Sonnet in the current Claude profile, and does not mutate formal Opus/high',async()=>{
   await setupFormal();f.nextOptimizations.push(optimization(OPT1,'结构整理'));
   const p=await enter();await pause(120);
   expect(f.call('startWorkbenchOptimization')).toHaveLength(0);expect(within(p).queryByText('结构整理')).toBeNull();
   expect(picker('测试选择智能体',p).value).toBe('claude-multi');expect(picker('测试选择模型',p).value).toBe(SONNET);
   expect([...picker('测试选择智能体',p).options].map(o=>o.value).filter(Boolean).sort()).toEqual(['claude-fast','claude-multi']);
   select('测试选择推理强度','low',p);const id=await begin();await screen.findByText('结构整理');
   expect(f.call('startWorkbenchOptimization')[0].args[5]).toEqual({profileId:'claude-multi',model:SONNET,effort:'low'});expectedFormal();noFormalCall();
   click('应用优化');await waitFor(()=>expect(source()).toBe(OPT1));expect(picker('测试选择智能体').value).toBe('claude-multi');expect(picker('测试选择模型').value).toBe(OPUS);expect(picker('测试选择推理强度').value).toBe('high');expect(f.call('applyWorkbenchOptimization')[0].args[2]).toBe(id);noFormalCall();
 });
 it.each([['codex-formal','fixture-codex'],['unsupported-agy','fixture-agy']])('PERF-UI02 supports explicit separate Claude when formal profile %s is not Claude',async(kind,model)=>{
   await setupFormal(kind,model,'high');f.nextOptimizations.push(optimization(OPT1,'跨模型独立优化'));
   const p=await enter();await pause(120);expect(f.call('startWorkbenchOptimization')).toHaveLength(0);
   select('测试选择智能体','claude-fast',p);select('测试选择模型',HAIKU,p);select('测试选择推理强度','medium',p);await begin();await screen.findByText('跨模型独立优化');
   expect(f.call('startWorkbenchOptimization')[0].args[5]).toEqual({profileId:'claude-fast',model:HAIKU,effort:'medium'});expect([...f.drafts.values()].at(-1).config).toMatchObject({profileId:kind,model,effort:'high',prompt:ORIG});
   click('应用优化');await waitFor(()=>expect(source()).toBe(OPT1));expect(picker('测试选择智能体').value).toBe(kind);expect(picker('测试选择模型').value).toBe(model);expect(picker('测试选择推理强度').value).toBe('high');
   f.nextTrials.push(completed('原正式模型试跑'));click('试运行');fireEvent.click(await findBtn('开始试运行'));await screen.findByText('原正式模型试跑');const trial=[...f.records.values()].find(x=>x.kind==='trial');expect(trial.snapshot.config).toMatchObject({profileId:kind,model,effort:'high',prompt:OPT1});expect(trial.snapshot.optimizer).toBeUndefined();noFormalCall();
 });
 it('PERF-UI02 makes lack of supported Claude explicit and does not run or change raw draft',async()=>{
   h.profiles=profiles.filter(p=>p.kind!=='claude');await setupFormal('codex-formal','fixture-codex','high');await enter();await pause(120);
   expect(f.call('startWorkbenchOptimization')).toHaveLength(0);expect(await screen.findByText('没有可用的 Claude Code 纯文本优化智能体')).toBeTruthy();const start=screen.queryByRole('button',{name:'开始优化'});expect(!start||(start as HTMLButtonElement).disabled).toBe(true);click('取消优化');await waitFor(()=>expect(source()).toBe(ORIG));noFormalCall();
 });
 it('PERF-UI03 passes independent profile/model/effort through refinement and new optimization; cancel keeps the raw prompt',async()=>{
   await setupFormal();f.nextOptimizations.push(optimization(OPT1,'第一轮'),optimization(OPT2,'第二轮'),optimization(OPT1,'同页重新优化'));const p=await enter();select('测试选择智能体','claude-fast',p);select('测试选择模型',HAIKU,p);select('测试选择推理强度','medium',p);const first=await begin();await screen.findByText('第一轮');
   fireEvent.change(screen.getByLabelText('追加优化要求'),{target:{value:REQUIREMENT}});click('继续调整');await screen.findByText('第二轮');const firstSelection={profileId:'claude-fast',model:HAIKU,effort:'medium'};expect(f.call('startWorkbenchOptimization').map(c=>c.args[5])).toEqual([firstSelection,firstSelection]);expect(f.call('startWorkbenchOptimization')[1].args.slice(3,5)).toEqual([REQUIREMENT,first]);expectedFormal();
   select('测试选择智能体','claude-multi',pane());select('测试选择模型',SONNET,pane());select('测试选择推理强度','high',pane());click('重新优化');await screen.findByText('同页重新优化');expect(f.call('startWorkbenchOptimization')[2].args[5]).toEqual({profileId:'claude-multi',model:SONNET,effort:'high'});expect(f.call('startWorkbenchOptimization')[2].args.slice(3,5)).toEqual([null,null]);
   click('取消优化');await waitFor(()=>expect(source()).toBe(ORIG));expect(f.call('applyWorkbenchOptimization')).toHaveLength(0);const p2=await enter();await pause(80);expect(f.call('startWorkbenchOptimization')).toHaveLength(3);select('测试选择模型',SONNET,p2);select('测试选择推理强度','high',p2);f.nextOptimizations.push(optimization(OPT2,'重新整理'));await begin();await screen.findByText('重新整理');expect(f.call('startWorkbenchOptimization').at(-1)?.args[5]).toMatchObject({profileId:'claude-multi',model:SONNET,effort:'high'});expectedFormal();
 });
 it('PERF-UI04 shows actual stages and scoped streamed Markdown without allowing an unvalidated preview to apply',async()=>{
   await setupFormal();const started=Date.now()-5000;f.nextOptimizations.push({status:'preparing',progress:PROG()});await enter();const id=await begin();
   expect(await screen.findByText(/正在启动会话/)).toBeTruthy();noApply();
   f.settle(id,{status:'running',progress:PROG({turnStartedAt:started,metrics:{agentRunId:'agent-run-1'}})});await emit(scheduleChangedEvent);expect(await screen.findByText(/等待模型返回/)).toBeTruthy();noApply();const elapsedBefore=(await screen.findByText(/已耗时/)).textContent;await pause(1150);expect((await screen.findByText(/已耗时/)).textContent).not.toBe(elapsedBefore);
   const md='# 真正预览\n\n- 含 "引号" 与 中文'; const preview='{"prompt":'+JSON.stringify(md).slice(0,-1);const metric={agentRunId:'agent-run-1',firstTextAt:started+800,lastTextAt:started+1300,streamedCharacters:37};f.settle(id,{status:'running',progress:PROG({turnStartedAt:started,metrics:metric,preview})});
   const before=f.call('workbenchDetail').length;await emit(agentTaskLiveEvent,{taskId:'other-task',runId:'other-run',itemKey:'other',text:'ignored'});await emit(agentTaskLiveEvent,{taskId:`task-${id}`,runId:'wrong-agent-run',itemKey:'other',text:'ignored'});await emit(agentTaskLiveEvent,{taskId:`task-${id}`,runId:'agent-run-1',itemKey:'command',text:'ignored',commandRevision:1});await pause(250);expect(f.call('workbenchDetail')).toHaveLength(before);expect(screen.queryByText(/真正预览/)).toBeNull();
   await emit(agentTaskLiveEvent,{taskId:`task-${id}`,runId:'agent-run-1',itemKey:'stream-output',text:preview});expect(await screen.findByText(/正在生成优化内容/)).toBeTruthy();const revealed=await screen.findByLabelText('实时优化预览');expect(revealed.textContent).toContain('含 "引号" 与 中文');expect(revealed.textContent).not.toContain('{"prompt"');expect(await screen.findByText(/37\s*字符|字符[^\d]*37/)).toBeTruthy();noApply();
   expect(f.call('applyWorkbenchOptimization')).toHaveLength(0);expectedFormal();
   f.settle(id,{status:'running',progress:PROG({turnStartedAt:started,metrics:metric,preview,previewTruncated:true})});await emit(agentTaskLiveEvent,{taskId:`task-${id}`,runId:'agent-run-1',itemKey:'stream-output',text:'more'});expect(await screen.findByText(/预览达到显示上限/)).toBeTruthy();noApply();
   const final={...optimization(OPT1,'完整校验完成'),progress:PROG({turnStartedAt:started,turnEndedAt:started+2400,metrics:{...metric,sdkDurationMs:2400,sdkApiDurationMs:1600,sdkTtftMs:725,sdkTtftStreamMs:875,sdkTimeToRequestMs:300,inputTokens:123,outputTokens:45,cacheReadInputTokens:67,cacheCreationInputTokens:89},preview:JSON.stringify({prompt:OPT1,changes:['完整校验完成']})})};f.settle(id,final);await emit(scheduleChangedEvent);await screen.findByText('完整校验完成');expect((btn('应用优化') as HTMLButtonElement).disabled).toBe(false);const metrics=screen.getByLabelText('优化耗时与用量');expect(metrics.textContent).toContain('输入 Token123');expect(metrics.textContent).toContain('输出 Token45');expect(metrics.textContent).toContain('可见首字0.8 秒');expect(metrics.textContent).toContain('API 耗时（SDK）1.6 秒');expect(metrics.textContent).toContain('缓存读取 Token67');expect(metrics.textContent).toContain('缓存写入 Token89');expect(metrics.textContent).toContain('总耗时（SDK）2.4 秒');expect(metrics.textContent).toContain('流式首字（SDK）0.9 秒');expect(metrics.textContent).toContain('首字延迟（SDK）0.7 秒');const reads=f.call('workbenchDetail').length;await emit(agentTaskLiveEvent,{taskId:`task-${id}`,runId:'agent-run-1',itemKey:'stream-output',text:'stale late frame'});await pause(250);expect(f.call('workbenchDetail')).toHaveLength(reads);noFormalCall();
 });
 it('PERF-UI05 legacy complete records without optimizer or metrics remain inspectable and do not invent token or first-text figures',async()=>{
   const d=await f.api.saveWorkbenchDraft({config:{...OLD_PLAN.config,profileId:'claude-multi',model:OPUS,effort:'high',title:'旧优化记录'},schedule:OLD_PLAN.schedule,grace:60,enabled:false});f.nextOptimizations.push(optimization(OPT1,'旧版候选'));const {runId}=await f.api.startWorkbenchOptimization(d.id,d.revision,'old-request');expect(f.detail(runId).record.snapshot.optimizer).toBeUndefined();await scheduleView.refresh();act(()=>scheduleView.openWorkbench(runId));render(<ScheduleWorkspace/>);await screen.findByText('旧版候选');expect(screen.getByLabelText('优化后的提示词内容').textContent).toBe(OPT1);expect((btn('应用优化') as HTMLButtonElement).disabled).toBe(false);expect(screen.queryByText(/(?:Token|token)[^\d]*0|0\s*(?:Token|token)|首字[^\d]*0(?:\.0)?\s*(?:秒|ms)/)).toBeNull();noFormalCall();
 });
 it('PERF-UI01 cancels preparation without launching and leaves formal source unchanged',async()=>{
   await setupFormal();await enter();expect(f.call('startWorkbenchOptimization')).toHaveLength(0);click('取消优化');await waitFor(()=>expect(source()).toBe(ORIG));expect(f.call('startWorkbenchOptimization')).toHaveLength(0);expect(picker('测试选择模型').value).toBe(OPUS);expect(picker('测试选择推理强度').value).toBe('high');noFormalCall();
 });
 it('PERF-UI05 cancels a live preview via the exact run and ignores late frames without applying partial results',async()=>{
   await setupFormal();const started=Date.now()-1000;f.nextOptimizations.push({status:'running',progress:PROG({turnStartedAt:started,metrics:{agentRunId:'active-run',firstTextAt:started+100,streamedCharacters:20},preview:'{"prompt":"# 未校验内容'})});await enter();const id=await begin();await screen.findByLabelText('实时优化预览');noApply();click('取消优化');await waitFor(()=>expect(source()).toBe(ORIG));expect(f.call('stopWorkbench').at(-1)?.args[0]).toBe(id);f.settle(id,{...optimization(OPT1,'迟到候选')});const before=f.call('workbenchDetail').length;await emit(agentTaskLiveEvent,{taskId:`task-${id}`,runId:'active-run',itemKey:'stream-output',text:'late'});await pause(250);expect(f.call('workbenchDetail')).toHaveLength(before);expect(source()).toBe(ORIG);expect(f.call('applyWorkbenchOptimization')).toHaveLength(0);noFormalCall();
 });
 it('PERF-UI05 complete text-looking preview is not a validated candidate; terminal missing metrics are not invented',async()=>{
   await setupFormal();f.nextOptimizations.push({status:'completed',candidate:null,canApply:false,progress:PROG({preview:JSON.stringify({prompt:OPT1,changes:['looks complete']})})});await enter();await begin();expect(await screen.findByText(/尚无可应用的优化建议/)).toBeTruthy();noApply();const metrics=screen.getByLabelText('优化耗时与用量');expect(metrics.textContent).toContain('已耗时');expect(metrics.textContent).not.toMatch(/Token|首字|API 耗时/);click('取消优化');await waitFor(()=>expect(source()).toBe(ORIG));
 });

 it('PERF-UI05 explicitly measured zero token counts are shown, unlike missing metrics',async()=>{
   await setupFormal();const started=Date.now()-1000;f.nextOptimizations.push({...optimization(OPT1,'实测零缓存'),progress:PROG({turnStartedAt:started,turnEndedAt:started+800,metrics:{inputTokens:0,outputTokens:0,cacheReadInputTokens:0,cacheCreationInputTokens:0}})});await enter();await begin();await screen.findByText('实测零缓存');const metrics=screen.getByLabelText('优化耗时与用量');for(const label of ['输入 Token','输出 Token','缓存读取 Token','缓存写入 Token'])expect(metrics.textContent).toContain(label+'0');expect(metrics.textContent).not.toMatch(/首字|API 耗时/);noFormalCall();
 });

});
