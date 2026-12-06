// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen,waitFor,within,act } from '@testing-library/react';
import { useState } from 'react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import type { CodeAgentTool,ProviderView,RunConfigView } from '@shared/ai-agents';
import type { AiProfileView } from '@shared/ai-profiles';
import { ProviderCatalogDialog } from './provider-catalog';
import { ProviderDetail } from './provider-detail';
import { LegacyAgentEditor } from './legacy-editor';
import { AgentEditor } from './agent-editor';
import { AgentsSection } from './index';
import { SettingsView } from '@renderer/views/settings-view';
import { toast } from 'sonner';
const api=vi.hoisted(()=>{
 const fn=()=>vi.fn<(...args:any[])=>Promise<any>>();
 return {query:{data:{configs:[] as RunConfigView[],providers:[] as ProviderView[],tools:[] as CodeAgentTool[]},isPending:false,error:null as Error|null},refresh:fn(),save:fn(),saveProvider:fn(),setContext:fn(),check:fn(),refreshModels:fn(),modelCatalog:fn(),saveModels:fn(),deleteProvider:fn(),setDefault:fn(),visible:fn(),reorder:fn(),remove:fn(),detect:fn(),models:fn(),probe:fn(),connect:fn(),cancel:fn(),getLegacy:fn(),updateLegacy:fn(),nav:{settingsSection:'aiProfiles',openSettings:vi.fn(),openApplications:vi.fn(),agentProviderRequest:null as {id:string;seq:number}|null,consumeAgentProviderRequest:vi.fn()}};
});
vi.mock('@renderer/lib/ipc',()=>({rpc:{tasks:{codexGlobalNotices:async()=>[]},agents:{save:api.save,saveProvider:api.saveProvider,setProviderModelContextWindow:api.setContext,checkProviderModel:api.check,refreshProviderModels:api.refreshModels,providerModelCatalog:api.modelCatalog,saveProviderModels:api.saveModels,deleteProvider:api.deleteProvider,setDefault:api.setDefault,homeVisible:api.visible,reorder:api.reorder,delete:api.remove,refreshTools:api.detect,updateLegacy:api.updateLegacy},providerSetup:{models:api.models,probe:api.probe,connect:api.connect,cancel:api.cancel},aiProfiles:{get:api.getLegacy}},events:{on:()=>()=>{}}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>api.query,useRefreshAgents:()=>api.refresh}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
// Unrelated Settings branches are outside this test; the AI branch and its labels are real.
vi.mock('@renderer/views/settings/voice',()=>({VoiceSettingsSection:()=>null,readableVoiceKey:()=>''}));
vi.mock('@renderer/views/capabilities',()=>({CapabilitiesSection:()=>null}));
vi.mock('@renderer/core/voice-store',()=>({voiceStore:{inspection:null}}));
vi.mock('@renderer/core/navigation',()=>({navigation:api.nav}));
vi.mock('@renderer/lib/hooks/useAppSettingsKey',()=>({useAppSettingsKey:()=>({value:{},update:()=>{}})}));
vi.mock('@renderer/lib/theme',()=>({useTheme:()=>({effectiveTheme:'light'})}));
vi.mock('react-i18next',async()=>{const {zhCN}=await import('@renderer/lib/i18n/locales');return {useTranslation:()=>({t:(key:string)=>key.split('.').reduce<any>((v,k)=>v?.[k],zhCN)??key})};});
const clients:QueryClient[]=[];
function mountQuery(node:React.ReactNode){const c=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});clients.push(c);return render(<QueryClientProvider client={c}>{node}</QueryClientProvider>);}

beforeEach(()=>{vi.clearAllMocks();for(const fn of [api.refresh,api.save,api.saveProvider,api.setContext,api.check,api.saveModels,api.deleteProvider,api.setDefault,api.visible,api.reorder,api.remove,api.detect,api.cancel,api.updateLegacy])fn.mockResolvedValue(undefined);api.refreshModels.mockResolvedValue({...provider(),catalog:[model('a'),model('b')]});api.modelCatalog.mockResolvedValue(null);api.models.mockResolvedValue({ok:true,value:{models:[model('a'),model('b')],recommended:{claude:'a',codex:'a'},note:null}});api.probe.mockResolvedValue({ok:true,value:{state:'candidate',message:'候选协议'}});api.connect.mockResolvedValue({ok:true,value:provider()});api.query.data={configs:[],providers:[],tools:[tool('claude'),tool('codex')]};api.query.isPending=false;api.query.error=null;api.nav.settingsSection='aiProfiles';});
afterEach(()=>{cleanup();clients.splice(0).forEach(c=>c.clear());});
function model(id:string){return {id,name:'Model '+id.toUpperCase(),contextWindow:128000,offline:false,availability:{claude:'available' as const,codex:'available' as const}};}
function provider(changes:Partial<ProviderView>={}):ProviderView{return {id:'p',name:'Private Provider',preset:null,endpoints:{responses:'https://provider.example.invalid/v1',anthropic:'https://provider.example.invalid/anthropic'},authType:'bearer',hasKey:true,identityRevision:1,models:[model('a'),model('b')],recommended:{claude:'a',codex:'b'},refreshedAt:1,...changes};}
function tool(kind:'claude'|'codex',installed=true):CodeAgentTool{return {id:kind,kind,executable:'/synthetic/'+kind,version:kind==='claude'?'2.1.322':'0.167.1',installed,login:'api'};}
function config(changes:Partial<RunConfigView>={}):RunConfigView{return {id:'c',name:'Agent One',toolId:'codex',kind:'codex',source:'provider',providerId:'p',models:['a','b'],defaultModel:'a',homeVisible:true,isDefault:false,loggedOut:false,nameCustomized:true,order:0,available:true,legacyReason:null,...changes};}
function deferred<T>(){let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>resolve=r);return {promise,resolve};}
function catalog(extra:Partial<Parameters<typeof ProviderCatalogDialog>[0]>={}){const props={providers:[],onClose:vi.fn(),onConnected:vi.fn(async()=>{}),onNewAgent:vi.fn(),...extra};return {props,...render(<ProviderCatalogDialog {...props}/>)};}
function detail(p=provider(),configs:RunConfigView[]=[]){const props={provider:p,configs,onClose:vi.fn(),onRefresh:vi.fn(async()=>{}),onNewAgent:vi.fn()};return {props,...render(<ProviderDetail {...props}/>)};}

