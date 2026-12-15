import { randomUUID } from 'node:crypto';
import { mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { IpcMain, IpcMainInvokeEvent } from 'electron';
import Database from 'better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { registerRPCRouter } from '@shared/ipc/rpc';
import { runBundledMigrations } from '../../db/migrations';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { createBotConfigurationController } from './controller';
import { createBotTeamController } from './team-controller';
import type { BotConfigInput } from '@shared/bot-config';

const roots:string[]=[];const dbs:Database.Database[]=[];
afterEach(()=>{
  for(const db of dbs.splice(0))if(db.open)db.close();
  for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});
});
const time=1796648100000;
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'wy-bot-team-'));roots.push(root);
  const db=new Database(join(root,'team.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p-a','A',1,2),('p-b','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Fixture config','codex',1,2);");
  const bots=new BotConfigurationService(db,join(root,'content'),{now:()=>time}),teams=new BotTeamService(bots,()=>time);
  const type=bots.createWorkType({name:'document'});
  const config:BotConfigInput={
    name:'通用作者',description:'处理确认的资料',avatar:{kind:'initials',color:'#556677'},
    workTypeIds:[type.id],roleKeys:['author'],model:{kind:'profile',profileId:'profile',model:'test',effort:'high'},skills:[],
    soul:'身份规则',scope:'仅已批准文件',sop:'先检查证据',
  };
  const a=bots.createTemplate({config});
  const b=bots.createTemplate({config:{...config,name:'独立复核者',roleKeys:['reviewer']}});
  const slots=[{slotId:randomUUID(),templateId:a.id,templateRevisionId:a.revision.id},{slotId:randomUUID(),templateId:b.id,templateRevisionId:b.revision.id},{slotId:randomUUID(),templateId:a.id,templateRevisionId:a.revision.id}];
  const template=teams.createTeamTemplate({config:{name:'自建团队',description:'明确选择',slots,leadSlotId:slots[0].slotId}});
  const make=(projectId:string,selected=slots.slice(0,2))=>teams.createTeam({projectId,name:'项目团队',source:{kind:'template',templateId:template.id,revisionId:template.revision.id,selectedSlotIds:selected.map(s=>s.slotId),leadSlotId:selected[0].slotId}});
  return {root,db,bots,teams,type,a,b,slots,template,config,make};
}
const count=(db:Database.Database,table:'bot_teams'|'bot_instances'|'bot_instance_revisions'|'bot_rule_revisions'|'tasks'|'bot_content_objects')=>db.prepare('SELECT COUNT(*) FROM '+table).pluck().get();
function bySlot(team:ReturnType<BotTeamService['getTeam']>,slotId:string){
  const member=team.members.find(row=>row.sourceSlotId===slotId);
  if(!member)throw new Error('测试成员缺失');return member;
}
describe('M18 DEV-01b project team configuration',()=>{
  it('B008/B009/B013: checked slots instantiate exactly once per project, choose an explicit lead, independent identity across projects',()=>{
    const f=fixture();
    expect(()=>f.teams.createTeamTemplate({config:{name:'x',description:'',slots:f.slots,leadSlotId:randomUUID()}})).toThrow('负责人');
    const ta=f.make('p-a'),tb=f.make('p-b',[f.slots[0],f.slots[2]]);
    const a=bySlot(ta,f.slots[0].slotId),second=bySlot(tb,f.slots[2].slotId);
    expect(ta.members).toHaveLength(2);expect(tb.members).toHaveLength(2);expect(ta.leadInstanceId).toBe(a.id);
    expect(tb.leadInstanceId).toBe(bySlot(tb,f.slots[0].slotId).id);
    expect(ta.id).not.toBe(tb.id);expect(ta.groupId).not.toBe(tb.groupId);
    expect(a.id).not.toBe(bySlot(tb,f.slots[0].slotId).id);
    expect(second.templateId).toBe(a.templateId);expect(second.id).not.toBe(a.id);
    expect(()=>f.make('p-a')).toThrow('已有有效团队');
    expect(()=>f.teams.getTeam({projectId:'p-b',teamId:ta.id})).toThrow('归属不符');
    expect(()=>f.teams.getMember({projectId:'p-a',teamId:ta.id,instanceId:second.id})).toThrow('归属不符');
    expect(f.teams.listTeams({projectId:'p-a'}).map(row=>row.id)).toEqual([ta.id]);
    expect(count(f.db,'tasks')).toBe(0);
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
  });

  it('B008/B014/B015: team-template CAS/no-op, history, archived source cannot instantiate; no project identifiers in template input',()=>{
    const f=fixture(),template=f.template;
    expect(()=>f.teams.createTeamTemplate({config:{...template.revision.config,projectId:'p-a'}})).toThrow();
    const next=f.teams.updateTeamTemplate({templateId:template.id,expectedRevisionId:template.revision.id,config:{...template.revision.config,name:'第二版本'}});
    expect(next.revision.number).toBe(2);
    expect(f.teams.updateTeamTemplate({templateId:next.id,expectedRevisionId:next.revision.id,config:next.revision.config})).toEqual(next);
    expect(()=>f.teams.updateTeamTemplate({templateId:next.id,expectedRevisionId:template.revision.id,config:template.revision.config})).toThrow('变化');
    expect(f.teams.listTeamTemplateHistory({templateId:next.id}).map(v=>v.config.name)).toEqual(['第二版本','自建团队']);
    expect(()=>f.make('p-a')).toThrow('版本已变化');
    f.teams.setTeamTemplateArchived({templateId:next.id,expectedRevisionId:next.revision.id,expectedState:'active',archived:true});
    expect(f.teams.listTeamTemplates()).toEqual([]);
    expect(()=>f.make('p-a')).toThrow('归档');
    expect(count(f.db,'bot_teams')).toBe(0);
  });

  it('B009/B010: member additions are explicit, generation compare-and-swap and stable source versions',()=>{
    const f=fixture();const team=f.make('p-a');
    const next=f.teams.addMember({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,templateId:f.a.id,templateRevisionId:f.a.revision.id});
    expect(next.members).toHaveLength(3);
    const added=next.members.find(m=>m.sourceSlotId===null);
    expect(added?.templateId).toBe(f.a.id);expect(added?.revision.sourceTemplateRevisionId).toBe(f.a.revision.id);
    expect(next.leadInstanceId).toBe(team.leadInstanceId);
    expect(()=>f.teams.addMember({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,templateId:f.a.id,templateRevisionId:f.a.revision.id})).toThrow('已变化');
    expect(f.teams.getTeam({projectId:team.projectId,teamId:team.id})).toEqual(next);
  });

  it('B011/B012/B016: distinct reviewers are actual same-team members; disable retains invalid binding and prevents reuse until fixed',()=>{
    const f=fixture();const team=f.make('p-a'),other=f.make('p-b');
    const a=bySlot(team,f.slots[0].slotId),b=bySlot(team,f.slots[1].slotId),foreign=other.members[0];
    const input={projectId:team.projectId,teamId:team.id,instanceId:a.id,expectedRevisionId:a.revision.id,config:a.revision.config};
    expect(()=>f.teams.updateMember({...input,review:{kind:'required',reviewerInstanceId:a.id}})).toThrow('不能是本人');
    expect(()=>f.teams.updateMember({...input,review:{kind:'required',reviewerInstanceId:foreign.id}})).toThrow('归属不符');
    const edited=f.teams.updateMember({...input,review:{kind:'required',reviewerInstanceId:b.id}});
    expect(edited.revision.review).toEqual({kind:'required',reviewerInstanceId:b.id});
    const current=f.teams.getTeam({projectId:team.projectId,teamId:team.id});
    expect(()=>f.teams.setMemberState({projectId:team.projectId,teamId:team.id,instanceId:a.id,expectedTeamRevision:current.configRevision,state:'disabled'})).toThrow('其他有效负责人');
    const disabled=f.teams.setMemberState({projectId:team.projectId,teamId:team.id,instanceId:b.id,expectedTeamRevision:current.configRevision,state:'archived'});
    expect(disabled.members.find(m=>m.id===a.id)?.revision.review).toEqual(edited.revision.review);
    expect(disabled.diagnostics.some(s=>s.includes('独立复核配置不可用'))).toBe(true);
    expect(()=>f.teams.updateMember({...input,expectedRevisionId:edited.revision.id,review:edited.revision.review})).toThrow('未启用');
    const fixed=f.teams.updateMember({...input,expectedRevisionId:edited.revision.id,review:{kind:'none'}});
    expect(fixed.revision.review).toEqual({kind:'none'});
    expect(f.teams.listMemberHistory({projectId:team.projectId,teamId:team.id,instanceId:a.id})).toHaveLength(3);
    expect(f.bots.getTemplate({templateId:f.a.id})).toEqual(f.a);
  });

  it('B012/B017/B018: explicit upgrade preserves local unselected fields, source provenance and review; stale target refuses, no source overwrite',()=>{
    const f=fixture();const team=f.make('p-a'),a=bySlot(team,f.slots[0].slotId),b=bySlot(team,f.slots[1].slotId);
    const scope={projectId:team.projectId,teamId:team.id,instanceId:a.id};
    const local=f.teams.updateMember({...scope,expectedRevisionId:a.revision.id,config:{...a.revision.config,sop:'项目自己的工作方式'},review:{kind:'required',reviewerInstanceId:b.id}});
    const v2=f.bots.updateTemplate({templateId:f.a.id,expectedRevisionId:f.a.revision.id,config:{...f.config,description:'模板第二版',sop:'模板第二步'}});
    const firstPreview=f.teams.previewUpgrade(scope);
    expect(firstPreview.targetTemplateRevisionId).toBe(v2.revision.id);expect(firstPreview.available).toBe(true);
    expect(firstPreview.differences.find(d=>d.field==='sop')).toMatchObject({source:f.config.sop,local:'项目自己的工作方式',target:'模板第二步',localChanged:true,templateChanged:true});
    const v3=f.bots.updateTemplate({templateId:f.a.id,expectedRevisionId:v2.revision.id,config:{...f.config,description:'模板第三版',sop:'模板第三步'}});
    expect(()=>f.teams.upgradeMember({...scope,expectedRevisionId:local.revision.id,targetTemplateRevisionId:v2.revision.id,selectedFields:['description']})).toThrow('目标模板版本');
    expect(f.teams.getMember(scope)).toMatchObject({revision:{id:local.revision.id},sourceVersion:1,updateGap:2});
    const updated=f.teams.upgradeMember({...scope,expectedRevisionId:local.revision.id,targetTemplateRevisionId:v3.revision.id,selectedFields:['description']});
    expect(updated.id).toBe(a.id);expect(updated.revision.config.sop).toBe('项目自己的工作方式');expect(updated.revision.config.description).toBe('模板第三版');
    expect(updated.revision.review).toEqual(local.revision.review);expect(updated.sourceVersion).toBe(3);expect(updated.updateGap).toBe(0);
    expect(f.bots.getTemplate({templateId:f.a.id})).toEqual(v3);
  });

  it('B014/B019: prior member-owned role bytes survive template drift, presentation-only change does not invalidate execution digest',()=>{
    const f=fixture(),team=f.make('p-a'),a=bySlot(team,f.slots[0].slotId),scope={projectId:team.projectId,teamId:team.id,instanceId:a.id};
    const originalDigest=team.executionDigest;
    const renamed=f.teams.updateMember({...scope,expectedRevisionId:a.revision.id,config:{...a.revision.config,name:'展示名称',description:'仅展示摘要（任务判断仍以 Scope/SOP）',avatar:{kind:'initials',color:'#112233'}},review:{kind:'none'}});
    const after=f.teams.getTeam({projectId:team.projectId,teamId:team.id});
    expect(after.executionDigest).toBe(originalDigest);expect(after.configRevision).toBeGreaterThan(team.configRevision);
    const changed=f.teams.updateMember({...scope,expectedRevisionId:renamed.revision.id,config:{...renamed.revision.config,sop:'新的专业方法'},review:{kind:'none'}});
    expect(f.teams.getTeam({projectId:team.projectId,teamId:team.id}).executionDigest).not.toBe(originalDigest);
    // Independent member copies remain usable even if the global source object is missing or corrupt.
    const sourceId=f.db.prepare("SELECT id FROM bot_content_objects WHERE owner_kind='template' AND owner_id=? AND content_kind='sop'").pluck().get(f.a.id);
    const root=join(f.root,'content','objects');
    const dir=readdirSync(root).find(d=>readdirSync(join(root,d)).includes(String(sourceId)));
    if(!dir)throw new Error('fixture source not found');
    const file=join(root,dir,String(sourceId)),original=readFileSync(file);writeFileSync(file,Buffer.alloc(original.length,65));
    expect(()=>f.bots.getTemplate({templateId:f.a.id})).toThrow('摘要不符');
    expect(f.teams.getMember(scope).revision.config.sop).toBe(changed.revision.config.sop);
    writeFileSync(file,original);
  });

  it('B075/B077/B079: actual configured rules are generic, project scoped, immutable revisions; invalid check DAG and stale updates fail',()=>{
    const f=fixture(),team=f.make('p-a'),other=f.make('p-b');
    const a=bySlot(team,f.slots[0].slotId),b=bySlot(team,f.slots[1].slotId);
    const request={projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id};
    const ruleId=randomUUID();
    const rule={id:ruleId,name:'独立文档审核',enabled:true,when:[{kind:'artifact-type',value:'document'}],
      checks:[{key:'document-review',kind:'review',memberId:b.id,dimensions:['事实','完整'],independentOf:['author'],predecessorKeys:[]}]};
    expect(()=>f.teams.saveRules({...request,rules:{ordinaryBugReview:{kind:'required',reviewerInstanceId:other.members[0].id},rules:[]}})).toThrow('归属不符');
    expect(()=>f.teams.saveRules({...request,rules:{ordinaryBugReview:{kind:'required',reviewerInstanceId:randomUUID()},rules:[]}})).toThrow('归属不符');
    expect(f.teams.listRuleHistory({projectId:team.projectId,teamId:team.id}).map(revision=>revision.id)).toEqual([team.ruleRevision.id]);
    expect(()=>f.teams.saveRules({...request,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{...rule,checks:[{...rule.checks[0],predecessorKeys:['document-review']}]}]}})).toThrow('循环');
    const next=f.teams.saveRules({...request,rules:{ordinaryBugReview:{kind:'required',reviewerInstanceId:b.id},rules:[rule]}});
    expect(next.ruleRevision.number).toBe(2);expect(next.ruleRevision.rules.rules[0]).toMatchObject({when:[{kind:'artifact-type',value:'document'}]});
    expect(next.ruleRevision.rules.ordinaryBugReview).toEqual({kind:'required',reviewerInstanceId:b.id});
    expect(next.executionDigest).not.toBe(team.executionDigest);
    expect(()=>f.teams.saveRules({...request,rules:team.ruleRevision.rules})).toThrow('已变化');
    const prior=f.db.prepare('SELECT rules_json FROM bot_rule_revisions WHERE id=?').pluck().get(team.ruleRevision.id);
    expect(JSON.parse(String(prior))).toEqual(team.ruleRevision.rules);
    expect(f.teams.listRuleHistory({projectId:team.projectId,teamId:team.id}).map(r=>r.number)).toEqual([2,1]);
    expect(other.ruleRevision.rules.rules).toEqual([]);
    expect(a.id).not.toBe(b.id);
  });

  it('B077: the registered team rule editor rejects an untrusted caller before creating a revision',()=>{
    const f=fixture(),team=f.make('p-a');
    const reviewer=bySlot(team,f.slots[1].slotId);
    const trustedEvent={} as IpcMainInvokeEvent;
    const otherEvent={} as IpcMainInvokeEvent;
    const handlers=new Map<string,Parameters<IpcMain['handle']>[1]>();
    const handle:IpcMain['handle']=(name,handler)=>{handlers.set(name,handler);};
    const controller=createBotTeamController(f.teams,event=>event===trustedEvent);
    registerRPCRouter({botTeams:controller},{handle} as IpcMain);
    const saveRules=handlers.get('botTeams.saveRules');
    if(!saveRules)throw new Error('Team rules IPC handler missing');
    const scope={projectId:team.projectId,teamId:team.id};
    const request={...scope,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
      rules:{rules:[],ordinaryBugReview:{kind:'required',reviewerInstanceId:reviewer.id}}};

    expect(()=>saveRules(otherEvent,request)).toThrow('仅可信主界面可以读取或编辑团队配置');
    expect(f.teams.getTeam(scope)).toEqual(team);
    expect(f.teams.listRuleHistory(scope).map(rule=>rule.id)).toEqual([team.ruleRevision.id]);
    expect(saveRules(trustedEvent,request)).toMatchObject({ruleRevision:{number:2,rules:request.rules}});
    expect(f.teams.listRuleHistory(scope)).toHaveLength(2);
  });

  it('B009/B015: atomic instantiation rollback keeps source templates and leaves no partial members or active team',()=>{
    const f=fixture();
    f.db.exec("CREATE TRIGGER synthetic_team_create_failure BEFORE INSERT ON bot_instance_revisions WHEN (SELECT COUNT(*) FROM bot_instance_revisions)>0 BEGIN SELECT RAISE(ABORT,'second member fixture failed'); END;");
    const before=count(f.db,'bot_content_objects');
    expect(()=>f.make('p-a')).toThrow('second member fixture failed');
    expect(count(f.db,'bot_teams')).toBe(0);expect(count(f.db,'bot_instances')).toBe(0);expect(count(f.db,'bot_instance_revisions')).toBe(0);
    expect(count(f.db,'bot_content_objects')).toBe(before);
    expect(f.bots.getTemplate({templateId:f.a.id})).toEqual(f.a);
    f.db.exec('DROP TRIGGER synthetic_team_create_failure');
    expect(f.make('p-a').members).toHaveLength(2);
  });

  it('B012/B064: archive retains history, duplicate active team prohibited, project FK prevents uncoordinated destructive removal',()=>{
    const f=fixture();const old=f.make('p-a');
    const archive=f.teams.setTeamArchived({projectId:old.projectId,teamId:old.id,expectedTeamRevision:old.configRevision,archived:true});
    expect(archive.state).toBe('archived');expect(archive.members).toHaveLength(2);
    const next=f.make('p-a');expect(next.id).not.toBe(old.id);
    expect(()=>f.teams.setTeamArchived({projectId:old.projectId,teamId:old.id,expectedTeamRevision:archive.configRevision,archived:false})).toThrow('已有有效团队');
    expect(f.teams.listTeams({projectId:'p-a',includeArchived:true})).toHaveLength(2);
    expect(()=>f.db.prepare('DELETE FROM projects WHERE id=?').run('p-a')).toThrow('FOREIGN KEY');
    f.db.prepare('UPDATE projects SET archived_at=? WHERE id=?').run(time,'p-a');
    expect(()=>f.teams.addMember({projectId:next.projectId,teamId:next.id,expectedTeamRevision:next.configRevision,templateId:f.a.id,templateRevisionId:f.a.revision.id})).toThrow('归档项目');
    expect(f.teams.listTeams({projectId:'p-a',includeArchived:true})).toHaveLength(2);
  });

  it('BOT-11: configuration RPC is scoped, not directly callable as agent tool; project removal reservation is honored',()=>{
    const f=fixture();
    const direct=createBotConfigurationController(f.bots,()=>false),teamDirect=createBotTeamController(f.teams,()=>false);
    expect(()=>direct.createTemplate({config:f.config})).toThrow('IPC sender');
    expect(()=>teamDirect.createTeam({projectId:'p-a',name:'No',source:{kind:'custom',slots:f.slots,leadSlotId:f.slots[0].slotId}})).toThrow('IPC sender');
    const guarded=new BotTeamService(f.bots,()=>time,()=>{throw new Error('项目正在删除');});
    expect(()=>guarded.createTeam({projectId:'p-a',name:'No',source:{kind:'custom',slots:f.slots,leadSlotId:f.slots[0].slotId}})).toThrow('正在删除');
    expect(count(f.db,'bot_teams')).toBe(0);expect(count(f.db,'tasks')).toBe(0);
  });
});

