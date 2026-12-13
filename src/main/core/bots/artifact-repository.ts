import type Database from 'better-sqlite3';
import { z } from 'zod';
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import { botContentRefSchema,botDigestSchema,botInstanceIdSchema,botReferenceIdSchema,botTeamIdSchema } from '@shared/bot-config';
import { botWorkIdSchema,botWorkRunIdSchema } from '@shared/bot-work';
import { botArtifactIdSchema,botArtifactVersionIdSchema,botArtifactRefSchema,botArtifactLookupSchema,botArtifactTemplateSchema,botAttemptIdSchema,botInputVersionSchema,
  type BotArtifactRef,type BotInputVersion } from '@shared/bot-execution';
import { botPlanNodeKey,botPlanNodeRefSchema,type BotPlanOutputRef } from '@shared/bot-plan';
import { BotContentStore,botCanonicalDigest,type BotContentOwner } from './content-store';
import { markdownTemplate } from './work-markdown';
import type { BotPlanService } from './plan-service';
import {nativeCommandObservationSchema} from './native-command-observation';
const artifactRow=z.object({
  id:botArtifactIdSchema,work_id:botWorkIdSchema,work_run_id:botWorkRunIdSchema,node_key:z.string(),output_key:z.string(),
  current_version_id:botArtifactVersionIdSchema.nullable(),created_at:z.number().int(),
});
const versionRow=z.object({
  id:botArtifactVersionIdSchema,artifact_id:botArtifactIdSchema,ordinal:z.number().int().positive(),attempt_id:botAttemptIdSchema,
  author_id:botInstanceIdSchema,actor_binding_id:z.string().uuid(),source_task_id:botReferenceIdSchema,source_run_id:botReferenceIdSchema,source_turn_id:botReferenceIdSchema,
  client_request_id:botReferenceIdSchema,intent_digest:botDigestSchema,artifact_type:z.string(),template_json:z.string(),content_id:botContentRefSchema.shape.id,
  content_ref_json:z.string(),relative_path:z.string(),digest:botDigestSchema,inputs_json:z.string(),git_proof_json:z.string().nullable(),created_at:z.number().int(),
});
export const gitArtifactProofSchema=z.object({workspaceId:botReferenceIdSchema,commitSha:z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/),
  baseCommit:z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/),actualReceiptId:botReferenceIdSchema,receiptDigest:botDigestSchema,
  nativeCommand:nativeCommandObservationSchema.optional()}).strict();
export type GitArtifactProof=z.infer<typeof gitArtifactProofSchema>;
export type ArtifactRow=z.infer<typeof artifactRow>;
export type ArtifactVersionRow=z.infer<typeof versionRow>;
export const artifactVersionRef=(row:ArtifactVersionRow):BotArtifactRef=>({artifactId:row.artifact_id,versionId:row.id,ordinal:row.ordinal,digest:row.digest});
export const artifactLogicalPath=(kind:string,id:string,ordinal:number)=>'artifacts/'+kind+'/'+id+'/v'+String(ordinal).padStart(4,'0')+'.md';

/** Current user-side read permission is separate from historical artifact
 * identity and from permission to run the original author again. */
