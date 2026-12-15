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
import {panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';

const m=vi.hoisted(()=>({
  templates:vi.fn(),templateHistory:vi.fn(),copyTemplate:vi.fn(),updateTemplate:vi.fn(),types:vi.fn(),teamTemplates:vi.fn(),teams:vi.fn(),team:vi.fn(),createTeam:vi.fn(),copySources:vi.fn(),updateMember:vi.fn(),setMemberState:vi.fn(),saveRules:vi.fn(),
  works:vi.fn(),preparations:vi.fn(),create:vi.fn(),confirm:vi.fn(),requirements:vi.fn(),planningStatus:vi.fn(),startPlanning:vi.fn(),plan:vi.fn(),launches:vi.fn(),prepare:vi.fn(),receipt:vi.fn(),withdraw:vi.fn(),accept:vi.fn(),
  memory:vi.fn(),proposals:vi.fn(),registry:vi.fn(),openGroup:vi.fn(),workspace:vi.fn(),openProject:vi.fn(),openTask:vi.fn(),admissions:vi.fn(),frozenMembers:vi.fn(),nodes:vi.fn(),profiles:vi.fn(),generate:vi.fn(),cancel:vi.fn(),groupMessages:vi.fn(),groupSend:vi.fn(),groupReceipt:vi.fn(),nativeProfileStatus:vi.fn(),nativeProfileStart:vi.fn(),nativeProfileReceipt:vi.fn(),
  artifacts:vi.fn(),artifact:vi.fn(),artifactHistory:vi.fn(),artifactQuality:vi.fn(),budget:vi.fn(),planHistory:vi.fn(),planGet:vi.fn(),
  attempts:vi.fn(),handoff:vi.fn(),gates:vi.fn(),workspaceRetention:vi.fn(),cleanupWorkspace:vi.fn(),missingOutputSupplements:vi.fn(),decide:vi.fn(),
  openApplications:vi.fn(),
}));
const project={id:'project-ui-test',name:'证据项目',archivedAt:null,dirs:[{id:'dir-ui-test',path:'/fixture-independent/work',isDefault:true}],databases:[],servers:[]} as unknown as ProjectDetail;
vi.mock('@renderer/lib/ipc',()=>({rpc:{
  botConfig:{templates:m.templates,templateHistory:m.templateHistory,copyTemplate:m.copyTemplate,updateTemplate:m.updateTemplate,workTypes:m.types},
  botTeams:{templates:m.teamTemplates,templateHistory:vi.fn(async()=>[]),list:m.teams,team:m.team,createTeam:m.createTeam,copySources:m.copySources,memberHistory:async()=>[],updateMember:m.updateMember,setMemberState:m.setMemberState,saveRules:m.saveRules},
  botWorks:{list:m.works,preparationMaterials:m.preparations,createDraft:m.create,confirmRequirement:m.confirm,requirementHistory:m.requirements,planningStatus:m.planningStatus,startPlanning:m.startPlanning,
    launchHistory:m.launches,prepare:m.prepare,launchReceipt:m.receipt,withdraw:m.withdraw,accept:m.accept,frozenMembers:m.frozenMembers},
  botPlans:{current:m.plan,nodes:m.nodes,history:m.planHistory,get:m.planGet},botControls:{admissions:m.admissions,budget:m.budget,workspaceRetention:m.workspaceRetention,cleanupWorkspace:m.cleanupWorkspace,decide:m.decide},botMemory:{list:m.memory,proposals:m.proposals},capabilities:{managedList:m.registry},
  botExecution:{artifacts:m.artifacts,artifact:m.artifact,artifactHistory:m.artifactHistory,artifactQuality:m.artifactQuality,
    attempts:m.attempts,handoff:m.handoff,gates:m.gates,missingOutputSupplements:m.missingOutputSupplements},
  botDrafts:{generate:m.generate,cancel:m.cancel},
  botGroup:{list:m.groupMessages,send:m.groupSend,receipt:m.groupReceipt},
  botNativeProfile:{status:m.nativeProfileStatus,start:m.nativeProfileStart,receipt:m.nativeProfileReceipt},
},events:{on:()=>()=>undefined}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:m.profiles()}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProject:()=>({data:project})}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:[]}}));
vi.mock('@renderer/core/navigation',()=>({navigation:{openBotGroup:m.openGroup,setBotWorkspace:m.workspace,openProject:m.openProject,openAgentTask:m.openTask,openApplications:m.openApplications,filePanelOpen:true}}));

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
  m.preparations.mockResolvedValue([]);
  m.planningStatus.mockResolvedValue(readiness);m.startPlanning.mockResolvedValue(readiness);m.launches.mockResolvedValue([]);m.admissions.mockResolvedValue([]);
  m.copySources.mockResolvedValue([]);m.profiles.mockReturnValue([]);m.nodes.mockResolvedValue([]);m.frozenMembers.mockResolvedValue(null);m.cancel.mockResolvedValue({state:'cancelled'});
  m.groupMessages.mockResolvedValue({items:[],before:null});m.groupReceipt.mockResolvedValue(null);
  m.nativeProfileStatus.mockResolvedValue({state:'unverified',detail:'原生资格待核',requestId:null,updatedAt:null,proofDigest:null});m.nativeProfileReceipt.mockResolvedValue(null);
  m.artifacts.mockResolvedValue([]);m.artifactHistory.mockResolvedValue([]);m.artifactQuality.mockResolvedValue({state:'STALE',reason:'原件只读',validation:[],gates:[],historicalReviews:[]});m.planHistory.mockResolvedValue([]);m.planGet.mockResolvedValue(null);
  m.attempts.mockResolvedValue([]);m.handoff.mockResolvedValue(null);m.gates.mockResolvedValue(null);
  m.missingOutputSupplements.mockResolvedValue([]);
  m.workspaceRetention.mockResolvedValue({workRunId:null,runVersion:null,items:[]});
  m.budget.mockResolvedValue({policy:{id:id(981),policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:null}},usedManagedTurns:0,reservedManagedTurns:0,unknownOperations:0});
});
afterEach(()=>{cleanup();client?.clear();});
describe('Bot renderer uses explicit, original scoped IPC inputs (synthetic RPC boundary)',()=>{
  it('B043 keeps a capped work under needs attention without misclassifying a waiting peer',async()=>{
    const user=userEvent.setup(),blocked={...confirmed,state:'accepted',run:{id:id(58),state:'waiting',version:3,turnLimitBlock:{used:4,limit:4,pending:1}}};
    const peer={...blocked,id:id(61),requirement:{...requirement,title:'独立排队任务'},run:{id:id(62),state:'waiting',version:1}};
    m.works.mockResolvedValue([blocked,peer]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await screen.findByText('独立排队任务');
    await user.click(screen.getByRole('tab',{name:'需要你'}));
    expect(screen.queryByText('独立排队任务')).toBeNull();
    expect(screen.getByText('待办提醒',{selector:'strong'})).toBeTruthy();
    expect(screen.getByText(/待处理 · 模型预算限制/).textContent).toContain('4/4');
    await user.click(screen.getByRole('button',{name:'查看工作预算'}));
    expect(await screen.findByText('调整预算')).toBeTruthy();
    expect(m.decide).not.toHaveBeenCalled();
  });
  it('B061 shows the frozen method block under needs attention and rechecks only after an explicit continue',async()=>{
    const user=userEvent.setup(),runId=id(58),packageDigest='b'.repeat(64);
    const blocked={...confirmed,state:'accepted',run:{id:runId,state:'needs-user',version:3,
      requiredMethodBlock:{id:id(59),nodeKey:'one',capabilityId:id(60),packageDigest}}};
    const independent={...confirmed,id:id(61),requirement:{...requirement,title:'独立正常任务'},state:'accepted',
      run:{id:id(62),state:'running',version:1,requiredMethodBlock:null}};
    m.works.mockResolvedValue([blocked,independent]);m.decide.mockResolvedValue({state:'running'});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await screen.findByText('one 的必需方法包暂不可用。修复原版本后重新核验，当前工作暂停发行新动作。');
    expect(screen.getByText(new RegExp(packageDigest))).toBeTruthy();
    await user.click(screen.getByRole('tab',{name:'需要你'}));
    expect(screen.queryByText('独立正常任务')).toBeNull();
    await user.click(screen.getByRole('button',{name:'打开技能'}));
    expect(m.openApplications).toHaveBeenCalledWith('skills');
    expect(m.decide).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'打开重新核验入口'}));
    expect((screen.getByRole('button',{name:'重新核验并继续'}) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByRole('textbox',{name:'控制原因（真实宿主决策）'}),'已恢复原冻结版本');
    await user.click(screen.getByRole('button',{name:'重新核验并继续'}));
    await waitFor(()=>expect(m.decide).toHaveBeenCalledWith(expect.objectContaining({projectId:project.id,teamId:team.id,workId:draft.id,
      workRunId:runId,expectedVersion:3,action:'continue',reason:'已恢复原冻结版本'})));
    expect(m.decide).toHaveBeenCalledTimes(1);
  });
  it('shows only the original preparation work and revision without confirming or starting a plan',async()=>{
    const user=userEvent.setup();
    m.works.mockResolvedValue([draft]);
    const current={requestId:id(90),requirementRevisionId:requirement.id,memberName:'产品经理',template:'requirements',
      sent:[{kind:'question',requestId:id(88),recipient:'设计',text:'能关闭提醒吗？'}],instruction:'核实提醒保存范围',result:{versionId:id(94),digest:'e'.repeat(64),markdown:'原稿只修改提醒开关'}};
    m.preparations.mockResolvedValue([current,{...current,requestId:id(91),requirementRevisionId:id(92),instruction:'旧的其它范围'}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const view=await screen.findByText('产品经理 · 需求建议稿');
    expect(m.preparations).toHaveBeenCalledWith({workId:draft.id,origin:draft.origin,teamId:draft.teamId,projectId:draft.projectId});
    await user.click(view);
    expect(screen.getByText(current.instruction)).toBeTruthy();
    expect(screen.getByText('能关闭提醒吗？')).toBeTruthy();
    expect(screen.getByText(current.result.markdown)).toBeTruthy();
    expect(screen.queryByText('旧的其它范围')).toBeNull();
    expect(m.confirm).not.toHaveBeenCalled();
    expect(m.startPlanning).not.toHaveBeenCalled();
    expect(m.prepare).not.toHaveBeenCalled();
  });
  it('keeps the selected specialist evidence visible from the exact manager revision',async()=>{
    m.works.mockResolvedValue([draft]);
    m.preparations.mockResolvedValue([{requestId:id(90),requirementRevisionId:id(99),summaryRevisions:[requirement.id],memberName:'产品经理',
      template:'prototype',instruction:'原稿约束',taskId:'original-product',result:{versionId:id(94),digest:'e'.repeat(64),markdown:'原型保留提醒开关'}}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await userEvent.setup().click(await screen.findByText('产品经理 · 原型建议稿'));
    expect(screen.getByText('原型保留提醒开关')).toBeTruthy();
  });
  it.each([['failed','准备任务已结束，未提交建议稿'],['blocked','执行结果待核实，请查看原准备会话']])('reports a %s preparation without suggesting a result or dispatch',async(state,label)=>{
    const user=userEvent.setup();
    m.works.mockResolvedValue([draft]);
    m.preparations.mockResolvedValue([{requestId:id(90),requirementRevisionId:requirement.id,memberName:'产品经理',
      template:'requirements',instruction:'核实提醒保存范围',taskId:'original-product',result:null,state}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByText('产品经理 · 需求建议稿'));
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText('尚无提交的建议稿')).toBeNull();
    expect(m.confirm).not.toHaveBeenCalled();
    expect(m.startPlanning).not.toHaveBeenCalled();
  });
  it('B039 shows the scoped fault report and opens its original lead without sending a message',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(850),version:7,state:'needs-user'}};
    const report={faultId:id(940),reviewReceiptId:id(941),taskId:id(942),turnId:id(943),itemId:id(944),memberName:'原负责人',
      text:'V1 到 V4 均未通过。等待当前故障的有界授权。',createdAt:new Date(when).toISOString()};
    m.works.mockResolvedValue([accepted]);
    m.groupMessages.mockImplementation(async input=>({items:[],before:null,faultReports:input.workId===accepted.id?[report]:[]}));
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const card=await screen.findByTestId('bot-work-fault-report');
    expect(within(card).getByText(report.text)).toBeTruthy();
    expect(within(card).getByText('原复核收据 '+report.reviewReceiptId)).toBeTruthy();
    await user.click(within(card).getByRole('button',{name:'查看原负责人会话'}));
    expect(m.openTask).toHaveBeenCalledWith(report.taskId,true);
    expect(m.groupSend).not.toHaveBeenCalled();
    expect(m.decide).not.toHaveBeenCalled();
  });
  it('A033/B040 identifies a verified review blockage separately from a missing prerequisite',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(850),version:7,state:'running'}};
    const author={id:id(871),nodeKey:'author',ordinal:1,memberId:id(48),memberRevisionId:id(875),state:'completed',
      reason:'initial',contractDigest:'a'.repeat(64),inputDigest:'b'.repeat(64),requestKey:'original-author',actual:{taskId:id(876),turnId:id(877)}};
    const review={key:'member:'+author.memberId,status:'BLOCKED',receiptId:id(878),targetVersionId:id(879),reportVersionId:id(880),
      reviewerInstanceId:id(881),reason:'系统拒绝加载隔离策略',clearFailureCount:0,evidenceIds:[id(882)],
      dimensions:[{name:'准确性',verdict:'BLOCKED',evidenceIds:[id(882)],findings:[]}]};
    const missing={key:'ordinary-bug-policy',status:'BLOCKED',receiptId:null,reason:'当前变更事实缺证',evidenceIds:[]};
    m.works.mockResolvedValue([accepted]);m.attempts.mockResolvedValue([author]);
    m.gates.mockResolvedValue({status:'BLOCKED',reason:'当前必要验证待处理',gates:[review,missing]});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('tab',{name:'任务'}));
    await user.click(await screen.findByRole('button',{name:/author/}));
    const status=await screen.findByText('待处理 · 审核受阻');
    expect(status.getAttribute('data-state')).toBe('BLOCKED');
    const row=status.parentElement!;
    expect(within(row).getByText(new RegExp(review.reason+'.*'+review.receiptId))).toBeTruthy();
    expect(within(row).getByText(new RegExp(review.targetVersionId))).toBeTruthy();
    expect(within(row).getByText('连续明确失败：0 次')).toBeTruthy();
    expect(screen.getByText(missing.reason+' · 尚无独立判决').parentElement?.parentElement?.firstElementChild?.textContent).toBe('受阻');
  });
  it('A028 displays an exact missing-output offer and records only the explicit targeted authorization',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(850),version:7,state:'running'}};
    const offer={previousAttemptId:id(851),nodeKey:'author',missingOutputKeys:['document','self-check'],resultRevision:1,decisionId:null,state:'awaiting-user'};
    m.works.mockResolvedValue([accepted]);m.missingOutputSupplements.mockResolvedValue([offer]);
    m.decide.mockImplementation(async()=>{
      m.missingOutputSupplements.mockResolvedValue([{...offer,decisionId:id(852),state:'authorized'}]);
      return {id:id(852),state:'running',version:8};
    });
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const card=await screen.findByTestId('bot-missing-output-supplement');
    expect(within(card).getByText(/当前质量仍受阻/)).toBeTruthy();
    expect(within(card).getByText(/document、self-check/)).toBeTruthy();
    expect(within(card).getByText(new RegExp(offer.previousAttemptId))).toBeTruthy();
    expect(m.decide).not.toHaveBeenCalled();
    await user.click(within(card).getByRole('button',{name:'授权一次原任务补证'}));
    expect(within(card).getByText(/不重做实现、另建任务、改权限或直接通过/)).toBeTruthy();
    expect((within(card).getByRole('button',{name:'确认本次补证授权'}) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(card).getByRole('button',{name:'返回'}));
    expect(m.decide).not.toHaveBeenCalled();
    await user.click(within(card).getByRole('button',{name:'授权一次原任务补证'}));
    await user.type(within(card).getByLabelText('本次明确补证原因'),'仅核原任务结果并补齐缺失成果');
    await user.click(within(card).getByRole('button',{name:'确认本次补证授权'}));
    await waitFor(()=>expect(m.decide).toHaveBeenCalledExactlyOnceWith({projectId:project.id,teamId:team.id,workId:accepted.id,workRunId:accepted.run.id,expectedVersion:7,
      action:'missing-output-supplement',missingAttemptId:offer.previousAttemptId,reason:'仅核原任务结果并补齐缺失成果',clientRequestId:expect.any(String)}));
    expect(await within(card).findByText(/不会自动执行/)).toBeTruthy();
    expect(within(card).queryByRole('button',{name:'授权一次原任务补证'})).toBeNull();
    expect(m.prepare).not.toHaveBeenCalled();expect(m.accept).not.toHaveBeenCalled();
  });
  it('A028 historical or archived work cannot grant missing-output authority',async()=>{
    const accepted={...confirmed,state:'accepted',run:{id:id(850),version:9,state:'running'}};
    m.team.mockResolvedValue({...team,state:'archived'});m.works.mockResolvedValue([accepted]);
    m.missingOutputSupplements.mockResolvedValue([{previousAttemptId:id(851),nodeKey:'author',missingOutputKeys:['document'],resultRevision:1,decisionId:null,state:'awaiting-user'}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const card=await screen.findByTestId('bot-missing-output-supplement');
    expect(within(card).getByText(/当前质量仍受阻/)).toBeTruthy();
    expect(within(card).queryByRole('button',{name:'授权一次原任务补证'})).toBeNull();
    expect(m.decide).not.toHaveBeenCalled();
  });
  it('A028 displays the missing original output when current permission blocks supplementation',async()=>{
    const accepted={...confirmed,state:'accepted',run:{id:id(850),version:7,state:'awaiting-continue'}};
    m.works.mockResolvedValue([accepted]);
    m.missingOutputSupplements.mockResolvedValue([{previousAttemptId:id(851),nodeKey:'author',
      missingOutputKeys:['document'],resultRevision:1,decisionId:null,state:'blocked'}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const card=await screen.findByTestId('bot-missing-output-supplement');
    expect(within(card).getByText(/缺项 document/)).toBeTruthy();
    expect(within(card).getByText(/暂不能授权补证/)).toBeTruthy();
    expect(within(card).queryByRole('button',{name:'授权一次原任务补证'})).toBeNull();
    expect(m.decide).not.toHaveBeenCalled();
  });
  it('A047 defaults to retention and asks the local user to explicitly confirm the exact single registered checkout and preview',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(860),version:3,state:'delivered'}};
    const a={workspaceId:'original-private-checkout',path:'/fixture-owned/one',branch:'original-branch',taskId:'original-task',
      state:'eligible',previewDigest:'a'.repeat(64),reason:'原独立登记副本及真实收尾已核，默认保留；可由本人明确选择',journal:null};
    const b={...a,workspaceId:'other-retained-checkout',path:'/fixture-owned/two',branch:'other-branch',taskId:'other-task',
      state:'retained',reason:'原未知结果需要保留',previewDigest:null};
    const response={workRunId:accepted.run.id,runVersion:3,items:[a,b]};
    m.works.mockResolvedValue([accepted]);m.workspaceRetention.mockResolvedValue(response);
    m.cleanupWorkspace.mockImplementation(async(input)=>{
      const receipt={id:'exact-original-receipt',receiptDigest:'c'.repeat(64)};
      m.workspaceRetention.mockResolvedValue({...response,items:[{...a,state:'removed',reason:'原副本已清理、历史保留',previewDigest:null,
        journal:{requestId:input.clientRequestId,receipt}},b]});
      return {state:'removed',receipt};
    });
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'工作信息'}));
    expect(screen.getByText(/默认保留全部工作副本/)).toBeTruthy();expect(m.workspaceRetention).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'核对工作副本'}));
    expect(await screen.findByText(/原未知结果需要保留/)).toBeTruthy();
    expect(screen.getAllByRole('button',{name:'选择清理此独立副本'})).toHaveLength(1);
    await user.click(screen.getByRole('button',{name:'选择清理此独立副本'}));
    expect((screen.getByRole('button',{name:'确认清理此副本'}) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('button',{name:'返回并保留'}));expect(m.cleanupWorkspace).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'选择清理此独立副本'}));
    await user.type(screen.getByLabelText('清理原因'),'仅清理此独立测试副本');
    expect((screen.getByRole('button',{name:'确认清理此副本'}) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByLabelText('我只确认清理这个独立登记工作副本。'));
    await user.click(screen.getByRole('button',{name:'确认清理此副本'}));
    await waitFor(()=>expect(m.cleanupWorkspace).toHaveBeenCalledExactlyOnceWith({...scope,workRunId:accepted.run.id,
      workspaceId:a.workspaceId,expectedVersion:3,previewDigest:a.previewDigest,clientRequestId:expect.any(String),reason:'仅清理此独立测试副本',confirm:true}));
    expect(await screen.findByText(/原终态回执 exact-original-receipt/)).toBeTruthy();
    expect(screen.getByText(/原未知结果需要保留/)).toBeTruthy();
    expect(screen.queryByRole('button',{name:'确认清理此副本'})).toBeNull();
    expect(m.prepare).not.toHaveBeenCalled();expect(m.accept).not.toHaveBeenCalled();
  });
  it('A065 renders original Work and Attempt estimates separately from unknown billed charges, and never shows another attempt amount',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(870),state:'paused'}};
    const original={id:id(871),nodeKey:'write-original',ordinal:1,memberId:id(48),memberRevisionId:id(875),state:'failed',
      reason:'Original',contractDigest:'a'.repeat(64),inputDigest:'b'.repeat(64),requestKey:'original-1',actual:{taskId:id(876),turnId:id(877)}};
    const current={...original,id:id(872),ordinal:2,state:'active',requestKey:'original-2',actual:{taskId:id(878),turnId:id(879)}};
    const op=(n:number,attemptId:string|null,taskId:string,turnId:string,micros:number,tokens:number)=>({
      id:id(n),workRunId:accepted.run.id,attemptId,state:'settled',input:{taskId,turnId,profileId:'controlled-profile',model:'configured-model',effort:'high'},
      usage:{estimateMicros:micros,chargedMicros:null,currency:'USD',tokens,source:'SDK client estimate, not billing',
        clientEstimate:{nativeResultUuid:id(n+100),digest:'d'.repeat(64),reportedModels:[{model:'native-original-model',provider:'original-provider',canonicalModel:null,costBasis:'managed'}]}}});
    const first=op(880,original.id,original.actual.taskId,original.actual.turnId,7000,200),
      second=op(881,current.id,current.actual.taskId,current.actual.turnId,1000,120),
      shared=op(882,null,current.actual.taskId,current.actual.turnId,600,75),
      other=op(883,null,current.actual.taskId,id(884),500,50);
    m.works.mockResolvedValue([accepted]);m.attempts.mockResolvedValue([original,current]);
    m.budget.mockResolvedValue({policy:{id:id(890),policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:null}},
      usedManagedTurns:4,reservedManagedTurns:0,unknownOperations:1,conflictingOperations:[first.id],
      operations:[first,second,shared,other],observedUsage:{trackedOperations:4,
        clientEstimates:{totals:[{currency:'USD',knownMicros:2100,knownOperations:3}],unknownOperations:1},
        actualCharges:{totals:[],unknownOperations:4},tokens:{knownTokens:245,knownOperations:3,unknownOperations:1}}});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'工作信息'}));
    expect(await screen.findByText(/已报告客户端估算（非账单）：0.0021 USD · 未知 1 个原操作/)).toBeTruthy();
    expect(screen.getByText(/实际费用：尚无可核费用 · 未知 4 个原操作/)).toBeTruthy();
    expect(screen.getByText(/已报告 token：245 · 未知 1 个原操作/)).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'工作信息'}));
    await user.click(screen.getByRole('tab',{name:'任务'}));
    await user.click(await screen.findByRole('button',{name:/write-original/}));
    const usage=await screen.findByText('本次尝试原用量与计量来源');
    await user.click(usage);
    let section=within(usage.closest('details')!);
    expect(await section.findByText(/客户端估算：0.001 USD · 实际费用：未知 · 已报告 token：120/)).toBeTruthy();
    expect(section.getByText(/客户端估算：0.0006 USD · 实际费用：未知 · 已报告 token：75/)).toBeTruthy();
    expect(section.getByText(/共享的原负责人回合/)).toBeTruthy();
    expect(section.getAllByText(/native-original-model \/ original-provider \/ 托管估算/)).toHaveLength(2);
    expect(section.queryByText(new RegExp(other.id))).toBeNull();expect(section.queryByText(new RegExp(first.id))).toBeNull();
    await user.selectOptions(screen.getByLabelText('历史尝试'),original.id);
    const oldUsage=await screen.findByText('本次尝试原用量与计量来源');await user.click(oldUsage);
    section=within(oldUsage.closest('details')!);
    expect(await section.findByText(/原计量回执异值或不可核，待核/)).toBeTruthy();
    expect(section.getByText(/客户端估算：未知 · 实际费用：未知 · 已报告 token：未知/)).toBeTruthy();
    expect(section.queryByText(/0.007 USD/)).toBeNull();expect(section.queryByText(new RegExp(second.id))).toBeNull();
    expect(m.budget).toHaveBeenCalledWith(scope);
  });
  it('A065 displays Codex observed cumulative delta as original report, never as a charge',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(895),state:'paused'}};
    const attempt={id:id(896),nodeKey:'codex-metering',ordinal:1,memberId:id(48),memberRevisionId:id(897),state:'completed',
      reason:'Original',contractDigest:'a'.repeat(64),inputDigest:'b'.repeat(64),requestKey:'original-meter',actual:{taskId:id(898),turnId:id(899)}};
    const operation={id:id(900),workRunId:accepted.run.id,attemptId:attempt.id,state:'settled',
      input:{taskId:attempt.actual.taskId,turnId:attempt.actual.turnId,profileId:'codex-synthetic-profile',model:'fixture-model',effort:'high'},
      usage:{estimateMicros:null,chargedMicros:null,currency:null,tokens:7,source:'Codex observed cumulative delta, not billing',
        codexUsage:{nativeThreadId:'original-native-thread',nativeTurnId:'original-native-turn',status:'known',digest:'d'.repeat(64),previousDigest:'e'.repeat(64)}}};
    m.works.mockResolvedValue([accepted]);m.attempts.mockResolvedValue([attempt]);
    m.budget.mockResolvedValue({policy:{id:id(901),policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:null}},
      usedManagedTurns:1,reservedManagedTurns:0,unknownOperations:0,conflictingOperations:[],operations:[operation],
      observedUsage:{trackedOperations:1,clientEstimates:{totals:[],unknownOperations:1},actualCharges:{totals:[],unknownOperations:1},tokens:{knownTokens:7,knownOperations:1,unknownOperations:0}}});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'工作信息'}));
    expect(await screen.findByText(/已报告 token：7 · 未知 0 个原操作/)).toBeTruthy();
    expect(screen.getByText(/实际费用：尚无可核费用/)).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'工作信息'}));
    await user.click(screen.getByRole('tab',{name:'任务'}));await user.click(await screen.findByRole('button',{name:/codex-metering/}));
    const details=await screen.findByText('本次尝试原用量与计量来源');await user.click(details);
    const section=within(details.closest('details')!);
    expect(await section.findByText(/客户端估算：未知 · 实际费用：未知 · 已报告 token：7/)).toBeTruthy();
    expect(section.getByText(/Codex 原生线程 original-native-thread \/ 原生回合 original-native-turn · 已核观察累计差额（非全部供应商 token 或账单）/)).toBeTruthy();
  });
  it('B027 opens Work information from the approved more affordance and preserves the four work tabs',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(980),version:1,state:'delivered'}};
    m.works.mockResolvedValue([accepted]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const more=await screen.findByRole('button',{name:'工作信息'}),tabLabels=()=>within(screen.getByRole('tablist',{name:'团队工作四页签'})).getAllByRole('tab').map(t=>t.textContent);
    expect(tabLabels()).toEqual(['计划','任务','成员','成果']);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(more.getAttribute('title')).toBe('工作信息');
    expect(more.querySelector('svg')).not.toBeNull();
    expect(screen.queryByRole('heading',{name:'Work 预算'})).toBeNull();
    await user.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByRole('heading',{name:'Work 预算'})).toBeTruthy();
    expect(tabLabels()).toEqual(['计划','任务','成员','成果']);
    await user.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('heading',{name:'Work 预算'})).toBeNull();
    expect(tabLabels()).toEqual(['计划','任务','成员','成果']);
  });
  it('M17 A022 opens immutable plan revisions and original diagnostics without assigning current nodes or actions to history',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(810),version:2,state:'paused'}};
    const base={workId:accepted.id,requirementRevisionId:accepted.requirement.id,requirementDigest:'b'.repeat(64),configDigest:'c'.repeat(64),
      source:{actorBindingId:id(811),taskId:id(812),runId:id(813),turnId:id(814),clientRequestId:'original-plan-request'},createdAt:when,sealedAt:when,workRunId:accepted.run.id};
    const prior={...base,id:id(815),ordinal:1,state:'superseded',digest:'1'.repeat(64),baseRevisionId:null,diagnostics:[],
      document:{purpose:'原计划',stages:[{id:'phase',title:'原阶段'}],entries:[{kind:'task',id:'x',goal:'原已受理 X',stageId:'phase',dependsOn:[]},{kind:'task',id:'z',goal:'原未发 Z',stageId:'phase',dependsOn:[{itemId:'x'}]}],checks:[]},original:{purpose:'原计划'}};
    const rejected={...base,id:id(816),ordinal:2,state:'rejected',digest:null,baseRevisionId:prior.id,document:null,original:{goal:'非法修改原未知 Y'},
      diagnostics:[{code:'issued-node-frozen',path:'entries.y',message:'原未知 Y 的合同不可改'}]};
    const current={...base,id:id(817),ordinal:3,state:'sealed',digest:'3'.repeat(64),baseRevisionId:prior.id,diagnostics:[],
      document:{purpose:'当前合法修订',stages:[],entries:[],checks:[]},original:{purpose:'当前合法修订'}};
    m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed:current,latest:current});
    m.planHistory.mockResolvedValue([current,rejected,prior]);
    m.planGet.mockImplementation(async input=>input.revisionId===prior.id?prior:input.revisionId===rejected.id?rejected:{...prior,workId:id(818)});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText(/当前合法修订/)).toBeTruthy();
    expect(m.planHistory).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'计划历史'}));
    const region=await screen.findByRole('region',{name:'原计划修订历史'});
    await user.click(await within(region).findByRole('button',{name:'查看计划 V1（只读）'}));
    expect(await within(region).findByText('原未发 Z')).toBeTruthy();
    expect(within(region).getByText(/前置 x/)).toBeTruthy();
    expect(m.planGet).toHaveBeenCalledWith({projectId:accepted.projectId,teamId:accepted.teamId,workId:accepted.id,revisionId:prior.id});
    expect(within(region).getByText(prior.digest)).toBeTruthy();
    expect(within(region).queryByText(/当前合法修订/)).toBeNull();
    await user.click(within(region).getByRole('button',{name:'查看计划 V2（只读）'}));
    expect(await within(region).findByText(/原未知 Y 的合同不可改/)).toBeTruthy();
    expect(within(region).queryByText('原未发 Z')).toBeNull();
    await user.click(within(region).getByRole('button',{name:'查看计划 V3（只读）'}));
    expect(await within(region).findByText('原计划版本暂不可读，不以当前版本代替。')).toBeTruthy();
    expect(within(region).queryByText('原未发 Z')).toBeNull();
    expect(m.prepare).not.toHaveBeenCalled();expect(m.accept).not.toHaveBeenCalled();expect(m.startPlanning).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button',{name:'计划历史'}));
    expect(screen.queryByRole('region',{name:'原计划修订历史'})).toBeNull();
    expect(screen.getByText(/当前合法修订/)).toBeTruthy();
  });
  it('B027 distinguishes the independently frozen document criterion from author self-validation',async()=>{
    const authorId=id(982),reviewerId=id(983),accepted={...confirmed,state:'accepted',run:{id:id(984),version:1,state:'paused'}};
    const decision={binding:{kind:'member-review',authorInstanceId:authorId},target:{node:{itemId:'author'},outputKey:'out'},reviewer:{itemId:'reviewer'},dimensions:['事实准确'],
      documentChecks:[{dimension:'事实准确',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'冻结独立事实：数量为三'}}]};
    const digest='a'.repeat(64),revision=id(985);
    const sealed={id:revision,ordinal:1,state:'sealed',digest,configDigest:digest,diagnostics:[],document:{purpose:'独立核对',stages:[{id:'phase',title:'文档阶段'}],
      entries:[],checks:[decision]}};
    m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed});
    m.frozenMembers.mockResolvedValue({workRunId:accepted.run.id,snapshotDigest:digest,configRevision:1,executionDigest:digest,ruleRevision:team.ruleRevision,members:[{id:authorId,name:'原作者'},{id:reviewerId,name:'独立复核者'}]});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    const title=await screen.findByText('独立确定性文档核对（不代替作者自测或软件实测）');
    const contract=title.closest('[aria-label="计划条件与绑定"]')!;
    expect(within(contract as HTMLElement).getByText('冻结独立事实：数量为三')).toBeTruthy();
    expect(within(contract as HTMLElement).getByText('out / result · 准确相等')).toBeTruthy();
    expect(contract.textContent).toContain('实际判决仍由宿主 Gate 决定');
  });
  it('B027 displays the exact frozen typed rule condition, target, reviewer binding and dimensions instead of the live rule',async()=>{
    const originalDigest='a'.repeat(64),ruleId=id(940),reviewerId=id(941),authorId=id(942),checkKey='original-coverage';
    const rule={id:ruleId,name:'原独立用例业务覆盖',enabled:true,when:[{kind:'template-kind',value:'test-cases'}],checks:[{key:checkKey,kind:'coverage',memberId:reviewerId,dimensions:['业务覆盖','验收预期'],independentOf:['author'],predecessorKeys:[]}]};
    const frozenRules={...team.ruleRevision,id:id(943),number:2,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[rule]}};
    const live={...team,executionDigest:'b'.repeat(64),ruleRevision:{...frozenRules,id:id(944),number:3,rules:{...frozenRules.rules,rules:[{...rule,name:'现在修改后的规则不能替换原件'}]}}};
    const accepted={...confirmed,state:'accepted',run:{id:id(945),version:1,state:'paused'}};
    const check={binding:{kind:'team-rule',ruleId,checkKey},target:{node:{itemId:'suite',ticketId:'cases'},outputKey:'tests'},reviewer:{itemId:'reviewer'},dimensions:rule.checks[0].dimensions};
    const sealed={id:id(946),ordinal:1,state:'sealed',digest:'c'.repeat(64),configDigest:originalDigest,diagnostics:[],document:{purpose:'original plan',stages:[{id:'stage',title:'原验证阶段'}],entries:[],checks:[check]}};
    m.team.mockResolvedValue(live);m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed});
    m.frozenMembers.mockResolvedValue({workRunId:accepted.run.id,snapshotDigest:'d'.repeat(64),configRevision:2,executionDigest:originalDigest,ruleRevision:frozenRules,members:[{id:authorId,name:'原作者'},{id:reviewerId,name:'原独立责任者'}]});
    m.nodes.mockResolvedValue([{nodeKey:'suite/cases',stageId:'stage',dependencies:[],task:{goal:'原用例',ownerInstanceId:authorId},state:'complete'},{nodeKey:'reviewer',stageId:'stage',dependencies:['suite/cases'],task:{goal:'原复核',ownerInstanceId:reviewerId},state:'pending'}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText('原独立用例业务覆盖',{exact:true})).toBeTruthy();
    expect(screen.getByText(/模板类型 \(template-kind\)：test-cases/)).toBeTruthy();
    expect(screen.getByText(/suite\/cases:tests/)).toBeTruthy();
    expect(screen.getByText(/original-coverage/)).toBeTruthy();
    expect(screen.getByText(/原冻结规则 R2/)).toBeTruthy();
    expect(screen.getByText(/业务覆盖、验收预期/)).toBeTruthy();
    expect(screen.queryByText('现在修改后的规则不能替换原件')).toBeNull();
    expect(screen.getByText(/实际判决仍由宿主 Gate 决定/)).toBeTruthy();
  });
  it('B027 does not substitute current rules when an original sealed rule projection is unverified',async()=>{
    const ruleId=id(947),checkKey='original-not-current';
    const live={...team,executionDigest:'a'.repeat(64),ruleRevision:{...team.ruleRevision,rules:{...team.ruleRevision.rules,rules:[{id:ruleId,name:'当前无关规则',enabled:true,when:[{kind:'template-kind',value:'review'}],checks:[]}]}}};
    const accepted={...confirmed,state:'accepted',run:{id:id(948),version:1,state:'paused'}};
    const sealed={id:id(949),ordinal:1,state:'sealed',digest:'c'.repeat(64),configDigest:'b'.repeat(64),diagnostics:[],document:{purpose:'original plan',stages:[],entries:[],checks:[{binding:{kind:'team-rule',ruleId,checkKey},target:{node:{itemId:'original'},outputKey:'v'},reviewer:{itemId:'reviewer'},dimensions:['技术']}]}};
    m.team.mockResolvedValue(live);m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed});m.frozenMembers.mockResolvedValue(null);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText(/原冻结规则待核/)).toBeTruthy();
    expect(screen.queryByText('当前无关规则')).toBeNull();expect(screen.getByText(/original-not-current/)).toBeTruthy();
  });
  it('displays the exact document text rule of the candidate before acceptance without claiming a gate pass',async()=>{
    const validation={key:'literal',criterionIds:['AC1'],expected:'根据当前准确段落核对',documentCheck:{kind:'section-text',outputKey:'card',section:'result',match:'equals',text:'库存差额：-3 件'}};
    m.works.mockResolvedValue([confirmed]);m.plan.mockResolvedValue({sealed:null,candidate:{id:id(970),ordinal:1,state:'validated',digest:'c'.repeat(64),diagnostics:[],document:{purpose:'真实核对候选',stages:[{id:'a',title:'准备'}],entries:[{kind:'task',stageId:'a',id:'write',goal:'明确文档',ownerInstanceId:id(971),roleKey:'author',dependsOn:[],validation:[validation]}],checks:[]}}});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    // The labeled contract and literal rule are visible; they are not
    // presented as execution or an achieved quality result.
    expect(await screen.findByText('确定性文档验证合同',{exact:true})).toBeTruthy();
    expect(screen.getByText('库存差额：-3 件',{exact:true})).toBeTruthy();
    expect(screen.getByText(/card \/ result · 准确相等/)).toBeTruthy();
    expect(screen.getByText(/不代表其它业务、专业审核或软件实测/)).toBeTruthy();
    expect(screen.queryByText('通过',{exact:true})).toBeNull();
  });
  it('shows proposed exact project file requests and the committed-only read policy before user acceptance, without labeling them granted',async()=>{
    m.works.mockResolvedValue([confirmed]);m.plan.mockResolvedValue({sealed:null,candidate:{id:id(972),ordinal:1,state:'validated',digest:'d'.repeat(64),diagnostics:[],document:{
      purpose:'只读代码评价',stages:[{id:'a',title:'评价'}],entries:[{kind:'task',stageId:'a',id:'review-source',goal:'评价原文件',ownerInstanceId:id(973),roleKey:'reviewer',dependsOn:[],validation:[],
        access:{workspace:'shared-directory',mode:'enforced-read-only',policyRef:'willyou-host-project-snapshot-read-v1',paths:[{path:'src/[计算] 示例.ts',operation:'read'}]}}],checks:[]}}});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText('计划项目文件范围',{exact:true})).toBeTruthy();
    expect(screen.getByText('review-source · 只读')).toBeTruthy();
    expect(screen.getByText('src/[计算] 示例.ts',{exact:true})).toBeTruthy();
    expect(screen.getByText(/仅本任务已提交冻结版本/)).toBeTruthy();
    expect(screen.getByText(/不是当前权限；请在实际预检、确认前核对/)).toBeTruthy();
    expect(m.accept).not.toHaveBeenCalled();
  });
  it('B027 groups exact sealed revision nodes and refuses other revision status during a plan refresh',async()=>{
    const accepted={...confirmed,state:'accepted',run:{id:id(950),version:1,state:'paused'}},revision=id(951),other=id(952);
    const sealed={id:revision,ordinal:2,state:'sealed',digest:'a'.repeat(64),configDigest:'b'.repeat(64),diagnostics:[],document:{purpose:'原计划',stages:[{id:'stage',title:'精确阶段'}],entries:[{kind:'task',stageId:'stage',id:'n',goal:'当版计划合同',ownerInstanceId:id(953),dependsOn:[]}],checks:[]}};
    const wrong={planRevisionId:other,nodeKey:'n',stageId:'stage',dependencies:[],task:{goal:'其他版本不替代',ownerInstanceId:id(953)},state:'complete'};
    m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed});m.nodes.mockResolvedValue([wrong]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText(/当前封存计划的执行节点状态待核/)).toBeTruthy();expect(screen.queryByText('其他版本不替代')).toBeNull();
    expect(screen.getByText('1 个阶段 · 1 个封存计划任务节点')).toBeTruthy();
    m.nodes.mockResolvedValue([{...wrong,planRevisionId:revision,task:{...wrong.task,goal:'当版实际节点'},state:'pending'}]);
    await client.invalidateQueries({queryKey:['bots','plan-nodes']});
    expect(await screen.findByText('当版实际节点')).toBeTruthy();expect(screen.queryByText('其他版本不替代')).toBeNull();
    expect(screen.queryByText(/当前封存计划的执行节点状态待核/)).toBeNull();
  });
  it('A017 displays exact accepted and rejected launch history after the sealed plan replaces the candidate',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(970),version:1,state:'paused'}};
    const sealed={id:id(971),ordinal:1,state:'sealed',digest:'a'.repeat(64),diagnostics:[],document:{purpose:'original plan',stages:[],entries:[],checks:[]}};
    const prior={state:'rejected',clientRequestId:'older-original-request',prepareId:id(972),intentDigest:'b'.repeat(64),preparedAt:when-1,checks:[],settlementChecks:[],
      receipt:{id:id(973),state:'rejected',reason:'withdrawn'}};
    const current={...prior,state:'accepted',clientRequestId:'current-original-request',prepareId:id(974),preparedAt:when,receipt:{id:id(975),state:'accepted',reason:null}};
    m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed});m.launches.mockResolvedValue([current,prior]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByTitle(current.clientRequestId)).toBeTruthy();expect(screen.getByTitle(current.receipt.id)).toBeTruthy();
    expect(screen.queryByRole('button',{name:'确认启动'})).toBeNull();
    await user.selectOptions(screen.getByLabelText('启动请求记录'),prior.clientRequestId);
    expect(screen.getByTitle(prior.receipt.id)).toBeTruthy();expect(screen.getByText('原请求已撤回')).toBeTruthy();
    expect(screen.queryByRole('button',{name:'按原拒绝收据重新预检'})).toBeNull();
    await user.selectOptions(screen.getByLabelText('启动请求记录'),'');
    expect(screen.getByTitle(current.receipt.id)).toBeTruthy();expect(m.prepare).not.toHaveBeenCalled();expect(m.accept).not.toHaveBeenCalled();expect(m.withdraw).not.toHaveBeenCalled();
  });
  it('A014/A016 never sends a historical key for a new launch and uses the exact current prepared withdrawal receipt',async()=>{
    const user=userEvent.setup(),plan={id:id(976),ordinal:1,state:'validated',digest:'a'.repeat(64),diagnostics:[],document:{purpose:'original plan',stages:[],entries:[],checks:[]}};
    const prior={state:'rejected',clientRequestId:'older-rejected-request',prepareId:id(977),intentDigest:'b'.repeat(64),preparedAt:when-1,checks:[],settlementChecks:[],
      receipt:{id:id(978),state:'rejected',reason:'expired'}};
    const prepared={...prior,state:'prepared',clientRequestId:'current-prepared-request',prepareId:id(979),preparedAt:when,receipt:null};
    const withdrawn={...prepared,state:'rejected',receipt:{id:id(980),state:'rejected',reason:'withdrawn'}};
    m.works.mockResolvedValue([confirmed]);m.plan.mockResolvedValue({candidate:plan,sealed:null});m.launches.mockResolvedValue([prepared,prior]);m.withdraw.mockResolvedValue(withdrawn);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByRole('button',{name:'撤回准备'})).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('启动请求记录'),prior.clientRequestId);
    expect(screen.queryByRole('button',{name:'撤回准备'})).toBeNull();expect(screen.queryByRole('button',{name:'确认启动'})).toBeNull();
    expect(screen.queryByRole('button',{name:'按原拒绝收据重新预检'})).toBeNull();
    await user.selectOptions(screen.getByLabelText('启动请求记录'),'');
    await user.click(screen.getByRole('button',{name:'撤回准备'}));
    expect(m.withdraw).toHaveBeenCalledExactlyOnceWith({...scope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
    expect(await screen.findByTitle(withdrawn.receipt.id)).toBeTruthy();
    expect(screen.queryByRole('button',{name:'确认启动'})).toBeNull();expect(screen.queryByRole('button',{name:'撤回准备'})).toBeNull();
    expect(await screen.findByRole('button',{name:'按原拒绝收据重新预检'})).toBeTruthy();expect(m.accept).not.toHaveBeenCalled();
  });
  it('B023 queries an originally accepted pending key after reload without issuing a fresh request',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(981),version:1,state:'paused'}};
    const terminal={state:'accepted',clientRequestId:'lost-original-response',prepareId:id(982),intentDigest:'b'.repeat(64),preparedAt:when,checks:[],
      receipt:{id:id(983),state:'accepted',reason:null}};
    const storage='wy-bot-launch-original:'+project.id+':'+team.id+':'+accepted.id;
    localStorage.setItem(storage,terminal.clientRequestId);
    m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed:null});m.launches.mockResolvedValue([terminal]);m.receipt.mockResolvedValue(terminal);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'查询原收据'}));
    expect(m.receipt).toHaveBeenCalledExactlyOnceWith({...scope,clientRequestId:terminal.clientRequestId});
    await waitFor(()=>expect(localStorage.getItem(storage)).toBeNull());expect(await screen.findByTitle(terminal.receipt.id)).toBeTruthy();
    expect(m.prepare).not.toHaveBeenCalled();expect(m.accept).not.toHaveBeenCalled();
  });
  it('A011 shows preflight requirements beside actual diagnostics for the original and terminal checks',async()=>{
    const user=userEvent.setup();
    const original={key:'resources',state:'verified',expected:'核对原工作目录身份',actual:'已核对登记目录'};
    const terminal={key:'resources',state:'blocked',expected:'受理时仍须核对原工作目录身份',actual:'原工作目录已移除'};
    const prepared={state:'prepared',clientRequestId:'directory-preflight',prepareId:id(983),intentDigest:'c'.repeat(64),preparedAt:when,checks:[original],receipt:null};
    const planCheck={key:'goal-and-plan',state:'blocked',expected:'实际负责人当前已核计划',actual:'两项合同需要修订',planDiagnostics:[
      {code:'method-version',path:'entries.0.methods.0',message:'当前方法原件不可用'},
      {code:'implementation-worktree',path:'entries.1.access',message:'实现节点须申请独立工作树'},
    ]};
    const rejected={...prepared,state:'rejected',settlementChecks:[terminal,planCheck],receipt:{id:id(984),state:'rejected',reason:'configuration-unavailable'}};
    const candidate={id:id(985),ordinal:1,state:'validated',digest:'d'.repeat(64),diagnostics:[],document:null};
    m.works.mockResolvedValue([confirmed]);
    m.plan.mockResolvedValue({candidate,sealed:null});
    m.launches.mockResolvedValue([prepared]);
    m.accept.mockResolvedValue(rejected);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);

    expect(await screen.findByText(original.actual)).toBeTruthy();
    expect(screen.getByText(original.expected)).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'确认启动'}));
    expect(await screen.findByText(terminal.actual)).toBeTruthy();
    expect(screen.getByText(terminal.expected)).toBeTruthy();
    const diagnostics=await screen.findByText('计划诊断（2 项）');
    await user.click(diagnostics);
    const detail=within(diagnostics.closest('details')!);
    for(const {code,path,message} of planCheck.planDiagnostics){
      expect(detail.getByText(code)).toBeTruthy();
      expect(detail.getByText(path)).toBeTruthy();
      expect(detail.getByText(message)).toBeTruthy();
    }
    const history=screen.getByText('原准备检查（历史，不代表当前已核）');
    await user.click(history);
    expect(within(history.closest('details')!).getByText(original.expected)).toBeTruthy();
    expect(within(history.closest('details')!).getByText(original.actual)).toBeTruthy();
    expect(m.accept).toHaveBeenCalledExactlyOnceWith({...scope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});
  });
  it('B023 shows the exact queried older original key without switching to the latest accepted receipt',async()=>{
    const user=userEvent.setup(),accepted={...confirmed,state:'accepted',run:{id:id(984),version:1,state:'paused'}};
    const current={state:'accepted',clientRequestId:'latest-accepted-key',prepareId:id(985),intentDigest:'b'.repeat(64),preparedAt:when,checks:[],
      receipt:{id:id(986),state:'accepted',reason:null}};
    const older={...current,state:'rejected',clientRequestId:'older-pending-key',prepareId:id(987),preparedAt:when-1,settlementChecks:[],receipt:{id:id(988),state:'rejected',reason:'withdrawn'}};
    localStorage.setItem('wy-bot-launch-original:'+project.id+':'+team.id+':'+accepted.id,older.clientRequestId);
    m.works.mockResolvedValue([accepted]);m.plan.mockResolvedValue({candidate:null,sealed:null});m.launches.mockResolvedValue([current]);m.receipt.mockResolvedValue(older);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByTitle(current.receipt.id)).toBeTruthy();
    await user.click(screen.getByRole('button',{name:'查询原收据'}));
    expect(await screen.findByTitle(older.receipt.id)).toBeTruthy();expect(screen.queryByTitle(current.receipt.id)).toBeNull();
    expect(m.receipt).toHaveBeenCalledExactlyOnceWith({...scope,clientRequestId:older.clientRequestId});
    expect(m.prepare).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByLabelText('启动请求记录'),'');expect(screen.getByTitle(current.receipt.id)).toBeTruthy();
  });
  it('B034: opens the clicked current or historical attachment in the original workspace and closes its selection on Work switch',async()=>{
    const user=userEvent.setup(),panel=panelsFor({kind:'project',projectId:project.id});
    panel.close('attachment',true);
    const a1={name:'spec.txt',mime:'text/plain',content:{id:id(911),digest:'1'.repeat(64),bytes:21}},a2={name:a1.name,mime:a1.mime,content:{id:id(912),digest:'2'.repeat(64),bytes:24}};
    const old={...requirement,attachments:[a1]},next={...requirement,id:id(913),number:2,attachments:[a2]},current={...draft,requirement:next};
    const other={...draft,id:id(914),requirement:{...requirement,title:'另一独立工作'}};
    m.works.mockResolvedValue([current,other]);m.requirements.mockResolvedValue([next,old]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'打开需求 V2 附件 spec.txt（只读）'}));
    expect(panel.attachment).toMatchObject({kind:'bot-requirement',request:{...scope,revisionId:next.id,attachmentId:a2.content.id},revisionNumber:2,digest:a2.content.digest});
    await user.click(screen.getByRole('button',{name:'历史'}));await user.selectOptions(await screen.findByLabelText('需求修订'),old.id);
    await user.click(await screen.findByRole('button',{name:'打开需求 V1 附件 spec.txt（只读）'}));
    expect(panel.attachment).toMatchObject({kind:'bot-requirement',request:{...scope,revisionId:old.id,attachmentId:a1.content.id},revisionNumber:1,digest:a1.content.digest});
    const priorSelection=panel.attachment;
    await user.click(screen.getByRole('button',{name:'打开需求 V1 附件 spec.txt（只读）'}));
    expect(panel.attachment).toMatchObject({kind:'bot-requirement',request:{...scope,revisionId:old.id,attachmentId:a1.content.id}});
    expect(panel.attachment).not.toEqual(priorSelection);
    expect(panel.active).toBe('attachment');
    await user.click(screen.getByText('另一独立工作',{selector:'strong'}));
    expect(panel.attachment).toBeNull();expect(panel.tabs).not.toContain('attachment');
  });
  it('B034: chooses the exact artifact Git receipt V2/V1 in the original Diff panel and drops it on Work switch',async()=>{
    const user=userEvent.setup(),panel=panelsFor({kind:'project',projectId:project.id});panel.close('diff',true);
    const current={...confirmed,state:'accepted',run:{id:id(930),version:1,state:'running'}},other={...draft,id:id(931),requirement:{...requirement,title:'另一成果工作'}};
    const first={artifactId:id(932),ref:{artifactId:id(932),versionId:id(933),digest:'1'.repeat(64),ordinal:1},current:false,source:{taskId:'original-author',runId:'original-run',turnId:'original-turn'},
      gitProof:{baseCommit:'a'.repeat(40),commitSha:'b'.repeat(40)},outputKey:'implementation',artifactType:'code',relativePath:'sealed/v1.md',markdown:'原作者 V1'};
    const second={...first,ref:{...first.ref,versionId:id(934),digest:'2'.repeat(64),ordinal:2},current:true,gitProof:{...first.gitProof,commitSha:'c'.repeat(40)},relativePath:'sealed/v2.md',markdown:'原作者 V2'};
    m.works.mockResolvedValue([current,other]);m.artifacts.mockResolvedValue([second]);m.artifact.mockResolvedValue(second);m.artifactHistory.mockResolvedValue([second,first]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('tab',{name:'成果'}));await user.click(await screen.findByText('implementation · code'));
    await user.click(await screen.findByRole('button',{name:'打开成果 V2 原件（只读）'}));
    expect(panel.attachment).toMatchObject({kind:'bot-artifact',request:{scope:{projectId:project.id,teamId:team.id,workId:current.id,workRunId:current.run.id},ref:second.ref},name:'v2.md'});
    await user.click(await screen.findByRole('button',{name:'查看成果 V2 原版本差异（只读）'}));
    expect(panel.active).toBe('diff');
    expect(panel.artifactDiff).toMatchObject({scope:{projectId:project.id,teamId:team.id,workId:current.id,workRunId:current.run.id},ref:second.ref,sourceTaskId:first.source.taskId,commitSha:second.gitProof.commitSha});
    await user.selectOptions(screen.getByLabelText('精确成果版本'),first.ref.versionId);
    await user.click(await screen.findByRole('button',{name:'打开成果 V1 原件（只读）'}));
    expect(panel.attachment).toMatchObject({kind:'bot-artifact',request:{ref:first.ref},name:'v1.md'});
    await user.click(await screen.findByRole('button',{name:'查看成果 V1 原版本差异（只读）'}));
    expect(panel.artifactDiff).toMatchObject({ref:first.ref,commitSha:first.gitProof.commitSha});
    expect(m.openTask).not.toHaveBeenCalled();
    await user.click(screen.getByText('另一成果工作',{selector:'strong'}));
    expect(panel.artifactDiff).toBeNull();expect(panel.tabs).not.toContain('diff');
    expect(panel.attachment).toBeNull();expect(panel.tabs).not.toContain('attachment');
  });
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
  it.each(['bot','team'] as const)('discards a cancelled %s preview while its cancellation receipt is pending',async kind=>{
    const user=userEvent.setup(),profileId='provider-profile';
    m.profiles.mockReturnValue([{id:profileId,name:'草稿配置',kind:'codex',source:'provider',available:true,models:['draft-model'],defaultModel:'draft-model'}]);
    m.generate.mockImplementation(async p=>({kind,candidate:{name:'已取消建议',description:'仅预览',roleKeys:['role'],missingRoles:[]},picked:[],
      source:{requestId:p.requestId,model:p.model,contentDigest:'f'.repeat(64)}}));
    let finish!:()=>void;
    const cancellation=new Promise<void>(resolve=>{finish=resolve;});
    m.cancel.mockReturnValueOnce(cancellation);
    if(kind==='team'){
      mount(<ProjectBots project={project}/>);
      await user.selectOptions(await screen.findByLabelText('来源'),'ai');
      await screen.findByTestId('bot-ai-draft');
    }else{
      mount(<BotLibrary/>);
      await user.click(await screen.findByRole('button',{name:'复制'}));
      await user.click(screen.getByRole('button',{name:'AI 辅助草稿'}));
    }
    const field=screen.getByLabelText(kind==='team'?'团队名称':'名称') as HTMLInputElement;
    const before=field.value;
    await user.selectOptions(screen.getByLabelText('草稿实际 Profile'),profileId);
    fireEvent.change(screen.getByLabelText('描述职责与边界'),{target:{value:'编写规范文档'}});
    await user.click(screen.getByRole('button',{name:'生成可核对草稿'}));
    await screen.findByText('待确认草稿：已取消建议');
    try{
      await user.click(screen.getByRole('button',{name:'取消草稿'}));
      const stale=screen.queryByRole('button',{name:'采用此草稿（仍须保存确认）'});
      if(stale)await user.click(stale);
      expect(field.value).toBe(before);
      expect(screen.queryByTestId('bot-ai-draft')).toBeNull();
      expect(m.cancel).toHaveBeenCalledExactlyOnceWith(m.generate.mock.calls[0][0].requestId);
      expect(m.copyTemplate).not.toHaveBeenCalled();
      expect(m.createTeam).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button',{name:kind==='team'?'AI 辅助团队草稿':'AI 辅助草稿'}));
    }finally{finish();await cancellation;}
    expect(screen.getByTestId('bot-ai-draft')).toBeTruthy();
    expect(screen.queryByText('待确认草稿：已取消建议')).toBeNull();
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
  it('distinguishes a released private physical slot from the still-unknown original business result',async()=>{
    const user=userEvent.setup(),original=member(48,config('原复核成员')),accepted={...confirmed,state:'accepted',run:{id:id(90),state:'awaiting-continue'}};
    m.team.mockResolvedValue({...team,members:[original]});m.works.mockResolvedValue([accepted]);
    m.frozenMembers.mockResolvedValue({workRunId:id(90),snapshotDigest:'f'.repeat(64),configRevision:1,
      members:[{id:original.id,state:original.state,name:original.revision.config.name,model:original.revision.config.model,revisionNumber:1,revisionId:original.revision.id,roleKeys:[],templateVersion:1,review:original.revision.review}]});
    m.admissions.mockResolvedValue([{id:id(99),input:{memberId:original.id},state:'released',reason:'actual-drain-verified-original-result-unknown',drain:{unknownPrivateDrain:{runId:id(90)}}}]);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('tab',{name:'成员'}));
    expect(await screen.findByText('原回合排空时结果仍待核实；只核实该独立执行器的实际资源已释放，不把原业务或预算记为成功。原结果见实际尝试。')).toBeTruthy();
    expect(screen.getByText(/无已登记占用/)).toBeTruthy();
    expect(screen.getAllByText('等待继续').length).toBeGreaterThan(0);
  });
  it('A052 explains why the original manual terminal request remains queued without offering to close a user terminal',async()=>{
    const user=userEvent.setup(),original=member(48,config('原负责人'));
    m.team.mockResolvedValue({...team,members:[original]});m.works.mockResolvedValue([confirmed]);
    const reasons=['user-terminal-current-directory-unverified','user-terminal-resource-conflict','user-terminal-resource-unverified'];
    m.admissions.mockResolvedValue(reasons.map((reason,i)=>({id:id(996+i),input:{memberId:original.id},state:'queued',reason})));
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('tab',{name:'成员'}));
    expect(await screen.findByText('同项目手动终端的当前目录尚未核实，原请求继续等待。')).toBeTruthy();
    expect(screen.getByText('手动终端正在占用该工作目录，原请求继续等待。')).toBeTruthy();
    expect(screen.getByText('手动终端的实际目录资源尚未核实，原请求继续等待。')).toBeTruthy();
    for(const reason of reasons)expect(screen.getByText('原宿主判定：'+reason)).toBeTruthy();
    expect(screen.getAllByText('请正常结束自己的相关终端，或使用已授权的独立工作目录；不会自动关闭终端。')).toHaveLength(3);
    expect(screen.getByText(/原准入待派发：3 · 本 Work 实际占用 无已登记占用/)).toBeTruthy();
    expect(screen.queryByRole('button',{name:/关闭终端|强制结束/})).toBeNull();
  });
  it('A050 explains the original shared-directory owner and FIFO waits without taking over existing tasks',async()=>{
    const user=userEvent.setup(),original=member(48,config('原负责人'));
    m.team.mockResolvedValue({...team,members:[original]});m.works.mockResolvedValue([confirmed]);
    const reasons=['actual-other-native-owner','original-m14-directory-queue-wait'];
    m.admissions.mockResolvedValue(reasons.map((reason,i)=>({id:id(996+i),input:{memberId:original.id},state:'queued',reason})));
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('tab',{name:'成员'}));
    expect(await screen.findByText('已有普通或其他受管任务正在使用同一工作目录，原请求继续等待。')).toBeTruthy();
    expect(screen.getByText('同一工作目录已有更早的实际排队请求，原请求按原顺序继续等待。')).toBeTruthy();
    expect(screen.getAllByText('现有任务会按原顺序安全结束；不会抢占或自动关闭已有任务。')).toHaveLength(2);
    for(const reason of reasons)expect(screen.getByText('原宿主判定：'+reason)).toBeTruthy();
    expect(screen.getByText(/原准入待派发：2 · 本 Work 实际占用 无已登记占用/)).toBeTruthy();
    expect(screen.queryByRole('button',{name:/关闭任务|抢占|强制结束/})).toBeNull();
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
  it('sends an explicitly selected independent verification attachment with the current user draft',async()=>{
    const user=userEvent.setup();
    m.works.mockResolvedValue([]);m.create.mockResolvedValue(draft);
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    await user.click(await screen.findByRole('button',{name:'新建 Work'}));
    const form=within(screen.getByTestId('bot-work-draft'));
    fireEvent.change(form.getByLabelText('工作目标 / 标题'),{target:{value:requirement.title}});
    fireEvent.change(form.getByLabelText('需求正文（Markdown）'),{target:{value:requirement.markdown}});
    fireEvent.change(form.getByLabelText('验收条件 1'),{target:{value:requirement.acceptanceCriteria[0].description}});
    const script=new File(['A'],'private-oracle.py',{type:'text/plain'});
    Object.defineProperty(script,'arrayBuffer',{value:async()=>new Uint8Array([65]).buffer});
    await user.upload(form.getByLabelText('添加独立验证材料'),script);
    expect(await form.findByText('独立验证专用')).toBeTruthy();
    const recipe=new File(['{}'],'verification.json',{type:'application/json'});
    Object.defineProperty(recipe,'arrayBuffer',{value:async()=>new Uint8Array([123,125]).buffer});
    await user.upload(form.getByLabelText('添加验证配方'),recipe);
    expect(await form.findByText('verification.json')).toBeTruthy();
    await user.click(form.getByRole('button',{name:'保存需求草稿'}));
    await waitFor(()=>expect(m.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({requirement:expect.objectContaining({attachments:[{
      kind:'upload',access:'verification-only',name:'private-oracle.py',mime:'text/plain',base64:'QQ==',
    },{
      kind:'upload',access:'verification-recipe',name:'verification.json',mime:'application/json',base64:'e30=',
    }]})})));
    expect(m.confirm).not.toHaveBeenCalled();
  });
  it('shows the original failed preparation and the explicit same-Work continuation instead of a fresh issuance button',async()=>{
    m.works.mockResolvedValue([confirmed]);
    m.planningStatus.mockResolvedValue({state:'ready',taskId:'original-preparation',checks:[],originalTurn:{id:'original-turn',status:'failed',errorCode:'stream-interrupted'}});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText('原计划准备回合')).toBeTruthy();
    expect(screen.getByText('供应商响应流中断；原回执已保留。')).toBeTruthy();
    expect(screen.getByText(/原输入已保留，不自动重新发行/)).toBeTruthy();
    expect(screen.queryByRole('button',{name:'由负责人准备计划'})).toBeNull();
    expect(screen.getByRole('button',{name:'查看原准备任务'})).toBeTruthy();
    expect(screen.getByRole('button',{name:'回复当前工作'})).toBeTruthy();
    expect(m.startPlanning).not.toHaveBeenCalled();
  });
  it('retains unknown original preparation without suggesting a reissued request or clearing its occupancy',async()=>{
    m.works.mockResolvedValue([confirmed]);
    m.planningStatus.mockResolvedValue({state:'ready',taskId:'unknown-preparation',checks:[],originalTurn:{id:'unknown-turn',status:'unknown',errorCode:'original-executor-error'}});
    mount(<BotGroupWorkspace projectId={project.id} teamId={team.id}/>);
    expect(await screen.findByText(/原回执待核。先查看原任务/)).toBeTruthy();
    expect(screen.getByText('原执行器报错；请查看原任务和回执。')).toBeTruthy();
    expect(screen.queryByText(/若需继续，可回复/)).toBeNull();
    expect(screen.queryByRole('button',{name:'由负责人准备计划'})).toBeNull();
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
