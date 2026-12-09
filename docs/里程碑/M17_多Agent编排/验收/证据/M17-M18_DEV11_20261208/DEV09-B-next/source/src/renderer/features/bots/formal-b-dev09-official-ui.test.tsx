// @vitest-environment jsdom
// DEV07-B-formal U integration: production components + synthetic transport delegating to real services.
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '@main/db/schema';
import {CapabilityRegistryService} from '@main/core/capabilities/capability-registry';
import {fixture,cleanupFormal,record,sha,formalRoot,type Team,type Member} from '@main/core/bots/formal-b-fixture';
import {createBotConfigurationController} from '@main/core/bots/controller';
import {createBotTeamController} from '@main/core/bots/team-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {BotLibrary,TeamTemplateForm} from './library';
import {ProjectBots} from './project-bots';
import {BotConfigEditor} from './config-editor';
import {BotAvatar} from './common';
import type {ProjectDetail} from '@shared/projects';
const h=vi.hoisted(()=>({
  rpc:{botConfig:{templates:vi.fn(),template:vi.fn(),templateHistory:vi.fn(),templateRevision:vi.fn(),createTemplate:vi.fn(),copyTemplate:vi.fn(),updateTemplate:vi.fn(),setTemplateArchived:vi.fn(),workTypes:vi.fn(),createWorkType:vi.fn()},botTeams:{templates:vi.fn(),template:vi.fn(),templateHistory:vi.fn(),templateRevision:vi.fn(),list:vi.fn(),team:vi.fn(),createTemplate:vi.fn(),updateTemplate:vi.fn(),createTeam:vi.fn(),addMember:vi.fn(),memberHistory:vi.fn(),updateMember:vi.fn(),previewUpgrade:vi.fn(),upgradeMember:vi.fn(),saveRules:vi.fn(),setMemberState:vi.fn(),setLead:vi.fn()},capabilities:{managedList:vi.fn()},botMemory:{list:vi.fn(),proposals:vi.fn()}},
  nav:{openBotGroup:vi.fn(),openProject:vi.fn(),openAgentTask:vi.fn()},profiles:[] as unknown[],
}));
vi.mock('@renderer/lib/ipc',()=>({rpc:h.rpc,events:{on:()=>()=>undefined}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:h.profiles}})}));
vi.mock('@renderer/core/navigation',()=>({navigation:h.nav}));
let f:ReturnType<typeof fixture>;let client:QueryClient;
const project=(id='p-a')=>({id,name:id,archivedAt:null,dirs:[{id:'d-'+id,path:'/synthetic-ui-fixture',isDefault:true}],databases:[],servers:[]} as unknown as ProjectDetail);
function mount(elem:ReactNode){client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});return render(<QueryClientProvider client={client}>{elem}</QueryClientProvider>);}
const change=(el:HTMLElement,value:string)=>fireEvent.change(el,{target:{value}});
const tabs=(label:string)=>within(screen.getByRole('tablist',{name:label}));
const allButtons=()=>screen.getAllByRole('button').map(b=>b.textContent?.trim()??'');
const opt=(s:HTMLElement)=>[...(s as HTMLSelectElement).options].map(o=>({value:o.value,label:o.textContent,disabled:o.disabled}));
const enabled=(el:HTMLElement)=>!(el as HTMLButtonElement).disabled;
const set=(fn:ReturnType<typeof vi.fn>,s:object,method:string)=>fn.mockImplementation(async(...args:unknown[])=>(s as Record<string,(...args:unknown[])=>unknown>)[method](...args));
const botField=(label:RegExp|string)=>screen.getByLabelText(label);
const selectMember=(id:string)=>f.teams.getTeam({projectId:'p-a',teamId:id});
const openTab=(name:string)=>fireEvent.click(tabs('Bot 配置').getByRole('tab',{name}));
beforeEach(()=>{
 vi.resetAllMocks();localStorage.clear();f=fixture({installMethods:true});
 h.profiles=[{id:'fixture-profile',source:'custom',name:'合成 A',kind:'codex',available:true,models:['fixture-model-a','fixture-model-alt'],defaultModel:'fixture-model-a'},
  {id:'fixture-profile-2',source:'custom',name:'合成 B',kind:'claude',available:true,models:['fixture-model-b'],defaultModel:'fixture-model-b'},
  {id:'not-available',source:'custom',name:'合成不可用',kind:'codex',available:false,models:['unavailable-target'],defaultModel:'unavailable-target'}];
 const event={sender:{id:77}},trusted=(e:any)=>e.sender.id===77,handlers=new Map<string,Function>();
 const router={botConfig:createBotConfigurationController(f.bots,trusted),botTeams:createBotTeamController(f.teams,trusted)};
 registerRPCRouter(router,{handle:(name:string,fn:Function)=>handlers.set(name,fn)} as never);
 for(const [ns,controller] of Object.entries(router))for(const name of Object.keys(controller)){
   (h.rpc as any)[ns][name]=vi.fn(async(...args)=>handlers.get(ns+'.'+name)!(event,...args));
 }
 const home=join(f.root,'ordinary-synthetic-home');mkdirSync(home);const registry=new CapabilityRegistryService(drizzle(f.db,{schema}),()=>[{runner:'codex',home,stateRoot:join(home,'.codex'),cwd:join(f.root,'p-a'),path:''}],Date.now,{botMethod:id=>f.methods.status(id)});
 h.rpc.capabilities.managedList.mockImplementation(async()=>registry.list());h.rpc.botMemory.list.mockImplementation(async x=>f.memory.list(x));h.rpc.botMemory.proposals.mockResolvedValue([]);
});
afterEach(()=>{cleanup();client?.clear();cleanupFormal();});

 it('B067 B075 B077 actual official rule projection displays concrete default member values and saving ordinary Bug ON only updates own team',async()=>{
  const user=userEvent.setup(),{teamTemplate}=f.install(),p=f.select('p-a',teamTemplate),q=f.select('p-b',teamTemplate),spec=f.teamMember(p,'spec'),product=f.teamMember(p,'product'),qa=f.teamMember(p,'tester');mount(<ProjectBots project={project()}/>);await user.click(await screen.findByRole('tab',{name:'工作规则'}));await screen.findByText('当前负责人');const checkMembers=screen.getAllByLabelText('检查成员').map(x=>(x as HTMLSelectElement).value);const selected=[spec.id,product.id,qa.id];expect(checkMembers).toEqual(selected);const policy=screen.getByLabelText('评审策略');expect((policy as HTMLSelectElement).value).toBe('default-skip');await user.selectOptions(policy,'required');const picker=screen.getByLabelText('指定实际复核成员');expect(opt(picker).some(o=>q.members.some(m=>m.id===o.value))).toBe(false);await user.selectOptions(picker,spec.id);await user.click(screen.getByRole('button',{name:'保存规则新版本'}));await waitFor(()=>expect(f.teams.getTeam({projectId:p.projectId,teamId:p.id}).ruleRevision.rules.ordinaryBugReview).toEqual({kind:'required',reviewerInstanceId:spec.id}));expect(f.teams.getTeam({projectId:q.projectId,teamId:q.id})).toEqual(q);record('B067-B075-B077-actual-rule-ui',{project:p.projectId,team:p.id,checkMembers,policyBefore:'default-skip',reviewerAfter:spec.id,otherTeam:q.id,newRule:f.teams.getTeam({projectId:p.projectId,teamId:p.id}).ruleRevision.id});
 });
 it('B070 production official editor renders exact persisted read-only role bodies and model/package options across all six roles',async()=>{
  const user=userEvent.setup();f.install();const roles=f.bots.listTemplates(),seen=[];mount(<BotLibrary/>);await screen.findByRole('heading',{name:'研发经理'});for(const t of roles){await user.click(screen.getByRole('button',{name:t.revision.config.name}));openTab('身份与职责');const soul=botField(/SOUL.md/) as HTMLTextAreaElement,scope=botField(/Scope ·/) as HTMLTextAreaElement;expect(soul.value).toBe(t.revision.config.soul);expect(scope.value).toBe(t.revision.config.scope);expect(soul.closest('fieldset')?.disabled).toBe(true);openTab('工作规范');const sop=botField(/SOP.md/) as HTMLTextAreaElement;expect(sop.value).toBe(t.revision.config.sop);expect(screen.queryByLabelText('独立复核关系')).toBeNull();openTab('模型与 Skills');expect(screen.getByText(/官方目标：/)).toBeTruthy();expect(screen.getByRole('heading',{name:`已选方法（${t.revision.config.skills.length}）`})).toBeTruthy();expect(screen.queryByRole('button',{name:'保存新版本'})).toBeNull();seen.push({id:t.id,revision:t.revision.id,role:t.revision.config.roleKeys,soul:sha(soul.value),scope:sha(scope.value),sop:sha(sop.value),methods:t.revision.config.skills.length,model:t.revision.config.model});}record('B070-official-role-current-ui',{seen,scope:'jsdom production editor + real scoped controllers and stored services/packages, not model/native App assertions'});
 });
