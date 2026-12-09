// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {BotConfigInput} from '@shared/bot-config';
import type {AgentModelCatalog} from '@shared/agent-model-choice';
import type {RunConfigView,ProviderView,CodeAgentTool} from '@shared/ai-agents';
import {BotConfigEditor} from './config-editor';

const m=vi.hoisted(()=>({agents:vi.fn(),catalog:vi.fn(),types:vi.fn(),registry:vi.fn(),nativeStatus:vi.fn(),nativeStart:vi.fn(),generate:vi.fn()}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:m.agents()})}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{
  botConfig:{workTypes:m.types},capabilities:{managedList:m.registry},
  agentTasks:{modelCatalog:m.catalog},botNativeProfile:{status:m.nativeStatus,start:m.nativeStart,receipt:vi.fn()},
  botDrafts:{generate:m.generate},
}}));
const profile=(id:string,changes:Partial<RunConfigView>={}):RunConfigView=>({
  id,name:id,toolId:'tool-'+id,kind:'codex',source:'login',providerId:null,models:[],defaultModel:null,
  homeVisible:true,isDefault:false,loggedOut:false,nameCustomized:true,order:0,available:true,legacyReason:null,...changes,
});
const tool=(id:string,changes:Partial<CodeAgentTool>={}):CodeAgentTool=>({
  id:'tool-'+id,kind:'codex',executable:'/fixture/codex',customPath:null,version:'0.173.0',installed:true,login:'subscription',...changes,
});
const source=(profiles:RunConfigView[],providers:ProviderView[]=[],tools=profiles.map(p=>tool(p.id)))=>({configs:profiles,providers,tools});
const config=(model:BotConfigInput['model']={kind:'recommendation',driver:'codex',model:'fixture-required',effort:'high'}):BotConfigInput=>({
  name:'独立测试 Bot',description:'模型目录合成验收',avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:['author'],
  soul:'角色',scope:'边界',sop:'工作步骤',model,skills:[],
});
const offer=(id:string,name:string,efforts:string[])=>({id,name,efforts});
const ready=(...models:AgentModelCatalog['models']):AgentModelCatalog=>({status:'ready',models});
const currentTarget=(profileId='login-one',model='fixture-required',effort:string|null='high'):BotConfigInput['model']=>({kind:'profile',profileId,model,effort});
let client:QueryClient;
function mount(initial=config(),readOnly=false){
  client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});const save=vi.fn();
  const r=render(<QueryClientProvider client={client}><BotConfigEditor initial={initial} onSave={save} readOnly={readOnly}/></QueryClientProvider>);
  fireEvent.click(screen.getByRole('tab',{name:'模型与 Skills'}));return {...r,save};
}
const selectProfile=(id:string)=>fireEvent.change(screen.getByLabelText('本机 Agent / Profile'),{target:{value:id}});
const modelValue=()=> (screen.getByLabelText('目标模型') as HTMLInputElement).value;
const effortValue=()=> (screen.getByLabelText('目标推理档位') as HTMLInputElement).value;
const saveTarget=()=>fireEvent.click(screen.getByRole('button',{name:'保存版本'}));
const option=(id:string)=>screen.getByRole('button',{name:'选择模型 '+id});
beforeEach(()=>{
  vi.resetAllMocks();localStorage.clear();m.types.mockResolvedValue([]);m.registry.mockResolvedValue({items:[]});
  m.nativeStatus.mockResolvedValue({state:'unverified',detail:'原生资格待核',requestId:null,updatedAt:null,proofDigest:null});
  m.agents.mockReturnValue(source([profile('login-one'),profile('login-two')]));
});
afterEach(()=>{cleanup();client?.clear();});
describe('Bot 目标目录：实际 UI + 合成 RPC 边界（非真实账号或资格）',()=>{
  it('B006 binds login with empty persisted models to the real standalone catalog path, searches exact offers, and saves only the explicit target and effort',async()=>{
    m.catalog.mockResolvedValue(ready(offer('fixture-required','合成目标模型',['low','high']),offer('fixture-other','合成另一模型',['medium'])));
    const {save}=mount();selectProfile('login-one');
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    await waitFor(()=>expect(m.catalog).toHaveBeenCalledWith({kind:'standalone'},'login-one'));
    await screen.findByText(/当前订阅模型目录已确认/);
    expect((option('fixture-required') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('搜索模型目录'),{target:{value:'另一模型'}});
    expect(screen.queryByRole('button',{name:'选择模型 fixture-required'})).toBeNull();
    fireEvent.click(option('fixture-other'));
    expect(modelValue()).toBe('fixture-other');expect(effortValue()).toBe('high');
    expect(screen.getByText(/目标档位 high 未在已确认目录中/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'选择档位 medium'}));
    expect(effortValue()).toBe('medium');
    saveTarget();
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({model:currentTarget('login-one','fixture-other','medium')}),{kind:'none'},undefined);
    expect(m.nativeStart).not.toHaveBeenCalled();expect(m.generate).not.toHaveBeenCalled();
  });
  it('B007 preserves the frozen target when switching profile, including missing exact IDs and effort, until the user explicitly chooses',async()=>{
    const initial=config(currentTarget());
    m.catalog.mockImplementation((_scope,id:string)=>Promise.resolve(id==='login-one'?ready(offer('fixture-required','原目标',['high'])):ready(offer('fixture-different','新目标',['medium']))));
    const {save}=mount(initial);
    await screen.findByText(/当前订阅模型目录已确认/);
    selectProfile('login-two');expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    await waitFor(()=>expect(m.catalog).toHaveBeenCalledWith({kind:'standalone'},'login-two'));
    expect(await screen.findByText(/当前目标模型未在已确认目录中/)).toBeTruthy();
    saveTarget();
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({model:currentTarget('login-two')}),{kind:'none'},undefined);
    expect(initial.model).toEqual(currentTarget());expect(m.nativeStart).not.toHaveBeenCalled();
  });
  it('does not authorize stale fallback models or efforts from unavailable directory; an explicit retry must read the same profile',async()=>{
    const fallback=offer('fixture-required','旧目录项',['high']);
    m.catalog.mockImplementation((_scope,_id,mode)=>Promise.resolve(mode==='retry'?ready(offer('fixture-required','当前目标',['low'])):{status:'unavailable',models:[fallback]}));
    const {save}=mount(config(currentTarget()));
    expect(await screen.findByText(/目录尚未确认（当前不可用）.*旧目录/)).toBeTruthy();
    expect((option('fixture-required') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button',{name:'选择档位 high'})).toBeNull();
    expect(effortValue()).toBe('high');
    fireEvent.click(screen.getByRole('button',{name:'重新读取模型目录'}));
    await waitFor(()=>expect(m.catalog).toHaveBeenCalledWith({kind:'standalone'},'login-one','retry'));
    expect(await screen.findByText(/目标档位 high 未在已确认目录中/)).toBeTruthy();
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    saveTarget();expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({model:currentTarget()}),{kind:'none'},undefined);
    expect(m.nativeStart).not.toHaveBeenCalled();
  });
  it('an in-flight previous profile catalog cannot appear or change the current selection after switching and logout',async()=>{
    let completeOld!:(value:AgentModelCatalog)=>void;
    const old=new Promise<AgentModelCatalog>(resolve=>{completeOld=resolve;});
    const next=ready(offer('fixture-second-only','当前第二目录',['low']));
    m.catalog.mockImplementation((_scope,id:string)=>id==='login-one'?old:Promise.resolve(next));
    const {rerender,save}=mount(config(currentTarget()));
    await waitFor(()=>expect(m.catalog).toHaveBeenCalledWith({kind:'standalone'},'login-one'));
    selectProfile('login-two');await screen.findByRole('button',{name:'选择模型 fixture-second-only'});
    completeOld(ready(offer('fixture-first-only','旧第一目录',['max'])));
    await waitFor(()=>expect(screen.queryByRole('button',{name:'选择模型 fixture-first-only'})).toBeNull());
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    m.agents.mockReturnValue(source([profile('login-one'),profile('login-two',{available:false,loggedOut:true})]));
    rerender(<QueryClientProvider client={client}><BotConfigEditor initial={config(currentTarget())} onSave={save}/></QueryClientProvider>);
    expect(await screen.findByText(/当前 Profile 不可用或已退出登录/)).toBeTruthy();
    expect(screen.queryByRole('button',{name:'选择模型 fixture-second-only'})).toBeNull();
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    expect(m.nativeStart).not.toHaveBeenCalled();
  });
  it('does not accept an ambiguous repeated offering ID or native default alias in a frozen Bot target',async()=>{
    m.catalog.mockResolvedValue(ready(offer('fixture-required','冲突目录一',['high']),offer('fixture-required','冲突目录二',['low']),offer('default','执行器默认',['high'])));
    const {save}=mount(config(currentTarget()));
    expect(await screen.findByText(/当前目标模型 fixture-required 相同 offering ID 存在歧义/)).toBeTruthy();
    expect((option('fixture-required') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button',{name:'选择模型 default'})).toBeNull();
    expect(screen.queryByRole('button',{name:'选择档位 high'})).toBeNull();
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    saveTarget();expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({model:currentTarget()}),{kind:'none'},undefined);
  });
  it('changing the current Profile tool identity invalidates an in-flight directory even when its Profile id is unchanged',async()=>{
    let finishOld!:(value:AgentModelCatalog)=>void;
    const old=new Promise<AgentModelCatalog>(resolve=>{finishOld=resolve;});
    m.catalog.mockImplementationOnce(()=>old).mockResolvedValue(ready(offer('current-tool-model','当前工具',['high'])));
    const initial=config(currentTarget()),{rerender,save}=mount(initial);
    await waitFor(()=>expect(m.catalog).toHaveBeenCalledTimes(1));
    m.agents.mockReturnValue(source([profile('login-one')],[],[tool('login-one',{version:'0.174.0'})]));
    rerender(<QueryClientProvider client={client}><BotConfigEditor initial={initial} onSave={save}/></QueryClientProvider>);
    await screen.findByRole('button',{name:'选择模型 current-tool-model'});
    finishOld(ready(offer('stale-tool-model','旧工具',['max'])));
    await waitFor(()=>expect(screen.queryByRole('button',{name:'选择模型 stale-tool-model'})).toBeNull());
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    expect(m.catalog).toHaveBeenCalledTimes(2);
  });
  it('uses the existing configured provider metadata without calling the subscription endpoint, and never labels offline/unavailable models verified',async()=>{
    const row=(id:string,availability:'untested'|'available'|'unavailable',offline=false)=>({id,name:id,contextWindow:null,offline,availability:{claude:'untested' as const,codex:availability},codex:{reasoningLevels:['low','high'],defaultReasoning:'low',inputModalities:['text' as const],supportVerbosity:false}});
    const provider:ProviderView={id:'provider-one',name:'合成供应商',preset:null,endpoints:{responses:'https://fixture.invalid/v1'},authType:'bearer',hasKey:true,identityRevision:1,models:[row('valid-model','available'),row('offline-model','available',true),row('bad-model','unavailable')],recommended:{},refreshedAt:1};
    m.agents.mockReturnValue(source([profile('provider-profile',{source:'provider',providerId:provider.id,models:provider.models.map(m=>m.id),defaultModel:'valid-model'})],[provider]));
    const {save}=mount(config(currentTarget('provider-profile','offline-model','high')));
    expect(await screen.findByText(/当前目标模型.*已下线/)).toBeTruthy();
    expect((option('valid-model') as HTMLButtonElement).disabled).toBe(false);
    expect((option('offline-model') as HTMLButtonElement).disabled).toBe(true);
    expect((option('bad-model') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(option('valid-model'));
    expect(modelValue()).toBe('valid-model');expect(effortValue()).toBe('high');saveTarget();
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({model:currentTarget('provider-profile','valid-model','high')}),{kind:'none'},undefined);
    expect(m.catalog).not.toHaveBeenCalled();expect(m.nativeStart).not.toHaveBeenCalled();
  });
  it('historical read-only targets remain exact and do not read a current subscription catalog or initiate qualification',async()=>{
    const {save}=mount(config(currentTarget()),true);
    expect(modelValue()).toBe('fixture-required');expect(effortValue()).toBe('high');
    expect((screen.getByLabelText('目标模型') as HTMLInputElement).closest('fieldset')?.disabled).toBe(true);
    expect(screen.queryByRole('button',{name:'保存版本'})).toBeNull();expect(save).not.toHaveBeenCalled();
    expect(m.catalog).not.toHaveBeenCalled();expect(m.nativeStart).not.toHaveBeenCalled();
  });
});
