import { botSeedId } from './seed-id';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { BotLaunchClock } from './launch-clock';
import { rejectPrepared } from './work-ledger';
import {
  botTeamTemplateIdSchema,botTeamTemplateRevisionIdSchema,botTeamIdSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,
  botRuleRevisionIdSchema,botTemplateIdSchema,botRevisionIdSchema,botSlotIdSchema,botDigestSchema,botTeamStateSchema,botInstanceStateSchema,
  botTemplateStatusSchema,botTeamTemplateConfigSchema,botTeamTemplateCreateSchema,botTeamTemplateUpdateSchema,botTeamTemplateArchiveSchema,
  botTeamCreateSchema,botTeamScopeSchema,botInstanceScopeSchema,botMemberAddSchema,botMemberUpdateSchema,botMemberStateChangeSchema,
  botSetLeadSchema,botTeamArchiveSchema,botTeamRulesSchema,botRuleSaveSchema,botReviewBindingSchema,botMemberUpgradeSchema,
  botConfigInputSchema,botConfigStoredSchema,botReferenceIdSchema,botUpgradeFields,
  type BotTeamTemplateId,type BotTeamTemplateConfig,type BotTemplateSlot,type BotTeamId,type BotInstanceId,type BotConfig,
  type BotReviewBinding,type BotTeamRules,type BotConfigStored,type BotRevisionId,
} from '@shared/bot-config';
import { BotConfigurationService } from './configuration-service';
import { botCanonicalDigest, type BotContentOwner,type PreparedBotContent } from './content-store';

const templateRow=z.object({
  id:botTeamTemplateIdSchema,origin_json:z.string(),state:botTemplateStatusSchema,current_revision_id:botTeamTemplateRevisionIdSchema.nullable(),created_at:z.number(),
});
const templateRevisionRow=z.object({
  id:botTeamTemplateRevisionIdSchema,template_id:botTeamTemplateIdSchema,revision_no:z.number().int().positive(),saved_at:z.number(),
  config_json:z.string(),digest:botDigestSchema,
});
const projectRow=z.object({id:botReferenceIdSchema,archived_at:z.number().nullable(),config_version:z.number().int(),rules_path:z.string().nullable()});
const teamRow=z.object({
  id:botTeamIdSchema,project_id:botReferenceIdSchema,group_id:z.string().uuid(),name:z.string(),state:botTeamStateSchema,
  config_revision:z.number().int().positive(),lead_instance_id:botInstanceIdSchema.nullable(),
  rule_revision_id:botRuleRevisionIdSchema.nullable(),source_template_revision_id:botTeamTemplateRevisionIdSchema.nullable(),created_at:z.number(),
});
const memberRow=z.object({
  id:botInstanceIdSchema,team_id:botTeamIdSchema,template_id:botTemplateIdSchema,source_slot_id:botSlotIdSchema.nullable(),current_revision_id:botInstanceRevisionIdSchema.nullable(),
  state:botInstanceStateSchema,created_at:z.number(),
});
const memberRevisionRow=z.object({
  id:botInstanceRevisionIdSchema,instance_id:botInstanceIdSchema,source_template_revision_id:botRevisionIdSchema,
  revision_no:z.number().int().positive(),saved_at:z.number(),config_json:z.string(),review_json:z.string(),digest:botDigestSchema,
});
const ruleRow=z.object({id:botRuleRevisionIdSchema,team_id:botTeamIdSchema,revision_no:z.number().int().positive(),saved_at:z.number(),rules_json:z.string(),digest:botDigestSchema});
const teamTemplateOrigin=z.discriminatedUnion('kind',[z.object({kind:z.literal('local')}).strict(),z.object({kind:z.literal('official'),seedKey:z.string().min(1)}).strict()]);
const teamTemplateGet=z.object({templateId:botTeamTemplateIdSchema}).strict();
const teamTemplateRevisionGet=teamTemplateGet.extend({revisionId:botTeamTemplateRevisionIdSchema}).strict();
const listTemplatesInput=z.object({includeArchived:z.boolean().optional()}).strict();
const listTeamsInput=z.object({projectId:botReferenceIdSchema,includeArchived:z.boolean().optional()}).strict();
type TemplateRow=z.infer<typeof templateRow>;
type TemplateRevision=z.infer<typeof templateRevisionRow>;
type TeamRow=z.infer<typeof teamRow>;
type MemberRow=z.infer<typeof memberRow>;
type MemberRevision=z.infer<typeof memberRevisionRow>;
type CopyMemberSource={projectId:string;teamId:BotTeamId;expectedTeamRevision:number;instanceId:BotInstanceId;revisionId:string};
type MemberPreparation={copySource?:CopyMemberSource;id:BotInstanceId;templateId:BotTemplateSlot['templateId'];revisionId:BotRevisionId;config:BotConfig;prepared:PreparedBotContent;stored:BotConfigStored};
const noReview:BotReviewBinding={kind:'none'};
const emptyRules:BotTeamRules={ordinaryBugReview:{kind:'default-skip'},rules:[]};
function checked<T>(schema:z.ZodType<T>,raw:unknown):T{
  const p=schema.safeParse(raw);if(p.success)return p.data;
  const first=p.error.issues[0];throw new Error('团队配置无效：'+(first?.message??'校验失败'));
}
function same(a:unknown,b:unknown){return botCanonicalDigest(a)===botCanonicalDigest(b);}
function owner(team:TeamRow,id:BotInstanceId):BotContentOwner{return {kind:'instance',id,projectId:team.project_id};}
function contentOwner(projectId:string,id:BotInstanceId):BotContentOwner{return {kind:'instance',id,projectId};}
function memberDigest(config:BotConfig,review:BotReviewBinding,source:BotRevisionId){return botCanonicalDigest({config,review,source});}

