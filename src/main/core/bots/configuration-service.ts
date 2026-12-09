import {botDraftSourceSchema,type BotDraftSource} from '@shared/bot-config';
import { botSeedId } from './seed-id';
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import {
  botTemplateIdSchema,botRevisionIdSchema,botWorkTypeIdSchema,botTemplateStatusSchema,botTemplateOriginSchema,
  botDigestSchema,botConfigInputSchema,botConfigStoredSchema,botTemplateCreateSchema,botTemplateCopySchema,botTemplateUpdateSchema,
  botTemplateArchiveSchema,botWorkTypeCreateSchema,
  type BotConfig,type BotConfigStored,type BotReferenceIssue,type BotTemplateOrigin,type BotTemplateId,
} from '@shared/bot-config';
import { BotContentStore, botCanonicalDigest, type BotContentOwner,type PreparedBotContent } from './content-store';
import type { OfficialMethodInstallationResult,PreparedOfficialMethodInstallation } from './official-methods';

const templateRow=z.object({
  id:botTemplateIdSchema,origin_json:z.string(),state:botTemplateStatusSchema,
  current_revision_id:botRevisionIdSchema.nullable(),created_at:z.number().int(),
});
const revisionRow=z.object({
  id:botRevisionIdSchema,template_id:botTemplateIdSchema,revision_no:z.number().int().positive(),
  saved_at:z.number().int(),config_json:z.string(),digest:botDigestSchema,
});
const workTypeRow=z.object({id:botWorkTypeIdSchema,name:z.string(),normalized_name:z.string(),created_at:z.number().int()});
const templateListInput=z.object({includeArchived:z.boolean().optional()}).strict();
const historyInput=z.object({templateId:botTemplateIdSchema}).strict();
const getRevisionInput=z.object({templateId:botTemplateIdSchema,revisionId:botRevisionIdSchema}).strict();
const stateSchema=z.object({id:z.string(),kind:z.string(),managed:z.number(),enabled:z.number(),present:z.number(),validity:z.string()});
type TemplateRow=z.infer<typeof templateRow>;
type RevisionRow=z.infer<typeof revisionRow>;

