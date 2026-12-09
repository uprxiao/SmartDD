// @vitest-environment jsdom
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {ProjectDetail} from '@shared/projects';
import type {BotConfigInput} from '@shared/bot-config';
import {BotLibrary} from './library';
import {ProjectBots} from './project-bots';
import {BotGroupWorkspace} from './work-group';

const m=vi.hoisted(()=>({
  templates:vi.fn(),templateHistory:vi.fn(),copyTemplate:vi.fn(),updateTemplate:vi.fn(),types:vi.fn(),teamTemplates:vi.fn(),teams:vi.fn(),team:vi.fn(),createTeam:vi.fn(),copySources:vi.fn(),updateMember:vi.fn(),setMemberState:vi.fn(),saveRules:vi.fn(),
  works:vi.fn(),create:vi.fn(),confirm:vi.fn(),requirements:vi.fn(),planningStatus:vi.fn(),startPlanning:vi.fn(),plan:vi.fn(),launches:vi.fn(),prepare:vi.fn(),receipt:vi.fn(),
  memory:vi.fn(),proposals:vi.fn(),registry:vi.fn(),openGroup:vi.fn(),workspace:vi.fn(),openProject:vi.fn(),openTask:vi.fn(),admissions:vi.fn(),frozenMembers:vi.fn(),nodes:vi.fn(),profiles:vi.fn(),generate:vi.fn(),cancel:vi.fn(),groupMessages:vi.fn(),groupSend:vi.fn(),groupReceipt:vi.fn(),
}));
const project={id:'project-ui-test',name:'证据项目',archivedAt:null,dirs:[{id:'dir-ui-test',path:'/fixture-independent/work',isDefault:true}],databases:[],servers:[]} as unknown as ProjectDetail;
vi.mock('@renderer/lib/ipc',()=>({rpc:{
  botConfig:{templates:m.templates,templateHistory:m.templateHistory,copyTemplate:m.copyTemplate,updateTemplate:m.updateTemplate,workTypes:m.types},
  botTeams:{templates:m.teamTemplates,templateHistory:vi.fn(async()=>[]),list:m.teams,team:m.team,createTeam:m.createTeam,copySources:m.copySources,memberHistory:async()=>[],updateMember:m.updateMember,setMemberState:m.setMemberState,saveRules:m.saveRules},
  botWorks:{list:m.works,createDraft:m.create,confirmRequirement:m.confirm,requirementHistory:m.requirements,planningStatus:m.planningStatus,startPlanning:m.startPlanning,
    launchHistory:m.launches,prepare:m.prepare,launchReceipt:m.receipt,frozenMembers:m.frozenMembers},
  botPlans:{current:m.plan,nodes:m.nodes},botControls:{admissions:m.admissions},botMemory:{list:m.memory,proposals:m.proposals},capabilities:{managedList:m.registry},
  botDrafts:{generate:m.generate,cancel:m.cancel},
  botGroup:{list:m.groupMessages,send:m.groupSend,receipt:m.groupReceipt},
},events:{on:()=>()=>undefined}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:m.profiles()}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProject:()=>({data:project})}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:[]}}));
vi.mock('@renderer/core/navigation',()=>({navigation:{openBotGroup:m.openGroup,setBotWorkspace:m.workspace,openProject:m.openProject,openAgentTask:m.openTask}}));

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const when=1796600000000;
const names=['研发经理','产品经理','主架构师','独立架构师','研发工程师','测试工程师（QA）'];
const config=(name:string):BotConfigInput=>({name,description:name+' 的独立工作职责',avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:['role'],
 soul:'实际身份',scope:'边界',sop:'步骤',model:{kind:'recommendation',driver:'codex',model:'fixture-model',effort:'high'},skills:[]});
