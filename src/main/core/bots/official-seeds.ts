import { createHash } from 'node:crypto';
import type { BotConfigurationService } from './configuration-service';
import type { BotTeamService } from './team-service';
import type { OfficialBotMethods,PreparedOfficialMethodInstallation } from './official-methods';
import type { BotConfigInput } from '@shared/bot-config';
import { botSeedId } from './seed-id';
import manifest from './official-role-sources.json';

// The reviewed R0.3 originals are a build-time asset, not a second edited
// copy or a runtime dependency on an external checkout.
const sources=import.meta.glob('@root/docs/里程碑/M18_Bots数字员工/技研/D41-E_六岗配置候选/{roles/*/*.md,common.md}',{query:'?raw',import:'default',eager:true}) as Record<string,string>;
const sha=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const find=(relative:string)=>{
  const matches=Object.entries(sources).filter(([path])=>path.endsWith('/D41-E_六岗配置候选/'+relative));
  if(matches.length!==1)throw new Error('官方角色唯一冻结源缺失：'+relative);
  const expected=(manifest.files as Record<string,string>)[relative];
  if(!expected||sha(matches[0][1])!==expected)throw new Error('官方角色冻结源摘要不符：'+relative);
  return matches[0][1];
};
type Recommendation=Extract<BotConfigInput['model'],{kind:'recommendation'}>;
const profile=(driver:Recommendation['driver'],model:string,effort:string):Recommendation=>({kind:'recommendation',driver,model,effort});
type RoleSeed={key:string;roleKey:string;name:string;description:string;color:string;model:Recommendation;skills:string[];workTypes:string[]};
export const officialRoleSeeds:readonly RoleSeed[]=[
  {key:'manager',roleKey:'lead',name:'研发经理',description:'团队管理与最终交付；澄清范围、制定计划与协调异常。',color:'#167d68',model:profile('codex','gpt-6.1-sol','high'),
    skills:['grilling','to-spec','to-tickets','principle-sequence-verifiable-units','principle-prove-it-works','retro','principle-encode-lessons-in-structure'],workTypes:['项目协调','功能开发','普通 Bug 修复']},
  {key:'product',roleKey:'product',name:'产品经理',description:'业务需求、设计及验收口径；核 QA 业务覆盖。',color:'#a16207',model:profile('antigravity','gemini-4-neon','medium'),
    skills:['grilling','domain-modeling','product-requirements-writing','prototype','statechart','principle-test-behavior-not-implementation'],workTypes:['需求分析','产品设计']},
  {key:'primary-architect',roleKey:'architect',name:'主架构师',description:'技术调研、实际方案验证与设计；参与时必须绑定独立架构师。',color:'#2563a6',model:profile('codex','gpt-6.1-sol','high'),
    skills:['research','architect','principle-boundary-discipline','blast-radius','principle-prove-it-works','how','why','figure-it-out','statechart'],workTypes:['技术调研','技术方案']},
  {key:'independent-architect',roleKey:'spec',name:'独立架构师',description:'同一责任者独立评审设计及实现的工程 / 业务两维。',color:'#7657a5',model:profile('claude','claude-opus-5-5','high'),
    skills:['code-review','interrogate','principle-boundary-discipline','blast-radius','how','research','domain-modeling','statechart','principle-test-behavior-not-implementation','principle-prove-it-works'],workTypes:['技术评审','实现评审']},
  {key:'developer',roleKey:'developer',name:'研发工程师',description:'获准实现、作者自测、普通功能缺陷修复。',color:'#277f86',model:profile('codex','gpt-6.2-sol','high'),
    skills:['implement','tdd','principle-prove-it-works','diagnosing-bugs','principle-fix-root-causes','blast-radius','principle-boundary-discipline','how'],workTypes:['功能开发','普通 Bug 修复']},
  {key:'qa',roleKey:'tester',name:'测试工程师（QA）',description:'独立用例、软件行为测试、缺陷复现与复测；产品经理核业务覆盖。',color:'#b4557c',model:profile('codex','gpt-6.1-sol','high'),
    skills:['principle-test-behavior-not-implementation','principle-prove-it-works','diagnosing-bugs','statechart','blast-radius','how','domain-modeling','create-verification-skill','maintain-verification-skill'],workTypes:['测试设计','测试验收','普通 Bug 修复']},
];
const seedKey=(role:string)=>'ai-software-development/'+role;
const slot=(role:string)=>botSeedId('official-slot',seedKey(role));