describe('DEV-05A official seed and selected-slot policy',()=>{
  it('installs exactly six immutable role templates and one team; no project, native profile, grant or fake Skill',async()=>{
    const f=fixture(),{installOfficialBotSeeds,officialRoleSeeds}=await import('./official-seeds');
    const before=f.bots.listTemplates().length,seed=installOfficialBotSeeds(f.bots,f.teams);
    expect(seed.templateIds).toHaveLength(6);expect(Object.keys(seed.sourceDigests)).toHaveLength(19);
    const official=f.bots.listTemplates().filter(t=>t.origin.kind==='official');
    expect(official).toHaveLength(6);expect(f.bots.listTemplates()).toHaveLength(before+6);
    expect(new Set(officialRoleSeeds.flatMap(r=>r.skills)).size).toBe(27);
    expect(official.every(t=>t.revision.config.model.kind==='recommendation'&&t.revision.config.skills.every(v=>v.kind==='recommendation')&&t.referenceIssues.some(i=>i.kind==='model-unbound'))).toBe(true);
    expect(official.find(t=>t.revision.config.name==='研发工程师')?.revision.config.model).toMatchObject({model:'gpt-6.2-sol',effort:'high'});
    expect(official.find(t=>t.revision.config.name==='测试工程师（QA）')?.revision.config.model).toMatchObject({model:'gpt-6.1-sol',effort:'high'});
    expect(installOfficialBotSeeds(f.bots,f.teams)).toEqual(seed);
    expect(official.every(t=>f.bots.getTemplate({templateId:t.id}).revision.number===1)).toBe(true);
    expect(Number(f.db.prepare('SELECT count(*) FROM bot_teams').pluck().get())).toBe(0);
    expect(Number(f.db.prepare('SELECT count(*) FROM agent_tasks').pluck().get())).toBe(0);
    expect(f.teams.listTeamTemplates().filter(t=>t.origin.kind==='official')).toHaveLength(1);
  });
  it('A098 rejects self, wrong-role and disabled design reviewers without replacing the original binding',async()=>{
    const f=fixture(),{installOfficialBotSeeds}=await import('./official-seeds');
    const seed=installOfficialBotSeeds(f.bots,f.teams);
    const {revision}=f.teams.getTeamTemplate({templateId:seed.teamTemplateId});
    const team=f.teams.createTeam({projectId:'p-a',name:'方案复核',source:{kind:'template',templateId:seed.teamTemplateId,
      revisionId:revision.id,selectedSlotIds:revision.config.slots.map(s=>s.slotId),leadSlotId:revision.config.leadSlotId}});
    const primary=team.members.find(m=>m.revision.config.roleKeys.includes('architect'))!;
    const independent=team.members.find(m=>m.revision.config.roleKeys.includes('spec'))!;
    const developer=team.members.find(m=>m.revision.config.roleKeys.includes('developer'))!;
    const scope={projectId:team.projectId,teamId:team.id};
    const original={...scope,instanceId:primary.id};
    const reject=(reviewerInstanceId:typeof primary.id,message:string)=>{
      expect(()=>f.teams.updateMember({...original,expectedRevisionId:primary.revision.id,config:primary.revision.config,
        review:{kind:'required',reviewerInstanceId}})).toThrow(message);
      expect(f.teams.getMember(original).revision).toMatchObject({id:primary.revision.id,
        review:{kind:'required',reviewerInstanceId:independent.id}});
    };
    reject(primary.id,'独立复核者不能是本人');
    reject(developer.id,'所选成员不属于所需独立复核角色');
    f.teams.setMemberState({...scope,instanceId:independent.id,expectedTeamRevision:team.configRevision,state:'disabled'});
    reject(independent.id,'独立复核者未启用');
  });
  it('resolves only selected actual source slots; missing necessary role is explicit and no new member is silently added',async()=>{
    const f=fixture(),{installOfficialBotSeeds}=await import('./official-seeds');const seed=installOfficialBotSeeds(f.bots,f.teams),template=f.teams.getTeamTemplate({templateId:seed.teamTemplateId});
    const config=template.revision.config;
    const scoped=(projectId:string,selected:string[])=>f.teams.createTeam({projectId,name:'研发团队',source:{kind:'template',templateId:template.id,revisionId:template.revision.id,selectedSlotIds:selected,leadSlotId:config.leadSlotId}});
    const all=scoped('p-a',config.slots.map(s=>s.slotId));
    expect(all.members).toHaveLength(6);expect(all.ruleRevision.rules.rules).toHaveLength(3);
    const primary=all.members.find(m=>m.revision.config.roleKeys.includes('architect'))!,independent=all.members.find(m=>m.revision.config.roleKeys.includes('spec'))!;
    expect(primary.revision.review).toEqual({kind:'required',reviewerInstanceId:independent.id});
    expect(()=>f.teams.updateMember({projectId:'p-a',teamId:all.id,instanceId:primary.id,expectedRevisionId:primary.revision.id,config:primary.revision.config,review:{kind:'none'}})).toThrow('独立复核');
    const only=scoped('p-b',[config.leadSlotId,primary.sourceSlotId!]);
    expect(only.members).toHaveLength(2);expect(only.members.find(m=>m.revision.config.roleKeys.includes('architect'))?.revision.review).toMatchObject({kind:'required-unassigned'});
    expect(only.diagnostics).not.toHaveLength(0);
    expect(only.blockingDiagnostics).toHaveLength(0); // use-time plan gate, not fake membership
    expect(only.ruleRevision.rules.rules.every(r=>r.checks.every(c=>c.memberId===null))).toBe(true);
    expect(only.ruleRevision.rules.ordinaryBugReview).toEqual({kind:'default-skip'});
  });
});

