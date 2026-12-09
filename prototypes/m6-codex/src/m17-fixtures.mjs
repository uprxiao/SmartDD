// P0.6: all identities, Skills, versions, projects and outcomes below are fictional fixtures.
export const baseRoles = [
  {id:'lead', name:'调度员', skills:''},
  {id:'architect', name:'技术研究 / 架构', skills:''},
  {id:'developer', name:'研发工程师', skills:''},
  {id:'tester', name:'测试 / 验收', skills:''},
  {id:'standard', name:'工程规范评审', skills:''},
  {id:'spec', name:'规格 / 架构评审', skills:''}
];
const profiles = [
  {id:'gemini-demo', name:'Antigravity · 演示账号', trustedRead:false, revision:'demo-1', models:[{id:'gemini-demo-v1',label:'Gemini（示例）',identity:'demo-gemini',efforts:['standard'],defaultEffort:'standard'}]},
  {id:'claude-demo', name:'Claude Code · 演示账号', trustedRead:false, revision:'demo-1', models:[{id:'opus-demo-v1',label:'Claude Opus（示例）',identity:'demo-opus',efforts:['low','medium','high'],defaultEffort:'high'}]},
  {id:'coding-demo', name:'Coding Provider · 演示账号', trustedRead:false, revision:'demo-1', models:[{id:'deepseek-demo-v1',label:'DeepSeek（示例）',identity:'demo-deepseek',efforts:['standard'],defaultEffort:'standard'},{id:'glm-demo-v1',label:'GLM（示例）',identity:'demo-glm',efforts:['standard'],defaultEffort:'standard'}]},
  {id:'codex-demo', name:'Codex Provider · 演示账号', trustedRead:true, revision:'demo-1', models:[{id:'gpt-demo-v1',label:'GPT（示例）',identity:'demo-gpt',efforts:['low','medium','high','max'],defaultEffort:'high'}]}
];
export const inventories = {
  full:{label:'多种 Agent（合成）',profiles},
  single:{label:'只有 Codex（合成）',profiles:[profiles[3]]},
  singleTier:{label:'只有一个模型及一个档位（合成）',profiles:[{...profiles[3],models:profiles[3].models.map(m=>({...m,efforts:['standard'],defaultEffort:'standard'}))}]},
  unknownTier:{label:'只有一个模型，档位不可证（合成）',profiles:[{...profiles[3],models:profiles[3].models.map(m=>({...m,efforts:[],defaultEffort:null}))}]},
  unknown:{label:'包含不透明路由（合成）',profiles:profiles.map(p=>p.id==='claude-demo'?{...p,models:p.models.map(m=>({...m,identity:null}))}:p)},
  none:{label:'没有可用 Agent（合成）',profiles:[]}
};
export const projectSkills=['project-rules'];
export const officialMethods=['grilling','domain-modeling','research','to-spec','to-tickets','implement','tdd','code-review','architect','principle-prove-it-works','principle-test-behavior-not-implementation','principle-boundary-discipline','create-verification-skill','prototype','diagnosing-bugs','interrogate','blast-radius','statechart','figure-it-out','how','why','retro','maintain-verification-skill','principle-sequence-verifiable-units','principle-fix-root-causes','principle-encode-lessons-in-structure'];
export const fixtureSkills = new Set(['project-rules','technical-writing','product-requirements-writing','docs','review-checklist','git-worktree','integration-check','test-evidence','project-verification',...officialMethods, ...baseRoles.flatMap(r=>r.skills.split(' · '))]);
const member=(id,name,roleIds,profileId,modelId,skills='')=>({id,name,roleIds,profileId,modelId,skills});
export function defaultTeam(){
  return {id:'team-development',name:'软件研发团队',members:[
    member('member-lead','调度员',['lead'],'gemini-demo','gemini-demo-v1'),
    member('member-architect','架构师',['architect'],'claude-demo','opus-demo-v1'),
    member('member-developer','研发 · DeepSeek',['developer'],'coding-demo','deepseek-demo-v1'),
    member('member-developer-glm','研发 · GLM',['developer'],'coding-demo','glm-demo-v1'),
    member('member-developer-codex','研发 · Codex',['developer'],'codex-demo','gpt-demo-v1'),
    member('member-tester','测试工程师',['tester'],'codex-demo','gpt-demo-v1'),
    member('member-standard','工程规范评审',['standard'],'claude-demo','opus-demo-v1'),
    member('member-spec','规格评审',['spec'],'codex-demo','gpt-demo-v1')
  ],defaults:{lead:'member-lead',architect:'member-architect',developer:'member-developer',tester:'member-tester',standard:'member-standard',spec:'member-spec'}};
}
export const kinds={work:'专业工作',decision:'人工决策',review:'独立评审',group:'动态任务组',integrate:'成果集成',quality:'宿主质量关卡',delivery:'交付与复盘'};
export const workerKinds=new Set(['work','review','integrate','delivery']);
export const requiresRole=n=>workerKinds.has(n.kind)||n.kind==='group';
export const blankNode=(id,fields={})=>({
  id,name:'',kind:'work',roleId:'lead',deps:[],instructions:'',acceptance:'',skills:'',optionalSkills:'',outputArtifact:'',
  access:'write',strictRead:false,workspace:'worktree',target:'inputs',
  ...fields
});
const node=(id,name,roleId,deps,fields={})=>blankNode(id,{name,roleId,deps,...fields});
export const templates=[{
  id:'feature',rev:'v5（P0.7）',revisionNumber:5,name:'完整需求研发',desc:'官方候选：按阶段搭配专业方法、封存产物，按实际需求展开 Ticket；集成后独立验收。',tag:'软件工程',
  goal:'为演示订单列表增加状态筛选、批量审核与导出功能，保持原分页行为。',
  outputs:'确认需求与术语、调研、设计/ADR、冻结规格、封存 Ticket 计划、集成版本、测试及评审证据',
  starts:['clarify'],ends:['deliver'],
  nodes:[
    node('clarify','澄清与领域建模','lead',[],{skills:'grilling · domain-modeling',outputArtifact:'需求澄清与术语草案',instructions:'主方法澄清真实歧义，辅助同步术语和决策；同一会话整理范围与验收示例。',acceptance:'待确认范围、术语表、决策与验收示例'}),
    node('align','需求对齐','lead',['clarify'],{kind:'decision',outputArtifact:'确认需求',instructions:'确认本次业务范围及验收条件；已有确认无需重复询问。',acceptance:'范围确认记录'}),
    node('research','技术调研','architect',['align'],{skills:'research',optionalSkills:'how · why',outputArtifact:'调研证据',access:'read',workspace:'shared',instructions:'梳理现有普通功能及依赖，记录来源、限制和验证。',acceptance:'调研记录'}),
    node('design','架构设计','architect',['research','align'],{skills:'architect · principle-boundary-discipline',optionalSkills:'prototype · statechart · figure-it-out · blast-radius',outputArtifact:'架构与ADR',instructions:'比较候选、设计领域和接口边界、权限及恢复，关注既有行为。',acceptance:'架构、取舍与验证路径'}),
    node('design-review','独立架构评审','spec',['design','research','align'],{kind:'review',targetProducerId:'design',skills:'code-review · principle-boundary-discipline',optionalSkills:'interrogate',outputArtifact:'设计评审收据',access:'read',strictRead:true,workspace:'shared',instructions:'独立核对设计与约束。',acceptance:'设计评审记录'}),
    node('spec','冻结规格','lead',['design-review','align','design'],{skills:'to-spec',outputArtifact:'冻结规格',instructions:'形成需求、行为边界、测试接缝与验收映射。',acceptance:'可核对的已评审规格'}),
    node('ticket-plan','任务拆解','lead',['spec'],{skills:'to-tickets',optionalSkills:'principle-sequence-verifiable-units',outputArtifact:'候选Ticket计划',instructions:'按冻结规格提出可纵切验收的研发任务及依赖。',acceptance:'结构化任务计划草案'}),
    node('build','研发任务组','developer',['ticket-plan','spec'],{kind:'group',examplePlans:{
      single:[{id:'T1',name:'完成研发切片',instructions:'实现已确认的完整普通功能需求。',acceptance:'可核对的代码与回归记录',deps:[],memberId:''}],
      multi:[{id:'T1',name:'后端接口',instructions:'实现筛选与批量审核相关后端接口。',acceptance:'接口成果版本及回归记录',deps:[],memberId:''},
        {id:'T2',name:'前端页面',instructions:'实现列表交互和导出入口。',acceptance:'页面成果版本及验证记录',deps:[]},
        {id:'T3',name:'前后端联调',instructions:'根据 T1、T2 的确定成果完成联调。',acceptance:'联调成果版本与说明',deps:['T1','T2'],memberId:''}]},skills:'implement · tdd',optionalSkills:'diagnosing-bugs · blast-radius · principle-fix-root-causes',outputArtifact:'研发组成果',ticketArtifact:'Ticket成果',instructions:'按确认单据实施；主方法管切片，辅助方法做红绿回归；不自评冒充独立评审。',acceptance:'所有必要 Ticket 的当前代码版本与测试记录齐全。'}),
    node('test-plan','准备用例','tester',['spec'],{verificationPrep:true,skills:'principle-test-behavior-not-implementation',optionalSkills:'create-verification-skill · maintain-verification-skill',outputArtifact:'行为用例与验证入口',instructions:'从同一规格生成独立行为用例；项目验证缺失或漂移时准备候选。',acceptance:'用例清单与项目验证就绪'}),
    node('integrate','成果集成','lead',['build','test-plan'],{kind:'integrate',workspace:'shared',optionalSkills:'principle-sequence-verifiable-units',outputArtifact:'集成版本',instructions:'只在本次专属集成工作树汇合。',acceptance:'已集成、冲突关闭的确定版本'}),
    node('verify','独立测试验收','tester',['integrate','test-plan','spec'],{target:'integration',evidenceKind:'test',requiresVerification:true,skills:'project-verification · principle-prove-it-works',outputArtifact:'真实测试凭据（演示）',instructions:'基于固定集成版本使用项目验证入口，由宿主核对实际执行证据。',acceptance:'测试与回归证据'}),
    node('standards','工程规范评审','standard',['integrate','spec'],{kind:'review',target:'integration',skills:'code-review · principle-boundary-discipline',optionalSkills:'interrogate',outputArtifact:'工程评审收据',access:'read',workspace:'shared',instructions:'独立核对规范及实现。',acceptance:'规范评审意见'}),
    node('spec-review','需求一致性评审','spec',['integrate','spec'],{kind:'review',target:'integration',skills:'code-review · principle-boundary-discipline',optionalSkills:'interrogate',outputArtifact:'规格评审收据',access:'read',strictRead:true,workspace:'shared',instructions:'独立核对冻结需求及实现。',acceptance:'规格评审意见'}),
    node('quality','宿主质量关卡',null,['verify','standards','spec-review'],{kind:'quality',target:'integration',outputArtifact:'质量关卡收据',acceptance:'当前集成版本、必要评审和测试证据均通过',gate:{policy:'independent-sessions',distinctMembers:true,reviewIds:['standards','spec-review'],testIds:['verify']}}),
    node('deliver','交付与复盘','lead',['quality','integrate','verify','standards','spec-review'],{kind:'delivery',target:'integration',optionalSkills:'retro · principle-encode-lessons-in-structure',outputArtifact:'交付与复盘报告',access:'read',workspace:'shared',instructions:'汇总当前集成版本与证据，交给用户决定后续合并。',acceptance:'合成交付报告（不自动合并或发布）'})
  ]

}];

const ticket=(id,name,instructions,acceptance,deps=[],memberId='')=>({id,name,instructions,acceptance,deps,memberId});
export function sampleTickets(group,shape,configuration){
  const first=configuration.nodeBindings[group.id]?.binding?.memberId??configuration.roleBindings[group.roleId]?.memberId;
  // Explicit suggestions are part of the fictional plan, not silent failover.
  const candidates=configuration.members.filter(m=>m.roleIds.includes(group.roleId)&&m.binding);
  const second=candidates.find(m=>m.id!==first)?.id??'';
  const example=group.examplePlans?.[shape];
  // Example data belongs to the definition; runtime never infers a business domain from node ID or role.
  const list=example?.length?example.map((t,i)=>({...structuredClone(t),memberId:t.memberId??(i===1?second:'')})):
    [ticket('T1',group.name+' · 任务 1',group.instructions||'完成已确认的本节点任务。',group.acceptance||'可核对的节点成果')];
  return list.map(t=>({...t,roleId:group.roleId}));
}
export const demoLimits={maxWorkers:4,maxTickets:6,maxRetries:1,maxRework:1};