it('SMG upstream errors remain unavailable with the original message and an explicit retry action',()=>{
 const message='SMG synthetic upstream is temporarily unavailable';
 const p=provider({preset:'smg',endpoints:{anthropic:'http://smg.example.invalid/v1'},models:[{...model('a'),availability:{claude:'unavailable',codex:'untested'},checks:{claude:{status:'unavailable',attempts:2,durationMs:10,checkedAt:1,message,failures:[{status:503,message},{status:503,message}]}}}]});
 detail(p);
 const cell=document.querySelector('[data-model="a"] [data-tool="claude"]') as HTMLElement;
 expect(cell.dataset.avail).toBe('unavailable');
 expect(cell.title).toBe(message);
 expect(within(cell).getByRole('img',{name:'不可用'})).toBeTruthy();
 expect(within(cell).getByRole('button',{name:'重测'})).toBeTruthy();
 expect(document.querySelector('[data-model="a"] [data-tool="codex"]')).toBeNull();
 expect(api.check).not.toHaveBeenCalled();
});

it('keeps unknown model checks blank and shows actions only for failing checks',()=>{
 const longName='claude-sonnet-5-5-extended-thinking';
 detail(provider({
   models:[
     {...model('a'),name:longName,contextWindow:null,availability:{claude:'unavailable',codex:'available'}},
     {...model('b'),contextWindow:null,availability:{claude:'untested',codex:'untested'}},
   ],
   recommended:{claude:'a',codex:'a'},
 }),[config()]);
 const table=screen.getByRole('table',{name:'模型可用性'});
 expect(within(table).getAllByRole('columnheader').map(header=>header.textContent)).toEqual(['模型','上下文','Claude Code','Codex']);
 const tested=within(table).getByRole('checkbox',{name:longName}).closest('tr')!;
 expect(within(tested).getByText(longName).closest('label')?.title).toContain(longName);
 expect(within(tested).getByRole('img',{name:'推荐'})).toBeTruthy();
 expect(within(tested).getByRole('img',{name:'不可用'})).toBeTruthy();
 expect(within(tested).getByRole('button',{name:'重测'})).toBeTruthy();
 expect(within(tested).getByRole('img',{name:'可用'})).toBeTruthy();
 expect(within(tested).getByRole('img',{name:'默认模型'})).toBeTruthy();
 const waiting=within(table).getByRole('checkbox',{name:'Model B'}).closest('tr')!;
 const blanks=within(waiting).getAllByRole('cell',{name:'未测试'});
 expect(blanks).toHaveLength(2);
 expect(blanks.every(cell=>cell.textContent==='' && !cell.querySelector('svg, button'))).toBe(true);
 expect(screen.getByRole('button',{name:'测试全部未测试（2）'})).toBeTruthy();
});

it('keeps context values visible when at least one selected model has a known size',()=>{
 detail(provider({models:[model('a'),{...model('b'),contextWindow:null}]}));
 const table=within(screen.getByRole('table',{name:'模型可用性'}));
 expect(table.getByRole('columnheader',{name:'上下文'})).toBeTruthy();
 expect(table.getAllByRole('button',{name:/编辑 .* 的上下文窗口/})).toHaveLength(2);
 expect(table.getAllByText('128K')).toHaveLength(2);
 expect(table.queryByText('—')).toBeNull();
});
const footer=()=>document.querySelector('.m13-dialog-foot') as HTMLElement;
function custom(){fireEvent.click(screen.getByRole('button',{name:/^自定义供应商/}));fireEvent.change(screen.getByLabelText('名称'),{target:{value:'Custom Provider'}});fireEvent.change(screen.getByLabelText('服务地址'),{target:{value:'https://custom.example.invalid/v1'}});fireEvent.change(screen.getByLabelText('API 密钥'),{target:{value:'PUBLIC_UI_KEY_ONLY'}});}

it('adds Model Hub from a mixed directory with no initial selection, then submits only explicit picks', async () => {
  const models = [
    { ...model('glm-5.1'), name: 'GLM 5.1', vendor: '智谱', purpose: 'conversation' },
    { ...model('wan3.0-video'), name: '万相视频', vendor: '阿里云', purpose: 'video' },
    { ...model('qwen3.8-max'), name: '千问 Max', vendor: '阿里云', purpose: 'conversation' },
    { ...model('private-model'), name: 'Private model' },
  ];
  api.models.mockResolvedValue({ok:true,value:{models,recommended:{},note:null}});
  catalog();
  const card = screen.getByRole('button',{name:/^Model Hub/});
  expect(card.querySelector('image')?.getAttribute('href')).toMatch(/model-hub\.svg$/);
  fireEvent.click(card);
  expect(screen.queryByRole('textbox',{name:'服务地址'})).toBeNull();
  expect(screen.getByText('https://rjmodel.rjupc.com/v1')).toBeTruthy();
  const sharedAddress = screen.getAllByText('https://rjmodel.rjupc.com');
  expect(sharedAddress.map(element => element.parentElement?.textContent)).toEqual([
    'Anthropichttps://rjmodel.rjupc.com', 'Gemini 原生https://rjmodel.rjupc.com',
  ]);
  fireEvent.change(screen.getByLabelText('Model Hub Key'),{target:{value:'PUBLIC_UI_KEY_ONLY'}});
  fireEvent.click(within(footer()).getByRole('button',{name:'获取模型'}));

  const picker = await screen.findByRole('region',{name:'选择模型'});
  const selection = within(picker);
  expect(api.models).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    endpoints:{responses:'https://rjmodel.rjupc.com/v1',anthropic:'https://rjmodel.rjupc.com',gemini:'https://rjmodel.rjupc.com'},
    key:'PUBLIC_UI_KEY_ONLY',
  }));
  const search = selection.getByRole('textbox',{name:'搜索模型'});
  const vendor = selection.getByRole('combobox',{name:'厂商'});
  const connect = screen.getByRole<HTMLButtonElement>('button',{name:'接入'});
  expect(selection.getByRole('status').textContent).toBe('已选 0 个');
  expect(connect.disabled).toBe(true);
  expect(selection.queryByRole('checkbox',{name:'万相视频'})).toBeNull();

  fireEvent.change(search,{target:{value:'GLM-5.1'}});
  expect(selection.getAllByRole('checkbox')).toHaveLength(1);
  fireEvent.click(selection.getByRole('button',{name:'选择筛选结果'}));
  fireEvent.change(search,{target:{value:''}});
  fireEvent.change(vendor,{target:{value:'其他'}});
  expect(selection.getByRole('checkbox',{name:'Private model'})).toBeTruthy();
  expect(selection.getByText('待确认')).toBeTruthy();

  fireEvent.change(vendor,{target:{value:'阿里云'}});
  fireEvent.click(selection.getByRole('button',{name:'全部'}));
  expect(selection.getByRole('checkbox',{name:'万相视频'})).toBeTruthy();
  fireEvent.click(selection.getByRole('checkbox',{name:'千问 Max'}));
  fireEvent.change(vendor,{target:{value:''}});
  fireEvent.click(selection.getByRole('button',{name:'已选'}));
  expect(selection.getAllByRole('checkbox').map(checkbox=>(checkbox as HTMLInputElement).checked)).toEqual([true,true]);
  expect(selection.getByRole('status').textContent).toBe('已选 2 个');

  fireEvent.click(selection.getByRole('button',{name:'清空'}));
  expect(selection.getByText('没有符合条件的模型')).toBeTruthy();
  expect(connect.disabled).toBe(true);
  fireEvent.click(selection.getByRole('button',{name:'对话与编程'}));
  fireEvent.click(selection.getByRole('checkbox',{name:'GLM 5.1'}));
  fireEvent.click(connect);
  await waitFor(()=>expect(api.connect).toHaveBeenCalledOnce());
  const payload = api.connect.mock.calls[0][0];
  expect(payload).toMatchObject({preset:'ultracloud',name:'Model Hub',models:[{id:'glm-5.1'}]});
  expect(payload.models[0]).not.toHaveProperty('vendor');
  expect(payload.models[0]).not.toHaveProperty('purpose');
});