export class BotTeamService {
  constructor(private readonly bots:BotConfigurationService,private readonly now:()=>number=Date.now,private readonly assertProjectWritable?:(id:string)=>void,private readonly launchClock?:BotLaunchClock){}
  private get db(){return this.bots.sqlite;}
  private project(id:string,writable=false){
    const raw=this.db.prepare('SELECT id,archived_at,config_version,rules_path FROM projects WHERE id=?').get(id);
    if(!raw)throw new Error('所属项目不存在');
    const p=projectRow.parse(raw);if(writable){if(p.archived_at!==null)throw new Error('已归档项目不可编辑团队');this.assertProjectWritable?.(id);}
    return p;
  }
  private team(projectId:string,teamId:BotTeamId,writable=false):TeamRow{
    this.project(projectId,writable);
    const raw=this.db.prepare('SELECT * FROM bot_teams WHERE project_id=? AND id=?').get(projectId,teamId);
    if(!raw)throw new Error('团队不存在或项目归属不符');
    const row=teamRow.parse(raw);if(writable&&row.state!=='active')throw new Error('已归档团队不可编辑');
    return row;
  }
  private assertVersion(team:TeamRow,expected:number){if(team.config_revision!==expected)throw new Error('团队配置已变化，请重新打开确认');}
  private bump(team:TeamRow){
    const result=this.db.prepare('UPDATE bot_teams SET config_revision=config_revision+1 WHERE id=? AND config_revision=?').run(team.id,team.config_revision);
    if(result.changes!==1)throw new Error('团队配置保存冲突');
  }
  private member(team:TeamRow,id:BotInstanceId){
    const raw=this.db.prepare('SELECT * FROM bot_instances WHERE team_id=? AND id=?').get(team.id,id);
    if(!raw)throw new Error('成员不存在或团队归属不符');
    return memberRow.parse(raw);
  }
  private memberRows(team:TeamRow){return z.array(memberRow).parse(this.db.prepare('SELECT * FROM bot_instances WHERE team_id=? ORDER BY created_at,id').all(team.id));}
  private currentMember(member:MemberRow):MemberRevision{
    if(!member.current_revision_id)throw new Error('成员没有有效当前版本');
    const raw=this.db.prepare('SELECT * FROM bot_instance_revisions WHERE instance_id=? AND id=?').get(member.id,member.current_revision_id);
    if(!raw)throw new Error('成员版本归属不符');
    return memberRevisionRow.parse(raw);
  }
  private memberConfig(team:TeamRow,member:MemberRow,revision:MemberRevision){
    const config=this.bots.readConfig(owner(team,member.id),botConfigStoredSchema.parse(JSON.parse(revision.config_json)));
    const review=botReviewBindingSchema.parse(JSON.parse(revision.review_json));
    if(memberDigest(config,review,revision.source_template_revision_id)!==revision.digest)throw new Error('成员版本摘要不符');
    return {config,review};
  }
  private viewMember(team:TeamRow,member:MemberRow){
    const rev=this.currentMember(member),{config,review}=this.memberConfig(team,member,rev);
    const source=this.bots.templateRevisionMetadata({templateId:member.template_id,revisionId:rev.source_template_revision_id});
    const current=this.bots.templateRevisionMetadata({templateId:member.template_id});
    return {id:member.id,teamId:team.id,projectId:team.project_id,templateId:member.template_id,sourceSlotId:member.source_slot_id,state:member.state,createdAt:member.created_at,
      revision:{id:rev.id,number:rev.revision_no,savedAt:rev.saved_at,digest:rev.digest,config,review,sourceTemplateRevisionId:rev.source_template_revision_id},
      sourceVersion:source.number,sourceSavedAt:source.savedAt,latestTemplateRevisionId:current.id,latestTemplateVersion:current.number,
      updateGap:Math.max(0,current.number-source.number),referenceIssues:this.bots.referenceIssues(config)};
  }
  private assertReviewer(team:TeamRow,memberId:BotInstanceId,review:BotReviewBinding){
    if(review.kind==='none'||review.kind==='required-unassigned')return;
    if(review.reviewerInstanceId===memberId)throw new Error('独立复核者不能是本人');
    if(this.member(team,review.reviewerInstanceId).state!=='active')throw new Error('独立复核者未启用');
  }
  private ruleCurrent(team:TeamRow){
    if(!team.rule_revision_id)throw new Error('团队没有有效工作规则');
    const row=ruleRow.parse(this.db.prepare('SELECT * FROM bot_rule_revisions WHERE team_id=? AND id=?').get(team.id,team.rule_revision_id));
    const rules=botTeamRulesSchema.parse(JSON.parse(row.rules_json));
    if(botCanonicalDigest(rules)!==row.digest)throw new Error('团队工作规则摘要不符');
    return {id:row.id,number:row.revision_no,savedAt:row.saved_at,rules,digest:row.digest};
  }
  listRuleHistory(input:unknown){
    const {projectId,teamId}=checked(botTeamScopeSchema,input);this.team(projectId,teamId);
    return z.array(ruleRow).parse(this.db.prepare('SELECT * FROM bot_rule_revisions WHERE team_id=? ORDER BY revision_no DESC').all(teamId)).map(row=>{
      const rules=botTeamRulesSchema.parse(JSON.parse(row.rules_json));if(botCanonicalDigest(rules)!==row.digest)throw new Error('团队工作规则摘要不符');
      return {id:row.id,number:row.revision_no,savedAt:row.saved_at,digest:row.digest,rules};
    });
  }
  private insertRules(teamId:BotTeamId,number:number,rules:BotTeamRules){
    const id=botRuleRevisionIdSchema.parse(randomUUID()),digest=botCanonicalDigest(rules);
    this.db.prepare('INSERT INTO bot_rule_revisions(id,team_id,revision_no,saved_at,rules_json,digest) VALUES(?,?,?,?,?,?)')
      .run(id,teamId,number,this.now(),JSON.stringify(rules),digest);
    return id;
  }
  private assertRules(team:TeamRow,rules:BotTeamRules,allowStaleDefaults=false){
    const resolveMember=(id:BotInstanceId,active:boolean)=>{
      const m=this.member(team,id);if(active&&m.state!=='active')throw new Error('必要质量规则所绑定成员未启用');
    };
    if(!allowStaleDefaults)for(const fallback of rules.roleDefaults??[]){
      const member=this.member(team,fallback.instanceId),cfg=this.memberConfig(team,member,this.currentMember(member)).config;
      if(member.state!=='active'||!cfg.roleKeys.includes(fallback.roleKey))throw new Error('默认角色候选必须是本团队具备该角色的有效实例');
    }
    if(rules.ordinaryBugReview.kind==='required')resolveMember(rules.ordinaryBugReview.reviewerInstanceId,true);
    for(const rule of rules.rules){
      for(const predicate of rule.when){
        if(predicate.kind==='member-participation')resolveMember(predicate.instanceId,rule.enabled);
        if(predicate.kind==='work-type'&&!this.db.prepare('SELECT 1 FROM bot_work_types WHERE id=?').get(predicate.workTypeId))throw new Error('质量规则引用了未知工作类型');
      }
      const byKey=new Map(rule.checks.map(check=>[check.key,check]));
      const visiting=new Set<string>(),done=new Set<string>();
      const visit=(key:string)=>{
        if(done.has(key))return;
        if(visiting.has(key))throw new Error('质量检查存在循环依赖');
        const check=byKey.get(key);if(!check)throw new Error('质量检查引用了不存在的前置项');
        visiting.add(key);for(const dependency of check.predecessorKeys)visit(dependency);visiting.delete(key);done.add(key);
      };
      for(const check of rule.checks){if(check.memberId)resolveMember(check.memberId,rule.enabled);visit(check.key);}
    }
  }
  private issues(team:TeamRow,members:ReturnType<BotTeamService['viewMember']>[],rules:BotTeamRules){
    const diagnostics:string[]=[],conditional:string[]=[];
    if(team.state==='active'&&!members.some(m=>m.id===team.lead_instance_id&&m.state==='active'))diagnostics.push('当前负责人不可用');
    for(const member of members){
      if(member.state!=='active')continue;
      const review=member.revision.review;
      if(review.kind==='required-unassigned')conditional.push(member.revision.config.name+' 缺必要独立复核者：'+review.expectedRole);
      if(review.kind!=='required')continue;
      try{this.assertReviewer(team,member.id,review);}catch(error){
        const reviewer=members.find(candidate=>candidate.id===review.reviewerInstanceId);
        const label=reviewer?.revision.config.name??review.reviewerInstanceId;
        const reason=error instanceof Error?error.message:'复核者不可核';
        diagnostics.push(`${member.revision.config.name} 的独立复核配置不可用。复核者 ${label}，${reason}`);
      }
    }
    for(const rule of rules.rules)if(rule.enabled)for(const check of rule.checks)if(check.memberId===null)conditional.push(rule.name+' 缺必要成员：'+check.unassignedLabel);
    for(const fallback of rules.roleDefaults??[])if(!members.some(m=>m.id===fallback.instanceId&&m.state==='active'&&m.revision.config.roleKeys.includes(fallback.roleKey)))
      conditional.push('默认角色 '+fallback.roleKey+' 的实际候选不可用；采用该默认的任务须阻塞或明确重新选择');
    try{this.assertRules(team,rules,true);}catch(error){diagnostics.push(error instanceof Error?error.message:'质量规则待核');}
    return {diagnostics:[...diagnostics,...conditional],blockingDiagnostics:diagnostics};
  }
  private viewTeam(row:TeamRow){
    const members=this.memberRows(row).map(member=>this.viewMember(row,member)),ruleRevision=this.ruleCurrent(row);
    // Presentation-only name/avatar/summary and template names are not execution drift.
    // Actual selection and duties come from the stable role/work-type keys and SOUL/Scope/SOP.
    // Keep the exact revision IDs separately for later immutable Work snapshots.
    const executionDigest=botCanonicalDigest({
      teamId:row.id,projectId:row.project_id,state:row.state,lead:row.lead_instance_id,rules:ruleRevision.rules,
      members:[...members].sort((a,b)=>a.id.localeCompare(b.id)).map(m=>{
        const {name,avatar,description,...execution}=m.revision.config;
        return {id:m.id,state:m.state,review:m.revision.review,execution};
      }),
    });
    return {id:row.id,projectId:row.project_id,groupId:row.group_id,name:row.name,state:row.state,createdAt:row.created_at,
      configRevision:row.config_revision,leadInstanceId:row.lead_instance_id,sourceTemplateRevisionId:row.source_template_revision_id,
      members,ruleRevision,executionDigest,...this.issues(row,members,ruleRevision.rules)};
  }
  listTeams(input:unknown){const {projectId,includeArchived}=checked(listTeamsInput,input);this.project(projectId);
    const rows=z.array(teamRow).parse(this.db.prepare("SELECT * FROM bot_teams WHERE project_id=? "+(includeArchived?'':"AND state='active' ")+'ORDER BY created_at,id').all(projectId));
    return rows.map(row=>this.viewTeam(row));
  }
  getTeam(input:unknown){const {projectId,teamId}=checked(botTeamScopeSchema,input);return this.viewTeam(this.team(projectId,teamId));}
  /** For DEV-02: the snapshot carries references, not an admission decision. */
  configuredTeamSnapshot(input:unknown){
    const {projectId,teamId}=checked(botTeamScopeSchema,input);
    const project=this.project(projectId,true),row=this.team(projectId,teamId,true),team=this.viewTeam(row);
    const bindings=this.memberRows(row).map(member=>{
      const revision=this.currentMember(member);
      const stored=botConfigStoredSchema.parse(JSON.parse(revision.config_json));
      const source=this.bots.templateRevisionMetadata({templateId:member.template_id,revisionId:revision.source_template_revision_id});
      return {id:member.id,state:member.state,templateId:member.template_id,templateRevisionId:source.id,templateVersion:source.number,templateSavedAt:source.savedAt,
        revisionId:revision.id,revisionNumber:revision.revision_no,revisionSavedAt:revision.saved_at,revisionDigest:revision.digest,
        config:stored,review:botReviewBindingSchema.parse(JSON.parse(revision.review_json))};
    });
    return {project:{id:project.id,configVersion:project.config_version,rulesPath:project.rules_path},team,bindings};
  }

