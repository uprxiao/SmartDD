// @vitest-environment jsdom
// Actual ProjectBots/BotMemoryPanel + scoped RPC/SQLite; no native App/model/credentials.
import {randomUUID} from 'node:crypto';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fixture,cleanupFormal,record} from '@main/core/bots/formal-b-fixture';
import {verifiedMemoryFixture,memoryActor,memoryScope,teamMemoryScope,stableDraft} from '@main/core/bots/formal-b-dev08-memory-fixture';
import {createBotMemoryController} from '@main/core/bots/memory-controller';
import {createBotConfigurationController} from '@main/core/bots/controller';
import {createBotTeamController} from '@main/core/bots/team-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {ProjectBots} from './project-bots';
const h=vi.hoisted(()=>({rpc:{} as Record<string,any>,nav:{openBotGroup:vi.fn(),openProject:vi.fn(),openAgentTask:vi.fn()}}));
vi.mock('@renderer/lib/ipc',()=>({rpc:h.rpc,events:{on:()=>()=>undefined}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:[]}})}));
vi.mock('@renderer/core/navigation',()=>({navigation:h.nav}));
let f:ReturnType<typeof fixture>,db:any,clients:QueryClient[]=[];const event={sender:{id:91}},handlers=new Map<string,Function>(),trusted=(e:any)=>e.sender.id===91;
const project=(id:string)=>({id,name:id,archivedAt:null,dirs:(db.prepare('SELECT id,path FROM project_dirs WHERE project_id=?').all(id) as any[]).map((d,i)=>({...d,isDefault:i===0})),databases:[],servers:[]} as any);
const call=(ns:string,name:string,...args:unknown[])=>handlers.get(ns+'.'+name)!(event,...args);
const bridge=(router:Record<string,any>)=>{registerRPCRouter(router,{handle:(name:string,fn:Function)=>handlers.set(name,fn)} as never);for(const [ns,controller] of Object.entries(router)){h.rpc[ns]={};for(const name of Object.keys(controller))h.rpc[ns][name]=vi.fn(async(...args)=>call(ns,name,...args));}};
function setup(g:any,memory=g.memory){db=g.db;bridge({botMemory:createBotMemoryController(memory,trusted),botTeams:createBotTeamController(g.teams,trusted),botConfig:createBotConfigurationController(g.bots,trusted)});h.rpc.capabilities={managedList:vi.fn(async()=>({items:[]}))};}
function mount(id:string){const c=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});clients.push(c);return render(<QueryClientProvider client={c}><ProjectBots project={project(id)}/></QueryClientProvider>);}
function resetMount(id:string){cleanup();for(const c of clients.splice(0))c.clear();return mount(id);}
const change=(el:HTMLElement,value:string)=>fireEvent.change(el,{target:{value}});
async function privatePanel(user:ReturnType<typeof userEvent.setup>,m:any,query=screen){await user.click(await query.findByRole('button',{name:m.revision.config.name+' · '+m.id}));await user.click(query.getByRole('button',{name:'私有记忆'}));await query.findByRole('heading',{name:'私有记忆'});}
async function teamPanel(user:ReturnType<typeof userEvent.setup>,query=screen){await user.click(await query.findByRole('tab',{name:'团队记忆'}));await query.findByRole('heading',{name:'团队记忆'});}
const panel=()=>screen.getByRole('heading',{name:/私有记忆|团队记忆/}).closest('.wy-bot-memory')!;
beforeEach(()=>{vi.resetAllMocks();handlers.clear();for(const k of Object.keys(h.rpc))delete h.rpc[k];f=fixture();setup(f);});
afterEach(()=>{cleanup();for(const c of clients.splice(0))c.clear();cleanupFormal();});
it('B047 actual verified private entry opens from concrete project member and shows version/source kind/time; original Work/artifact/proof should be inspectable',async()=>{
 const user=userEvent.setup(),m=verifiedMemoryFixture(),entry=m.storage.captureVerified(m.s,stableDraft,m.source);setup(m.g,m.storage);mount(m.g.team.projectId);await privatePanel(user,m.g.author);const element=await screen.findByRole('button',{name:/合成已核可复用文档经验.*V1/});await user.click(element);await screen.findByRole('heading',{name:'记忆 V1'});expect((screen.getByLabelText(/正文（Markdown）/) as HTMLTextAreaElement).value).toBe(stableDraft.markdown);expect(screen.getByText(/来源：verified-work/)).toBeTruthy();expect(h.rpc.botMemory.list.mock.calls.some(c=>c[0].owner.instanceId===m.g.author.id)).toBe(true);const body=panel().textContent!;record('B047-memory-source-ui-observation',{scope:m.s,entry,actualVisible:body,actualListRequests:h.rpc.botMemory.list.mock.calls,expectedSource:{workRunId:m.source.workRunId,artifactVersionId:m.source.artifact.versionId,proofId:m.source.proofId}});expect([m.source.workRunId,m.source.artifact.versionId,m.source.proofId].every(id=>body.includes(id)),'private memory needs auditable original Work/artifact/version/evidence source, not only enum verified-work').toBe(true);expect(body).toContain(m.source.artifact.digest);expect(body).toContain(m.source.proofDigest);record('B047-exact-source-chain-dev09',{source:m.source,entry,actualVisible:body});
});
it('B049 actual ordinary verified shared proposal remains unconsumed until synthetic exact lead approves, team memory UI then shows published V1 and content',async()=>{
 const user=userEvent.setup(),m=verifiedMemoryFixture(),entry=m.storage.captureVerified(m.s,stableDraft,m.source),p=m.storage.propose({projectId:m.g.team.projectId,teamId:m.g.team.id,sourceInstanceId:m.g.author.id,memoryId:entry.id,revisionId:entry.revision.id,clientRequestId:'ordinary-suggestion'});setup(m.g,m.storage);mount(m.g.team.projectId);await teamPanel(user);await screen.findByText(/私有来源精确 V1/);expect(screen.queryByRole('button',{name:/合成已核可复用文档经验.*V1/})).toBeNull();expect(m.storage.agentCatalog(m.reviewer)).toEqual([]);const approved=m.storage.decide({projectId:m.g.team.projectId,teamId:m.g.team.id,proposalId:p.id,decision:'publish',target:null},m.lead);expect(approved.state).toBe('published');const shared=m.storage.list(m.shared)[0];resetMount(m.g.team.projectId);await teamPanel(user);await user.click(await screen.findByRole('button',{name:/合成已核可复用文档经验.*V1/}));await screen.findByRole('heading',{name:'记忆 V1'});expect((screen.getByLabelText(/正文（Markdown）/) as HTMLTextAreaElement).value).toBe(stableDraft.markdown);expect(screen.getByText(/来源：shared-proposal/)).toBeTruthy();expect(screen.getByText('已共享')).toBeTruthy();expect(m.storage.readForActor(m.reviewer,shared.id,shared.revision.id,shared.revision.digest).memory).toEqual(stableDraft);const body=panel().textContent!;record('B049-lead-publication-ui-observation',{source:entry,proposal:p,approval:approved,shared,actualVisible:body,boundary:'lead authority synthetic; component real actual local memory/receipt'});expect(body.includes('verified-lead')||body.includes('负责人批准'),'team memory should expose exact approval authority/history rather than only shared-proposal source enum').toBe(true);expect(body).toContain(p.id);expect(body).toContain(entry.id);expect(body).toContain(entry.revision.id);expect(body).toContain(m.source.workRunId);expect(body).toContain(m.source.proofId);record('B049-exact-source-chain-dev09',{source:entry,proposal:p,approved,shared,actualVisible:body});
});
