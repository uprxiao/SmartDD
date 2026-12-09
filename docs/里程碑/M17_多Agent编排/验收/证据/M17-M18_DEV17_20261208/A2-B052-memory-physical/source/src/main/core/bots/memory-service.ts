import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type Database from 'better-sqlite3';
import {botReferenceIdSchema,botDigestSchema,botTeamIdSchema,botInstanceIdSchema,botTeamScopeSchema} from '@shared/bot-config';
import {botMemoryIdSchema,botMemoryRevisionIdSchema,botMemoryProposalIdSchema,botMemoryStateSchema,botMemoryScopeSchema,botMemoryDraftSchema,
  botMemoryMetadataSchema,botMemoryCreateSchema,botMemoryReviseSchema,botMemoryLookupSchema,botMemoryListSchema,botMemorySetStateSchema,
  botMemorySourceSchema,botMemoryProposeSchema,botMemoryProposalDecisionSchema,
  type BotMemoryScope,type BotMemoryDraft,type BotMemorySource} from '@shared/bot-memory';
import {BotContentStore,botCanonicalDigest,type BotContentOwner} from './content-store';
import type {ActualBotActor} from './actor-service';
const rowSchema=z.object({id:botMemoryIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema,member_id:botInstanceIdSchema.nullable(),
  owner_kind:z.enum(['private','team']),state:botMemoryStateSchema,current_revision_id:botMemoryRevisionIdSchema.nullable(),normalized_title:z.string(),
  request_key:botReferenceIdSchema,intent_digest:botDigestSchema,created_at:z.number().int()});
const revisionSchema=z.object({id:botMemoryRevisionIdSchema,memory_id:botMemoryIdSchema,ordinal:z.number().int().positive(),content_id:z.string(),
  metadata_json:z.string(),source_json:z.string(),digest:botDigestSchema,created_at:z.number().int()});
const proposalSchema=z.object({id:botMemoryProposalIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema,from_member_id:botInstanceIdSchema,
  memory_id:botMemoryIdSchema,revision_id:botMemoryRevisionIdSchema,request_key:botReferenceIdSchema,intent_digest:botDigestSchema,
  state:z.enum(['pending','published','rejected']),created_at:z.number().int(),settled_at:z.number().nullable(),target_memory_id:botMemoryIdSchema.nullable(),target_revision_id:botMemoryRevisionIdSchema.nullable()});
type MemoryRow=z.infer<typeof rowSchema>;
type RevisionRow=z.infer<typeof revisionSchema>;
type ProposalRow=z.infer<typeof proposalSchema>;
const userSource={kind:'user',actorRef:'trusted-main-renderer'} as const;
const privateSourceSchema=botMemorySourceSchema.options[1];
const nameKey=(s:string)=>s.trim().normalize('NFKC').toLocaleLowerCase('und');
const digestOf=(memory:BotMemoryDraft,source:BotMemorySource)=>botCanonicalDigest({memory,source});
const checkedText=(draft:BotMemoryDraft)=>{
  const body=Buffer.from(draft.markdown,'utf8');
  if(body.length>64*1024||body.toString('utf8')!==draft.markdown)throw new Error('记忆正文编码或长度无效');
  // Obvious secrets are never stored. Automatic memory additionally
  // requires a trusted privacy/source classification, not this heuristic.
  if(/(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-|ghp_|github_pat_|AKIA)[A-Za-z0-9_-]{16,}|\b(?:password|api[_ -]?key|token|secret)\s*[:=]\s*\S{8,}|\bBearer\s+[A-Za-z0-9._-]{16,})/i.test(draft.markdown))
    throw new Error('记忆不可保存凭据或密钥');
  return body;
};
export interface VerifiedMemoryAuthority{
  // Host verifies original completed Work evidence, exact source, actual
  // authorship, current authorization, and non-sensitive classification.
  verifyExperience(scope:BotMemoryScope,source:z.infer<typeof privateSourceSchema>,draft:BotMemoryDraft):boolean;
  stillAuthorized(actor:ActualBotActor,scope:BotMemoryScope,reference:{id:string;revisionId:string;digest:string}):boolean;
  verifyLeadPublication(actor:ActualBotActor,proposal:{id:string;source:BotMemorySource;draft:BotMemoryDraft}):boolean;
}
/** Separate physical memory content root; immutable versions belong either
 * to one actual member or one project team, never the shared project cwd.
 * No raw path, memory classification or user grant is accepted from an Agent. */