  private teamTemplate(id:BotTeamTemplateId){
    const raw=this.db.prepare('SELECT * FROM bot_team_templates WHERE id=?').get(id);
    if(!raw)throw new Error('团队模板不存在');return templateRow.parse(raw);
  }
  private templateRevision(template:TemplateRow,revisionId:string){
    const raw=this.db.prepare('SELECT * FROM bot_team_template_revisions WHERE template_id=? AND id=?').get(template.id,revisionId);
    if(!raw)throw new Error('团队模板版本不存在或归属不符');return templateRevisionRow.parse(raw);
  }
  private templateCurrent(template:TemplateRow){
    if(!template.current_revision_id)throw new Error('团队模板没有有效版本');
    return this.templateRevision(template,template.current_revision_id);
  }
  private viewTemplate(row:TemplateRow,revision:TemplateRevision){
    const config=botTeamTemplateConfigSchema.parse(JSON.parse(revision.config_json));
    if(botCanonicalDigest(config)!==revision.digest)throw new Error('团队模板版本摘要不符');
    return {id:row.id,state:row.state,origin:teamTemplateOrigin.parse(JSON.parse(row.origin_json)),createdAt:row.created_at,
      revision:{id:revision.id,number:revision.revision_no,savedAt:revision.saved_at,digest:revision.digest,config}};
  }
  private validateSlots(slots:readonly BotTemplateSlot[]){
    for(const slot of slots){
      const source=this.bots.getTemplateRevision({templateId:slot.templateId,revisionId:slot.templateRevisionId});
      if(source.state!=='active')throw new Error('所选 Bot 模板已归档');
    }
  }
  private insertTemplateRevision(id:BotTeamTemplateId,number:number,config:BotTeamTemplateConfig){
    const revisionId=botTeamTemplateRevisionIdSchema.parse(randomUUID());
    this.db.prepare('INSERT INTO bot_team_template_revisions(id,template_id,revision_no,saved_at,config_json,digest) VALUES(?,?,?,?,?,?)')
      .run(revisionId,id,number,this.now(),JSON.stringify(config),botCanonicalDigest(config));return revisionId;
  }
  listTeamTemplates(input:unknown={}){
    const {includeArchived}=checked(listTemplatesInput,input);
    return z.array(templateRow).parse(this.db.prepare('SELECT * FROM bot_team_templates '+(includeArchived?'':"WHERE state='active' ")+'ORDER BY created_at,id').all())
      .map(row=>this.viewTemplate(row,this.templateCurrent(row)));
  }
  getTeamTemplate(input:unknown){const {templateId}=checked(teamTemplateGet,input),row=this.teamTemplate(templateId);return this.viewTemplate(row,this.templateCurrent(row));}
  getTeamTemplateRevision(input:unknown){const {templateId,revisionId}=checked(teamTemplateRevisionGet,input),row=this.teamTemplate(templateId);return this.viewTemplate(row,this.templateRevision(row,revisionId));}
  listTeamTemplateHistory(input:unknown){const {templateId}=checked(teamTemplateGet,input),row=this.teamTemplate(templateId);
    return z.array(templateRevisionRow).parse(this.db.prepare('SELECT * FROM bot_team_template_revisions WHERE template_id=? ORDER BY revision_no DESC').all(row.id)).map(rev=>this.viewTemplate(row,rev).revision);
  }
  ensureOfficialTeamTemplate(seedKey:string,input:unknown){
    const origin=teamTemplateOrigin.parse({kind:'official',seedKey}),config=checked(botTeamTemplateConfigSchema,input);
    if(!config.officialDefaults)throw new Error('官方团队缺默认槽位规则');
    const id=botTeamTemplateIdSchema.parse(botSeedId('team-template',seedKey));
    this.db.transaction(()=>{
      this.validateSlots(config.slots);
      const raw=this.db.prepare('SELECT * FROM bot_team_templates WHERE id=?').get(id);
      if(!raw){
        this.db.prepare("INSERT INTO bot_team_templates(id,origin_json,state,current_revision_id,created_at) VALUES(?,?,'active',NULL,?)").run(id,JSON.stringify(origin),this.now());
        const revision=this.insertTemplateRevision(id,1,config);this.db.prepare('UPDATE bot_team_templates SET current_revision_id=? WHERE id=?').run(revision,id);return;
      }
      const row=templateRow.parse(raw),source=teamTemplateOrigin.parse(JSON.parse(row.origin_json));
      if(source.kind!=='official'||source.seedKey!==seedKey||row.state!=='active')throw new Error('官方团队模板稳定 ID 与实际源冲突');
      const old=this.templateCurrent(row);if(old.digest===botCanonicalDigest(config))return;
      const next=this.insertTemplateRevision(id,old.revision_no+1,config);
      if(this.db.prepare('UPDATE bot_team_templates SET current_revision_id=? WHERE id=? AND current_revision_id=?').run(next,id,old.id).changes!==1)throw new Error('官方团队模板升级竞争');
    }).immediate();
    return this.getTeamTemplate({templateId:id});
  }
  createTeamTemplate(input:unknown){
    const {config}=checked(botTeamTemplateCreateSchema,input);if(config.officialDefaults)throw new Error('本地模板不继承官方默认槽位关系');const id=botTeamTemplateIdSchema.parse(randomUUID());
    this.db.transaction(()=>{
      this.validateSlots(config.slots);
      this.db.prepare("INSERT INTO bot_team_templates(id,origin_json,state,current_revision_id,created_at) VALUES (?,?,'active',NULL,?)")
        .run(id,JSON.stringify({kind:'local'}),this.now());
      const revision=this.insertTemplateRevision(id,1,config);
      this.db.prepare('UPDATE bot_team_templates SET current_revision_id=? WHERE id=?').run(revision,id);
    }).immediate();return this.getTeamTemplate({templateId:id});
  }
  updateTeamTemplate(input:unknown){
    const {templateId,expectedRevisionId,config}=checked(botTeamTemplateUpdateSchema,input);
    if(config.officialDefaults)throw new Error('本地模板不继承官方默认槽位关系');
    this.db.transaction(()=>{
      const row=this.teamTemplate(templateId);
      if(row.state!=='active'||row.current_revision_id!==expectedRevisionId)throw new Error('团队模板已变化或归档，请重新确认');
      if(teamTemplateOrigin.parse(JSON.parse(row.origin_json)).kind==='official')throw new Error('官方团队模板请复制后编辑');
      const revision=this.templateCurrent(row);
      if(revision.digest===botCanonicalDigest(config))return;
      this.validateSlots(config.slots);
      const id=this.insertTemplateRevision(row.id,revision.revision_no+1,config);
      if(this.db.prepare('UPDATE bot_team_templates SET current_revision_id=? WHERE id=? AND current_revision_id=?').run(id,row.id,expectedRevisionId).changes!==1)throw new Error('团队模板保存冲突');
    }).immediate();return this.getTeamTemplate({templateId});
  }
  setTeamTemplateArchived(input:unknown){
    const {templateId,expectedRevisionId,expectedState,archived}=checked(botTeamTemplateArchiveSchema,input);
    this.db.transaction(()=>{
      const row=this.teamTemplate(templateId);
      if(row.current_revision_id!==expectedRevisionId||row.state!==expectedState)throw new Error('团队模板已变化，请重新确认');
      if(teamTemplateOrigin.parse(JSON.parse(row.origin_json)).kind==='official')throw new Error('官方团队模板不可归档');
      this.db.prepare('UPDATE bot_team_templates SET state=? WHERE id=?').run(archived?'archived':'active',templateId);
    }).immediate();return this.getTeamTemplate({templateId});
  }
  private prepareMember(projectId:string,slot:Pick<BotTemplateSlot,'templateId'|'templateRevisionId'>):MemberPreparation{
    const source=this.bots.getTemplateRevision({templateId:slot.templateId,revisionId:slot.templateRevisionId});
    if(source.state!=='active')throw new Error('所选 Bot 模板已归档');
    const id=botInstanceIdSchema.parse(randomUUID()),config=source.revision.config;
    this.bots.validateReferences(config,config);
    const materialized=this.bots.prepareConfig(contentOwner(projectId,id),config);
    return {id,templateId:slot.templateId,revisionId:slot.templateRevisionId,config,...materialized};
  }
  private copiedConfig(source:CopyMemberSource){
    const team=this.team(source.projectId,source.teamId),member=this.member(team,source.instanceId);
    if(this.project(source.projectId).archived_at!==null)throw new Error('复制来源项目已归档');
    if(team.state!=='active'||team.config_revision!==source.expectedTeamRevision||member.state!=='active'||member.current_revision_id!==source.revisionId)
      throw new Error('复制来源团队或具体成员版本已变化，请重新预览');
    const revision=this.currentMember(member),content=this.memberConfig(team,member,revision);
    const original=this.bots.getTemplateRevision({templateId:member.template_id,revisionId:revision.source_template_revision_id});
    if(original.state!=='active')throw new Error('复制来源 Bot 模板已归档');
    this.bots.validateReferences(content.config,content.config);
    return {templateId:member.template_id,revisionId:revision.source_template_revision_id,config:content.config};
  }
  private prepareCopiedMember(projectId:string,source:CopyMemberSource):MemberPreparation{
    const data=this.copiedConfig(source),id=botInstanceIdSchema.parse(randomUUID());
    return {id,copySource:source,...data,...this.bots.prepareConfig(contentOwner(projectId,id),data.config)};
  }
  private assertPreparedSource(p:MemberPreparation){
    if(p.copySource){
      const actual=this.copiedConfig(p.copySource);
      if(actual.templateId!==p.templateId||actual.revisionId!==p.revisionId||!same(actual.config,p.config))throw new Error('原复制成员配置已变化');
      return;
    }
    const actual=this.bots.getTemplateRevision({templateId:p.templateId,revisionId:p.revisionId});
    if(actual.state!=='active'||!same(actual.revision.config,p.config))throw new Error('Bot 模板来源已变化');
    this.bots.validateReferences(p.config,actual.revision.config);
  }
  private writeMember(teamId:BotTeamId,p:MemberPreparation,slotId:BotTemplateSlot['slotId']|null=null,review:BotReviewBinding=noReview){
    this.assertPreparedSource(p);
    this.db.prepare("INSERT INTO bot_instances(id,team_id,template_id,source_slot_id,current_revision_id,state,created_at) VALUES (?,?,?,?,NULL,'active',?)")
      .run(p.id,teamId,p.templateId,slotId,this.now());
    this.bots.content.register(p.prepared);
    const revisionId=this.insertMemberRevision(p.id,1,p.revisionId,p.stored,p.config,review);
    this.db.prepare('UPDATE bot_instances SET current_revision_id=? WHERE id=?').run(revisionId,p.id);
  }
  private insertMemberRevision(id:BotInstanceId,number:number,source:BotRevisionId,stored:BotConfigStored,config:BotConfig,review:BotReviewBinding){
    const revisionId=botInstanceRevisionIdSchema.parse(randomUUID());
    this.db.prepare('INSERT INTO bot_instance_revisions(id,instance_id,source_template_revision_id,revision_no,saved_at,config_json,review_json,digest) VALUES(?,?,?,?,?,?,?,?)')
      .run(revisionId,id,source,number,this.now(),JSON.stringify(stored),JSON.stringify(review),memberDigest(config,review,source));return revisionId;
  }
  listCopySources(input:unknown){
    const {projectId}=checked(z.object({projectId:botReferenceIdSchema}).strict(),input);this.project(projectId,true);
    const rows=z.array(teamRow).parse(this.db.prepare("SELECT t.* FROM bot_teams t JOIN projects p ON p.id=t.project_id WHERE t.project_id<>? AND t.state='active' AND p.archived_at IS NULL ORDER BY t.created_at,t.id").all(projectId));
    return rows.map(row=>{
      const team=this.viewTeam(row),name=z.string().parse(this.db.prepare('SELECT name FROM projects WHERE id=?').pluck().get(row.project_id));
      return {projectId:row.project_id,projectName:name,id:row.id,name:row.name,configRevision:row.config_revision,leadInstanceId:row.lead_instance_id,
        members:team.members.filter(m=>m.state==='active'&&this.bots.templateRevisionMetadata({templateId:m.templateId}).state==='active').map(m=>({
          id:m.id,sourceVersion:m.sourceVersion,config:m.revision.config,
        }))};
    }).filter(t=>t.members.length>0);
  }
  createTeam(input:unknown){
    const {projectId,name,source}=checked(botTeamCreateSchema,input);this.project(projectId,true);
    if(this.db.prepare("SELECT 1 FROM bot_teams WHERE project_id=? AND state='active'").get(projectId))throw new Error('该项目已有有效团队');
    let slots:BotTemplateSlot[],sourceRevisionId:string|null=null,defaults:BotTeamTemplateConfig['officialDefaults'],leadSlotId:string;
    const copySlots=new Map<string,CopyMemberSource>();
    if(source.kind==='template'){
      const tmpl=this.teamTemplate(source.templateId);
      if(tmpl.state!=='active')throw new Error('团队模板已归档');
      if(tmpl.current_revision_id!==source.revisionId)throw new Error('团队模板版本已变化，请重新确认');
      const rev=this.viewTemplate(tmpl,this.templateRevision(tmpl,source.revisionId));sourceRevisionId=rev.revision.id;
      if(rev.origin.kind==='official')defaults=rev.revision.config.officialDefaults;
      slots=rev.revision.config.slots.filter(slot=>source.selectedSlotIds.includes(slot.slotId));
      if(slots.length!==source.selectedSlotIds.length)throw new Error('所选槽位不属于此团队模板版本');
      leadSlotId=source.leadSlotId;
    }else if(source.kind==='copy'){
      if(source.sourceProjectId===projectId)throw new Error('不能把本项目团队复制到自身');
      const origin=this.team(source.sourceProjectId,source.sourceTeamId);
      if(origin.state!=='active'||origin.config_revision!==source.expectedSourceTeamRevision)throw new Error('来源团队已变化，请重新预览');
      slots=source.selectedMemberIds.map(instanceId=>{
        const m=this.member(origin,instanceId),rev=this.currentMember(m),slotId=botSlotIdSchema.parse(randomUUID());
        copySlots.set(slotId,{projectId:origin.project_id,teamId:origin.id,expectedTeamRevision:origin.config_revision,instanceId,revisionId:rev.id});
        return {slotId,templateId:m.template_id,templateRevisionId:rev.source_template_revision_id};
      });
      leadSlotId=[...copySlots].find(([,m])=>m.instanceId===source.leadMemberId)?.[0]??'';
    }else {slots=source.slots;leadSlotId=source.leadSlotId;}
    const teamId=botTeamIdSchema.parse(randomUUID()),groupId=randomUUID();
    const prepared:{slot:BotTemplateSlot;member:MemberPreparation}[]=[];
    try{
      for(const slot of slots){
        const copied=copySlots.get(slot.slotId);
        prepared.push({slot,member:copied?this.prepareCopiedMember(projectId,copied):this.prepareMember(projectId,slot)});
      }
      const lead=prepared.find(item=>item.slot.slotId===leadSlotId);
      if(!lead)throw new Error('负责人必须属于已选成员');
      this.db.transaction(()=>{
        this.project(projectId,true);
        if(this.db.prepare("SELECT 1 FROM bot_teams WHERE project_id=? AND state='active'").get(projectId))throw new Error('该项目已有有效团队');
        if(source.kind==='template'){const current=this.teamTemplate(source.templateId);if(current.state!=='active'||current.current_revision_id!==source.revisionId)throw new Error('团队模板已变化或归档');}
        this.db.prepare("INSERT INTO bot_teams(id,project_id,group_id,name,state,config_revision,source_template_revision_id,created_at) VALUES (?,?,?,?,'active',1,?,?)")
          .run(teamId,projectId,groupId,name,sourceRevisionId,this.now());
        const resolveSlot=(slotId:string)=>prepared.find(p=>p.slot.slotId===slotId)?.member.id??null;
        for(const {member,slot} of prepared){
          const binding=defaults?.memberReviews.find(r=>r.authorSlotId===slot.slotId),reviewer=binding?resolveSlot(binding.reviewerSlotId):null;
          this.writeMember(teamId,member,slot.slotId,binding?(reviewer?{kind:'required',reviewerInstanceId:reviewer}:{kind:'required-unassigned',expectedRole:binding.reviewerLabel}):noReview);
        }
        const initialRules=defaults?botTeamRulesSchema.parse({ordinaryBugReview:{kind:'default-skip'},rules:defaults.checks.map(c=>{
          const memberId=resolveSlot(c.reviewerSlotId);
          return {id:c.id,name:c.name,enabled:true,when:[{kind:'template-kind',value:c.template},...(c.condition==='non-ordinary-bug'?[{kind:'change-kind',value:'non-ordinary-bug'}]:[])],
            ...(c.deferForWorkTypeId?{deferForWorkTypeId:c.deferForWorkTypeId}:{}),checks:[{key:'check',kind:c.kind,memberId,...(memberId?{}:{unassignedLabel:c.reviewerLabel}),
              dimensions:c.dimensions,independentOf:c.independentOf,...(c.waitForKinds?{waitForKinds:c.waitForKinds}:{}),predecessorKeys:[]}]};
        })}):emptyRules;
        const rule=this.insertRules(teamId,1,initialRules);
        this.db.prepare('UPDATE bot_teams SET lead_instance_id=?,rule_revision_id=? WHERE id=?').run(lead.member.id,rule,teamId);
      }).immediate();
    }catch(error){for(const {member} of prepared)this.bots.content.abort(member.prepared.operationId);throw error;}
    return this.getTeam({projectId,teamId});
  }
  addMember(input:unknown){
    const data=checked(botMemberAddSchema,input),team=this.team(data.projectId,data.teamId,true);this.assertVersion(team,data.expectedTeamRevision);
    const p=this.prepareMember(data.projectId,data);
    try{
      this.db.transaction(()=>{
        const latest=this.team(data.projectId,data.teamId,true);this.assertVersion(latest,data.expectedTeamRevision);
        this.writeMember(latest.id,p);this.bump(latest);
      }).immediate();
    }catch(error){this.bots.content.abort(p.prepared.operationId);throw error;}
    return this.getTeam({projectId:data.projectId,teamId:data.teamId});
  }
  getMember(input:unknown){const {projectId,teamId,instanceId}=checked(botInstanceScopeSchema,input);const team=this.team(projectId,teamId);
    return this.viewMember(team,this.member(team,instanceId));}
  hostMemberRevision(input:{projectId:string;teamId:string;instanceId:string;revisionId:string}){
    const d=checked(botInstanceScopeSchema,input && {projectId:input.projectId,teamId:input.teamId,instanceId:input.instanceId});
    const team=this.team(d.projectId,d.teamId),member=this.member(team,d.instanceId);
    const revision=memberRevisionRow.parse(this.db.prepare('SELECT * FROM bot_instance_revisions WHERE instance_id=? AND id=?').get(member.id,input.revisionId));
    return {id:revision.id,digest:revision.digest,...this.memberConfig(team,member,revision)};
  }
  listMemberHistory(input:unknown){
    const {projectId,teamId,instanceId}=checked(botInstanceScopeSchema,input);const team=this.team(projectId,teamId),member=this.member(team,instanceId);
    return z.array(memberRevisionRow).parse(this.db.prepare('SELECT * FROM bot_instance_revisions WHERE instance_id=? ORDER BY revision_no DESC').all(member.id))
      .map(rev=>({id:rev.id,number:rev.revision_no,savedAt:rev.saved_at,digest:rev.digest,sourceTemplateRevisionId:rev.source_template_revision_id,...this.memberConfig(team,member,rev)}));
  }
  private assertOfficialMemberReview(team:TeamRow,member:MemberRow,review:BotReviewBinding){
    if(!team.source_template_revision_id)return;
    const raw=this.db.prepare('SELECT r.config_json,t.origin_json FROM bot_team_template_revisions r JOIN bot_team_templates t ON t.id=r.template_id WHERE r.id=?').get(team.source_template_revision_id);
    const row=z.object({config_json:z.string(),origin_json:z.string()}).parse(raw);
    if(teamTemplateOrigin.parse(JSON.parse(row.origin_json)).kind!=='official')return;
    const config=botTeamTemplateConfigSchema.parse(JSON.parse(row.config_json)),policy=config.officialDefaults?.memberReviews.find(r=>
      r.authorSlotId===member.source_slot_id||config.slots.find(s=>s.slotId===r.authorSlotId)?.templateId===member.template_id);
    if(!policy)return;
    if(review.kind==='none')throw new Error('该官方角色承担方案职责时必须保留独立复核配置');
    if(review.kind==='required'){
      const reviewer=this.member(team,review.reviewerInstanceId),expected=config.slots.find(s=>s.slotId===policy.reviewerSlotId);
      if(!expected)throw new Error('官方独立复核槽位缺失');
      const expectedRoles=this.bots.getTemplateRevision({templateId:expected.templateId,revisionId:expected.templateRevisionId}).revision.config.roleKeys;
      const actual=this.memberConfig(team,reviewer,this.currentMember(reviewer)).config.roleKeys;
      if(!expectedRoles.some(key=>actual.includes(key)))throw new Error('所选成员不属于所需独立复核角色');
    }
  }
  private saveMember(team:TeamRow,member:MemberRow,old:MemberRevision,config:BotConfig,review:BotReviewBinding,source:BotRevisionId,upgradeTarget?:BotRevisionId){
    if(member.state==='archived')throw new Error('已归档成员不可修改');
    const previous=this.memberConfig(team,member,old);
    this.assertReviewer(team,member.id,review);
    this.assertOfficialMemberReview(team,member,review);
    this.bots.validateReferences(config,previous.config,
      upgradeTarget!==undefined); // only exact template upgrade fields may retain real template recommendations
    if(memberDigest(config,review,source)===old.digest)return this.viewMember(team,member);
    const p=this.bots.prepareConfig(owner(team,member.id),config);
    try{
      this.db.transaction(()=>{
        const actualTeam=this.team(team.project_id,team.id,true),actual=this.member(actualTeam,member.id);
        if(actual.current_revision_id!==old.id||actual.state==='archived')throw new Error('成员版本已变化，请重新确认');
        if(upgradeTarget&&this.bots.getTemplate({templateId:member.template_id}).revision.id!==upgradeTarget)throw new Error('目标模板版本已变化，请重新预览');
        this.assertReviewer(actualTeam,actual.id,review);
        this.assertOfficialMemberReview(actualTeam,actual,review);
        this.bots.validateReferences(config,previous.config,upgradeTarget!==undefined);
        this.bots.content.register(p.prepared);
        const revision=this.insertMemberRevision(actual.id,old.revision_no+1,source,p.stored,config,review);
        if(this.db.prepare('UPDATE bot_instances SET current_revision_id=? WHERE id=? AND current_revision_id=?').run(revision,actual.id,old.id).changes!==1)throw new Error('成员版本保存冲突');
        this.bump(actualTeam);
      }).immediate();
    }catch(error){this.bots.content.abort(p.prepared.operationId);throw error;}
    return this.getMember({projectId:team.project_id,teamId:team.id,instanceId:member.id});
  }
  updateMember(input:unknown){
    const d=checked(botMemberUpdateSchema,input),team=this.team(d.projectId,d.teamId,true),member=this.member(team,d.instanceId),old=this.currentMember(member);
    if(old.id!==d.expectedRevisionId)throw new Error('成员版本已变化，请重新确认');
    return this.saveMember(team,member,old,d.config,d.review,old.source_template_revision_id);
  }
  previewUpgrade(input:unknown){
    const d=checked(botInstanceScopeSchema,input),team=this.team(d.projectId,d.teamId,true),member=this.member(team,d.instanceId);
    const current=this.currentMember(member),currentConfig=this.memberConfig(team,member,current).config;
    const from=this.bots.getTemplateRevision({templateId:member.template_id,revisionId:current.source_template_revision_id}),to=this.bots.getTemplate({templateId:member.template_id});
    return {instanceId:member.id,expectedRevisionId:current.id,sourceTemplateRevisionId:from.revision.id,targetTemplateRevisionId:to.revision.id,
      targetDigest:to.revision.digest,sourceVersion:from.revision.number,targetVersion:to.revision.number,available:to.state==='active'&&to.revision.number>from.revision.number,
      differences:botUpgradeFields.map(field=>({field,source:from.revision.config[field],local:currentConfig[field],target:to.revision.config[field],
        localChanged:!same(from.revision.config[field],currentConfig[field]),templateChanged:!same(from.revision.config[field],to.revision.config[field])})).filter(f=>f.localChanged||f.templateChanged)};
  }
  upgradeMember(input:unknown){
    const d=checked(botMemberUpgradeSchema,input),team=this.team(d.projectId,d.teamId,true),member=this.member(team,d.instanceId),old=this.currentMember(member);
    if(old.id!==d.expectedRevisionId)throw new Error('成员版本已变化，请重新预览');
    const target=this.bots.getTemplate({templateId:member.template_id});
    if(target.state!=='active'||target.revision.id!==d.targetTemplateRevisionId)throw new Error('目标模板版本已变化或不可用，请重新预览');
    const current=this.memberConfig(team,member,old);
    const overrides=Object.fromEntries(d.selectedFields.map(field=>[field,target.revision.config[field]]));
    const config=botConfigInputSchema.parse({...current.config,...overrides});
    return this.saveMember(team,member,old,config,current.review,target.revision.id,target.revision.id);
  }
  setMemberState(input:unknown){
    const d=checked(botMemberStateChangeSchema,input);
    this.db.transaction(()=>{
      const team=this.team(d.projectId,d.teamId,true);this.assertVersion(team,d.expectedTeamRevision);
      const member=this.member(team,d.instanceId);
      if(member.state===d.state)return;
      if(member.id===team.lead_instance_id&&d.state!=='active')throw new Error('请先指定其他有效负责人');
      this.db.prepare('UPDATE bot_instances SET state=? WHERE id=?').run(d.state,member.id);this.bump(team);
    }).immediate();return this.getTeam({projectId:d.projectId,teamId:d.teamId});
  }
  setLead(input:unknown){
    const d=checked(botSetLeadSchema,input);
    this.db.transaction(()=>{
      const team=this.team(d.projectId,d.teamId,true);this.assertVersion(team,d.expectedTeamRevision);
      if(team.lead_instance_id===d.instanceId)return;
      if(this.member(team,d.instanceId).state!=='active')throw new Error('负责人必须是有效成员');
      this.db.prepare('UPDATE bot_teams SET lead_instance_id=? WHERE id=?').run(d.instanceId,team.id);this.bump(team);
    }).immediate();return this.getTeam({projectId:d.projectId,teamId:d.teamId});
  }
  saveRules(input:unknown){
    const d=checked(botRuleSaveSchema,input);
    this.db.transaction(()=>{
      const team=this.team(d.projectId,d.teamId,true);this.assertVersion(team,d.expectedTeamRevision);
      const current=this.ruleCurrent(team);
      if(current.id!==d.expectedRuleRevisionId)throw new Error('团队规则已变化，请重新确认');
      this.assertRules(team,d.rules);
      if(same(current.rules,d.rules))return;
      const revision=this.insertRules(team.id,current.number+1,d.rules);
      this.db.prepare('UPDATE bot_teams SET rule_revision_id=? WHERE id=?').run(revision,team.id);this.bump(team);
    }).immediate();return this.getTeam({projectId:d.projectId,teamId:d.teamId});
  }
  setTeamArchived(input:unknown){
    const d=checked(botTeamArchiveSchema,input);
    this.db.transaction(()=>{
      this.project(d.projectId,true);
      const team=this.team(d.projectId,d.teamId);this.assertVersion(team,d.expectedTeamRevision);
      const state=d.archived?'archived':'active';
      if(team.state===state)return;
      if(d.archived){
        if(this.db.prepare("SELECT 1 FROM bot_work_runs WHERE team_id=? AND (ended_at IS NULL OR state NOT IN ('delivered','cancelled','failed')) LIMIT 1").get(team.id))
          throw new Error('团队仍有未安全收口的工作，不能归档');
        const pending=z.array(z.object({id:z.string().uuid()})).parse(this.db.prepare("SELECT l.id FROM bot_launch_preparations l JOIN bot_works w ON w.id=l.work_id WHERE w.team_id=? AND l.state='prepared'").all(team.id));
        if(pending.length){
          const sample=(this.launchClock??new BotLaunchClock(this.db,this.now)).sample();
          for(const launch of pending)rejectPrepared(this.db,launch.id,'team-archived',sample,'local-user');
        }
      }
      if(!d.archived&&this.db.prepare("SELECT 1 FROM bot_teams WHERE project_id=? AND state='active' AND id<>?").get(team.project_id,team.id))
        throw new Error('该项目已有有效团队');
      this.db.prepare('UPDATE bot_teams SET state=? WHERE id=?').run(state,team.id);this.bump(team);
    }).immediate();return this.getTeam({projectId:d.projectId,teamId:d.teamId});
  }
}