function parse<T>(schema:z.ZodType<T>,input:unknown):T {
  const result=schema.safeParse(input);
  if(result.success)return result.data;
  const issue=result.error.issues[0];
  throw new Error('Bot 配置无效：'+(issue?.path.join('.')||'输入')+' '+(issue?.message||'校验失败'));
}
function nameKey(name:string){return name.normalize('NFKC').trim().toLocaleLowerCase('und');}
const existingProfile=z.object({id:z.string()});
const modelIdentity=(model:BotConfig['model'])=>botCanonicalDigest(model);
function skillIdentity(skill:BotConfig['skills'][number]){return botCanonicalDigest(skill);}
const templateOwner=(id:BotTemplateId):BotContentOwner=>({kind:'template',id,projectId:null});
export type BotAvatarDecoder=(data:Buffer)=>{width:number;height:number}|null;
function imageBytes(avatar:Extract<BotConfig['avatar'],{kind:'image'}>,decode:BotAvatarDecoder|undefined):Buffer {
  const bytes=Buffer.from(avatar.base64,'base64');
  if(!bytes.length||bytes.length>2*1024*1024||bytes.toString('base64')!==avatar.base64)throw new Error('头像图片编码或大小无效（最大 2 MiB）');
  const valid=avatar.mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
    avatar.mime==='image/jpeg'?bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217:
    bytes.length>=12&&bytes.subarray(0,4).toString('ascii')==='RIFF'&&bytes.subarray(8,12).toString('ascii')==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length;
  if(!valid||!decode)throw new Error('头像文件格式无效或图片解码器不可用');
  const size=decode(bytes);
  if(!size||!Number.isInteger(size.width)||!Number.isInteger(size.height)||size.width<=0||size.height<=0||size.width>4096||size.height>4096)throw new Error('头像图片无法解码或尺寸超出范围');
  return bytes;
}
export class BotConfigurationService {
  readonly content:BotContentStore;
  constructor(readonly sqlite:Database.Database,contentRoot:string,private readonly options:{now?:()=>number;decodeAvatar?:BotAvatarDecoder;officialMethodAvailable?:(id:string)=>boolean}={}) {
    this.content=new BotContentStore(sqlite,contentRoot,this.now);
  }
  private now=()=>this.options.now?.()??Date.now();
  listWorkTypes() {
    return z.array(workTypeRow).parse(this.sqlite.prepare('SELECT * FROM bot_work_types ORDER BY normalized_name,id').all())
      .map(row=>({id:row.id,name:row.name,createdAt:row.created_at}));
  }
  createWorkType(input:unknown){
    const {name}=parse(botWorkTypeCreateSchema,input),normalized=nameKey(name);
    if(!normalized)throw new Error('工作类型名称不能为空');
    return this.sqlite.transaction(()=>{
      if(this.sqlite.prepare('SELECT 1 FROM bot_work_types WHERE normalized_name=?').get(normalized))throw new Error('工作类型名称已存在');
      const id=botWorkTypeIdSchema.parse(randomUUID()),createdAt=this.now();
      this.sqlite.prepare('INSERT INTO bot_work_types (id,name,normalized_name,created_at) VALUES (?,?,?,?)').run(id,name,normalized,createdAt);
      return {id,name,createdAt};
    }).immediate();
  }
  ensureSeedWorkType(name:string){
    const parsed=parse(botWorkTypeCreateSchema,{name}),normalized=nameKey(parsed.name);
    return this.sqlite.transaction(()=>{
      const existing=this.sqlite.prepare('SELECT * FROM bot_work_types WHERE normalized_name=?').get(normalized);
      if(existing){const row=workTypeRow.parse(existing);return {id:row.id,name:row.name,createdAt:row.created_at};}
      const id=botWorkTypeIdSchema.parse(botSeedId('work-type',normalized)),createdAt=this.now();
      this.sqlite.prepare('INSERT INTO bot_work_types(id,name,normalized_name,created_at) VALUES(?,?,?,?)').run(id,parsed.name,normalized,createdAt);
      return {id,name:parsed.name,createdAt};
    }).immediate();
  }
  private template(rawId:unknown):TemplateRow {
    const id=parse(botTemplateIdSchema,rawId),raw=this.sqlite.prepare('SELECT * FROM bot_templates WHERE id=?').get(id);
    if(!raw)throw new Error('Bot 模板不存在');
    return templateRow.parse(raw);
  }
  private revision(templateId:BotTemplateId,rawId:unknown):RevisionRow {
    const id=parse(botRevisionIdSchema,rawId);
    const raw=this.sqlite.prepare('SELECT * FROM bot_template_revisions WHERE template_id=? AND id=?').get(templateId,id);
    if(!raw)throw new Error('Bot 模板版本不存在或归属不符');
    return revisionRow.parse(raw);
  }
  private current(template:TemplateRow):RevisionRow{
    if(!template.current_revision_id)throw new Error('Bot 模板没有有效的当前版本');
    return this.revision(template.id,template.current_revision_id);
  }
  private assertExpected(template:TemplateRow,expected:string){
    if(template.current_revision_id!==expected)throw new Error('Bot 模板已发生变化，请重新打开后确认');
  }
  private stored(row:RevisionRow):BotConfigStored{return botConfigStoredSchema.parse(JSON.parse(row.config_json));}
  readConfig(owner:BotContentOwner,stored:BotConfigStored,expectedDigest?:string):BotConfig{
    const avatar=stored.avatar.kind==='initials'?stored.avatar:{kind:'image',mime:stored.avatar.mime,base64:this.content.read(owner,'avatar',stored.avatar.content).toString('base64')};
    const config=botConfigInputSchema.parse({
      ...stored,avatar,
      soul:this.content.read(owner,'soul',stored.soul).toString('utf8'),
      scope:this.content.read(owner,'scope',stored.scope).toString('utf8'),
      sop:this.content.read(owner,'sop',stored.sop).toString('utf8'),
    });
    if(expectedDigest&&botCanonicalDigest(config)!==expectedDigest)throw new Error('Bot 版本内容摘要不符');
    return config;
  }
  prepareConfig(owner:BotContentOwner,config:BotConfig):{prepared:PreparedBotContent;stored:BotConfigStored}{
    const files:{kind:'soul'|'scope'|'sop'|'avatar';bytes:Buffer}[]=[
      {kind:'soul',bytes:Buffer.from(config.soul)},{kind:'scope',bytes:Buffer.from(config.scope)},{kind:'sop',bytes:Buffer.from(config.sop)},
    ];
    if(config.avatar.kind==='image')files.push({kind:'avatar',bytes:imageBytes(config.avatar,this.options.decodeAvatar)});
    const prepared=this.content.prepare(owner,files);
    try{
      const ref=(kind:typeof files[number]['kind'])=>{
        const found=prepared.objects.find(item=>item.kind===kind);if(!found)throw new Error('Bot 版本缺少必要正文');return found.ref;
      };
      const avatar=config.avatar.kind==='initials'?config.avatar:{kind:'image',mime:config.avatar.mime,content:ref('avatar')};
      return {prepared,stored:botConfigStoredSchema.parse({...config,avatar,soul:ref('soul'),scope:ref('scope'),sop:ref('sop')})};
    }catch(error){this.content.abort(prepared.operationId);throw error;}
  }
  /** Saving a reference is not evidence its execution is permitted or possible.
   * Unknown old references survive an edit/copy; new fabricated IDs do not. */
  validateReferences(config:BotConfig,previous?:BotConfig,allowRecommendations=false,pendingWorkTypes?:ReadonlySet<string>,pendingOfficialMethods?:ReadonlySet<string>):void{
    for(const id of config.workTypeIds)if(!pendingWorkTypes?.has(id)&&!this.sqlite.prepare('SELECT 1 FROM bot_work_types WHERE id=?').get(id))throw new Error('所选工作类型不存在');
    if(config.model.kind==='profile'){
      if(!this.sqlite.prepare('SELECT 1 FROM ai_profiles WHERE id=?').get(config.model.profileId)&&(!previous||modelIdentity(previous.model)!==modelIdentity(config.model)))
        throw new Error('所选 Agent 配置不存在');
    }else if(!allowRecommendations&&(!previous||modelIdentity(previous.model)!==modelIdentity(config.model)))throw new Error('请选择实际 Agent 配置');
    for(const ref of config.skills){
      const unchanged=previous?.skills.some(old=>skillIdentity(old)===skillIdentity(ref));
      if(ref.kind==='catalog'){
        const candidate=this.sqlite.prepare("SELECT 1 FROM capability_registry WHERE id=? AND kind='skill'").get(ref.capabilityId);
        if(!candidate&&!unchanged&&!pendingOfficialMethods?.has(ref.capabilityId))throw new Error('所选 Skill 不存在');
      }else if(!allowRecommendations&&!unchanged)throw new Error('请选择实际纳管的 Skill');
    }
  }
  referenceIssues(config:BotConfig):BotReferenceIssue[]{
    const issues:BotReferenceIssue[]=[];
    if(config.model.kind==='recommendation')issues.push({kind:'model-unbound',model:config.model.model});
    else{
      const found=existingProfile.safeParse(this.sqlite.prepare('SELECT id FROM ai_profiles WHERE id=?').get(config.model.profileId));
      if(!found.success)issues.push({kind:'profile-missing',profileId:config.model.profileId});
      else issues.push({kind:'model-unverified',profileId:config.model.profileId,model:config.model.model});
    }
    for(const ref of config.skills){
      if(ref.kind==='recommendation'){issues.push({kind:'skill-unbound',methodKey:ref.methodKey});continue;}
      const raw=this.sqlite.prepare('SELECT id,kind,managed,enabled,present,validity,source_scope FROM capability_registry WHERE id=?').get(ref.capabilityId) as ({source_scope?:string}&Record<string,unknown>)|undefined;
      const found=stateSchema.safeParse(raw);
      if(!found.success||found.data.kind!=='skill'||!found.data.managed||!found.data.enabled||!found.data.present||found.data.validity!=='valid'||raw?.source_scope==='bot-method'&&!this.options.officialMethodAvailable?.(ref.capabilityId))
        issues.push({kind:'skill-unavailable',capabilityId:ref.capabilityId});
      else issues.push({kind:'skill-version-unverified',capabilityId:ref.capabilityId});
    }
    return issues;
  }
  private view(template:TemplateRow,row:RevisionRow){
    const config=this.readConfig(templateOwner(template.id),this.stored(row),row.digest);
    return {
      id:template.id,origin:botTemplateOriginSchema.parse(JSON.parse(template.origin_json)),state:template.state,
      revision:{id:row.id,number:row.revision_no,savedAt:row.saved_at,digest:row.digest,config},
      createdAt:template.created_at,referenceIssues:this.referenceIssues(config),
    };
  }
  listTemplates(input:unknown={}){
    const {includeArchived}=parse(templateListInput,input);
    const rows=z.array(templateRow).parse(this.sqlite.prepare('SELECT * FROM bot_templates '+(includeArchived?'':"WHERE state='active' ")+'ORDER BY created_at,id').all());
    return rows.map(row=>this.view(row,this.current(row)));
  }
  getTemplate(input:unknown){
    const {templateId}=parse(historyInput,input),template=this.template(templateId);
    return this.view(template,this.current(template));
  }
  getTemplateRevision(input:unknown){
    const {templateId,revisionId}=parse(getRevisionInput,input),template=this.template(templateId);
    return this.view(template,this.revision(template.id,revisionId));
  }
  /** Metadata lookup deliberately does not reread template files when a project
   * member already owns an independently frozen copy. */
  templateRevisionMetadata(input:{templateId:string;revisionId?:string}){
    const template=this.template(input.templateId),row=input.revisionId?this.revision(template.id,input.revisionId):this.current(template);
    return {templateId:template.id,state:template.state,id:row.id,number:row.revision_no,digest:row.digest,savedAt:row.saved_at};
  }
  listTemplateHistory(input:unknown){
    const {templateId}=parse(historyInput,input),template=this.template(templateId);
    const rows=z.array(revisionRow).parse(this.sqlite.prepare('SELECT * FROM bot_template_revisions WHERE template_id=? ORDER BY revision_no DESC').all(template.id));
    return rows.map(row=>this.view(template,row).revision);
  }
  private insertRevision(templateId:BotTemplateId,version:number,stored:BotConfigStored,digest:string){
    const id=botRevisionIdSchema.parse(randomUUID());
    this.sqlite.prepare('INSERT INTO bot_template_revisions (id,template_id,revision_no,saved_at,config_json,digest) VALUES (?,?,?,?,?,?)')
      .run(id,templateId,version,this.now(),JSON.stringify(stored),digest);
    return id;
  }
  private create(config:BotConfig,origin:BotTemplateOrigin,previous?:BotConfig,stableId?:BotTemplateId){
    this.validateReferences(config,previous,origin.kind==='official');
    const templateId=stableId??botTemplateIdSchema.parse(randomUUID());
    const {prepared,stored}=this.prepareConfig(templateOwner(templateId),config);
    try{
      this.sqlite.transaction(()=>{
        this.validateReferences(config,previous,origin.kind==='official');
        this.sqlite.prepare("INSERT INTO bot_templates (id,origin_json,state,current_revision_id,created_at) VALUES (?,?,'active',NULL,?)")
          .run(templateId,JSON.stringify(origin),this.now());
        this.content.register(prepared);
        const revisionId=this.insertRevision(templateId,1,stored,botCanonicalDigest(config));
        this.sqlite.prepare('UPDATE bot_templates SET current_revision_id=? WHERE id=?').run(revisionId,templateId);
      }).immediate();
    }catch(error){this.content.abort(prepared.operationId);throw error;}
    return this.getTemplate({templateId});
  }
  /** Only the installer computes these IDs. A concurrent user-created type
   * with the same normalized name is rechecked before the batch commits. */
  planSeedWorkType(name:string){
    const parsed=parse(botWorkTypeCreateSchema,{name}),normalized=nameKey(parsed.name);
    const prior=this.sqlite.prepare('SELECT * FROM bot_work_types WHERE normalized_name=?').get(normalized);
    return {name:parsed.name,id:prior?workTypeRow.parse(prior).id:botWorkTypeIdSchema.parse(botSeedId('work-type',normalized))};
  }
  /** Prepare immutable files outside SQLite, then advance method pointers,
   * official role revisions, work types and the team pointer in one transaction. */
  installOfficialSet<T>(input:{types:readonly ReturnType<BotConfigurationService['planSeedWorkType']>[];templates:readonly {seedKey:string;config:unknown}[];methods?:PreparedOfficialMethodInstallation},
    finish:(templates:ReturnType<BotConfigurationService['getTemplate']>[],methods:OfficialMethodInstallationResult[]|null)=>T):T{
    if(this.sqlite.inTransaction)throw new Error('官方种子物化必须在独立事务前');
    const pendingTypes=new Set<string>(input.types.map(t=>t.id));
    type Candidate={id:BotTemplateId;seedKey:string;config:BotConfig;origin:BotTemplateOrigin;expected:RevisionRow|null;
      prepared:ReturnType<BotConfigurationService['prepareConfig']>|null};
    const candidates:Candidate[]=[];
    try{
      for(const entry of input.templates){
        const origin=botTemplateOriginSchema.parse({kind:'official',seedKey:entry.seedKey}),config=parse(botConfigInputSchema,entry.config),
          id=botTemplateIdSchema.parse(botSeedId('template',entry.seedKey));
        if(candidates.some(c=>c.id===id))throw new Error('官方种子逻辑键重复');
        this.validateReferences(config,undefined,true,pendingTypes,input.methods?.capabilityIds);
        const raw=this.sqlite.prepare('SELECT * FROM bot_templates WHERE id=?').get(id);
        let expected:RevisionRow|null=null;
        if(raw){
          const row=templateRow.parse(raw),view=this.view(row,this.current(row));
          if(view.origin.kind!=='official'||view.origin.seedKey!==entry.seedKey||row.state!=='active')throw new Error('官方模板稳定 ID 与实际源冲突');
          expected=this.current(row);
        }
        const prepared=expected&&expected.digest===botCanonicalDigest(config)?null:this.prepareConfig(templateOwner(id),config);
        candidates.push({id,seedKey:entry.seedKey,config,origin,expected,prepared});
      }
      return this.sqlite.transaction(()=>{
        const methodInstallation=input.methods?.publish(candidates.some(c=>c.expected!==null)&&candidates.some(c=>c.prepared!==null))??null;
        for(const type of input.types)if(this.ensureSeedWorkType(type.name).id!==type.id)throw new Error('官方工作类型登记竞争');
        for(const item of candidates){
          this.validateReferences(item.config,undefined,true);
          const raw=this.sqlite.prepare('SELECT * FROM bot_templates WHERE id=?').get(item.id);
          if(item.expected){
            const row=templateRow.parse(raw),origin=botTemplateOriginSchema.parse(JSON.parse(row.origin_json));
            if(row.state!=='active'||origin.kind!=='official'||origin.seedKey!==item.seedKey)throw new Error('官方模板稳定身份已变化');
            this.assertExpected(row,item.expected.id);
            if(!item.prepared)continue;
            this.content.register(item.prepared.prepared);
            const rev=this.insertRevision(item.id,item.expected.revision_no+1,item.prepared.stored,botCanonicalDigest(item.config));
            if(this.sqlite.prepare('UPDATE bot_templates SET current_revision_id=? WHERE id=? AND current_revision_id=?').run(rev,item.id,item.expected.id).changes!==1)
              throw new Error('官方模板升级竞争');
          }else{
            if(raw||!item.prepared)throw new Error('官方模板登记竞争');
            this.sqlite.prepare("INSERT INTO bot_templates (id,origin_json,state,current_revision_id,created_at) VALUES (?,?,'active',NULL,?)")
              .run(item.id,JSON.stringify(item.origin),this.now());
            this.content.register(item.prepared.prepared);
            const rev=this.insertRevision(item.id,1,item.prepared.stored,botCanonicalDigest(item.config));
            this.sqlite.prepare('UPDATE bot_templates SET current_revision_id=? WHERE id=?').run(rev,item.id);
          }
        }
        return finish(candidates.map(c=>this.getTemplate({templateId:c.id})),methodInstallation);
      }).immediate();
    }catch(error){for(const item of candidates)if(item.prepared)this.content.abort(item.prepared.prepared.operationId);throw error;}
  }
  ensureOfficialTemplate(seedKey:string,raw:unknown){
    return this.installOfficialSet({types:[],templates:[{seedKey,config:raw}]},templates=>templates[0]);
  }
  createTemplate(input:unknown,draftSource?:BotDraftSource){
    const {config,draftReceiptId}=parse(botTemplateCreateSchema,input);
    if(!!draftReceiptId!==!!draftSource||draftSource&&draftSource.requestId!==draftReceiptId)throw new Error('AI 草稿来源收据不可核');
    return this.create(config,{kind:'local',...(draftSource?{draftSource:botDraftSourceSchema.parse(draftSource)}:{})});
  }
  copyTemplate(input:unknown,draftSource?:BotDraftSource){
    const {templateId,revisionId,config,draftReceiptId}=parse(botTemplateCopySchema,input),template=this.template(templateId);
    if(!!draftReceiptId!==!!draftSource||draftSource&&draftSource.requestId!==draftReceiptId)throw new Error('AI 草稿来源收据不可核');
    const source=this.view(template,this.revision(template.id,revisionId));
    return this.create(config,{kind:'copied',sourceTemplateId:template.id,sourceRevisionId:revisionId,...(draftSource?{draftSource:botDraftSourceSchema.parse(draftSource)}:{})},source.revision.config);
  }
  updateTemplate(input:unknown){
    const {templateId,expectedRevisionId,config}=parse(botTemplateUpdateSchema,input),template=this.template(templateId);
    this.assertExpected(template,expectedRevisionId);
    if(template.state!=='active')throw new Error('已归档模板不可编辑，请先启用');
    const previous=this.view(template,this.current(template));
    if(previous.origin.kind==='official')throw new Error('官方模板请复制为自定义模板后编辑');
    this.validateReferences(config,previous.revision.config);
    const digest=botCanonicalDigest(config);
    if(digest===previous.revision.digest)return previous;
    const {prepared,stored}=this.prepareConfig(templateOwner(template.id),config);
    try{
      this.sqlite.transaction(()=>{
        const actual=this.template(template.id);
        this.assertExpected(actual,expectedRevisionId);
        if(actual.state!=='active')throw new Error('Bot 模板已归档');
        this.validateReferences(config,previous.revision.config);
        this.content.register(prepared);
        const revisionId=this.insertRevision(template.id,previous.revision.number+1,stored,digest);
        const changed=this.sqlite.prepare("UPDATE bot_templates SET current_revision_id=? WHERE id=? AND current_revision_id=? AND state='active'").run(revisionId,template.id,expectedRevisionId);
        if(changed.changes!==1)throw new Error('Bot 模板保存冲突');
      }).immediate();
    }catch(error){this.content.abort(prepared.operationId);throw error;}
    return this.getTemplate({templateId});
  }
  setArchived(input:unknown){
    const {templateId,expectedRevisionId,expectedState,archived}=parse(botTemplateArchiveSchema,input);
    this.sqlite.transaction(()=>{
      const template=this.template(templateId);
      this.assertExpected(template,expectedRevisionId);
      if(template.state!==expectedState)throw new Error('Bot 模板状态发生变化，请重新确认');
      if(botTemplateOriginSchema.parse(JSON.parse(template.origin_json)).kind==='official')throw new Error('官方模板不可归档');
      this.sqlite.prepare('UPDATE bot_templates SET state=? WHERE id=? AND current_revision_id=?').run(archived?'archived':'active',template.id,expectedRevisionId);
    }).immediate();
    return this.getTemplate({templateId});
  }
}