const sampleTemplates=names.map((name,i)=>({id:id(i+1),origin:{kind:'official',seedKey:'fixture-'+i},state:'active',revision:{id:id(i+11),number:1,savedAt:when,config:config(name)},referenceIssues:[]}));
const slots=sampleTemplates.map((t,i)=>({slotId:id(i+21),templateId:t.id,templateRevisionId:t.revision.id}));
const teamTemplate={id:id(40),origin:{kind:'official',seedKey:'team'},state:'active',revision:{id:id(41),number:1,savedAt:when,config:{name:'AI 软件研发团队',description:'六岗',slots,leadSlotId:slots[0].slotId}}};
const team={id:id(45),projectId:project.id,name:'实际项目研发团队',groupId:id(46),state:'active',configRevision:1,members:[],leadInstanceId:id(48),diagnostics:[],ruleRevision:{id:id(47),number:1,savedAt:when,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[]}}};
const member=(n:number,c:BotConfigInput)=>({id:id(n),projectId:team.projectId,teamId:team.id,state:'active',sourceVersion:1,updateGap:0,referenceIssues:[],revision:{id:id(n+100),number:1,savedAt:when,config:c,review:{kind:'none'}}});
const requirement={id:id(51),number:1,savedAt:when,title:'待办提醒',markdown:'仅增加提醒配置',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'重启后配置仍保留'}],attachments:[],digest:'1'.repeat(64)};
const draft={id:id(50),projectId:project.id,teamId:team.id,origin:{kind:'group',groupId:team.groupId},directoryId:'dir-ui-test',state:'draft',requirement,confirmation:null,run:null,createdAt:when};
const confirmed={...draft,state:'confirmed',confirmation:{id:id(52)}};
const scope={projectId:project.id,teamId:team.id,workId:draft.id,origin:draft.origin};
const readiness={state:'blocked',taskId:null,checks:[{key:'role-and-access',state:'blocked',detail:'实际原生权限尚未证明'}]};
let client:QueryClient;
function mount(children:ReactNode){client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});return render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);}
beforeEach(()=>{
  vi.resetAllMocks();localStorage.clear();
  m.templates.mockResolvedValue(sampleTemplates);m.templateHistory.mockResolvedValue([]);m.types.mockResolvedValue([]);m.registry.mockResolvedValue({items:[]});
  m.teamTemplates.mockResolvedValue([teamTemplate]);m.teams.mockResolvedValue([]);m.team.mockResolvedValue(team);
  m.memory.mockResolvedValue([]);m.proposals.mockResolvedValue([]);m.works.mockResolvedValue([]);m.plan.mockResolvedValue({candidate:null,sealed:null});
  m.planningStatus.mockResolvedValue(readiness);m.startPlanning.mockResolvedValue(readiness);m.launches.mockResolvedValue([]);m.admissions.mockResolvedValue([]);
  m.copySources.mockResolvedValue([]);m.profiles.mockReturnValue([]);m.nodes.mockResolvedValue([]);m.frozenMembers.mockResolvedValue(null);m.cancel.mockResolvedValue({state:'cancelled'});
  m.groupMessages.mockResolvedValue({items:[],before:null});m.groupReceipt.mockResolvedValue(null);
});
afterEach(()=>{cleanup();client?.clear();});
describe('Bot renderer uses explicit, original scoped IPC inputs (synthetic RPC boundary)',()=>{
  it('B015: cancels an existing template draft across tabs without saving or copying',async()=>{
    const user=userEvent.setup(),own={...sampleTemplates[0],id:id(901),origin:{kind:'local'},revision:{...sampleTemplates[0].revision,id:id(902),config:config('本地模板')}};
    m.templates.mockResolvedValue([...sampleTemplates,own]);mount(<BotLibrary/>);
    await user.click(await screen.findByRole('button',{name:'本地模板'}));
    fireEvent.change(screen.getByLabelText('职责简介'),{target:{value:'未保存职责'}});
    await user.click(screen.getByRole('tab',{name:'身份与职责'}));
    fireEvent.change(screen.getByLabelText('SOUL.md · 身份与专业原则'),{target:{value:'未保存身份'}});
    await user.click(screen.getByRole('button',{name:'取消'}));
    expect((screen.getByLabelText('职责简介') as HTMLTextAreaElement).value).toBe(own.revision.config.description);
    await user.click(screen.getByRole('tab',{name:'身份与职责'}));
    expect((screen.getByLabelText('SOUL.md · 身份与专业原则') as HTMLTextAreaElement).value).toBe(own.revision.config.soul);
    expect(m.updateTemplate).not.toHaveBeenCalled();expect(m.copyTemplate).not.toHaveBeenCalled();
  });
  it('B015: cancels an existing project member edit, retaining the original SOP and review',async()=>{
    const user=userEvent.setup(),lead=member(903,config('本地项目成员')),reviewer=member(904,config('独立复核成员'));
    const original={...lead,revision:{...lead.revision,review:{kind:'required',reviewerInstanceId:reviewer.id}}};
    m.teams.mockResolvedValue([{...team,leadInstanceId:lead.id,members:[original,reviewer]}]);mount(<ProjectBots project={project}/>);
    await user.click(await screen.findByRole('tab',{name:'工作规范'}));
    fireEvent.change(screen.getByLabelText('SOP.md · 工作步骤与协作规范'),{target:{value:'未保存工作规范'}});
    await user.selectOptions(screen.getByLabelText('独立复核关系'),'none');
    await user.click(screen.getByRole('button',{name:'取消'}));
    await user.click(screen.getByRole('tab',{name:'工作规范'}));
    expect((screen.getByLabelText('SOP.md · 工作步骤与协作规范') as HTMLTextAreaElement).value).toBe(original.revision.config.sop);
    expect((screen.getByLabelText('独立复核关系') as HTMLSelectElement).value).toBe(reviewer.id);
    expect(m.updateMember).not.toHaveBeenCalled();
  });
  it('searches six supplied templates and copies the exact selected revision without mutating the official source',async()=>{
    const user=userEvent.setup();let rows=[...sampleTemplates];
    m.templates.mockImplementation(async()=>rows);
    m.copyTemplate.mockImplementation(async(input)=>{const created={...rows[0],id:id(70),origin:{kind:'local',seedKey:''},revision:{...rows[0].revision,id:id(71),config:input.config}};rows=[...rows,created];return created;});
    mount(<BotLibrary/>);
    await screen.findByRole('heading',{name:'研发经理'});for(const name of names)expect(screen.getByRole('button',{name})).toBeTruthy();
    expect(screen.queryByRole('button',{name:'保存新版本'})).toBeNull();
    await user.type(screen.getByPlaceholderText('搜索名称、职责、方法'),'研发经理');
    expect(screen.queryByRole('button',{name:'独立架构师'})).toBeNull();
    await user.click(screen.getByRole('button',{name:'复制'}));
    fireEvent.change(screen.getByLabelText('名称'),{target:{value:'我自己的经理'}});
    await user.click(screen.getByRole('button',{name:'创建副本'}));
    await waitFor(()=>expect(m.copyTemplate).toHaveBeenCalledWith({templateId:id(1),revisionId:id(11),config:{...config('研发经理'),name:'我自己的经理'}}));
    await screen.findByRole('heading',{name:'我自己的经理'});expect(rows[0].revision.config.name).toBe('研发经理');
    await user.click(screen.getByRole('tab',{name:'团队模板'}));
    expect(await screen.findByRole('heading',{name:'AI 软件研发团队'})).toBeTruthy();
  });
  it('submits only explicitly selected template slots and their selected lead for the actual project',async()=>{
    const user=userEvent.setup();m.createTeam.mockImplementation(async()=>{m.teams.mockResolvedValue([team]);return team;});
    mount(<ProjectBots project={project}/>);
    for(const name of names.slice(2))await user.click(await screen.findByRole('checkbox',{name:'选择 '+name}));
    await user.click(screen.getByRole('button',{name:'创建项目团队'}));
    await waitFor(()=>expect(m.createTeam).toHaveBeenCalledExactlyOnceWith({projectId:project.id,name:teamTemplate.revision.config.name,source:{kind:'template',templateId:teamTemplate.id,revisionId:teamTemplate.revision.id,selectedSlotIds:slots.slice(0,2).map(s=>s.slotId),leadSlotId:slots[0].slotId}}));
    await screen.findByRole('heading',{name:team.name});
    await user.click(screen.getByRole('button',{name:'打开团队群'}));
    expect(m.openGroup).toHaveBeenCalledWith(project.id,team.id);
  });
  it('filters by real type/model without erasing previously selected slots, including after search is cleared',async()=>{
    const user=userEvent.setup(),type=id(300),otherType=id(301);
    const rows=sampleTemplates.map((t,i)=>({...t,revision:{...t.revision,config:{...t.revision.config,workTypeIds:[i<3?type:otherType],model:{...t.revision.config.model,model:i===1?'other-model':'fixture-model'}}}}));
    m.templates.mockResolvedValue(rows);m.types.mockResolvedValue([{id:type,name:'开发'},{id:otherType,name:'验证'}]);
    m.createTeam.mockResolvedValue(team);
    mount(<ProjectBots project={project}/>);
    await screen.findByRole('option',{name:'开发'});
    await user.selectOptions(screen.getByLabelText('工作类型筛选'),type);
    expect(screen.queryByRole('checkbox',{name:'选择 '+names[4]})).toBeNull();
    await user.click(screen.getByRole('checkbox',{name:'选择 '+names[2]}));
    await user.selectOptions(screen.getByLabelText('模型筛选'),'other-model');
    expect(screen.queryByRole('checkbox',{name:'选择 '+names[0]})).toBeNull();
    expect((screen.getByRole('checkbox',{name:'选择 '+names[1]}) as HTMLInputElement).checked).toBe(true);
    await user.selectOptions(screen.getByLabelText('模型筛选'),'');
    await user.selectOptions(screen.getByLabelText('工作类型筛选'),'');
    expect((screen.getByRole('checkbox',{name:'选择 '+names[2]}) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox',{name:'选择 '+names[4]}) as HTMLInputElement).checked).toBe(true);
    expect(m.createTeam).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'创建项目团队'}));
    await waitFor(()=>expect(m.createTeam).toHaveBeenCalledWith(expect.objectContaining({source:expect.objectContaining({selectedSlotIds:slots.filter((_,i)=>i!==2).map(s=>s.slotId),leadSlotId:slots[0].slotId})})));
  });
  it('copies only explicit existing source instance identities after a separate confirmation',async()=>{
    const user=userEvent.setup(),a=member(71,config('同名')),b=member(72,config('同名'));
    const source={id:id(75),projectId:'source-project',projectName:'原独立项目',name:'来源团队',configRevision:4,leadInstanceId:a.id,members:[{id:a.id,config:a.revision.config,sourceVersion:1},{id:b.id,config:b.revision.config,sourceVersion:1}]};
    m.copySources.mockResolvedValue([source]);m.createTeam.mockResolvedValue(team);
    mount(<ProjectBots project={project}/>);
    await screen.findByRole('option',{name:'复制已有团队：原独立项目 / 来源团队'});
    await user.selectOptions(screen.getByLabelText('来源'),'copy:'+source.id);
    const card=within(await screen.findByTestId('bot-copy-team'));
    await user.click(card.getByRole('checkbox',{name:'复制成员 同名 '+a.id}));
    expect((card.getByRole('button',{name:'确认复制到本项目'}) as HTMLButtonElement).disabled).toBe(true);
    await user.click(card.getAllByRole('radio')[1]);
    fireEvent.change(card.getByLabelText('项目团队名称'),{target:{value:'目标项目副本'}});
    expect(m.createTeam).not.toHaveBeenCalled();
    await user.click(card.getByRole('button',{name:'确认复制到本项目'}));
    await waitFor(()=>expect(m.createTeam).toHaveBeenCalledExactlyOnceWith({projectId:project.id,name:'目标项目副本',source:{kind:'copy',sourceProjectId:source.projectId,sourceTeamId:source.id,expectedSourceTeamRevision:4,selectedMemberIds:[b.id],leadMemberId:b.id}}));
  });
  it('uses exact same-name instance identity for review, role defaults and explicit archive',async()=>{
    const user=userEvent.setup(),a=member(48,config('作者')),b=member(72,config('同名')),c=member(73,config('同名'));
    const actual={...team,members:[a,b,c]};m.team.mockResolvedValue(actual);m.teams.mockResolvedValue([actual]);
    m.updateMember.mockResolvedValue(actual);m.setMemberState.mockResolvedValue(actual);m.saveRules.mockResolvedValue(actual);
    mount(<ProjectBots project={project}/>);
    await screen.findByRole('button',{name:'同名 · '+b.id});
    expect(screen.getByRole('button',{name:'同名 · '+c.id})).toBeTruthy();
    await user.click(screen.getByRole('tab',{name:'工作规范'}));
    const select=screen.getByLabelText('独立复核关系');
    expect(within(select).queryByRole('option',{name:'作者 · '+a.id})).toBeNull();
    await user.selectOptions(select,b.id);
    await user.click(screen.getByRole('button',{name:'保存版本'}));
    await waitFor(()=>expect(m.updateMember).toHaveBeenCalledWith(expect.objectContaining({instanceId:a.id,review:{kind:'required',reviewerInstanceId:b.id}})));
    await user.click(screen.getByRole('tab',{name:'工作规则'}));
    await user.selectOptions(screen.getByLabelText('默认候选 role'),c.id);
    await user.click(screen.getByRole('button',{name:'保存规则新版本'}));
    await waitFor(()=>expect(m.saveRules).toHaveBeenCalledWith(expect.objectContaining({rules:expect.objectContaining({roleDefaults:[{roleKey:'role',instanceId:c.id}]})})));
    await user.click(screen.getByRole('tab',{name:'管理团队'}));
    await user.click(screen.getByRole('button',{name:'同名 · '+c.id}));
    const confirm=vi.spyOn(window,'confirm').mockReturnValue(true);
    try{
      await user.click(screen.getByRole('button',{name:'归档成员'}));
      await waitFor(()=>expect(m.setMemberState).toHaveBeenCalledWith(expect.objectContaining({instanceId:c.id,state:'archived'})));
    }finally{confirm.mockRestore();}
  });
  it('shows a model draft as preview only, adopts it explicitly, then saves with original receipt',async()=>{
    const user=userEvent.setup(),candidate={name:'建议名称',description:'合法草稿职责',roleKeys:['role'],soul:'实际配置',scope:'明确边界',sop:'验收步骤'},profileId='provider-profile';
    m.profiles.mockReturnValue([{id:profileId,name:'实际测试配置',kind:'codex',source:'provider',available:true,models:['draft-model'],defaultModel:'draft-model'}]);
    m.generate.mockImplementation(async(p)=>({kind:'bot',candidate,source:{requestId:p.requestId,model:p.model,contentDigest:'f'.repeat(64)}}));
    m.copyTemplate.mockResolvedValue({...sampleTemplates[0],id:id(70)});
    mount(<BotLibrary/>);
    await screen.findByRole('heading',{name:names[0]});
    await user.click(screen.getByRole('button',{name:'复制'}));
    await user.click(screen.getByRole('button',{name:'AI 辅助草稿'}));
    await user.selectOptions(screen.getByLabelText('草稿实际 Profile'),profileId);
    fireEvent.change(screen.getByLabelText('描述职责与边界'),{target:{value:'编写规范文档'}});
    await user.click(screen.getByRole('button',{name:'生成可核对草稿'}));
    await screen.findByText('待确认草稿：建议名称');
    expect(m.generate).toHaveBeenCalledOnce();expect(m.copyTemplate).not.toHaveBeenCalled();
    expect((screen.getByLabelText('名称') as HTMLInputElement).value).not.toBe(candidate.name);
    await user.click(screen.getByRole('button',{name:'采用此草稿（仍须保存确认）'}));
    expect((screen.getByLabelText('名称') as HTMLInputElement).value).toBe(candidate.name);
    expect(m.copyTemplate).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'创建副本'}));
    await waitFor(()=>expect(m.copyTemplate).toHaveBeenCalledWith(expect.objectContaining({config:expect.objectContaining(candidate),draftReceiptId:m.generate.mock.calls[0][0].requestId})));
  });
  it('reads only accepted Work frozen members; never shows the newer live version as old Work',async()=>{
    const user=userEvent.setup(),old=member(48,config('历史名称')),live={...old,revision:{...old.revision,number:2,config:{...old.revision.config,name:'当前名称',model:{...old.revision.config.model,model:'new-live-model'}}}};
    const actual={...team,members:[live]};
    m.team.mockResolvedValue(actual);m.works.mockResolvedValue([{...confirmed,state:'accepted',run:{id:id(90),state:'awaiting-continue'}}]);
    const frozen={workRunId:id(90),snapshotDigest:'f'.repeat(64),configRevision:1,members:[{id:old.id,state:old.state,name:old.revision.config.name,model:old.revision.config.model,revisionNumber:1,revisionId:old.revision.id,roleKeys:old.revision.config.roleKeys,templateVersion:1,review:old.revision.review}]};
    m.frozenMembers.mockImplementation(async()=>frozen);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('tab',{name:'成员'}));await screen.findByText('历史名称');
    expect(screen.getByText(/fixture-model/)).toBeTruthy();expect(screen.queryByText(/new-live-model/)).toBeNull();
    expect(m.frozenMembers).toHaveBeenCalledWith(scope);
    m.frozenMembers.mockRejectedValue(new Error('snapshot missing'));
    await client.removeQueries({queryKey:['bots','frozen-members']});
    await user.click(screen.getByRole('tab',{name:'计划'}));await user.click(screen.getByRole('tab',{name:'成员'}));
    expect(await screen.findByText('原 Work 冻结成员版本未核，不显示当前成员替代。')).toBeTruthy();
    expect(screen.queryByText('当前名称')).toBeNull();
  });
  it('saves and confirms the exact Work requirement, shows real blocked feedback instead of a fake Run or task and keeps four distinct views',async()=>{
    const user=userEvent.setup(),state:Array<typeof draft|typeof confirmed>=[];
    m.works.mockImplementation(async()=>[...state]);
    m.create.mockImplementation(async()=>{state.push(draft);return draft;});
    m.confirm.mockImplementation(async()=>{state[0]=confirmed;return confirmed;});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'新建 Work'}));
    const form=within(screen.getByTestId('bot-work-draft'));
    fireEvent.change(form.getByLabelText('工作目标 / 标题'),{target:{value:requirement.title}});
    fireEvent.change(form.getByLabelText('需求正文（Markdown）'),{target:{value:requirement.markdown}});
    fireEvent.change(form.getByLabelText('验收条件 1'),{target:{value:requirement.acceptanceCriteria[0].description}});
    await user.click(form.getByRole('button',{name:'保存需求草稿'}));
    await waitFor(()=>expect(m.create).toHaveBeenCalledWith({projectId:project.id,teamId:team.id,origin:draft.origin,clientRequestId:expect.any(String),directoryId:'dir-ui-test',requirement:{title:requirement.title,markdown:requirement.markdown,attachments:[],workTypeId:null,acceptanceCriteria:requirement.acceptanceCriteria}}));
    await user.click(await screen.findByRole('button',{name:'确认此需求版本'}));
    await waitFor(()=>expect(m.confirm).toHaveBeenCalledExactlyOnceWith({...scope,revisionId:requirement.id,contentDigest:requirement.digest}));
    await user.click(await screen.findByRole('button',{name:'由负责人准备计划'}));
    await waitFor(()=>expect(m.startPlanning).toHaveBeenCalledExactlyOnceWith(scope));
    expect(await screen.findByText('实际原生权限尚未证明')).toBeTruthy();
    expect(screen.queryByRole('button',{name:'查看原准备任务'})).toBeNull();
    expect(m.prepare).not.toHaveBeenCalled();
    await user.click(screen.getByRole('tab',{name:'任务'}));
    expect(screen.getByText('尚无实际任务回执')).toBeTruthy();
    await user.click(screen.getByRole('tab',{name:'成员'}));expect(screen.getByRole('heading',{name:'成员与实际资源'})).toBeTruthy();
    await user.click(screen.getByRole('tab',{name:'成果'}));expect(screen.getByText('暂无已提交真实成果')).toBeTruthy();
  });
  it('sends ordinary and explicit new goal without entering the goal twice, then focuses the exact Work and keeps all-message history',async()=>{
    const user=userEvent.setup(),rows:any[]=[],work={...draft,requirement:{...requirement,title:'独立短目标',markdown:'独立短目标',acceptanceCriteria:[]}};
    m.groupMessages.mockImplementation(async(input)=>({items:rows.filter(v=>!input.workId||v.workId===input.workId),before:null}));
    m.groupSend.mockImplementation(async(input)=>{
      const created=input.kind==='goal'?work.id:null;
      const receipt={id:id(410+rows.length),requestId:input.requestId,sequence:rows.length+1,kind:input.kind,workId:created,text:input.text,
        recipient:{id:team.leadInstanceId,revisionId:id(420),name:names[0]},state:'blocked',detail:'实际负责人尚未核证',taskId:null,turnId:null,reply:null,createdAt:when};
      rows.push(receipt);if(created)m.works.mockResolvedValue([work]);return receipt;
    });
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const composer=await screen.findByLabelText('给团队发消息');
    fireEvent.change(composer,{target:{value:'先解释，不执行'}});
    await user.click(screen.getByRole('button',{name:'发送给团队'}));
    await screen.findByText('先解释，不执行');
    expect(m.groupSend).toHaveBeenCalledWith(expect.objectContaining({kind:'question',text:'先解释，不执行',groupId:team.groupId}));
    expect(m.create).not.toHaveBeenCalled();expect(m.prepare).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'发起独立工作'}));
    fireEvent.change(screen.getByLabelText('给团队发消息'),{target:{value:'独立短目标'}});
    await user.click(screen.getByRole('button',{name:'发送给团队'}));
    await screen.findByTestId('bot-requirement-card');
    expect(screen.queryByTestId('bot-work-draft')).toBeNull();expect(m.create).not.toHaveBeenCalled();
    expect(m.groupSend).toHaveBeenLastCalledWith(expect.objectContaining({kind:'goal',text:'独立短目标',directoryId:'dir-ui-test',attachments:[]}));
    expect(screen.queryByText('先解释，不执行')).toBeNull();
    await user.click(screen.getByRole('button',{name:'全部消息'}));
    await screen.findByText('先解释，不执行');expect(screen.queryByTestId('bot-requirement-card')).toBeNull();
    expect(screen.getByRole('button',{name:'查看原 Work'})).toBeTruthy();
  });
  it('after unknown group transport asks the original key without resending or assigning a replacement Work',async()=>{
    const user=userEvent.setup();m.groupSend.mockRejectedValue(new Error('lost reply'));
    const first=mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    fireEvent.change(await screen.findByLabelText('给团队发消息'),{target:{value:'普通查询'}});
    await user.click(screen.getByRole('button',{name:'发送给团队'}));
    await screen.findByText('原消息发送结果待核，禁止另发新键。');
    const original=m.groupSend.mock.calls[0][0].requestId;
    first.unmount();client.clear();mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'查询原消息'}));
    await waitFor(()=>expect(m.groupReceipt).toHaveBeenCalledWith({projectId:project.id,teamId:team.id,groupId:team.groupId,requestId:original}));
    expect(m.groupSend).toHaveBeenCalledTimes(1);expect(m.prepare).not.toHaveBeenCalled();
  });
  it('persists original launch key across view recreation after unknown transport outcome and only queries that key',async()=>{
    const user=userEvent.setup();
    m.works.mockResolvedValue([confirmed]);
    m.plan.mockResolvedValue({candidate:{id:id(53),digest:'2'.repeat(64),state:'validated',ordinal:1,document:null,diagnostics:[]},sealed:null});
    m.prepare.mockRejectedValue(new Error('IPC response unavailable'));m.receipt.mockResolvedValue(null);
    const view=mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'运行启动预检'}));
    expect(await screen.findByText('原请求结果待核，不生成新键。')).toBeTruthy();
    const issued=m.prepare.mock.calls[0][0].clientRequestId;
    view.unmount();client.clear();
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'查询原收据'}));
    await waitFor(()=>expect(m.receipt).toHaveBeenCalledExactlyOnceWith({...scope,clientRequestId:issued}));
    expect(m.prepare).toHaveBeenCalledTimes(1);expect(screen.queryByRole('button',{name:'运行启动预检'})).toBeNull();
  });
});
