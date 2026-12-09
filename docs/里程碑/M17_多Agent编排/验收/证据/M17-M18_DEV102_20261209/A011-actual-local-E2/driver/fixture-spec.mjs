// This use case never sends a business question or creates a Work/Task.
export const identity="DEV101-A011-B006-local-negative-E2-e0mkv0zt";
export const projectName='DEV101 E2 A011/B006 本机失败负向独立项目';
export const teamName='DEV101 E2 A011/B006 合成单成员';
export const roleName='DEV101 E2 本机负向资格显示成员';
export const roleKey="synthetic-negative-e0mkv0zt";
export const roleMarker="A011B006-INERT-e0mkv0zt";
export const model='claude-opus-5-5',effort='high';
export const negativeSentinel="A011_B006_LOCAL_FIXTURE_RAW_HTTP400_SENTINEL_e0mkv0zt";
export const safeDetail='已配置传输端返回 HTTP 400（仅响应状态，具体错误原因未核）';
export const providerName='DEV101 E2 本轮纯本机 synthetic failure provider';
export const profileName='DEV101 E2 本轮纯本机 Claude synthetic Profile';
export const def={name:roleName,role:roleKey,description:'仅显示本轮本机合成失败，不申请任何真实业务',soul:roleMarker+'：只显示原资格状态，不接工作。',scope:'仅本轮本机合成状态，禁止文件、命令、外网、真实账号和额外任务。',sop:'准确保留原未通过资格和真实状态；不要发任何业务或再次验证。'};
export const roleConfig=target=>({name:def.name,description:def.description,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[def.role],model:target,skills:[],soul:def.soul,scope:def.scope,sop:def.sop});
export const phaseOrder=Object.freeze(['locked-precondition','connectivity','qualification','closed-observation']);
export const limitsByPhase=Object.freeze({'locked-precondition':0,connectivity:1,qualification:1,'closed-observation':0});
export const totalLimit=2;