it('checks an untested model on the completion page without repeating the recommended checks', async () => {
  const flash = {...model('deepseek-flash'), name: 'DeepSeek-V4.1-Flash', availability: {claude:'untested' as const, codex:'untested' as const}};
  const saved = provider({ name:'DeepSeek', models: [flash, model('deepseek-v4-pro')] });
  api.connect.mockResolvedValue({ok:true,value:saved});
  api.check.mockResolvedValue({...saved, models: [{...flash, availability: {...flash.availability, codex:'available'}}, saved.models[1]]});
  catalog();
  custom();
  fireEvent.change(screen.getByLabelText('模型'), {target:{value:'deepseek-flash,deepseek-v4-pro'}});
  fireEvent.click(screen.getByRole('button', {name:'接入'}));
  const check = await screen.findByRole('button', {name:'测试 DeepSeek-V4.1-Flash · Codex'});
  const row = within(check.closest('[role="row"]') as HTMLElement);
  expect(row.getAllByText('未测试')).toHaveLength(2);
  expect(api.check).not.toHaveBeenCalled();
  fireEvent.click(check);
  expect(await row.findByText('可用')).toBeTruthy();
  expect(row.getAllByText('未测试')).toHaveLength(1);
  expect(api.check).toHaveBeenCalledExactlyOnceWith('p', 'codex', 'deepseek-flash');
});

it('allows a Claude model check on the completion page when its configured protocol has yet to pass', async () => {
  const claude = {...model('claude-opus-5-5'), availability: {claude: 'untested' as const, codex: 'unavailable' as const}};
  const gpt = {...model('gpt-6.1-sol'), availability: {claude: 'unavailable' as const, codex: 'available' as const}};
  const saved = provider({name:'Model Hub', preset:'ultracloud', models:[gpt, claude]});
  api.connect.mockResolvedValue({ok:true, value:saved});
  api.check.mockResolvedValue({...saved, models:[gpt, {...claude, availability:{...claude.availability, claude:'available'}}]});
  catalog();
  custom();
  fireEvent.change(screen.getByLabelText('模型'), {target:{value:'gpt-6.1-sol,claude-opus-5-5'}});
  fireEvent.click(screen.getByRole('button', {name:'接入'}));
  const batch = await screen.findByRole('button', {name:'测试全部未测试（1）'});
  expect(screen.getByText('可用于 Codex · 2 个模型')).toBeTruthy();
  fireEvent.click(batch);
  expect(await screen.findByText('可用于 Claude Code、Codex · 2 个模型')).toBeTruthy();
  expect(api.check).toHaveBeenCalledExactlyOnceWith('p', 'claude', 'claude-opus-5-5');
});

async function openBatchCatalog() {
  const saved = provider({models: [
    model('a'),
    {...model('b'), availability: {claude: 'unavailable', codex: 'untested'}},
    {...model('c'), availability: {claude: 'untested', codex: 'available'}},
    {...model('d'), offline: true, availability: {claude: 'untested', codex: 'untested'}},
  ]});
  api.connect.mockResolvedValue({ok: true, value: saved});
  const rendered = catalog();
  custom();
  fireEvent.change(screen.getByLabelText('模型'), {target: {value: 'a,b,c,d'}});
  fireEvent.click(screen.getByRole('button', {name: '接入'}));
  const batch = await screen.findByRole('button', {name: '测试全部未测试（2）'});
  return {...rendered, saved, batch};
}

it('sequentially tests all pending online model and tool pairs and displays each result as it arrives', async () => {
  const {saved, batch, props} = await openBatchCatalog();
  const first = deferred<ProviderView>();
  const second = deferred<ProviderView>();
  const afterFirst = {...saved, models: saved.models.map(entry => entry.id === 'b'
    ? {...entry, availability: {...entry.availability, codex: 'unavailable' as const}}
    : entry)};
  const afterSecond = {...afterFirst, models: afterFirst.models.map(entry => entry.id === 'c'
    ? {...entry, availability: {...entry.availability, claude: 'available' as const}}
    : entry)};
  api.check.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  expect(api.check).not.toHaveBeenCalled();

  fireEvent.click(batch);
  expect(api.check).toHaveBeenCalledExactlyOnceWith('p', 'codex', 'b');
  expect((screen.getByRole('button', {name: '测试中 1/2'}) as HTMLButtonElement).disabled).toBe(true);
  const individual = screen.getByRole('button', {name: '测试 Model C · Claude Code'});
  expect((individual as HTMLButtonElement).disabled).toBe(true);

  await act(async () => first.resolve(afterFirst));
  expect(screen.getByRole('button', {name: '重测 Model B · Codex'})).toBeTruthy();
  expect(screen.getByRole('button', {name: '测试中 2/2'})).toBeTruthy();
  expect(api.check.mock.calls).toEqual([['p', 'codex', 'b'], ['p', 'claude', 'c']]);

  await act(async () => second.resolve(afterSecond));
  const row = screen.getByText('Model C').closest('[role="row"]') as HTMLElement;
  expect(within(row).getAllByText('可用')).toHaveLength(2);
  expect(screen.queryByRole('button', {name: /测试全部未测试/})).toBeNull();
  expect(props.onConnected).toHaveBeenCalledTimes(2);
});