describe('DEV07 copied teams and default role identities',()=>{
  it('B010 previews and copies only exact current allowed member configurations, independent new IDs and no old project relations/rules',()=>{
    const f=fixture(),a=f.make('p-a'),first=bySlot(a,f.slots[0].slotId),second=bySlot(a,f.slots[1].slotId);
    const changed=f.teams.updateMember({projectId:a.projectId,teamId:a.id,instanceId:first.id,expectedRevisionId:first.revision.id,
      config:{...first.revision.config,sop:'本项目自己的确认 SOP'},review:{kind:'required',reviewerInstanceId:second.id}});
    const ready=f.teams.listCopySources({projectId:'p-b'}).find(t=>t.id===a.id)!;
    expect(ready.members.find(m=>m.id===first.id)?.config.sop).toBe('本项目自己的确认 SOP');
    const d={projectId:'p-b',name:'新独立团队',source:{kind:'copy',sourceProjectId:a.projectId,sourceTeamId:a.id,expectedSourceTeamRevision:ready.configRevision,
      selectedMemberIds:[first.id,second.id],leadMemberId:first.id}};
    expect(()=>f.teams.createTeam({...d,source:{...d.source,expectedSourceTeamRevision:ready.configRevision-1}})).toThrow('变化');
    const copy=f.teams.createTeam(d);
    expect(copy.id).not.toBe(a.id);expect(copy.groupId).not.toBe(a.groupId);expect(copy.members.every(m=>![first.id,second.id].includes(m.id)&&m.revision.review.kind==='none')).toBe(true);
    expect(copy.members.find(m=>m.id===copy.leadInstanceId)?.revision.config.sop).toBe('本项目自己的确认 SOP');
    expect(copy.ruleRevision.rules.rules).toEqual([]);expect(copy.sourceTemplateRevisionId).toBeNull();
    expect(f.teams.getMember({projectId:a.projectId,teamId:a.id,instanceId:first.id}).revision.review).toMatchObject({kind:'required',reviewerInstanceId:second.id});
  });
  it('R03/B016 stores one valid concrete default per role, rejects wrong role and does not erase stale original selection when disabled',()=>{
    const f=fixture(),team=f.make('p-a'),a=bySlot(team,f.slots[0].slotId),b=bySlot(team,f.slots[1].slotId);
    const base={projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id};
    expect(()=>f.teams.saveRules({...base,rules:{...team.ruleRevision.rules,roleDefaults:[{roleKey:'author',instanceId:b.id}]}})).toThrow('角色');
    const updated=f.teams.saveRules({...base,rules:{...team.ruleRevision.rules,roleDefaults:[{roleKey:'reviewer',instanceId:b.id}]}});
    const stopped=f.teams.setMemberState({projectId:team.projectId,teamId:team.id,instanceId:b.id,expectedTeamRevision:updated.configRevision,state:'disabled'});
    expect(stopped.ruleRevision.rules.roleDefaults).toEqual([{roleKey:'reviewer',instanceId:b.id}]);expect(stopped.diagnostics.some(x=>x.includes('默认角色'))).toBe(true);
    expect(stopped.blockingDiagnostics.some(x=>x.includes('默认角色'))).toBe(false);
  });
});