export class BotMemoryService{
  readonly content:BotContentStore;
  constructor(readonly db:Database.Database,root:string,private readonly authority?:VerifiedMemoryAuthority,private readonly now:()=>number=Date.now){
    this.content=new BotContentStore(db,root,now);
  }
  private validateScope(raw:unknown,writable=false){
    const scope=botMemoryScopeSchema.parse(raw),team=z.object({state:z.string(),archived_at:z.number().nullable()}).parse(this.db.prepare('SELECT t.state,p.archived_at FROM bot_teams t JOIN projects p ON p.id=t.project_id WHERE t.project_id=? AND t.id=?').get(scope.projectId,scope.teamId));
    if(writable&&(team.state!=='active'||team.archived_at!==null))throw new Error('项目团队已归档，记忆不可修改');
    if(scope.owner.kind==='private'){
      const member=z.object({state:z.string()}).parse(this.db.prepare('SELECT state FROM bot_instances WHERE id=? AND team_id=?').get(scope.owner.instanceId,scope.teamId));
      if(writable&&member.state==='archived')throw new Error('成员已归档，记忆不可修改');
    }
    return scope;
  }
  private member(scope:BotMemoryScope){return scope.owner.kind==='private'?scope.owner.instanceId:null;}
  private contentOwner(scope:BotMemoryScope):BotContentOwner{
    return scope.owner.kind==='private'?{kind:'memory-private',id:scope.owner.instanceId,projectId:scope.projectId}:{kind:'memory-team',id:scope.teamId,projectId:scope.projectId};
  }
  private row(scope:BotMemoryScope,id:string){
    const raw=this.db.prepare('SELECT * FROM bot_memories WHERE id=? AND project_id=? AND team_id=? AND owner_kind=? AND member_id IS ?').get(id,scope.projectId,scope.teamId,scope.owner.kind,this.member(scope));
    if(!raw)throw new Error('记忆不存在或不属于指定项目成员/团队');return rowSchema.parse(raw);
  }
  private revision(scope:BotMemoryScope,row:MemoryRow,id:string){
    const raw=this.db.prepare('SELECT * FROM bot_memory_revisions WHERE id=? AND memory_id=?').get(id,row.id);
    if(!raw)throw new Error('记忆修订不属于此条目');const r=revisionSchema.parse(raw),metadata=botMemoryMetadataSchema.parse(JSON.parse(r.metadata_json)),source=botMemorySourceSchema.parse(JSON.parse(r.source_json));
    if(metadata.content.id!==r.content_id)throw new Error('记忆内容引用不符');
    const bytes=this.content.read(this.contentOwner(scope),'memory',metadata.content),draft=botMemoryDraftSchema.parse({title:metadata.title,category:metadata.category,markdown:bytes.toString('utf8')});
    if(!Buffer.from(draft.markdown,'utf8').equals(bytes)||digestOf(draft,source)!==r.digest)throw new Error('历史记忆字节或来源摘要不符');
    return {id:r.id,number:r.ordinal,digest:r.digest,memory:draft,source,createdAt:r.created_at};
  }
  private view(scope:BotMemoryScope,row:MemoryRow){
    if(!row.current_revision_id)throw new Error('记忆缺当前版本');
    const revision=this.revision(scope,row,row.current_revision_id);
    if(nameKey(revision.memory.title)!==row.normalized_title)throw new Error('当前记忆名称摘要不符');
    return {id:row.id,projectId:row.project_id,teamId:row.team_id,owner:scope.owner,state:row.state,revision,createdAt:row.created_at};
  }
  list(input:unknown){
    const d=botMemoryListSchema.parse(input),{includeStopped,...s}=d,scope=this.validateScope(s);
    return z.array(rowSchema).parse(this.db.prepare('SELECT * FROM bot_memories WHERE project_id=? AND team_id=? AND owner_kind=? AND member_id IS ? '+(includeStopped?'':" AND state='active' ")+'ORDER BY created_at DESC,id').all(scope.projectId,scope.teamId,scope.owner.kind,this.member(scope)))
      .map(row=>this.view(scope,row));
  }
  history(input:unknown){
    const {memoryId,...s}=botMemoryLookupSchema.parse(input),scope=this.validateScope(s),row=this.row(scope,memoryId);
    return z.array(revisionSchema).parse(this.db.prepare('SELECT * FROM bot_memory_revisions WHERE memory_id=? ORDER BY ordinal DESC').all(row.id)).map(r=>this.revision(scope,row,r.id));
  }
  private uniqueTitle(scope:BotMemoryScope,title:string,exclude?:string){
    if(this.db.prepare('SELECT 1 FROM bot_memories WHERE project_id=? AND team_id=? AND owner_kind=? AND member_id IS ? AND normalized_title=? AND id<>?').get(scope.projectId,scope.teamId,scope.owner.kind,this.member(scope),nameKey(title),exclude??''))
      throw new Error('该记忆范围内已有同名条目；须明确修订原版本');
  }
  private put(scope:BotMemoryScope,memory:BotMemoryDraft,source:BotMemorySource,original:{requestKey:string}|{id:string;expected:string},settle?:(id:string,revisionId:string)=>void,beforeCommit?:()=>void){
    this.validateScope(scope,true);
    const draft=botMemoryDraftSchema.parse(memory),bytes=checkedText(draft),digest=digestOf(draft,source),old='id'in original?this.row(scope,original.id):null;
    const intent=botCanonicalDigest({scope,digest,original:'requestKey'in original?original.requestKey:original.id});
    const byRequest=()=>{
      if(!('requestKey'in original))return null;
      const raw=this.db.prepare('SELECT * FROM bot_memories WHERE project_id=? AND team_id=? AND owner_kind=? AND member_id IS ? AND request_key=?').get(scope.projectId,scope.teamId,scope.owner.kind,this.member(scope),original.requestKey);
      if(!raw)return null;const row=rowSchema.parse(raw);if(row.intent_digest!==intent)throw new Error('原记忆请求键已经用于其他意图');return row;
    };
    const duplicate=byRequest();if(duplicate)return this.view(scope,duplicate);
    if(old&&('expected'in original)&&old.current_revision_id!==original.expected)throw new Error('记忆已变化，请重新确认');
    if(old&&old.current_revision_id&&this.revision(scope,old,old.current_revision_id).digest===digest)return this.view(scope,old);
    this.uniqueTitle(scope,draft.title,old?.id);
    const prepared=this.content.prepare(this.contentOwner(scope),[{kind:'memory',bytes}]);
    try{
      return this.db.transaction(()=>{
        this.validateScope(scope,true);beforeCommit?.();
        const existing=byRequest();if(existing)return this.view(scope,existing);
        const current=old?this.row(scope,old.id):null;
        if(current&&('expected'in original)&&current.current_revision_id!==original.expected)throw new Error('记忆版本竞争');
        this.uniqueTitle(scope,draft.title,current?.id);
        const id=current?.id??botMemoryIdSchema.parse(randomUUID()),time=this.now();
        if(!current){
          if(!('requestKey'in original))throw new Error('缺原创建键');
          this.db.prepare("INSERT INTO bot_memories(id,project_id,team_id,member_id,owner_kind,state,normalized_title,request_key,intent_digest,created_at) VALUES(?,?,?,?,?,'active',?,?,?,?)")
            .run(id,scope.projectId,scope.teamId,this.member(scope),scope.owner.kind,nameKey(draft.title),original.requestKey,intent,time);
        }
        const ordinal=current?Number(this.db.prepare('SELECT MAX(ordinal) FROM bot_memory_revisions WHERE memory_id=?').pluck().get(id))+1:1,
          rev=botMemoryRevisionIdSchema.parse(randomUUID()),ref=prepared.objects[0].ref;
        this.content.register(prepared);
        this.db.prepare('INSERT INTO bot_memory_revisions(id,memory_id,ordinal,content_id,metadata_json,source_json,digest,created_at) VALUES(?,?,?,?,?,?,?,?)')
          .run(rev,id,ordinal,ref.id,JSON.stringify({title:draft.title,category:draft.category,content:ref}),JSON.stringify(source),digest,time);
        if(this.db.prepare('UPDATE bot_memories SET current_revision_id=?,normalized_title=? WHERE id=?').run(rev,nameKey(draft.title),id).changes!==1)throw new Error('记忆保存竞争');
        settle?.(id,rev);
        return this.view(scope,this.row(scope,id));
      }).immediate();
    }finally{this.content.abort(prepared.operationId);}
  }
  create(input:unknown){const {clientRequestId,memory,...scope}=botMemoryCreateSchema.parse(input);return this.put(scope,memory,userSource,{requestKey:clientRequestId});}
  revise(input:unknown){const {memoryId,expectedRevisionId,memory,...scope}=botMemoryReviseSchema.parse(input);return this.put(scope,memory,userSource,{id:memoryId,expected:expectedRevisionId});}
  setState(input:unknown){
    const {memoryId,expectedRevisionId,expectedState,state,...s}=botMemorySetStateSchema.parse(input),scope=this.validateScope(s,true);
    return this.db.transaction(()=>{
      const row=this.row(scope,memoryId);if(row.state!==expectedState||row.current_revision_id!==expectedRevisionId)throw new Error('记忆状态或版本已变化');
      this.db.prepare('UPDATE bot_memories SET state=? WHERE id=?').run(state,memoryId);return this.view(scope,this.row(scope,memoryId));
    }).immediate();
  }
  captureVerified(scopeInput:unknown,draftInput:unknown,sourceInput:unknown){
    const scope=this.validateScope(scopeInput,true),draft=botMemoryDraftSchema.parse(draftInput),source=privateSourceSchema.parse(sourceInput);
    if(scope.owner.kind!=='private'||scope.owner.instanceId!==source.sourceMemberId||draft.category==='policy'||
      !this.authority?.verifyExperience(scope,source,draft))throw new Error('没有实际已验证的来源/非敏感私有经验授权');
    return this.put(scope,draft,source,{requestKey:'verified:'+botCanonicalDigest({source,draft})},undefined,()=>{if(!this.authority?.verifyExperience(scope,source,draft))throw new Error('已验证经验的实际授权已变化');});
  }
  propose(input:unknown){
    const d=botMemoryProposeSchema.parse(input),s=this.validateScope({projectId:d.projectId,teamId:d.teamId,owner:{kind:'private',instanceId:d.sourceInstanceId}},true);
    return this.db.transaction(()=>{
      const row=this.row(s,d.memoryId);
      if(row.state!=='active'||row.current_revision_id!==d.revisionId)throw new Error('停止使用或旧版记忆不可提议共享');
      const revision=this.revision(s,row,d.revisionId),intent=botCanonicalDigest(d);
      const old=this.db.prepare('SELECT * FROM bot_memory_proposals WHERE team_id=? AND from_member_id=? AND request_key=?').get(d.teamId,d.sourceInstanceId,d.clientRequestId);
      if(old){const p=proposalSchema.parse(old);if(p.intent_digest!==intent)throw new Error('原共享建议键已用于其他版本');return p;}
      const id=botMemoryProposalIdSchema.parse(randomUUID());
      this.db.prepare("INSERT INTO bot_memory_proposals(id,project_id,team_id,from_member_id,memory_id,revision_id,request_key,intent_digest,state,created_at) VALUES(?,?,?,?,?,?,?,?,'pending',?)")
        .run(id,d.projectId,d.teamId,d.sourceInstanceId,row.id,revision.id,d.clientRequestId,intent,this.now());
      return proposalSchema.parse(this.db.prepare('SELECT * FROM bot_memory_proposals WHERE id=?').get(id));
    }).immediate();
  }
  listProposals(input:unknown){
    const scope=botTeamScopeSchema.parse(input);this.validateScope({...scope,owner:{kind:'team'}});
    return z.array(proposalSchema).parse(this.db.prepare('SELECT * FROM bot_memory_proposals WHERE project_id=? AND team_id=? ORDER BY created_at DESC,id').all(scope.projectId,scope.teamId))
      .map(p=>{const s=botMemoryScopeSchema.parse({...scope,owner:{kind:'private',instanceId:p.from_member_id}});return {proposal:p,source:this.revision(s,this.row(s,p.memory_id),p.revision_id)};});
  }
  proposalsForLead(actor:ActualBotActor){
    // Only specifically proposed, ordinary, actually verified experience
    // may be previewed by the current authorised lead. No private catalog,
    // important rule, sensitive proposal or another project is exposed.
    const actualLead=this.db.prepare('SELECT lead_instance_id FROM bot_teams WHERE project_id=? AND id=?').pluck().get(actor.projectId,actor.teamId);
    if(actualLead!==actor.memberId)return [];
    return this.listProposals({projectId:actor.projectId,teamId:actor.teamId}).filter(({proposal,source})=>
      proposal.state==='pending'&&proposal.from_member_id!==actor.memberId&&source.source.kind==='verified-work'&&source.memory.category==='experience'&&
      this.authority?.verifyLeadPublication(actor,{id:proposal.id,source:source.source,draft:source.memory})===true)
      .map(({proposal,source})=>({proposalId:proposal.id,fromMemberId:proposal.from_member_id,memoryId:proposal.memory_id,sourceRevisionId:source.id,
        digest:source.digest,memory:source.memory,source:source.source}));
  }
  decide(input:unknown,lead?:ActualBotActor){
    const d=botMemoryProposalDecisionSchema.parse(input),targetScope=this.validateScope({projectId:d.projectId,teamId:d.teamId,owner:{kind:'team'}},true);
    const proposal=()=>proposalSchema.parse(this.db.prepare('SELECT * FROM bot_memory_proposals WHERE id=? AND project_id=? AND team_id=?').get(d.proposalId,d.projectId,d.teamId));
    const p=proposal();if(p.state!=='pending')return p;
    const sourceScope=this.validateScope({projectId:p.project_id,teamId:p.team_id,owner:{kind:'private',instanceId:p.from_member_id}},true),sourceRow=this.row(sourceScope,p.memory_id),version=this.revision(sourceScope,sourceRow,p.revision_id);
    if(lead){
      const actualLead=this.db.prepare('SELECT lead_instance_id FROM bot_teams WHERE project_id=? AND id=?').pluck().get(p.project_id,p.team_id);
      if(d.decision!=='publish'||lead.projectId!==p.project_id||lead.teamId!==p.team_id||lead.memberId!==actualLead||lead.memberId===p.from_member_id||
        version.memory.category==='policy'||version.memory.category==='preference'||version.source.kind!=='verified-work'||
        !this.authority?.verifyLeadPublication(lead,{id:p.id,source:version.source,draft:version.memory}))throw new Error('需要本人明确确认共享或没有实际负责人复核');
    }
    if(d.decision==='reject'){
      if(d.target)throw new Error('拒绝建议无需目标记忆');
      this.db.prepare("UPDATE bot_memory_proposals SET state='rejected',settled_at=? WHERE id=? AND state='pending'").run(this.now(),p.id);return proposal();
    }
    if(sourceRow.state!=='active'||sourceRow.current_revision_id!==p.revision_id)throw new Error('原私有记忆已停止使用或修订，须重新核验共享');
    const source:BotMemorySource={kind:'shared-proposal',proposalId:p.id,memoryId:p.memory_id,revisionId:p.revision_id,approval:lead?'verified-lead':'user'};
    const original=d.target?{id:d.target.memoryId,expected:d.target.expectedRevisionId}:{requestKey:'proposal:'+p.id};
    this.put(targetScope,version.memory,source,original,(id,revisionId)=>{
      if(lead&&!this.authority?.verifyLeadPublication(lead,{id:p.id,source:version.source,draft:version.memory}))throw new Error('实际负责人发布授权已变化');
      if(this.row(sourceScope,p.memory_id).current_revision_id!==p.revision_id||this.row(sourceScope,p.memory_id).state!=='active'||
        this.db.prepare("UPDATE bot_memory_proposals SET state='published',settled_at=?,target_memory_id=?,target_revision_id=? WHERE id=? AND state='pending'").run(this.now(),id,revisionId,p.id).changes!==1)
        throw new Error('共享原状态发生变化');
    });
    return proposal();
  }
  /** Agent never gets another member's private scope or pending proposals.
   * The actual current permissions and exact versions must be rechecked. */
  agentCatalog(actor:ActualBotActor){
    const scopes=[{kind:'private' as const,instanceId:actor.memberId},{kind:'team' as const}];
    return scopes.flatMap(owner=>{
      const scope=botMemoryScopeSchema.parse({projectId:actor.projectId,teamId:actor.teamId,owner});
      return this.list(scope).filter(entry=>this.authority?.stillAuthorized(actor,scope,{id:entry.id,revisionId:entry.revision.id,digest:entry.revision.digest}))
        .map(entry=>({id:entry.id,owner:entry.owner,revisionId:entry.revision.id,digest:entry.revision.digest,title:entry.revision.memory.title,category:entry.revision.memory.category}));
    });
  }
  readForActor(actor:ActualBotActor,id:string,revisionId:string,digest:string){
    const selected=this.agentCatalog(actor).find(v=>v.id===id&&v.revisionId===revisionId&&v.digest===digest);
    if(!selected)throw new Error('当前角色没有此记忆版本权限');
    const scope=botMemoryScopeSchema.parse({projectId:actor.projectId,teamId:actor.teamId,owner:selected.owner}),row=this.row(scope,id);
    if(row.state!=='active'||row.current_revision_id!==revisionId||!this.authority?.stillAuthorized(actor,scope,{id,revisionId,digest}))throw new Error('记忆已停止使用、发生版本变化或撤权');
    return this.revision(scope,row,revisionId);
  }
}