it('stops starting new tests when the completion dialog closes while preserving a saved result', async () => {
  const {saved, batch, props} = await openBatchCatalog();
  const pending = deferred<ProviderView>();
  api.check.mockReturnValueOnce(pending.promise);
  fireEvent.click(batch);
  fireEvent.click(screen.getByRole('button', {name: '完成'}));
  expect(props.onClose).toHaveBeenCalledOnce();
  await act(async () => pending.resolve(saved));
  expect(api.check).toHaveBeenCalledExactlyOnceWith('p', 'codex', 'b');
  expect(props.onConnected).toHaveBeenCalledTimes(2);
});

function profile():AiProfileView{return {id:'legacy',name:'Old Agent',runner:'codex',executable:'/synthetic/legacy/bin/codex',env:[{name:'MODE',secret:false,value:'old-value',hasValue:true},{name:'OPENAI_API_KEY',secret:true,value:'PUBLIC_SECRET_NEVER_RENDER',hasValue:true}],args:['--label','two words','--flag'],color:'#c59be8',isDefault:false,check:null,checking:false,createdAt:1,updatedAt:2};}
function legacy(){const c=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});clients.push(c);const props={config:config({id:'legacy',name:'Old Agent',source:'legacy',providerId:null,legacyReason:'保留配置'}),onClose:vi.fn(),onSaved:vi.fn(async()=>{})};return {props,...render(<QueryClientProvider client={c}><LegacyAgentEditor {...props}/></QueryClientProvider>)};}

it('catalog three-step flow waits for real models/connect RPC, never saves Provider directly or automatically creates an Agent',async()=>{
 const pending=deferred<any>();api.models.mockReturnValue(pending.promise);const {props}=catalog({forTool:'codex'});expect(screen.getByRole('list',{name:'步骤'})).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:/^DeepSeek/}));fireEvent.change(screen.getByLabelText('DeepSeek API Key'),{target:{value:'PUBLIC_UI_KEY_ONLY'}});fireEvent.click(within(footer()).getByRole('button',{name:'获取模型'}));expect(api.models).toHaveBeenCalledOnce();expect(screen.queryByText('已获取 2 个模型')).toBeNull();expect(api.connect).not.toHaveBeenCalled();
 await act(async()=>pending.resolve({ok:true,value:{models:[model('a'),model('b')],recommended:{claude:'a',codex:'b'},note:null}}));await waitFor(()=>expect(screen.getByRole('checkbox',{name:/Model A/})).toBeTruthy());fireEvent.click(screen.getByRole('checkbox',{name:/Model A/}));fireEvent.click(screen.getByRole('button',{name:'接入'}));await waitFor(()=>expect(screen.getByRole('heading',{name:'已添加'})).toBeTruthy());expect(api.connect.mock.calls[0][0]).toMatchObject({preset:'deepseek',key:'PUBLIC_UI_KEY_ONLY',models:[expect.objectContaining({id:'a'})]});expect(api.saveProvider).not.toHaveBeenCalled();expect(api.save).not.toHaveBeenCalled();expect(props.onConnected).toHaveBeenCalledOnce();expect(props.onNewAgent).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'创建智能体'}));expect(props.onNewAgent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({id:'p'}),'codex');
});
it('custom probe is readonly candidate RPC; empty models permits manual selected IDs and does not manufacture availability',async()=>{
 api.models.mockResolvedValue({ok:true,value:{models:[],recommended:{},note:'请手动填写'}});catalog();custom();fireEvent.click(screen.getByRole('button',{name:'检测协议'}));await waitFor(()=>expect(api.probe).toHaveBeenCalledOnce());expect(api.probe.mock.calls[0][1]).toBe('codex');expect(api.saveProvider).not.toHaveBeenCalled();fireEvent.click(within(footer()).getByRole('button',{name:'获取模型'}));await waitFor(()=>expect(screen.getByText(/请手动填写.*模型 ID/)).toBeTruthy());fireEvent.change(screen.getByLabelText('模型'),{target:{value:'a, b a'}});fireEvent.click(screen.getByRole('button',{name:'接入'}));await waitFor(()=>expect(api.connect).toHaveBeenCalledOnce());expect(api.connect.mock.calls[0][0].models.every((m:any)=>m.catalogSource==='manual')).toBe(true);expect(api.connect.mock.calls[0][0].models.map((m:any)=>[m.id,m.availability])).toEqual([['a',{claude:'untested',codex:'untested'}],['b',{claude:'untested',codex:'untested'}]]);
});
it('catalog real RPC errors preserve address/Key/manual data and cancellation delegates to owner cleanup',async()=>{
 api.models.mockResolvedValue({ok:false,code:'INVALID_DRAFT',message:'服务不可达'});const rendered=catalog();custom();fireEvent.click(within(footer()).getByRole('button',{name:'获取模型'}));await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('服务不可达'));expect((screen.getByLabelText('服务地址') as HTMLInputElement).value).toContain('custom.example.invalid');expect((screen.getByLabelText('API 密钥') as HTMLInputElement).value).toBe('PUBLIC_UI_KEY_ONLY');expect(api.connect).not.toHaveBeenCalled();rendered.unmount();expect(api.cancel).toHaveBeenCalledOnce();
});
it('catalog missing Key refuses before any RPC and never shows timed success',()=>{
 catalog();fireEvent.click(screen.getByRole('button',{name:/^DeepSeek/}));fireEvent.click(within(footer()).getByRole('button',{name:'获取模型'}));expect(screen.getByRole('alert').textContent).toContain('请填写');expect(api.models).not.toHaveBeenCalled();expect(api.connect).not.toHaveBeenCalled();expect(screen.queryByRole('heading',{name:'已添加'})).toBeNull();
});
it('provider address save omits Key entirely; explicit replacement sends only new Key',async()=>{
 const rendered=detail();expect(screen.queryByLabelText('新的 Key')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'编辑地址'}));fireEvent.change(screen.getByLabelText('OpenAI Responses 地址'),{target:{value:'https://changed.example.invalid/v1'}});fireEvent.click(screen.getByRole('button',{name:'保存地址'}));await waitFor(()=>expect(api.saveProvider).toHaveBeenCalledOnce());expect(api.saveProvider.mock.calls[0][0]).not.toHaveProperty('key');expect(api.saveProvider.mock.calls[0]).toEqual([expect.objectContaining({endpoints:{responses:'https://changed.example.invalid/v1',anthropic:'https://provider.example.invalid/anthropic'}}),'p']);await waitFor(()=>expect(rendered.props.onRefresh).toHaveBeenCalledOnce());fireEvent.click(screen.getByRole('button',{name:'更换'}));expect((screen.getByLabelText('新的 Key') as HTMLInputElement).value).toBe('');fireEvent.change(screen.getByLabelText('新的 Key'),{target:{value:'PUBLIC_NEW_KEY_ONLY'}});fireEvent.click(screen.getByRole('button',{name:'保存'}));await waitFor(()=>expect(api.saveProvider).toHaveBeenCalledTimes(2));expect(api.saveProvider.mock.calls[1]).toEqual([expect.objectContaining({key:'PUBLIC_NEW_KEY_ONLY'}),'p']);
});
it('provider failed address save preserves typed addresses and displays real RPC error rather than fake success',async()=>{
 api.saveProvider.mockRejectedValue(new Error("Error invoking remote method 'agents.saveProvider': Error: 地址无效"));const {props}=detail();fireEvent.click(screen.getByRole('button',{name:'编辑地址'}));fireEvent.change(screen.getByLabelText('OpenAI Responses 地址'),{target:{value:'https://typed.example.invalid/v1'}});fireEvent.click(screen.getByRole('button',{name:'保存地址'}));await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('地址无效'));expect((screen.getByLabelText('OpenAI Responses 地址') as HTMLInputElement).value).toContain('typed.example.invalid');expect(props.onRefresh).not.toHaveBeenCalled();expect(props.onClose).not.toHaveBeenCalled();
});
it('provider refresh uses saved ID then incoming query state; single recheck targets exact model/tool and keeps failure visible',async()=>{
 const {props,rerender}=detail();fireEvent.click(screen.getByRole('button',{name:'刷新模型'}));await waitFor(()=>expect(props.onRefresh).toHaveBeenCalledOnce());expect(api.refreshModels).toHaveBeenCalledExactlyOnceWith('p');const changed=provider();changed.models[0].availability.codex='unavailable' as any;rerender(<ProviderDetail {...props} provider={changed}/>);const cell=document.querySelector('[data-model="a"] [data-tool="codex"]') as HTMLElement;expect(cell.getAttribute('data-avail')).toBe('unavailable');api.check.mockRejectedValue(new Error('模型拒绝工具调用'));fireEvent.click(within(cell).getByRole('button',{name:'重测'}));await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('模型拒绝工具调用'));expect(api.check).toHaveBeenCalledExactlyOnceWith('p','codex','a');expect(cell.getAttribute('data-avail')).toBe('unavailable');
});
it('stages filtered candidates until save and keeps tab counts based on the saved connection',async()=>{
 const c={...model('deepseek-c'),vendor:'DeepSeek',purpose:'conversation'},d={...model('qwen-embedding'),vendor:'阿里云',purpose:'embedding'};
 api.refreshModels.mockResolvedValue({...provider(),catalog:[model('a'),model('b'),c,d]});
 const {props,rerender}=detail();
 fireEvent.click(screen.getByRole('button',{name:'刷新模型'}));
 fireEvent.click(await screen.findByRole('tab',{name:'未选 2'}));
 fireEvent.change(screen.getByRole('combobox',{name:'厂商'}),{target:{value:'DeepSeek'}});
 fireEvent.change(screen.getByRole('combobox',{name:'用途'}),{target:{value:'conversation'}});
 expect(screen.queryByText(d.name)).toBeNull();
 fireEvent.click(screen.getByRole('checkbox',{name:c.name}));
 expect(screen.getByText('待接入')).toBeTruthy();
 expect(screen.getByRole('tab',{name:'已选 2'})).toBeTruthy();
 expect(api.saveModels).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'取消修改'}));
 expect(screen.getByRole<HTMLInputElement>('checkbox',{name:c.name}).checked).toBe(false);
 fireEvent.click(screen.getByRole('checkbox',{name:c.name}));
 fireEvent.click(screen.getByRole('button',{name:'保存模型'}));
 await waitFor(()=>expect(api.saveModels).toHaveBeenCalledExactlyOnceWith('p',['a','b'],['a','b',c.id],1));
 rerender(<ProviderDetail {...props} provider={provider({models:[model('a'),model('b'),c]})}/>);
 expect(screen.getByRole('tab',{name:'已选 3'})).toBeTruthy();
 expect(screen.getByRole('tab',{name:'未选 1'}).getAttribute('aria-selected')).toBe('true');
 expect(screen.queryByText(c.name)).toBeNull();
});