export function assertArtifactReadable(db:Database.Database,artifact:BotArtifactView,projectId:string,teamId:string){
  const owner=db.prepare(`SELECT t.state AS team_state,p.archived_at AS project_archive,
      a.state AS binding_state,a.phase AS binding_phase,a.task_id,a.instance_id,a.work_run_id,a.node_key,w.source_task_id,
      source.project_id AS task_project,source.archived_at AS task_archive,m.archived_at AS agent_archive
      FROM bot_works w JOIN bot_teams t ON t.id=w.team_id AND t.project_id=w.project_id JOIN projects p ON p.id=w.project_id
      JOIN bot_work_actor_bindings a ON a.work_id=w.id AND a.id=?
      JOIN tasks source ON source.id=a.task_id JOIN agent_tasks m ON m.task_id=source.id
      WHERE w.id=? AND w.project_id=? AND w.team_id=?`).get(artifact.actorBindingId,artifact.workId,projectId,teamId) as
    {team_state:string;project_archive:number|null;binding_state:string;binding_phase:string;task_id:string;instance_id:string;work_run_id:string|null;node_key:string|null;
      task_project:string|null;task_archive:number|null;agent_archive:string|null;source_task_id:string|null}|undefined;
  if(!owner||owner.team_state!=='active'||owner.project_archive!==null||owner.binding_state!=='active'||owner.task_id!==artifact.source.taskId||
    owner.instance_id!==artifact.authorId||owner.work_run_id!==artifact.workRunId||
    (owner.node_key===null?owner.binding_phase!=='accepted':owner.node_key!==artifact.nodeKey)||
    owner.task_project!==projectId||owner.task_archive!==null||owner.agent_archive!==null)
    throw Error('原成果项目、团队或任务授权已失效');
  if(owner.source_task_id&&!db.prepare('SELECT 1 FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=? AND t.project_id=? AND t.archived_at IS NULL AND a.archived_at IS NULL').get(owner.source_task_id,projectId))
    throw Error('原 Work 入口任务已撤权或归档');
  const attempt=db.prepare(`SELECT work_id,work_run_id,node_key,member_id,agent_task_id,agent_run_id,agent_turn_id,
    source_actor_id,source_task_id,source_run_id,source_turn_id,delegation_id,agent_attempt_id
    FROM bot_execution_attempts WHERE id=?`).get(artifact.attemptId) as
    {work_id:string;work_run_id:string;node_key:string;member_id:string;agent_task_id:string|null;agent_run_id:string|null;agent_turn_id:string|null;
      source_actor_id:string;source_task_id:string;source_run_id:string;source_turn_id:string;delegation_id:string|null;agent_attempt_id:string|null}|undefined;
  if(!attempt||attempt.work_id!==artifact.workId||attempt.work_run_id!==artifact.workRunId||attempt.node_key!==artifact.nodeKey||attempt.member_id!==artifact.authorId||
    attempt.agent_task_id!==artifact.source.taskId||attempt.agent_run_id!==artifact.source.runId||attempt.agent_turn_id!==artifact.source.turnId)
    throw Error('原成果尝试与实际任务不符');
  // A lead binding has no node. A direct attempt supplies its node and
  // must have been issued by this very actor in the same task, run and turn.
  if(owner.node_key===null&&(attempt.delegation_id!==null||attempt.agent_attempt_id!==null||
    attempt.source_actor_id!==artifact.actorBindingId||attempt.source_task_id!==artifact.source.taskId||
    attempt.source_run_id!==artifact.source.runId||attempt.source_turn_id!==artifact.source.turnId))
    throw Error('原成果尝试与实际任务不符');
}

/** Private byte storage and exact version lookup. It never opens caller paths,
 * resolves "latest" for a historical request or substitutes other Work data. */