export function installOfficialBotDistribution(bots:BotConfigurationService,teams:BotTeamService,methods:OfficialBotMethods){
  return installRoleSet(bots,teams,{methods,prepared:methods.prepareInstallation()});
}

// No profiles, providers, credentials, permission grants, projects, member
// instances, or native turns are created during installation.
export function installOfficialBotSeeds(bots:BotConfigurationService,teams:BotTeamService){
  return installRoleSet(bots,teams);
}
function installRoleSet(bots:BotConfigurationService,teams:BotTeamService,distribution?:{methods:OfficialBotMethods;prepared:PreparedOfficialMethodInstallation}){
  const common=find('common.md'),sourceDigests:Record<string,string>={'common.md':sha(common)};
  const requiredTypes=[...new Set(officialRoleSeeds.flatMap(r=>r.workTypes))],types=requiredTypes.map(name=>bots.planSeedWorkType(name)),typeByName=new Map(types.map(t=>[t.name,t.id]));
  const sources=officialRoleSeeds.map(role=>{
    const read=(part:string)=>{const key='roles/'+role.key+'/'+part+'.md',body=find(key);sourceDigests[key]=sha(body);return body;};
    const config:BotConfigInput={name:role.name,description:role.description,avatar:{kind:'initials',color:role.color},roleKeys:[role.roleKey],
      workTypeIds:role.workTypes.map(name=>typeByName.get(name)!),model:role.model,
      // Only the actual shipped, registered methods may become catalog
      // bindings. Their native loading, permission and usage are separate.
      skills:role.skills.map(methodKey=>distribution?{kind:'catalog',capabilityId:distribution.methods.officialId(methodKey)}:{kind:'recommendation',methodKey}),
      soul:read('SOUL'),scope:read('Scope'),sop:read('SOP')+'\n\n## 共通执行规则（R0.3 冻结原文）\n\n'+common};
    return {seedKey:seedKey(role.key),config};
  });
  return bots.installOfficialSet({types,templates:sources,methods:distribution?.prepared},(registered,methods)=>{
  const templates=registered.map((template,i)=>({role:officialRoleSeeds[i],template}));
  const bugType=typeByName.get('普通 Bug 修复')!;
  const config={name:'AI 软件研发团队',description:'六岗研发团队：按需参与、独立复核、真实测试与交付。',leadSlotId:slot('manager'),
    slots:templates.map(({role,template})=>({slotId:slot(role.key),templateId:template.id,templateRevisionId:template.revision.id})),
    officialDefaults:{memberReviews:[{authorSlotId:slot('primary-architect'),reviewerSlotId:slot('independent-architect'),reviewerLabel:'独立架构师'}],checks:[
      {id:botSeedId('official-rule','implementation-review'),name:'实现独立评审',template:'implementation',reviewerSlotId:slot('independent-architect'),reviewerLabel:'独立架构师',
        kind:'review',dimensions:['技术/工程','业务/规格'],independentOf:['author','tester'],condition:'non-ordinary-bug',deferForWorkTypeId:bugType},
      {id:botSeedId('official-rule','qa-coverage'),name:'QA 用例业务覆盖',template:'test-cases',reviewerSlotId:slot('product'),reviewerLabel:'产品经理',
        kind:'coverage',dimensions:['业务覆盖','验收预期'],independentOf:['author'],condition:'always',deferForWorkTypeId:null},
      {id:botSeedId('official-rule','qa-execution'),name:'当前实现实际测试',template:'implementation',reviewerSlotId:slot('qa'),reviewerLabel:'测试工程师（QA）',
        kind:'test',dimensions:['实际验收'],waitForKinds:['review','coverage'],independentOf:['author','reviewer'],condition:'always',deferForWorkTypeId:null},
    ]}};
  const prior=bots.sqlite.prepare('SELECT current_revision_id FROM bot_team_templates WHERE id=?').get(botSeedId('team-template','ai-software-development')) as {current_revision_id:string|null}|undefined;
  const officialTeam=teams.ensureOfficialTeamTemplate('ai-software-development',config);
  if(prior?.current_revision_id&&prior.current_revision_id!==officialTeam.revision.id&&methods?.some(m=>!m.available))
    throw Error('官方团队升级缺完整方法包，保留原团队版本');
  return {sourceRevision:manifest.source,sourceDigests,templateIds:templates.map(t=>t.template.id),teamTemplateId:officialTeam.id};
  });
}
