// Private formal DEV09 B-next. Local product configuration, SQLite, files and qualification only; no provider/process/network.
import {it,expect,afterEach} from 'vitest';
import {fixture,cleanupFormal,record,sha} from './formal-b-fixture';
import {planFixture} from './formal-b-next-execution-fixture';
import {observeBotProfile,BotNativeQualification} from './native-qualification';
import {BotBudgetService} from './budget-service';
import {BotLaunchService} from './launch-service';
import {officialRoleSeeds} from './official-seeds';
import manifest from './official-role-sources.json';
import {readFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

afterEach(cleanupFormal);
type Recommendation={kind:'recommendation';driver:string;model:string;effort:string};
function catalog(recommendation:Recommendation,profileId='profile'){
 const {driver,model,effort}=recommendation,flags={offering:true,effort:true,installed:true,toolVersion:'fixture-version',available:true};
 // synthetic metadata only. No key bytes, no executable or request; readiness is not native proof.
 return {flags,source:{configs:()=>[{id:profileId,name:'Synthetic local metadata '+profileId,toolId:'fixture-tool',kind:driver,source:'provider',providerId:'fixture-provider',models:[model,'ordinary-alternate'],defaultModel:'ordinary-alternate',available:flags.available,loggedOut:false}],
 tools:()=>[{id:'fixture-tool',kind:driver,executable:'no-fixture-native-running',version:flags.toolVersion,login:'api',installed:flags.installed}],
 providers:()=>[{id:'fixture-provider',identityRevision:1,models:[{id:model,offline:!flags.offering,availability:{[driver]:'available'},[driver]:{reasoningLevels:flags.effort?[effort]:['wrong-effort']}}]}]} as any};
}
const expected=[
 ['manager','lead','codex','gpt-6.1-sol','high'],['product','product','antigravity','gemini-4-neon','medium'],['primary-architect','architect','codex','gpt-6.1-sol','high'],
 ['independent-architect','spec','claude','claude-opus-5-5','high'],['developer','developer','codex','gpt-6.2-sol','high'],['qa','tester','codex','gpt-6.1-sol','high']
] as const;
it('B054 B055 B056 B057 B058 B070 actual six official immutable roles match exact approved source and target, missing profile blocks; configured offering only is not native proof',()=>{
 const f=fixture({installMethods:true}),{packages,seed,teamTemplate}=f.install(),team=f.select('p-a',teamTemplate);
 expect(team.members).toHaveLength(6);expect(f.bots.listTemplates()).toHaveLength(6);expect(f.teams.listTeamTemplates()).toHaveLength(1);expect(team.members.filter(m=>m.revision.config.roleKeys.includes('developer'))).toHaveLength(1);
 const base=join(process.env.WY_FORMAL_B_ROOT!,'source','docs','里程碑','M18_Bots数字员工','技研','D41-E_六岗配置候选'),common=readFileSync(join(base,'common.md'),'utf8');expect(sha(common)).toBe((manifest.files as any)['common.md']);
 const observations=[];
 for(const [key,role,driver,model,effort] of expected){
  const member=team.members.find(m=>m.revision.config.roleKeys.includes(role))!,config=member.revision.config;
  expect(config.model).toEqual({kind:'recommendation',driver,model,effort});
  const roleSource=officialRoleSeeds.find(r=>r.key===key)!;expect(config.skills.map(s=>s.kind==='catalog'?s.capabilityId:null)).toEqual(roleSource.skills.map(k=>f.methods.officialId(k)));
  const expectedParts=Object.fromEntries(['SOUL','Scope','SOP'].map(n=>{const rel='roles/'+key+'/'+n+'.md',body=readFileSync(join(base,rel),'utf8');expect(sha(body)).toBe((manifest.files as any)[rel]);return [n,body];}));
  expect(config.soul).toBe(expectedParts.SOUL);expect(config.scope).toBe(expectedParts.Scope);expect(config.sop).toBe(expectedParts.SOP+'\n\n## 共通执行规则（R0.3 冻结原文）\n\n'+common);
  const methods=config.skills.map(s=>{expect(s.kind).toBe('catalog');const status=f.methods.status((s as any).capabilityId)!;const p=f.methods.read(status.id,status.packageDigest,false);for(const file of p.files)expect(sha(file.bytes)).toBe(status.files[file.name]);expect(p.files.some(f=>f.name==='CHECKS.md')).toBe(true);return {id:p.id,version:p.version,digest:p.packageDigest,files:p.files.map(f=>({name:f.name,sha256:f.sha256}))};});
  const recommendation=config.model as Recommendation,cat=catalog(recommendation,'ordinary-fixture'),target={kind:'profile',profileId:'ordinary-fixture',model,effort} as const;
  const unbound=observeBotProfile(cat.source,config.model);expect(unbound.ready).toBe(false);const ready=observeBotProfile(cat.source,target);expect(ready.ready).toBe(true);expect((ready as any).detail).toContain('尚需实际原生证明');
  cat.flags.offering=false;const offline=observeBotProfile(cat.source,target);expect(offline.ready).toBe(false);cat.flags.offering=true;
  cat.flags.effort=false;const wrongEffort=observeBotProfile(cat.source,target);expect(wrongEffort.ready).toBe(false);cat.flags.effort=true;
  cat.flags.installed=false;const absentDriver=observeBotProfile(cat.source,target);expect(absentDriver.ready).toBe(false);cat.flags.installed=true;
  const wrongProfile=observeBotProfile(cat.source,{...target,profileId:'not-a-configured-profile'});expect(wrongProfile.ready).toBe(false);
  const wrongModel=observeBotProfile(cat.source,{...target,model:'not-the-approved-offering'});expect(wrongModel.ready).toBe(false);
  observations.push({role,key,target:config.model,instanceId:member.id,revision:member.revision.id,roleSources:{soul:sha(config.soul),scope:sha(config.scope),sop:sha(config.sop),common:sha(common)},methods,unbound,configuredMetadataOnly:ready,offline,wrongEffort,absentDriver,wrongProfile,wrongModel});
 }
 expect(f.count('capability_runs')).toBe(0);expect(f.count('agent_tasks')).toBe(0);expect(f.works.listWorks({projectId:team.projectId,teamId:team.id})).toHaveLength(0);
 record('B054-B058-B070-exact-official-roles-local',{seed,teamTemplate:teamTemplate.id,team:team.id,observations,actualPackages:packages.length,counts:{tasks:f.count('agent_tasks'),runs:f.count('capability_runs')},boundary:'approved role bytes and metadata catalog observations only, fixture provider/catalog not actual available remote model, permission or independent quality'});
});
it('B055 B056 explicit alternative product and second developer keep stable independent roles, no automatic fallback or additional official seat',()=>{
 const f=fixture({installMethods:true}),{teamTemplate}=f.install(),a=f.select('p-a',teamTemplate),b=f.select('p-b',teamTemplate),pm=f.teamMember(a,'product'),dev=f.teamMember(a,'developer'),foreign=f.teamMember(b,'developer');
 const original=pm.revision.config.model,explicit={kind:'profile' as const,profileId:'fixture-profile-2',model:'claude-opus-5-5',effort:'high'};
 expect(observeBotProfile(catalog({kind:'recommendation',driver:'claude',model:explicit.model,effort:explicit.effort},explicit.profileId).source,original).ready).toBe(false);
 const updated=f.teams.updateMember({projectId:a.projectId,teamId:a.id,instanceId:pm.id,expectedRevisionId:pm.revision.id,config:{...pm.revision.config,model:explicit},review:pm.revision.review});
 expect(f.teams.getMember(f.memberScope(a,pm)).revision.id).not.toBe(pm.revision.id);expect(f.teams.getMember(f.memberScope(a,pm)).revision.config.model).toEqual(explicit);
 expect(f.teams.listMemberHistory(f.memberScope(a,pm)).find(v=>v.id===pm.revision.id)?.config.model).toEqual(original);
 expect(f.teamMember(f.teams.getTeam({projectId:b.projectId,teamId:b.id}),'product').revision.config.model).toEqual(original);
 const current=f.teams.getTeam({projectId:a.projectId,teamId:a.id}),newTeam=f.teams.addMember({projectId:a.projectId,teamId:a.id,expectedTeamRevision:current.configRevision,templateId:dev.templateId,templateRevisionId:dev.revision.sourceTemplateRevisionId});
 const devs=newTeam.members.filter(m=>m.revision.config.roleKeys.includes('developer'));expect(devs).toHaveLength(2);expect(new Set(devs.map(m=>m.id)).size).toBe(2);expect(devs.every(m=>m.id!==foreign.id)).toBe(true);
 expect(teamTemplate.revision.config.slots).toHaveLength(6);expect(f.teams.getTeamTemplate({templateId:teamTemplate.id}).revision.id).toBe(teamTemplate.revision.id);expect(f.teams.listTeamTemplates()).toHaveLength(1);
 expect(f.count('agent_tasks')).toBe(0);expect(f.count('capability_runs')).toBe(0);
 record('B055-B056-explicit-alternate-and-developer-instance',{old:pm.revision,updated,teamA:a.id,teamB:b.id,devs,foreignDev:foreign.id,originalOfficialSlots:teamTemplate.revision.config.slots,boundary:'explicit project configuration only; provider proof, actual separate native write/self-test and worktree not launched'});
});
it('B060 B061 selected actual method package, repaired missing required attached file and optional no method remain separate preflight facts without a Run',()=>{
 const f=planFixture({officialMethod:true}),m=f.methodStore!,methodId=m.officialId('grilling'),pkg=m.status(methodId)!;
 const {source:agents}=catalog({kind:'recommendation',driver:'codex',model:'sample',effort:'high'});
 const budget=new BotBudgetService(f.works),q=new BotNativeQualification({agents,registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})},methods:m,plans:f.plans,budget});
 const launch=new BotLaunchService(f.works,f.teams,q.launch);
 const wanted=f.task('one',f.author,{methods:[{capabilityId:methodId,packageDigest:pkg.packageDigest,reason:'真正需要完整方法，包括支持文件'}]});
 const good=f.submit(f.doc([wanted]));expect(good.state).toBe('validated');
 const input=f.launchInput(good),before=launch.prepareWork(input);expect(before.state).toBe('rejected');expect(before.run).toBeNull();
 const methods=(receipt:any)=>receipt.checks.find((c:any)=>c.key==='required-methods');
 expect(methods(before).state).toBe('blocked');expect(methods(before).actual).toContain('原生完整加载');
 const proof=m.read(methodId,pkg.packageDigest,false),support=join(proof.root,'CHECKS.md');expect(support.startsWith(f.root+'/')).toBe(true);const originalBytes=readFileSync(support);
 const missingKey=randomUUID();let missing:any;
 renameSync(support,support+'.retained-private-fixture');try{
  expect(m.status(methodId)?.available).toBe(false);
  missing=launch.prepareWork({...input,clientRequestId:missingKey,previousRejectedReceiptId:before.receipt!.id});expect(missing.state).toBe('rejected');expect(methods(missing).state).toBe('blocked');expect(methods(missing).actual).toContain('不可用');expect(missing.run).toBeNull();expect(f.count('bot_work_runs')).toBe(0);
 }finally{renameSync(support+'.retained-private-fixture',support);}
 expect(sha(readFileSync(support))).toBe(sha(originalBytes));expect(m.status(methodId)?.available).toBe(true);
 const repaired=launch.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:missing.receipt.id});expect(repaired.state).toBe('rejected');expect(methods(repaired).actual).toContain('原生完整加载');expect(repaired.run).toBeNull();
 const noMethod=f.submit(f.doc([f.task('one')],{baseRevisionId:good.id,revisionReason:'独立不需要该方法的真实范围'}));expect(noMethod.state).toBe('validated');
 const optional=launch.prepareWork({...f.launchInput(noMethod),previousRejectedReceiptId:repaired.receipt!.id});expect(optional.state).toBe('rejected');expect(methods(optional).state).toBe('not-required');expect(optional.run).toBeNull();expect(f.count('bot_work_runs')).toBe(0);
 record('B060-B061-actual-package-preflight-repair',{package:{id:methodId,digest:pkg.packageDigest,files:proof.files.map(f=>({name:f.name,digest:f.sha256}))},before,missing,repaired,optional,originalSupportSha:sha(originalBytes),oldReceipt:launch.getLaunchReceipt({...f.originScope,clientRequestId:input.clientRequestId}),boundary:'real package read/hash, private missing attached doc and restored exact bytes, no script execution and no actual native authority. No production repair bypass'});
});