export class BotArtifactRepository {
  constructor(readonly db:Database.Database,readonly content:BotContentStore,private readonly plans:BotPlanService){}
  owner(workId:string):BotContentOwner{
    const row=z.object({id:botWorkIdSchema,project_id:botReferenceIdSchema}).parse(this.db.prepare('SELECT id,project_id FROM bot_works WHERE id=?').get(workId));
    return {kind:'work',id:row.id,projectId:row.project_id};
  }
  output(runId:string,ref:BotPlanOutputRef){
    const raw=this.db.prepare('SELECT * FROM bot_artifacts WHERE work_run_id=? AND node_key=? AND output_key=?').get(runId,botPlanNodeKey(ref.node),ref.outputKey);
    return raw?artifactRow.parse(raw):null;
  }
  byId(runId:string,id:string){
    const raw=this.db.prepare('SELECT * FROM bot_artifacts WHERE work_run_id=? AND id=?').get(runId,id);
    if(!raw)throw new Error('产物不属于该 WorkRun');return artifactRow.parse(raw);
  }
  versionRow(artifact:ArtifactRow,id:string){
    const raw=this.db.prepare('SELECT * FROM bot_artifact_versions WHERE artifact_id=? AND id=?').get(artifact.id,id);
    if(!raw)throw new Error('产物版本不存在或归属不符');return versionRow.parse(raw);
  }
  view(artifact:ArtifactRow,row:ArtifactVersionRow){
    const content=botContentRefSchema.parse(JSON.parse(row.content_ref_json)),template=botArtifactTemplateSchema.parse(JSON.parse(row.template_json));
    if(row.artifact_id!==artifact.id||row.content_id!==content.id||row.digest!==content.digest||template.schemaDigest!==markdownTemplate(template.kind).schemaDigest||
      row.relative_path!==artifactLogicalPath(template.kind,artifact.id,row.ordinal))throw new Error('产物模板、归属或字节引用不一致');
    const owner=this.owner(artifact.work_id),team=z.object({team_id:botTeamIdSchema}).parse(this.db.prepare('SELECT team_id FROM bot_works WHERE id=? AND project_id=?').get(artifact.work_id,owner.projectId));
    const bytes=this.content.read(owner,'artifact',content),markdown=bytes.toString('utf8');
    if(!Buffer.from(markdown,'utf8').equals(bytes))throw new Error('产物不是已封存 UTF-8 正文');
    const inputs=z.array(botInputVersionSchema).parse(JSON.parse(row.inputs_json));
    const gitProof=row.git_proof_json===null?null:gitArtifactProofSchema.parse(JSON.parse(row.git_proof_json));
    if((template.kind==='implementation')!==(gitProof!==null))throw new Error('实现产物缺实际版本证明');
    // These execution facts are also sealed in the actual Markdown header.
    // A database projection alone must not substitute different Git inputs
    // or commits for the original immutable result.
    const boundary=markdown.indexOf('\n---\n',4);
    if(!markdown.startsWith('---\n')||boundary<0)throw Error('已封存产物缺原元数据');
    const {metadata:h}=z.object({schema:z.literal('willyou-work-markdown/v1'),metadata:z.object({artifactId:botArtifactIdSchema,versionId:botArtifactVersionIdSchema,attemptId:botAttemptIdSchema,
      projectId:botReferenceIdSchema,teamId:botTeamIdSchema,workId:botWorkIdSchema,workRunId:botWorkRunIdSchema,node:botPlanNodeRefSchema,outputKey:z.string(),ordinal:z.number().int().positive(),
      authorInstanceId:botInstanceIdSchema,actualActorBindingId:z.string().uuid(),actualTaskId:botReferenceIdSchema,actualRunId:botReferenceIdSchema,actualTurnId:botReferenceIdSchema,
      artifactType:z.string(),template:z.object({kind:botArtifactTemplateSchema.shape.kind,version:z.literal(1)}),inputs:z.array(botInputVersionSchema),gitProof:gitArtifactProofSchema.nullable()})}).parse(JSON.parse(markdown.slice(4,boundary)));
    if(h.artifactId!==artifact.id||h.versionId!==row.id||h.attemptId!==row.attempt_id||h.projectId!==owner.projectId||h.teamId!==team.team_id||h.workId!==artifact.work_id||
      h.workRunId!==artifact.work_run_id||botPlanNodeKey(h.node)!==artifact.node_key||h.outputKey!==artifact.output_key||h.ordinal!==row.ordinal||h.authorInstanceId!==row.author_id||
      h.actualActorBindingId!==row.actor_binding_id||h.actualTaskId!==row.source_task_id||h.actualRunId!==row.source_run_id||h.actualTurnId!==row.source_turn_id||
      h.artifactType!==row.artifact_type||h.template.kind!==template.kind||h.template.version!==template.version||
      botCanonicalDigest(h.inputs)!==botCanonicalDigest(inputs)||botCanonicalDigest(h.gitProof)!==botCanonicalDigest(gitProof))throw Error('产物原版本头与当前证据投影不符');
    return {artifactId:artifact.id,workId:artifact.work_id,workRunId:artifact.work_run_id,nodeKey:artifact.node_key,outputKey:artifact.output_key,
      ref:artifactVersionRef(row),template,artifactType:row.artifact_type,markdown,content,relativePath:row.relative_path,
      authorId:row.author_id,attemptId:row.attempt_id,actorBindingId:row.actor_binding_id,source:{taskId:row.source_task_id,runId:row.source_run_id,turnId:row.source_turn_id},
      inputs,gitProof,createdAt:row.created_at,current:artifact.current_version_id===row.id};
  }
  exact(runId:string,ref:BotArtifactRef,requireCurrent=false){
    const validated=botArtifactRefSchema.parse(ref),artifact=this.byId(runId,validated.artifactId),row=this.versionRow(artifact,validated.versionId);
    if(botCanonicalDigest(artifactVersionRef(row))!==botCanonicalDigest(validated)||(requireCurrent&&artifact.current_version_id!==row.id))
      throw new Error('产物引用不是指定准确当前版本');
    return this.view(artifact,row);
  }
  /** Main-only single-file grant for the exact sealed Markdown. Even though
   * it uses the ordinary file preview broker, no private root is exposed. */
  previewSource(input:unknown){
    const d=botArtifactLookupSchema.parse(input),scope=d.scope;
    const metadata=()=>{
      const actual=this.plans.hostRun(scope.workRunId);
      if(actual.run.project_id!==scope.projectId||actual.run.team_id!==scope.teamId||actual.run.work_id!==scope.workId)throw Error('原成果不属于此 Work');
      const artifact=this.exact(actual.run.id,d.ref);
      assertArtifactReadable(this.db,artifact,scope.projectId,scope.teamId);
      const owner=this.owner(artifact.workId),location=this.content.artifactLocation(owner,artifact.content);
      return {art:{ref:artifact.ref,content:artifact.content,source:artifact.source,actorBindingId:artifact.actorBindingId,relativePath:artifact.relativePath},owner,location,
        origin:actual.work.origin};
    };
    const original=metadata(),a=original.art;
    const identity=()=>{
      const s=lstatSync(join(original.location.root,original.location.relativePath),{bigint:true});
      if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1n||s.size!==BigInt(a.content.bytes))throw Error('原封存成果物理身份或长度已变化');
      return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].map(String).join(':');
    };
    const stamp=identity();this.content.read(original.owner,'artifact',a.content);
    if(identity()!==stamp)throw Error('读取期间原封存成果已变化');
    let invalidated=false;
    return {...original.location,name:a.relativePath.split('/').at(-1)!,mimeType:'text/markdown',hash:a.content.digest,bytes:a.content.bytes,
      scope:original.origin.kind==='task'?{kind:'task' as const,taskId:original.origin.taskId}:{kind:'project' as const,projectId:scope.projectId},
      authorize:()=>{
        if(invalidated)throw Error('原封存成果授权或物理身份已变化，请重新打开');
        try{if(botCanonicalDigest(metadata())!==botCanonicalDigest(original)||identity()!==stamp)throw Error('原封存成果版本、物理身份或归属已变化，请重新核对');}
        catch(error){invalidated=true;throw error;}
      }};
  }
  current(runId:string,source:BotPlanOutputRef){
    const artifact=this.output(runId,source);
    if(!artifact?.current_version_id)return null;
    return this.view(artifact,this.versionRow(artifact,artifact.current_version_id));
  }
  byRequest(attemptId:string,clientRequestId:string){
    const raw=this.db.prepare('SELECT * FROM bot_artifact_versions WHERE attempt_id=? AND client_request_id=?').get(attemptId,clientRequestId);
    if(!raw)return null;
    const row=versionRow.parse(raw),artifact=artifactRow.parse(this.db.prepare('SELECT * FROM bot_artifacts WHERE id=?').get(row.artifact_id));
    return {row,artifact,view:this.view(artifact,row)};
  }
  listCurrent(runId:string){
    return z.array(artifactRow).parse(this.db.prepare('SELECT * FROM bot_artifacts WHERE work_run_id=? ORDER BY created_at,rowid').all(runId))
      .flatMap(a=>a.current_version_id?[this.view(a,this.versionRow(a,a.current_version_id))]:[]);
  }
  history(runId:string,artifactId:string){
    const artifact=this.byId(runId,artifactId);
    return z.array(versionRow).parse(this.db.prepare('SELECT * FROM bot_artifact_versions WHERE artifact_id=? ORDER BY ordinal DESC').all(artifactId))
      .map(row=>this.view(artifact,row));
  }
  forAttempt(runId:string,attemptId:string){
    const rows=z.array(versionRow).parse(this.db.prepare(`SELECT v.* FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id
      WHERE a.work_run_id=? AND v.attempt_id=? ORDER BY v.created_at,v.rowid`).all(runId,attemptId));
    return rows.map(v=>this.view(this.byId(runId,v.artifact_id),v));
  }
  // Only current pointers and their immutable upstream facts may satisfy a
  // downstream contract. Old bytes remain readable as history, never current.
  assertInputsCurrent(runId:string,inputs:readonly BotInputVersion[],visited=new Set<string>()){
    const {work}=this.plans.hostRun(runId);
    for(const input of inputs){
      if(input.kind==='requirement'){
        if(input.revisionId!==work.requirement.id||input.digest!==work.requirement.digest||botCanonicalDigest(input.content)!==botCanonicalDigest(work.requirement.content))throw new Error('输入需求版本已变化');
      }else if(input.kind==='attachment'){
        if(input.revisionId!==work.requirement.id||!work.requirement.attachments.some(a=>!a.access&&a.name===input.name&&a.mime===input.mime&&botCanonicalDigest(a.content)===botCanonicalDigest(input.content)))throw new Error('输入附件已过期');
      }else{
        const current=this.current(runId,input.source);
        if(!current||botCanonicalDigest(current.ref)!==botCanonicalDigest(input.artifact)||botCanonicalDigest(current.content)!==botCanonicalDigest(input.content))
          throw new Error('上游产物版本已过期');
        if(current.artifactType!==input.artifactType||botCanonicalDigest(current.template)!==botCanonicalDigest(input.template))throw new Error('上游产物模板/类型已变化');
        if(visited.has(current.ref.versionId))continue;
        visited.add(current.ref.versionId);this.assertInputsCurrent(runId,current.inputs,visited);
      }
    }
  }
}
export type BotArtifactView=ReturnType<BotArtifactRepository['view']>;