it('lists every referencing agent and returns to the Provider with pending selections intact',async()=>{
 const first=config(),second=config({id:'second',name:'Agent Two',toolId:'claude',kind:'claude',models:['a'],defaultModel:'a'});
 const callbacks={onClose:vi.fn(),onRefresh:vi.fn(async()=>{}),onNewAgent:vi.fn()};
 const renderAgentEditor=vi.fn((_agent:RunConfigView,back:()=>void)=><button onClick={back}>返回供应商</button>);
 const p=provider({models:[...provider().models,model('c')]});
 render(<ProviderDetail provider={p} configs={[first,second]} {...callbacks} renderAgentEditor={renderAgentEditor}/>);
 fireEvent.click(screen.getByRole('checkbox',{name:'Model C'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'Model A'}));
 expect(screen.getByRole<HTMLInputElement>('checkbox',{name:'Model A'}).checked).toBe(true);
 expect(screen.getByRole('alert').textContent).toContain('Agent Two');
 fireEvent.click(screen.getByRole('button',{name:'编辑智能体 Agent One'}));
 expect(renderAgentEditor).toHaveBeenCalledWith(first,expect.any(Function));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'返回供应商'}));
 expect(screen.getByRole<HTMLInputElement>('checkbox',{name:'Model C'}).checked).toBe(false);
 expect(screen.getByText('待移除 1 个')).toBeTruthy();
});
it('test-all checks only untested endpoint-compatible online model/tool pairs, not available/offline ones',async()=>{
 const p=provider();p.models[0].availability.codex='untested' as any;p.models[1].availability.claude='untested' as any;p.models.push({...model('offline'),offline:true,availability:{claude:'untested',codex:'untested'}});detail(p);fireEvent.click(screen.getByRole('button',{name:'测试全部未测试（2）'}));await waitFor(()=>expect(api.check).toHaveBeenCalledTimes(2));expect(api.check.mock.calls).toEqual([['p','codex','a'],['p','claude','b']]);expect(api.saveProvider).not.toHaveBeenCalled();
});
it('provider delete previews dependent default agent and only deletes after explicit confirmation',async()=>{
 const props={provider:provider(),configs:[config({isDefault:true})],onClose:vi.fn(),onRefresh:vi.fn(async()=>{}),onNewAgent:vi.fn()};render(<ProviderDetail {...props}/>);fireEvent.click(screen.getByRole('button',{name:'删除'}));expect(screen.getByText(/默认改为首页显示中的下一个/)).toBeTruthy();expect(api.deleteProvider).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'删除'}));await waitFor(()=>expect(api.deleteProvider).toHaveBeenCalledExactlyOnceWith('p'));expect(props.onClose).toHaveBeenCalledOnce();
});
it('preset Code Agent creation preserves Codex intent when only Claude is installed; it cannot silently submit a Claude config',()=>{
 render(<AgentEditor preset={{kind:'codex',providerId:'p'}} configs={[]} providers={[provider()]} tools={[tool('claude')]} onClose={vi.fn()} onSaved={vi.fn()} onEditExisting={vi.fn()} onAddProvider={vi.fn()} onToolPath={vi.fn()} onRedetect={vi.fn()} onRefresh={async()=>{}}/>);expect(screen.getByRole('radio',{name:/^Claude Code/}).getAttribute('aria-checked')).toBe('false');expect((screen.getByRole('button',{name:'创建'}) as HTMLButtonElement).disabled).toBe(true);fireEvent.click(screen.getByRole('button',{name:'创建'}));expect(api.save).not.toHaveBeenCalled();
});
it('page initial detection of logged-in native tools never auto-creates an Agent',async()=>{
 mountQuery(<AgentsSection/>);await waitFor(()=>expect(api.detect).toHaveBeenCalledOnce());expect(api.save).not.toHaveBeenCalled();expect(api.saveProvider).not.toHaveBeenCalled();expect(document.querySelectorAll('[data-agent]')).toHaveLength(0);
});
it('newly detected CLI announces availability after refresh without generating an Agent',async()=>{
 api.query.data.tools=[tool('claude'),tool('codex',false)];
 const pending=deferred<any>();api.detect.mockReturnValue(pending.promise);mountQuery(<AgentsSection/>);
 expect(toast.success).not.toHaveBeenCalled();
 await act(async()=>pending.resolve([{tool:tool('claude'),error:null},{tool:tool('codex'),error:null}]));
 await waitFor(()=>expect(toast.success).toHaveBeenCalledWith('检测到 Codex，新建智能体时可以选择它'));
 expect(api.refresh).toHaveBeenCalledOnce();expect(api.save).not.toHaveBeenCalled();expect(api.saveProvider).not.toHaveBeenCalled();
});
it('manual redetection reports no change and preserves the open creation step',async()=>{
 api.detect.mockResolvedValue([{tool:tool('claude'),error:null},{tool:tool('codex'),error:null}]);
 mountQuery(<AgentsSection/>);await waitFor(()=>expect(api.refresh).toHaveBeenCalledOnce());expect(toast.success).not.toHaveBeenCalled();
 fireEvent.click(within(document.querySelector('.m10-head-actions') as HTMLElement).getByRole('button',{name:'新建智能体'}));fireEvent.click(screen.getByRole('button',{name:'重新检测'}));
 await waitFor(()=>expect(toast.success).toHaveBeenCalledWith('已重新检测：没有变化'));expect(screen.getByRole('dialog')).toBeTruthy();expect(api.save).not.toHaveBeenCalled();
});
it('missing CLI reports unavailable existing agents; failed detection never announces success',async()=>{
 api.detect.mockResolvedValue([{tool:tool('claude'),error:null},{tool:tool('codex',false),error:null}]);
 mountQuery(<AgentsSection/>);await waitFor(()=>expect(toast.success).toHaveBeenCalledWith('没有检测到 Codex：它的智能体暂时不能使用，也不在首页显示'));
 vi.mocked(toast.success).mockClear();api.detect.mockRejectedValue(new Error('检测失败'));
 fireEvent.click(within(document.querySelector('.m10-head-actions') as HTMLElement).getByRole('button',{name:'新建智能体'}));fireEvent.click(screen.getByRole('button',{name:'重新检测'}));
 await waitFor(()=>expect(toast.error).toHaveBeenCalledWith('检测失败'));expect(toast.success).not.toHaveBeenCalled();
});
it('page list visibility and default actions target exact IDs and surface RPC failures',async()=>{
 api.query.data={configs:[config({id:'d',name:'Default',isDefault:true}),config({id:'two',name:'Agent Two',order:1})],providers:[provider()],tools:[tool('codex')]};mountQuery(<AgentsSection/>);expect((screen.getByRole('switch',{name:'不在首页显示 Default'}) as HTMLButtonElement).disabled).toBe(true);fireEvent.click(screen.getByRole('switch',{name:'不在首页显示 Agent Two'}));await waitFor(()=>expect(api.visible).toHaveBeenCalledExactlyOnceWith('two',false));api.setDefault.mockRejectedValue(new Error('不能设为默认'));fireEvent.click(screen.getByRole('button',{name:'Agent Two 更多操作'}));await waitFor(()=>expect(screen.getByRole('menuitem',{name:'设为默认'})).toBeTruthy());fireEvent.click(screen.getByRole('menuitem',{name:'设为默认'}));await waitFor(()=>expect(api.setDefault).toHaveBeenCalledExactlyOnceWith('two'));expect(screen.getByRole('alert').textContent).toBe('不能设为默认');
});
it('page list reorder and confirmed deletion send APIs without modifying other profiles',async()=>{
 api.query.data={configs:[config({id:'d',name:'Default',isDefault:true}),config({id:'two',name:'Agent Two',order:1}),config({id:'three',name:'Agent Three',order:2})],providers:[provider()],tools:[tool('codex')]};mountQuery(<AgentsSection/>);fireEvent.click(screen.getByRole('button',{name:'Agent Two 更多操作'}));await waitFor(()=>expect(screen.getByRole('menuitem',{name:'下移'})).toBeTruthy());fireEvent.click(screen.getByRole('menuitem',{name:'下移'}));await waitFor(()=>expect(api.reorder).toHaveBeenCalledExactlyOnceWith('two',2));fireEvent.click(screen.getByRole('button',{name:'Agent Two 更多操作'}));await waitFor(()=>expect(screen.getByRole('menuitem',{name:'删除'})).toBeTruthy());fireEvent.click(screen.getByRole('menuitem',{name:'删除'}));await waitFor(()=>expect(screen.getByRole('heading',{name:'删除 Agent Two？'})).toBeTruthy());expect(api.remove).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'删除'}));await waitFor(()=>expect(api.remove).toHaveBeenCalledExactlyOnceWith('two'));expect(api.save).not.toHaveBeenCalled();
});
it('legacy name-only edit preserves original env/args and does not send replacement executable/color or reveal an existing secret',async()=>{
 const old=profile(),before=JSON.stringify(old);api.getLegacy.mockResolvedValue(old);const {props}=legacy();await waitFor(()=>expect(screen.getByLabelText('名称')).toBeTruthy());expect(document.body.textContent).not.toContain('PUBLIC_SECRET_NEVER_RENDER');const values=screen.getAllByLabelText('变量值') as HTMLInputElement[];expect(values[1].value).toBe('');fireEvent.change(screen.getByLabelText('名称'),{target:{value:'Renamed Legacy'}});fireEvent.click(screen.getByRole('button',{name:'保存'}));await waitFor(()=>expect(api.updateLegacy).toHaveBeenCalledOnce());expect(api.updateLegacy.mock.calls[0]).toEqual(['legacy',{name:'Renamed Legacy',env:[{name:'MODE',secret:false,value:'old-value'},{name:'OPENAI_API_KEY',secret:true,value:undefined}],args:['--label','two words','--flag'],homeVisible:true}]);expect(api.updateLegacy.mock.calls[0][1]).not.toHaveProperty('executable');expect(api.updateLegacy.mock.calls[0][1]).not.toHaveProperty('color');expect(JSON.stringify(old)).toBe(before);await waitFor(()=>expect(props.onClose).toHaveBeenCalledOnce());
});
it('legacy save failure retains unsaved env/args and no secret replacement is sent for an unchanged blank secret',async()=>{
 api.getLegacy.mockResolvedValue(profile());api.updateLegacy.mockRejectedValue(new Error('旧配置保存失败'));const {props}=legacy();await waitFor(()=>expect(screen.getByLabelText('附加启动参数')).toBeTruthy());fireEvent.change(screen.getByLabelText('附加启动参数'),{target:{value:'--new "two words"'}});fireEvent.change(screen.getAllByLabelText('变量值')[0],{target:{value:'new-value'}});fireEvent.click(screen.getByRole('button',{name:'保存'}));await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('旧配置保存失败'));expect((screen.getByLabelText('附加启动参数') as HTMLInputElement).value).toBe('--new "two words"');expect(api.updateLegacy.mock.calls[0][1]).toMatchObject({args:['--new','two words'],env:[{name:'MODE',secret:false,value:'new-value'},{name:'OPENAI_API_KEY',secret:true,value:undefined}]});expect(props.onClose).not.toHaveBeenCalled();
});
it('actual SettingsView mounts the new AgentsSection and does not expose old AI/zshrc entry',async()=>{
 mountQuery(<SettingsView/>);await waitFor(()=>expect(screen.getByTestId('agents-settings')).toBeTruthy());expect(screen.getByRole('heading',{name:'智能体'})).toBeTruthy();expect(screen.queryByText('AI 配置')).toBeNull();expect(screen.queryByText(/从.*\.zshrc.*导入/)).toBeNull();expect(document.body.textContent).not.toContain('本机工具与登录');
});

