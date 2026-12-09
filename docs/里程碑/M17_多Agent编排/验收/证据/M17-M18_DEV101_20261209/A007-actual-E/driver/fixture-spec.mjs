// Entirely new inert configuration-only A007 multi-label UI fixture.
export const identity="DEV101-A007-multitag-config-eOAgns";
export const projectName="A007 独立配置项目 eOAgns";
export const teamName="A007 三成员配置团队 eOAgns";
export const leadName="A007 本轮独立负责人 eOAgns";
export const sameName="A007 本轮同名文档候选 eOAgns";
export const primaryRole='author';
export const secondRole='summary-note';
export const newRoleText='author，summary-note';
export const officialSeedKey='ai-software-development/qa';
export const expectedRecommendation=Object.freeze({kind:'recommendation',driver:'codex',model:'gpt-6.1-sol',effort:'high'});
// Recommendations describe desired configuration, not a real account,
// qualified native driver, model offering, permission, or task grant.
const common=Object.freeze({description:'本轮独立合成标签与候选配置测试，不发任务。',avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],skills:[],soul:'仅核本轮配置身份，不执行任何业务。',scope:'仅允许本轮配置页查看，不授权读写项目文件、终端、原生工具、模型或外发。',sop:'按原配置和版本核角色标签。标签不产生业务权限；无真实准入不得执行。'});
export const leadConfig=model=>({...structuredClone(common),model,name:leadName,roleKeys:['team-lead']});
export const workerConfig=model=>({...structuredClone(common),model,name:sameName,roleKeys:[primaryRole]});