it('closing catalog while connect is pending cancels owner and unmounts; canceled reply never announces completion',async()=>{
 const pending=deferred<any>(),connected=vi.fn(async()=>{});api.connect.mockReturnValue(pending.promise);function Parent(){const [open,setOpen]=useState(true);return open?<ProviderCatalogDialog providers={[]} onClose={()=>setOpen(false)} onConnected={connected} onNewAgent={vi.fn()}/>:<p>Closed</p>;}render(<Parent/>);custom();fireEvent.change(screen.getByLabelText('模型'),{target:{value:'manual-model'}});fireEvent.click(screen.getByRole('button',{name:'接入'}));expect(api.connect).toHaveBeenCalledOnce();fireEvent.click(screen.getByRole('button',{name:'取消'}));expect(screen.getByText('Closed')).toBeTruthy();expect(api.cancel).toHaveBeenCalledOnce();await act(async()=>pending.resolve({ok:false,code:'INVALID_DRAFT',message:'请求已取消'}));expect(connected).not.toHaveBeenCalled();expect(screen.queryByRole('heading',{name:'已添加'})).toBeNull();
});

it('Provider create entry offers a missing combination',()=>{
 const {props}=detail();fireEvent.click(screen.getByRole('tab',{name:/智能体/}));
 fireEvent.click(screen.getByRole('button',{name:'用它创建 Codex 智能体'}));expect(props.onNewAgent).toHaveBeenCalledExactlyOnceWith(props.provider,'codex');
});
it('Provider details offer creation only for tools without an existing combination',()=>{
 const {props}=detail(provider(),[config()]);fireEvent.click(screen.getByRole('tab',{name:/智能体/}));
 expect(screen.getByText('Agent One')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'用它创建 Codex 智能体'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'用它创建 Claude Code 智能体'}));
 expect(props.onNewAgent).toHaveBeenCalledExactlyOnceWith(props.provider,'claude');
});
it('Provider details retain existing agents and show an edit hint when every compatible tool is configured',()=>{
 detail(provider(),[config(),config({id:'claude-config',kind:'claude',toolId:'claude',name:'Claude Existing'})]);
 fireEvent.click(screen.getByRole('tab',{name:/智能体/}));
 expect(screen.getByText('Agent One')).toBeTruthy();expect(screen.getByText('Claude Existing')).toBeTruthy();
 expect(screen.queryByRole('button',{name:/用它创建/})).toBeNull();
 expect(screen.getByText(/适用的 Code Agent 都已经有智能体/)).toBeTruthy();
});

it('preflight repair opens exactly the requested Provider detail and consumes the request',async()=>{
 api.query.data={configs:[],providers:[provider()],tools:[tool('codex')]};api.nav.agentProviderRequest={id:'p',seq:99};
 mountQuery(<AgentsSection/>);await screen.findByRole('dialog');
 await waitFor(()=>expect(api.nav.consumeAgentProviderRequest).toHaveBeenCalledExactlyOnceWith(99));
 expect(screen.getByRole('dialog')).toBeTruthy();expect(screen.getByRole('button',{name:'编辑地址'})).toBeTruthy();
 api.nav.agentProviderRequest=null;
});


it('marks successful retries in the per-tool model tooltip while retaining the original failure',()=>{
 const check={status:'available' as const,attempts:2,durationMs:12,message:'流式工具调用验证通过',failures:[{status:503,message:'Synthetic temporary failure'}],checkedAt:1};
 const p=provider({models:[{...model('a'),checks:{claude:check}}]});
 detail(p);
 const cell=document.querySelector('[data-model="a"] [data-tool="claude"]')!;
 expect(within(cell as HTMLElement).getByRole('img',{name:'可用'})).toBeTruthy();
 expect(cell.getAttribute('title')).toContain('首次失败后重试成功');
 expect(check.failures).toEqual([{status:503,message:'Synthetic temporary failure'}]);
 expect(document.querySelector('[data-model="a"] [data-tool="codex"]')?.getAttribute('title')).not.toContain('重试');
});

it('T088 installed Codex login becomes selectable without implicitly creating an agent', async () => {
 const before = {...tool('codex'), login:'none' as const};
 const after = {...before, login:'subscription' as const};
 api.query.data={configs:[],providers:[],tools:[before]};
 api.detect.mockResolvedValueOnce([{tool:before,error:null}]);
 mountQuery(<AgentsSection/>);
 await waitFor(()=>expect(api.refresh).toHaveBeenCalledOnce());
 vi.mocked(toast.success).mockClear();
 fireEvent.click(within(document.querySelector('.m10-head-actions') as HTMLElement)
   .getByRole('button',{name:'新建智能体'}));
 api.detect.mockResolvedValueOnce([{tool:after,error:null}]);
 api.refresh.mockImplementationOnce(async()=>{api.query.data.tools=[after];});
 fireEvent.click(screen.getByRole('button',{name:'重新检测'}));
 await waitFor(()=>expect(api.detect).toHaveBeenCalledTimes(2));
 await waitFor(()=>expect(vi.mocked(toast.success).mock.calls.some(([message])=>
   String(message).includes('Codex') && String(message).includes('新建智能体') &&
   String(message).includes('选择'))).toBe(true));
 expect(api.save).not.toHaveBeenCalled();
 expect(api.saveProvider).not.toHaveBeenCalled();
 expect(api.query.data.configs).toEqual([]);
 const source=within(screen.getByRole('radiogroup',{name:'订阅或供应商'}));
 expect(source.getByRole('radio',{name:/订阅/})).toBeTruthy();
});


it('explains manual model startup checks and keeps an explicit directory refresh available',()=>{
 const p=provider({models:[{...model('a'),catalogSource:'manual'}]});
 render(<ProviderDetail provider={p} configs={[]} onClose={vi.fn()} onRefresh={vi.fn()} onNewAgent={vi.fn()}/>);
 expect(screen.getByText('手填模型 · 启动前检查服务可达性')).toBeTruthy();
 expect(screen.queryByText(/每次启动任务前自动比对/)).toBeNull();
 expect(screen.getByRole('button',{name:'刷新模型'})).toBeTruthy();
});

it('edits a context window in the table, validates and saves the exact token value without changing selection',async()=>{
 const p=provider({models:[{...model('a'),contextWindow:null},{...model('b'),contextWindow:1048576}]});
 api.setContext.mockResolvedValue({...p,models:[{...p.models[0],contextWindowOverride:1000000},p.models[1]]});
 const {props}=detail(p);
 fireEvent.click(screen.getByRole('button',{name:'编辑 Model A 的上下文窗口'}));
 const input=screen.getByRole('textbox',{name:'上下文窗口（Tokens）'});
 fireEvent.change(input,{target:{value:'bad'}});
 fireEvent.keyDown(input,{key:'Enter'});
 expect(api.setContext).not.toHaveBeenCalled();
 fireEvent.change(input,{target:{value:'1M'}});
 fireEvent.keyDown(input,{key:'Enter'});
 await waitFor(()=>expect(api.setContext).toHaveBeenCalledWith('p','a',1000000,1,null));
 await waitFor(()=>expect(props.onRefresh).toHaveBeenCalled());
 expect(api.saveModels).not.toHaveBeenCalled();
 expect(screen.getByRole('checkbox',{name:'Model A'})).toHaveProperty('checked',true);
});

it('preserves exact existing capacity on edit, Escape only cancels the row and manual restore is independent',async()=>{
 const p=provider({models:[{...model('a'),contextWindow:1048576,contextWindowSource:'preset',contextWindowOverride:null},{...model('b'),contextWindow:256000,contextWindowOverride:1000000}]});
 const {props}=detail(p);
 const a=screen.getByRole('button',{name:'编辑 Model A 的上下文窗口'});
 expect(a.title).toContain('1,048,576 Tokens');
 fireEvent.click(a);
 const input=screen.getByRole('textbox',{name:'上下文窗口（Tokens）'});
 expect(input).toHaveProperty('value','1048576T');
 fireEvent.change(input,{target:{value:'2M'}});
 fireEvent.keyDown(input,{key:'Escape'});
 expect(screen.queryByRole('textbox',{name:'上下文窗口（Tokens）'})).toBeNull();
 expect(props.onClose).not.toHaveBeenCalled();
 expect(api.setContext).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'编辑 Model B 的上下文窗口'}));
 api.setContext.mockResolvedValue(p);
 fireEvent.click(screen.getByRole('button',{name:'恢复自动值'}));
 await waitFor(()=>expect(api.setContext).toHaveBeenCalledWith('p','b',null,1,1000000));
});

it('keeps the inline input and selection when the persisted capacity cannot be saved',async()=>{
 const {props}=detail(provider({models:[{...model('a'),contextWindow:null}]}));
 api.setContext.mockRejectedValueOnce(new Error('配置已变更'));
 fireEvent.click(screen.getByRole('button',{name:'编辑 Model A 的上下文窗口'}));
 const input=screen.getByRole('textbox',{name:'上下文窗口（Tokens）'});
 fireEvent.change(input,{target:{value:'2M'}});
 fireEvent.keyDown(input,{key:'Enter'});
 await waitFor(()=>expect(screen.getByRole('alert')).toBeTruthy());
 expect(input).toHaveProperty('value','2M');
 expect(props.onRefresh).not.toHaveBeenCalled();
 expect(screen.getByRole('checkbox',{name:'Model A'})).toHaveProperty('checked',true);
 fireEvent.click(screen.getByRole('button',{name:'取消编辑上下文窗口'}));
 expect(screen.getByRole('button',{name:'编辑 Model A 的上下文窗口'}).textContent).toBe('128K');
});

it('shows the default 128K on the completion page of adding a provider when the returned model has no capacity',async()=>{
 const m={...model('a'),contextWindow:null};
 api.connect.mockResolvedValue({ok:true,value:provider({models:[m]})});
 catalog();custom();
 fireEvent.change(screen.getByLabelText('模型'),{target:{value:'a'}});
 fireEvent.click(screen.getByRole('button',{name:'接入'}));
 await waitFor(()=>expect(screen.getByRole('heading',{name:'已添加'})).toBeTruthy());
 const table=screen.getByRole('table',{name:'模型'});
 expect(within(table).getByText('上下文')).toBeTruthy();
 expect(within(table).getByText('128K')).toBeTruthy();
});
