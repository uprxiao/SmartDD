import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botContentRefSchema,botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botPlanRevisionIdSchema,botWorkIdSchema,botWorkRunIdSchema } from '@shared/bot-work';
import { botPlanNodeKey,botPlanOutputKey,type BotPlanActor } from '@shared/bot-plan';
import { botAttemptIdSchema,botAttemptReasonSchema,missingOutputSupplementInstruction,botAttemptStateSchema,botHandoffIdSchema,botInputVersionSchema,botReserveAttemptSchema,botProposeHandoffSchema,
  botUpstreamReworkSchema,type BotAttemptId,type BotInputVersion,type BotUpstreamRework } from '@shared/bot-execution';
import { BotWorkService } from './work-service';
import { BotActorService,type ActualBotActor } from './actor-service';
import { BotPlanService } from './plan-service';
import { BotArtifactRepository } from './artifact-repository';
import { BotContentStore,botCanonicalDigest } from './content-store';
import { renderHandoff } from './work-markdown';
import { workEvent } from './work-ledger';
import type { AgentStore } from '../agent/agent-store';
import type { M14GitInputAuthority } from './m14-git-input-authority';
import {managedContextIdentitySchema,managedContextTransportSchema} from '../agent/managed-context';
import { currentMemberHandoffs,linkMemberHandoffs,memberHandoffProvenance,memberHandoffTargets,recordMemberHandoff } from './member-handoff-proposal';

const rowSchema=z.object({id:botAttemptIdSchema,work_id:botWorkIdSchema,work_run_id:botWorkRunIdSchema,plan_revision_id:botPlanRevisionIdSchema,node_key:z.string(),
  ordinal:z.number().int().positive(),reason:botAttemptReasonSchema,previous_attempt_id:botAttemptIdSchema.nullable(),member_id:botInstanceIdSchema,member_revision_id:botInstanceRevisionIdSchema,
  contract_digest:botDigestSchema,input_digest:botDigestSchema,inputs_json:z.string(),instruction:z.string(),request_key:botReferenceIdSchema,intent_digest:botDigestSchema,
  source_actor_id:z.string().uuid(),source_task_id:botReferenceIdSchema,source_run_id:botReferenceIdSchema,source_turn_id:botReferenceIdSchema,
  state:botAttemptStateSchema,agent_task_id:botReferenceIdSchema.nullable(),delegation_id:botReferenceIdSchema.nullable(),
  agent_attempt_id:botReferenceIdSchema.nullable(),agent_run_id:botReferenceIdSchema.nullable(),agent_turn_id:botReferenceIdSchema.nullable(),
  terminal_json:z.string().nullable(),created_at:z.number().int(),settled_at:z.number().int().nullable(),
});
const handoffRow=z.object({id:botHandoffIdSchema,attempt_id:botAttemptIdSchema,work_id:botWorkIdSchema,
  content_id:botContentRefSchema.shape.id,content_ref_json:z.string(),relative_path:z.string(),digest:botDigestSchema,created_at:z.number().int()});
export type ExecutionAttemptRow=z.infer<typeof rowSchema>;
export type AttemptAction='read-handoff'|'submit-artifact'|'integrate-git'|'propose-handoff'|'register-evidence'|'submit-review'|'observe-code-review'|'verify-document'|'verify-software'|'create-project-candidate';
type WriterDecision={decisionId:string;drainDigest:string;proof:{receiptId:string;digest:string}};
type DispatchOrigin=Pick<ActualBotActor,'bindingId'|'taskId'|'turnId'|'runId'|'nodeKey'>;
export interface AttemptAuthority {
  hostReviewAllowed?(runId:string,nodeKey:string,leadTaskId:string):boolean;
  // Trusted host integration, NEVER accepted from the invoking Agent.
  authorizeDispatch(actor:ActualBotActor,attempt:ExecutionAttemptRow,direct:boolean):boolean;
  authorizeAction(actor:ActualBotActor,attempt:ExecutionAttemptRow,action:AttemptAction):boolean;
  verifyTerminal(attempt:ExecutionAttemptRow,turn:{task_id:string;run_id:string;turn_id:string;status:string}):boolean;
  verifyNeverIssuedTerminal?(attempt:ExecutionAttemptRow,turn:{task_id:string;run_id:null;turn_id:string;status:string}):boolean;
  authorizeReattempt?(previous:ExecutionAttemptRow,reason:z.infer<typeof botAttemptReasonSchema>):boolean;
  verifyReattemptReceipt?(previous:ExecutionAttemptRow,next:ExecutionAttemptRow,actual:{delegationId:string;agentAttemptId:string;childTaskId:string;ordinal:number}):boolean;
}
const requestKey=(runId:string,planId:string,nodeKey:string,ordinal:number)=>'bot-'+botCanonicalDigest({runId,planId,nodeKey,ordinal,kind:'delegate'});
const attemptIntent=(r:Pick<ExecutionAttemptRow,'work_run_id'|'plan_revision_id'|'node_key'|'ordinal'|'reason'|'previous_attempt_id'|'contract_digest'|'input_digest'|'instruction'|'source_actor_id'>)=>botCanonicalDigest({
  workRunId:r.work_run_id,planRevisionId:r.plan_revision_id,nodeKey:r.node_key,ordinal:r.ordinal,reason:r.reason,previous:r.previous_attempt_id,
  contractDigest:r.contract_digest,inputDigest:r.input_digest,instruction:r.instruction,sourceActor:r.source_actor_id,
});
const handoffPath=(id:string)=>'handoffs/'+id+'/v0001.md';
export class BotAttemptService {
  private dependencyValidator?:(runId:string,nodeKey:string,dependencyKey:string)=>boolean;
  private reattemptValidator?:(previous:ExecutionAttemptRow,reason:z.infer<typeof botAttemptReasonSchema>,upstreamRework?:BotUpstreamRework)=>boolean;
  private reattemptReserved?:(previous:ExecutionAttemptRow,next:ExecutionAttemptRow,upstreamRework?:BotUpstreamRework)=>void;
  private verifyReattemptReservation?:(next:ExecutionAttemptRow)=>void;
  private gitInputs?:Pick<M14GitInputAuthority,'dispatch'>;
  constructor(private readonly works:BotWorkService,private readonly actors:BotActorService,private readonly plans:BotPlanService,
    private readonly content:BotContentStore,private readonly artifacts:BotArtifactRepository,private authority?:AttemptAuthority,
    private readonly now:()=>number=Date.now,private readonly agentStore?:Pick<AgentStore,'readItemBody'>){}
  attachAuthority(authority:AttemptAuthority){if(this.authority)throw new Error('实际运行权限已装配');this.authority=authority;}
  attachGitInputs(authority:Pick<M14GitInputAuthority,'dispatch'>){if(this.gitInputs)throw Error('实际 Git 输入资格已装配');this.gitInputs=authority;}
  private get db(){return this.works.sqlite;}
  row(id:string):ExecutionAttemptRow{
    const raw=this.db.prepare('SELECT * FROM bot_execution_attempts WHERE id=?').get(id);
    if(!raw)throw new Error('实际工作尝试不存在');const row=rowSchema.parse(raw);
    if(requestKey(row.work_run_id,row.plan_revision_id,row.node_key,row.ordinal)!==row.request_key||attemptIntent(row)!==row.intent_digest)throw new Error('尝试原键或意图摘要不符');
    return row;
  }
  verifySettledNeverIssued(attemptId:string,taskId:string,turnId:string){
    const attempt=this.row(attemptId);
    if(attempt.settled_at===null||attempt.agent_task_id!==taskId||attempt.agent_turn_id!==turnId||attempt.agent_run_id!==null)return false;
    const status=attempt.state==='failed'?'failed':attempt.state==='cancelled'?'canceled':null;
    return status!==null&&this.authority?.verifyNeverIssuedTerminal?.(attempt,{task_id:taskId,turn_id:turnId,run_id:null,status})===true;
  }
  inputs(row:ExecutionAttemptRow){
    const inputs=z.array(botInputVersionSchema).parse(JSON.parse(row.inputs_json));
    if(botCanonicalDigest(inputs)!==row.input_digest)throw new Error('交接原输入摘要不符');return inputs;
  }
  private handoff(row:ExecutionAttemptRow){
    const h=handoffRow.parse(this.db.prepare('SELECT * FROM bot_handoffs WHERE attempt_id=? AND work_id=?').get(row.id,row.work_id)),
      ref=botContentRefSchema.parse(JSON.parse(h.content_ref_json));
    if(h.content_id!==ref.id||h.digest!==ref.digest||h.relative_path!==handoffPath(h.id))throw new Error('交接单版本引用不符');
    const bytes=this.content.read(this.artifacts.owner(row.work_id),'handoff',ref);
    return {id:h.id,content:ref,relativePath:h.relative_path,markdown:bytes.toString('utf8'),createdAt:h.created_at};
  }
  view(row:ExecutionAttemptRow){
    const h=this.handoff(row);
    return {id:row.id,workId:row.work_id,workRunId:row.work_run_id,planRevisionId:row.plan_revision_id,nodeKey:row.node_key,
      ordinal:row.ordinal,reason:row.reason,previousAttemptId:row.previous_attempt_id,memberId:row.member_id,memberRevisionId:row.member_revision_id,
      contractDigest:row.contract_digest,inputDigest:row.input_digest,inputs:this.inputs(row),requestKey:row.request_key,intentDigest:row.intent_digest,state:row.state,
      source:{actorBindingId:row.source_actor_id,taskId:row.source_task_id,runId:row.source_run_id,turnId:row.source_turn_id},
      actual:{taskId:row.agent_task_id,delegationId:row.delegation_id,attemptId:row.agent_attempt_id,runId:row.agent_run_id,turnId:row.agent_turn_id},
      handoff:{id:h.id,content:h.content,relativePath:h.relativePath,createdAt:h.createdAt},createdAt:row.created_at,settledAt:row.settled_at};
  }
  handoffForUser(runId:string,attemptId:string){const attempt=this.row(attemptId);if(attempt.work_run_id!==runId)throw new Error('交接单不属于当前 Work');return this.handoff(attempt);}
  private originalAttempt(row:ExecutionAttemptRow){
    let originalRun=row.agent_run_id,originalTurn=row.agent_turn_id;
    if(row.agent_task_id&&row.agent_attempt_id&&row.delegation_id){
      const original=z.object({task_id:z.string(),run_id:z.string().nullable(),turn_id:z.string()}).optional().parse(this.db.prepare(`
        SELECT t.task_id,t.run_id,t.turn_id FROM agent_delegation_attempts a JOIN agent_turns t ON t.turn_id=a.child_turn_id
        WHERE a.attempt_id=? AND a.delegation_id=?`).get(row.agent_attempt_id,row.delegation_id));
      if(original){
        if(original.task_id!==row.agent_task_id||(originalRun!==null&&original.run_id!==originalRun)||(originalTurn!==null&&original.turn_id!==originalTurn))
          throw new Error('已关联原 M14 尝试的回合身份不符');
        originalRun=original.run_id;originalTurn=original.turn_id;
      }
    }
    if(row.agent_task_id&&originalTurn){
      const turn=z.object({task_id:z.string(),run_id:z.string().nullable()}).parse(this.db.prepare('SELECT task_id,run_id FROM agent_turns WHERE turn_id=?').get(originalTurn));
      if(turn.task_id!==row.agent_task_id||turn.run_id!==originalRun)throw new Error('实际原尝试与 M14 原回合身份不符');
    }
    return {originalRun,originalTurn};
  }
  timelineForUser(runId:string,attemptId:string,before=Number.MAX_SAFE_INTEGER,query=''){
    const row=this.row(attemptId);
    if(row.work_run_id!==runId||!Number.isSafeInteger(before)||before<1)throw new Error('原尝试时间线作用域或游标不符');
    const search=z.string().trim().max(512).parse(query).toLocaleLowerCase(),{originalRun,originalTurn}=this.originalAttempt(row);
    if(!row.agent_task_id||!originalRun||!originalTurn)return {items:[],before:null,taskId:row.agent_task_id,runId:originalRun,turnId:originalTurn,searchIncomplete:false};
    const itemSchema=z.object({item_id:z.string(),type:z.string(),revision:z.number().int(),ordinal:z.number().int(),payload_ref:z.string(),terminal_state:z.string().nullable(),created_at:z.string()});
    const list=(cursor:number,limit:number)=>z.array(itemSchema).parse(this.db.prepare(`
      SELECT item_id,type,revision,ordinal,payload_ref,terminal_state,created_at FROM agent_items
      WHERE task_id=? AND turn_id=? AND (run_id=? OR run_id IS NULL) AND type NOT IN ('subagent_message','subagent_status') AND ordinal<?
      ORDER BY ordinal DESC LIMIT ?`).all(row.agent_task_id,originalTurn,originalRun,cursor,limit));
    const view=(item:z.infer<typeof itemSchema>,p:Record<string,unknown>)=>{
      const body=[p.text,p.summary,p.output,p.message,p.detail,p.title].find(s=>typeof s==='string') as string|undefined;
      const fields:{label:string;text:string}[]=[],fullSearchFields:string[]=[];
      let metadataTruncated=false;
      const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
      const add=(label:string,value:unknown)=>{
        if(typeof value!=='string'&&typeof value!=='number')return;
        const text=String(value);if(!text)return;
        if(search)fullSearchFields.push(label,text);
        if(fields.some(f=>f.label===label&&f.text===text.slice(0,4000)))return;
        if(fields.length>=40){metadataTruncated=true;return;}
        if(text.length>4000)metadataTruncated=true;
        fields.push({label,text:text.slice(0,4000)});
      };
      const input=object(p.input);
      if(item.type==='command_execution'){add('原命令',p.command??p.cmd??input.command);add('工作目录',p.cwd);add('退出码',p.exitCode);}
      if(item.type==='tool_call'){add('原工具',p.name??p.toolName??p.tool);add('输入路径',input.path??input.file_path);add('输入命令',input.command);add('查询',input.query);}
      if(['file_change','file_search'].includes(item.type)){
        add('原文件',p.path??p.file_path??input.path??input.file_path);
        if(Array.isArray(p.changes))for(const raw of p.changes){const change=object(raw);add('文件变更',typeof change.path==='string'?change.path+(typeof object(change.kind).type==='string'?' · '+object(change.kind).type:''):undefined);}
      }
      const sourceIncomplete=item.terminal_state==='unconfirmed'||Boolean(p.truncated||p.storedTruncated||p.outputTruncated||p.streamPartial||p.streamTruncated)||object(p.nativeReceipt).complete===false;
      return {item:{itemId:item.item_id,type:item.type,ordinal:item.ordinal,state:item.terminal_state,text:body?.slice(0,12000)??'',fields,
        truncated:!!body&&body.length>12000||metadataTruncated||sourceIncomplete||Boolean(p.artifact||p.previewOmitted),sourceIncomplete,createdAt:item.created_at},
        searchable:[item.type,body??'',...fullSearchFields].join('\n').toLocaleLowerCase()};
    };
    const parse=(text:string)=>z.record(z.string(),z.unknown()).parse(JSON.parse(text));
    const items:ReturnType<typeof view>['item'][]=[];let cursor:number|null=null,searchIncomplete=false;
    if(!search){
      const native=list(before,101),page=native.slice(0,100);
      cursor=native.length>100?page.at(-1)!.ordinal:null;
      for(const item of page)items.push(view(item,parse(item.payload_ref)).item);
    }else{
      // Bounded scans are across the exact original turn, not only the
      // visible page. A cursor can continue through non-matching ranges.
      let next=before,scanned=0,hasMore=true;
      while(scanned<500&&items.length<100&&hasMore){
        const native=list(next,51);hasMore=native.length>50;
        for(const item of native.slice(0,50)){
        scanned++;next=item.ordinal;
        let p=parse(item.payload_ref),v=view(item,p);
        if(p.artifact){
          try{
            const full=this.agentStore?.readItemBody(row.agent_task_id,item.item_id,{verifyFresh:true});
            if(!full||full.revision!==item.revision)throw new Error('原全文不可读或条目已变化');
            p=parse(full.text);v=view(item,p);
          }catch{v.item.sourceIncomplete=true;v.item.truncated=true;}
        }
        if(v.item.sourceIncomplete)searchIncomplete=true;
        if(v.searchable.includes(search))items.push(v.item);
        if(items.length===100){hasMore=hasMore||item.ordinal!==native.at(-1)?.ordinal;break;}
        }
      }
      if(hasMore&&next!==before)cursor=next;
    }
    return {taskId:row.agent_task_id,runId:originalRun,turnId:originalTurn,before:cursor,items:items.reverse(),searchIncomplete};
  }
  contextReceiptsForUser(runId:string,attemptId:string,before=Number.MAX_SAFE_INTEGER){
    const row=this.row(attemptId);if(row.work_run_id!==runId||!Number.isSafeInteger(before)||before<1)throw Error('原角色/读取回执作用域或游标不符');
    const {originalRun,originalTurn}=this.originalAttempt(row);
    type Entry={seq:number;receiptId:string;createdAt:string;source:string;label:string;fields:{label:string;text:string}[]};
    const entries:Entry[]=[];
    const empty={taskId:row.agent_task_id,runId:originalRun,turnId:originalTurn,bindingId:null as string|null,generation:null as number|null,before:null as number|null,transport:null as null|{driverId:string;version:string;nativeConfirmed:boolean;nativeId:string;value:z.infer<typeof managedContextTransportSchema>;capabilityProofId:string;capabilityProofDigest:string},entries,unverified:0};
    if(!row.agent_task_id||!originalRun||!originalTurn)return empty;
    const actual=z.object({binding_id:z.string(),generation:z.number().int().positive(),driver_id:z.string(),native_id:z.string().nullable(),native_turn_id:z.string().nullable()}).parse(this.db.prepare(`
      SELECT r.binding_id,r.generation,r.driver_id,b.native_id,t.native_turn_id FROM capability_runs r
      JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=r.task_id
      JOIN agent_turns t ON t.run_id=r.run_id AND t.task_id=r.task_id WHERE r.run_id=? AND r.task_id=? AND t.turn_id=?`).get(originalRun,row.agent_task_id,originalTurn));
    const eventSchema=z.object({seq:z.number().int().positive(),payload:z.string(),created_at:z.string()});
    const transportEvent=eventSchema.optional().parse(this.db.prepare("SELECT seq,payload,created_at FROM agent_events WHERE task_id=? AND event_type='managed_context.transport' AND json_extract(payload,'$.runId')=? ORDER BY seq DESC LIMIT 1").get(row.agent_task_id,originalRun));
    let transport=empty.transport,unverified=0;
    if(transportEvent)try{
      const value=z.object({runId:z.string(),bindingId:z.string(),generation:z.number().int(),nativeId:z.string(),nativeConfirmed:z.boolean(),driverId:z.string(),version:z.string(),
        capabilityProofId:z.string(),capabilityProofDigest:botDigestSchema,transport:managedContextTransportSchema}).parse(JSON.parse(transportEvent.payload));
      if(value.runId!==originalRun||value.bindingId!==actual.binding_id||value.generation!==actual.generation||value.driverId!==actual.driver_id||value.nativeId!==actual.native_id)throw Error('原通道身份变化');
      transport={driverId:value.driverId,version:value.version,nativeConfirmed:value.nativeConfirmed,nativeId:value.nativeId,value:value.transport,capabilityProofId:value.capabilityProofId,capabilityProofDigest:value.capabilityProofDigest};
    }catch{unverified++;}
    const events=z.array(eventSchema).parse(this.db.prepare(`
      SELECT seq,payload,created_at FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND seq<?
      AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? ORDER BY seq DESC LIMIT 201`).all(row.agent_task_id,before,originalRun,originalTurn));
    for(const event of events.slice(0,200))try{
      const body=JSON.parse(event.payload) as Record<string,unknown>,identity=managedContextIdentitySchema.parse({taskId:body.taskId,runId:body.runId,turnId:body.turnId,
        bindingId:body.bindingId,generation:body.generation,nativeSessionId:body.nativeSessionId,nativeTurnId:body.nativeTurnId});
      if(identity.taskId!==row.agent_task_id||identity.runId!==originalRun||identity.turnId!==originalTurn||
        identity.bindingId!==actual.binding_id||identity.generation!==actual.generation||identity.nativeSessionId!==actual.native_id||identity.nativeTurnId!==actual.native_turn_id)throw Error('原读取身份变化');
      const parsed=z.object({receiptId:z.string(),source:z.enum(['current-read','input-read','input-reuse','before-effect','invalidated'])}).parse(body);
      const fields:Entry['fields']=[];
      const add=(label:string,key:string)=>{const value=body[key];if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')fields.push({label,text:String(value).slice(0,4000)});};
      const label=parsed.source==='current-read'?'当前交接读取':parsed.source==='input-read'?'实际材料读取':parsed.source==='input-reuse'?'同绑定原全文回执核摘要复用（非本次全文）':parsed.source==='before-effect'?'受控动作前核验':'原读取资格失效';
      if(parsed.source==='current-read'){
        for(const [label,key] of [['冻结角色摘要','roleBundleDigest'],['角色载荷摘要','payloadDigest'],['实际通道','channel'],['保续方式','continuity'],['资格原证','capabilityProofId'],['资格摘要','capabilityProofDigest'],['当前交接','contractRef'],['交接摘要','contractDigest']])add(label,key);
        if(Array.isArray(body.requiredInputs))fields.push({label:'本轮必读材料',text:String(body.requiredInputs.length)});
        if(Array.isArray(body.optionalInputs))fields.push({label:'按需附属材料（提供入口，不代表已读）',text:String(body.optionalInputs.length)});
      }else if(parsed.source==='input-read'){
        for(const [label,key] of [['原交接读取回执','contextReceiptId'],['精确材料','inputRef'],['材料摘要','inputDigest'],['原偏移','offset'],['已送达字节','bytes'],['总字节','totalBytes'],['本次原文送达终点','complete'],['读取类型','mode']])add(label,key);
        if(body.required===false)fields.push({label:'材料性质',text:'按需附属材料'});
      }else if(parsed.source==='input-reuse'){
        for(const [label,key] of [['原实际全文回执','priorActualReadReceiptId'],['原交接回执','priorContextReceiptId'],['本轮交接','contextReceiptId'],['精确材料','inputRef'],['当前核对摘要','inputDigest'],['本轮送达字节','deliveredBytes'],['总字节','totalBytes']])add(label,key);
        if(body.required===false)fields.push({label:'材料性质',text:'按需附属材料'});
      }else if(parsed.source==='before-effect'){
        for(const [label,key] of [['实际动作','action'],['原读取回执','contextReceiptId'],['交接摘要','contractDigest'],['冻结角色摘要','roleBundleDigest'],['原资格','actualCapability'],['输入回执摘要','inputReceiptDigest'],['全文数','fullReadCount'],['同绑定复用数','reusedCount']])add(label,key);
        for(const [label,key] of [['按需附属入口数','optionalOfferedCount'],['按需附属实际全文数','optionalFullReadCount'],['按需附属有效复用数','optionalReusedCount'],['按需附属回执摘要','optionalInputReceiptDigest']])add(label,key);
      }else{
        for(const [label,key] of [['失效原因','reason'],['原读取回执','contextReceiptId'],['原生事件','nativeEventKey']])add(label,key);
      }
      if(!fields.length)throw Error('原事件正文不完整');
      entries.push({seq:event.seq,receiptId:parsed.receiptId,createdAt:event.created_at,source:parsed.source,label,fields});
    }catch{unverified++;}
    return {...empty,bindingId:actual.binding_id,generation:actual.generation,transport,entries:entries.reverse(),unverified,before:events.length>200?events[199].seq:null};
  }
  listInternal(runId:string){
    this.plans.hostRun(runId);
    return z.array(rowSchema).parse(this.db.prepare('SELECT * FROM bot_execution_attempts WHERE work_run_id=? ORDER BY created_at,rowid').all(runId)).map(r=>this.view(this.row(r.id)));
  }
  private latest(runId:string,nodeKey:string){
    const raw=this.db.prepare('SELECT id FROM bot_execution_attempts WHERE work_run_id=? AND node_key=? ORDER BY ordinal DESC LIMIT 1').get(runId,nodeKey);
    return raw?this.row(z.object({id:botAttemptIdSchema}).parse(raw).id):null;
  }
  private checkSource(actor:ActualBotActor,runId:string,nodeKey:string){
    const current=this.plans.hostNode(runId,nodeKey);
    if(actor.phase!=='accepted'||actor.workRunId!==runId||actor.workId!==current.run.work_id)throw new Error('派发来源不属于当前正式 Work');
    const frozen=this.actors.snapshot(runId,current.run.work_id);
    if(actor.nodeKey===null){
      if(actor.memberId!==frozen.team.leadInstanceId)throw new Error('当前原生会话不是冻结负责人');
    }else if(!current.node.contract.dependencies.includes(actor.nodeKey))throw new Error('本成员不是当前合法上游直接交接者');
    return {current,frozen};
  }
  // Installed by the single host quality authority. A node state string
  // alone is never permission to pass a prerequisite.
  attachDependencyValidator(validator:(runId:string,nodeKey:string,dependencyKey:string)=>boolean){
    if(this.dependencyValidator)throw new Error('质量依赖核验器不可替换');
    this.dependencyValidator=validator;
  }
  attachReattemptValidator(validator:NonNullable<BotAttemptService['reattemptValidator']>,
    reserved?:BotAttemptService['reattemptReserved'], verifyReservation?:BotAttemptService['verifyReattemptReservation']){
    if(this.reattemptValidator)throw new Error('返工核验器不可替换');
    this.reattemptValidator=validator;
    this.reattemptReserved=reserved;
    this.verifyReattemptReservation=verifyReservation;
  }
  latestForNode(runId:string,nodeKey:string){return this.latest(runId,nodeKey);}
  dependencyReady(runId:string,nodeKey:string,depKey:string){
    return this.dependencyValidator?.(runId,nodeKey,depKey)===true;
  }
  private resolveInputs(runId:string,nodeKey:string){
    const {node,work}=this.plans.hostNode(runId,nodeKey);
    for(const dep of node.contract.dependencies)if(!this.dependencyReady(runId,nodeKey,dep))throw new Error('前置实际产物或质量门仍待核：'+dep);
    const inputs:BotInputVersion[]=node.contract.task.inputs.map(input=>{
      if(input.kind==='requirement'){
        if(work.requirement.id!==input.revisionId||work.requirement.digest!==input.digest)throw new Error('需求输入已变化');
        return {kind:'requirement',revisionId:input.revisionId,digest:input.digest,content:work.requirement.content};
      }
      if(input.kind==='attachment'){
        const a=work.requirement.attachments.find(a=>!a.access&&a.content.id===input.contentId&&a.content.digest===input.digest);
        if(!a||work.requirement.id!==input.revisionId)throw new Error('附件版本不符');
        return {kind:'attachment',revisionId:input.revisionId,content:a.content,name:a.name,mime:a.mime};
      }
      const artifact=this.artifacts.current(runId,input.source);
      if(!artifact||artifact.artifactType!==input.artifactType)throw new Error('当前上游产物缺失或类型不符：'+botPlanOutputKey(input.source));
      return {kind:'artifact',source:input.source,artifact:artifact.ref,content:artifact.content,artifactType:artifact.artifactType,template:artifact.template};
    });
    this.artifacts.assertInputsCurrent(runId,inputs);return inputs;
  }
  private changeNode(runId:string,nodeKey:string,state:string,expectedDigest:string){
    const node=this.plans.hostNode(runId,nodeKey).node;
    if(node.row.contract_digest!==expectedDigest)throw new Error('当前节点合同已变化');
    if(this.db.prepare('UPDATE bot_plan_nodes SET state=?,version=version+1 WHERE plan_revision_id=? AND node_key=? AND version=?').run(state,node.row.plan_revision_id,nodeKey,node.row.version).changes!==1)
      throw new Error('当前节点版本冲突');
  }
  /** Only the data edges from this actual child are discoverable. This does
   * not reserve a target or give a member any native dispatch rights. */
  handoffTargets(actor:ActualBotActor){
    if(!actor.nodeKey||!actor.workRunId)return [];
    const active=this.hostCurrentAttempt(actor);
    if(!active)return [];
    return memberHandoffTargets(actor,active.row,active.current,this.actors.snapshot(actor.workRunId,actor.workId))
      .map(({node,memberId,outputKeys})=>({node,memberId,outputKeys}));
  }
  proposeHandoff(source:BotPlanActor,input:unknown){
    const d=botProposeHandoffSchema.parse(input);
    return this.db.transaction(()=>{
      const {actor,row,current}=this.verifyActor(source,d.attemptId,'propose-handoff');
      if(!actor.nodeKey||!actor.workRunId||row.state!=='active'||this.latest(row.work_run_id,row.node_key)?.id!==row.id||
        !['running','waiting','needs-user'].includes(current.run.state)||current.run.ended_at!==null||current.plan.requirementRevisionId!==current.work.requirement.id||
        this.works.hasPendingAcceptedChange({projectId:current.run.project_id,teamId:current.run.team_id,workId:current.run.work_id}))throw Error('当前活动成员或确认计划不能提出交接');
      const prior=this.latest(row.work_run_id,botPlanNodeKey(d.target));
      return recordMemberHandoff(this.db,this.artifacts,actor,row,current,this.actors.snapshot(row.work_run_id,row.work_id),d,prior,prior?this.inputs(prior):[],this.now());
    }).immediate();
  }
  /** Prepare the immutable handoff and durable original key before *any* native
   * side effect. Repeated same-intent requests recover the original attempt. */
  // A host review is an obligation of the sealed plan. These IDs are the
  // provenance of the original assignment, never a fabricated live actor.
  private reviewOrigin(runId:string,key:string){
    const current=this.plans.hostNode(runId,key),{node,run,plan,work}=current;
    const {task,dependencies}=node.contract;
    if(run.state!=='running'||run.ended_at!==null||work.row.state!=='accepted'||!work.confirmation||
       plan.requirementRevisionId!==work.requirement.id||task.integration||
       task.access.workspace!=='private-work-documents'||task.access.paths.length||
       !task.outputs.length||task.outputs.some(o=>o.purpose!=='review-evidence'||o.template.kind!=='review')||
       this.works.hasPendingAcceptedChange({projectId:run.project_id,teamId:run.team_id,workId:run.work_id})||
       this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE work_run_id=? AND action='cancel'").get(runId))return null;
    const checks=node.contract.checks.filter(c=>botPlanNodeKey(c.reviewer)===key);
    if(!checks.length||dependencies.some(dep=>!this.dependencyReady(runId,key,dep)))return null;
    const frozen=this.actors.snapshot(runId,run.work_id);
    const authors:ExecutionAttemptRow[]=[];
    for(const c of checks){
      const dep=botPlanNodeKey(c.target.node),a=this.latest(runId,dep);
      if(!dependencies.includes(dep)||!a||a.plan_revision_id!==run.current_plan_revision_id||
         !a.delegation_id||!a.agent_attempt_id||!a.agent_task_id||a.member_id===node.row.instance_id||
         !this.terminalVerified(a)||!this.db.prepare("SELECT 1 FROM bot_actual_results WHERE work_run_id=? AND attempt_id=? AND task_id=? AND state='consumed'").get(runId,a.id,a.agent_task_id))return null;
      const output=this.artifacts.current(runId,c.target);
      if(!output||output.attemptId!==a.id||output.authorId!==a.member_id||output.template.kind==='review'||
         !task.inputs.some(i=>i.kind==='output'&&botPlanOutputKey(i.source)===botPlanOutputKey(c.target)))return null;
      const author=frozen.team.allMemberBindings.find(m=>m.id===a.member_id);
      if(!author||author.state!=='active'||author.revisionId!==a.member_revision_id)return null;
      if(c.binding.kind==='member-review'&&(author.review.kind!=='required'||author.review.reviewerInstanceId!==node.row.instance_id||
          c.binding.authorInstanceId!==author.id))return null;
      authors.push(a);
    }
    const first=authors[0],lead=this.actors.hostBindingForTask(first.source_task_id)?.binding;
    if(!lead||lead.node_key!==null||lead.work_run_id!==runId||lead.work_id!==run.work_id||
       lead.instance_id!==frozen.team.leadInstanceId||lead.instance_id===node.row.instance_id||
       authors.some(a=>a.source_actor_id!==lead.id||a.source_task_id!==lead.task_id))return null;
    if(!this.authority?.hostReviewAllowed?.(runId,key,lead.task_id))return null;
    const origin={bindingId:lead.id,taskId:lead.task_id,runId:first.source_run_id,turnId:first.source_turn_id,nodeKey:null};
    return {current,frozen,origin,authors:authors.map(a=>a.id)};
  }
  registerHostReview(runId:string,key:string){
    if(this.latest(runId,key))return null;
    const review=this.reviewOrigin(runId,key);
    if(!review||review.current.node.row.state!=='pending')return null;
    const {current,frozen,origin,authors}=review;
    const input=botReserveAttemptSchema.parse({workRunId:runId,node:current.node.contract.ref,contractDigest:current.node.row.contract_digest,
      instruction:'按封存的独立审核合同核对当前版本、实际证据和每项审核要求，提交独立审核结论。'});
    const accepted=this.prepare(origin,input,current,frozen,null,'initial',undefined,authors);
    return accepted.id;
  }
  hostReviewIntent(id:string){
    const row=this.row(id);
    if(row.state!=='dispatching'||row.ordinal!==1||row.reason!=='initial'||row.previous_attempt_id!==null)
      throw Error('原独审已受理或状态已变化');
    const review=this.reviewOrigin(row.work_run_id,row.node_key);
    if(!review||review.current.node.row.state!=='claimed'||review.current.node.row.contract_digest!==row.contract_digest||
       review.current.run.current_plan_revision_id!==row.plan_revision_id||review.current.node.row.instance_id!==row.member_id||
       review.origin.bindingId!==row.source_actor_id||review.origin.taskId!==row.source_task_id||
       review.origin.turnId!==row.source_turn_id||review.origin.runId!==row.source_run_id||
       !this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='host-review-registered'
         AND authority='host' AND causation_id=? AND json_extract(payload_json,'$.authors')=?`).get(row.work_run_id,id,JSON.stringify(review.authors))||
       botCanonicalDigest(this.resolveInputs(row.work_run_id,row.node_key))!==row.input_digest)
      throw Error('原独审合同、输入或实际准入已变化');
    this.artifacts.assertInputsCurrent(row.work_run_id,this.inputs(row));
    if(this.gitInputs?.dispatch(review.origin,row,false))throw Error('独立审核不接受写入工作副本');
    return {row,review};
  }
  reserve(source:BotPlanActor,input:unknown){
    const actor=this.actors.resolve(source),d=botReserveAttemptSchema.parse(input),key=botPlanNodeKey(d.node),{current,frozen}=this.checkSource(actor,d.workRunId,key);
    const prior=this.latest(d.workRunId,key);
    if(prior){
      if(current.node.row.state==='pending'&&prior.plan_revision_id!==current.run.current_plan_revision_id)throw new Error('旧确认版本的原尝试必须经安全返工合同，禁止当作本次接受');
      if(prior.contract_digest!==d.contractDigest||prior.instruction!==d.instruction)throw new Error('节点已有原尝试，异意图须显式核原键/返工');
      return this.view(prior);
    }
    return this.prepare(actor,d,current,frozen,null,'initial');
  }
  // Host only. The original lead is provenance, never a replacement live actor.
  private writerOrigin(previous:ExecutionAttemptRow,decision:WriterDecision){
    const {work_run_id:runId,node_key:key}=previous,current=this.plans.hostNode(runId,key);
    const {node,run,work}=current,frozen=this.actors.snapshot(runId,previous.work_id);
    const lead=this.actors.hostBindingForTask(previous.source_task_id)?.binding;
    const grant=this.db.prepare(`SELECT e.payload_json FROM bot_work_decisions d
      JOIN bot_work_events e ON e.causation_id=d.id AND e.work_run_id=d.work_run_id AND e.work_id=?
      JOIN bot_admissions a ON a.work_run_id=d.work_run_id AND a.work_id=e.work_id AND a.attempt_id=?
      JOIN agent_turns t ON t.turn_id=a.turn_id AND t.task_id=a.task_id AND t.run_id=a.run_id
      WHERE d.work_run_id=? AND d.id=? AND d.action='continue' AND json_extract(d.receipt_json,'$.version')=?
        AND d.id=(SELECT id FROM bot_work_decisions WHERE work_run_id=d.work_run_id ORDER BY rowid DESC LIMIT 1)
        AND e.kind='work-user-decision' AND e.authority='local-user'
        AND a.state='released' AND a.drain_proof_digest=? AND a.task_id=? AND a.turn_id=? AND a.run_id=?
        AND t.status='unknown' AND t.source_kind='delegation'
        AND json_extract(a.drain_proof_json,'$.unknownPrivateDrain.writer.workerId') IS NOT NULL`).pluck()
      .get(previous.work_id,previous.id,runId,decision.decisionId,run.version,decision.drainDigest,previous.agent_task_id,previous.agent_turn_id,previous.agent_run_id);
    if(typeof grant!=='string'||botCanonicalDigest(JSON.parse(grant).proof)!==botCanonicalDigest(decision.proof)||
       run.state!=='running'||work.row.state!=='accepted'||!work.confirmation||previous.state!=='unknown'||previous.settled_at!==null||
       !previous.delegation_id||!previous.agent_attempt_id||previous.plan_revision_id!==run.current_plan_revision_id||
       node.row.state!=='unknown'||node.row.contract_digest!==previous.contract_digest||node.row.instance_id!==previous.member_id||
       !frozen.team.allMemberBindings.some(m=>m.id===previous.member_id&&m.revisionId===previous.member_revision_id&&m.state==='active')||
       !lead||lead.id!==previous.source_actor_id||lead.work_run_id!==runId||lead.node_key!==null||lead.instance_id!==frozen.team.leadInstanceId||
       this.latest(runId,key)?.id!==previous.id||botCanonicalDigest(this.resolveInputs(runId,key))!==previous.input_digest||
       node.contract.dependencies.some(dep=>!this.dependencyReady(runId,key,dep)))throw Error('原作者的继续决定、排空或冻结合同已变化');
    this.artifacts.assertInputsCurrent(runId,this.inputs(previous));
    const origin={bindingId:lead.id,taskId:lead.task_id,runId:previous.source_run_id,turnId:previous.source_turn_id,nodeKey:null};
    return {current,frozen,origin};
  }
  reserveInterruptedWriter(previousId:string,decision:WriterDecision){
    const previous=this.row(previousId),{current,frozen,origin}=this.writerOrigin(previous,decision);
    const input=botReserveAttemptSchema.parse({workRunId:previous.work_run_id,node:current.node.contract.ref,
      contractDigest:previous.contract_digest,instruction:previous.instruction});
    return this.prepare(origin,input,current,frozen,previous,'verified-resume',undefined,undefined,decision);
  }
  bindInterruptedWriter(id:string,{decisionId,drainDigest,proof}:WriterDecision,turnId:string){
    const row=this.row(id);
    if(!this.db.inTransaction||row.state!=='prepared'||row.reason!=='verified-resume'||!row.previous_attempt_id||
       this.latest(row.work_run_id,row.node_key)?.id!==id||this.plans.hostNode(row.work_run_id,row.node_key).node.row.state!=='claimed'||
       botCanonicalDigest(this.resolveInputs(row.work_run_id,row.node_key))!==row.input_digest||
       !this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='host-writer-resume-reserved'
         AND authority='host' AND causation_id=? AND json_extract(payload_json,'$.decisionId')=?
         AND json_extract(payload_json,'$.drainDigest')=? AND json_extract(payload_json,'$.proof.digest')=?
         AND json_extract(payload_json,'$.proof.receiptId')=?`).get(row.work_run_id,id,decisionId,drainDigest,proof.digest,proof.receiptId))
      throw Error('原作者预留或输入已变化');
    this.artifacts.assertInputsCurrent(row.work_run_id,this.inputs(row));
    this.db.prepare("UPDATE bot_execution_attempts SET state='dispatching' WHERE id=?").run(id);
    workEvent(this.db,row.work_id,row.work_run_id,'native-dispatch-intent','host',id,{direct:false,requestKey:row.request_key,decisionId},this.now());
    this.reconcileDelegation(id);
    const bound=this.row(id);
    if(bound.state!=='dispatched'||!this.db.prepare(`SELECT 1 FROM agent_delegation_attempts a JOIN agent_turns t ON t.turn_id=a.child_turn_id
      WHERE a.attempt_id=? AND t.task_id=? AND t.turn_id=? AND t.source_kind='system' AND t.status='accepted'`)
        .get(bound.agent_attempt_id,bound.agent_task_id,turnId))throw Error('新系统回合未与原委派绑定');
  }
  private prepare(actor:DispatchOrigin,d:z.infer<typeof botReserveAttemptSchema>,current:ReturnType<BotPlanService['hostNode']>,frozen:ReturnType<BotActorService['snapshot']>,
    previous:ExecutionAttemptRow|null,reason:z.infer<typeof botAttemptReasonSchema>,upstreamRework?:BotUpstreamRework,reviewAuthors?:string[],writerDecision?:WriterDecision){
    const key=botPlanNodeKey(d.node);
    if(!['running','waiting','needs-user'].includes(current.run.state)||current.run.ended_at!==null)throw new Error('工作暂未允许新派发');
    if(current.plan.requirementRevisionId!==current.work.requirement.id||this.works.hasPendingAcceptedChange({projectId:current.run.project_id,teamId:current.run.team_id,workId:current.run.work_id}))
      throw new Error('原计划未按新确认需求封存或仍待用户决定，禁止派发');
    if(current.node.row.contract_digest!==d.contractDigest||(!previous&&current.node.row.state!=='pending'))throw new Error('本次合同版本/待执行状态已变化');
    const member=frozen.team.allMemberBindings.find(m=>m.id===current.node.row.instance_id);
    if(!member||member.state!=='active')throw new Error('冻结实际成员不可用');
    const inputs=this.resolveInputs(d.workRunId,key),inputDigest=botCanonicalDigest(inputs),id=botAttemptIdSchema.parse(randomUUID()),handoffId=botHandoffIdSchema.parse(randomUUID()),ordinal=(previous?.ordinal??0)+1,time=this.now();
    if (reason === 'verification-retry' && (!previous || actor.nodeKey !== null || actor.taskId !== previous.source_task_id ||
      previous.plan_revision_id !== current.run.current_plan_revision_id || previous.contract_digest !== d.contractDigest ||
      previous.input_digest !== inputDigest || previous.member_id !== member.id || previous.member_revision_id !== member.revisionId))
      throw Error('原复验只允许同一负责人任务、原审核成员及原冻结输入');
    const proposals=currentMemberHandoffs(this.db,this.artifacts,this.actors,current,frozen,inputs,id=>this.row(id),(run,node)=>this.latest(run,node));
    const provenance=proposals.map(memberHandoffProvenance);
    const seed={work_run_id:d.workRunId,plan_revision_id:current.run.current_plan_revision_id,node_key:key,ordinal,reason,previous_attempt_id:previous?.id??null,
      contract_digest:d.contractDigest,input_digest:inputDigest,instruction:d.instruction,source_actor_id:actor.bindingId};
    const intentDigest=attemptIntent(seed),originalKey=requestKey(d.workRunId,current.run.current_plan_revision_id,key,ordinal);
    const bytes=renderHandoff({projectId:current.run.project_id,teamId:current.run.team_id,workId:current.run.work_id,workRunId:d.workRunId,
      planRevisionId:current.run.current_plan_revision_id,node:d.node,attemptId:id,handoffId,revision:1,sourceActorId:actor.bindingId,sourceTaskId:actor.taskId,
      sourceRunId:actor.runId,sourceTurnId:actor.turnId,receiverId:member.id,receiverRevisionId:member.revisionId,contractDigest:d.contractDigest,inputDigest,
      previousAttemptId:previous?.id??null,requestKey:originalKey,inputs,...(provenance.length?{memberHandoffProposals:provenance}:{})},{task:current.node.contract.task,instruction:d.instruction,inputs,
        reviewChecks:current.node.contract.checks.filter(c=>botPlanNodeKey(c.reviewer)===key),memberHandoffProposals:provenance});
    const prepared=this.content.prepare(this.artifacts.owner(current.run.work_id),[{kind:'handoff',bytes}]);
    try{
      return this.db.transaction(()=>{
        const review=reviewAuthors?this.reviewOrigin(d.workRunId,key):null;
        if(reviewAuthors&&(!review||previous||reason!=='initial'||botCanonicalDigest(review.authors)!==botCanonicalDigest(reviewAuthors)||
           botCanonicalDigest(review.origin)!==botCanonicalDigest(actor)))throw Error('原独审依据已变化');
        const writer=writerDecision&&previous&&reason==='verified-resume'?this.writerOrigin(this.row(previous.id),writerDecision):null;
        const fresh=writer??review??this.checkSource(this.actors.resolve({taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId}),d.workRunId,key);
        const latest=this.latest(d.workRunId,key);
        if(latest?.id!==previous?.id){
          if(!previous&&latest&&latest.contract_digest===d.contractDigest&&latest.instruction===d.instruction)return this.view(latest);
          throw new Error('原尝试已变化，禁止重新派活');
        }
        if(fresh.current.run.current_plan_revision_id!==seed.plan_revision_id||fresh.current.plan.requirementRevisionId!==fresh.current.work.requirement.id||!['running','waiting','needs-user'].includes(fresh.current.run.state)||
           fresh.current.node.row.contract_digest!==d.contractDigest||botCanonicalDigest(this.resolveInputs(d.workRunId,key))!==inputDigest)
          throw new Error('准备交接时当前合同或输入已变化');
        if(botCanonicalDigest(currentMemberHandoffs(this.db,this.artifacts,this.actors,fresh.current,fresh.frozen,inputs,id=>this.row(id),(run,node)=>this.latest(run,node)))!==botCanonicalDigest(proposals))
          throw Error('准备交接时真实成员提案已变化');
        if(!previous&&fresh.current.node.row.state!=='pending')throw new Error('节点已被其他实际申请拥有');
        if(previous&&!writer&&(!this.authority?.authorizeReattempt?.(previous,reason)||this.reattemptValidator?.(previous,reason,upstreamRework)!==true||previous.settled_at===null))throw new Error('原尝试未取得安全新尝试凭据');
        if(previous&&reason==='missing-output-supplement')this.assertMissingOutputSource(this.actors.resolve({taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId}),d,previous);
        this.content.register(prepared);const ref=prepared.objects[0].ref;
        this.db.prepare('INSERT INTO bot_execution_attempts(id,work_id,work_run_id,plan_revision_id,node_key,ordinal,reason,previous_attempt_id,member_id,member_revision_id,contract_digest,input_digest,inputs_json,instruction,request_key,intent_digest,source_actor_id,source_task_id,source_run_id,source_turn_id,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(id,current.run.work_id,d.workRunId,seed.plan_revision_id,key,ordinal,reason,previous?.id??null,member.id,member.revisionId,d.contractDigest,inputDigest,JSON.stringify(inputs),
            d.instruction,originalKey,intentDigest,actor.bindingId,actor.taskId,actor.runId,actor.turnId,'prepared',time);
        this.db.prepare('INSERT INTO bot_handoffs(id,attempt_id,work_id,content_id,content_ref_json,relative_path,digest,created_at) VALUES(?,?,?,?,?,?,?,?)')
          .run(handoffId,id,current.run.work_id,ref.id,JSON.stringify(ref),handoffPath(handoffId),ref.digest,time);
        this.changeNode(d.workRunId,key,'claimed',d.contractDigest);
        if(writer)workEvent(this.db,current.run.work_id,d.workRunId,'host-writer-resume-reserved','host',id,
          {...writerDecision,previousAttemptId:previous!.id,handoffId,inputDigest},time);
        else if(previous)this.reattemptReserved?.(previous,this.row(id),upstreamRework);
        linkMemberHandoffs(this.db,current.run.work_id,d.workRunId,id,handoffId,proposals,time);
        workEvent(this.db,current.run.work_id,d.workRunId,'handoff-prepared','host',id,{
          handoffId,requestKey:originalKey,inputDigest,contractDigest:d.contractDigest,ordinal,reason,...(upstreamRework?{upstreamRework}:{}),
        },time);
        if(review){
          this.db.prepare("UPDATE bot_execution_attempts SET state='dispatching' WHERE id=?").run(id);
          workEvent(this.db,current.run.work_id,d.workRunId,'host-review-registered','host',id,{authors:review.authors,handoffId,inputDigest},time);
          workEvent(this.db,current.run.work_id,d.workRunId,'native-dispatch-intent','host',id,{direct:false,requestKey:originalKey},time);
        }
        return this.view(this.row(id));
      }).immediate();
    }finally{this.content.abort(prepared.operationId);}
  }
  canSupplementMissingOutput(row:ExecutionAttemptRow){
    return this.terminalVerified(row)&&this.authority?.authorizeReattempt?.(row,'missing-output-supplement')===true;
  }
  private assertMissingOutputSource(actor:ActualBotActor,d:z.infer<typeof botReserveAttemptSchema>,previous:ExecutionAttemptRow){
    if(actor.nodeKey!==null||actor.bindingId!==previous.source_actor_id||actor.taskId!==previous.source_task_id||!previous.delegation_id||!previous.agent_attempt_id||!previous.agent_task_id||d.instruction!==missingOutputSupplementInstruction||d.contractDigest!==previous.contract_digest||
      botCanonicalDigest(this.resolveInputs(d.workRunId,previous.node_key))!==previous.input_digest)
      throw new Error('补证只允许原合法负责人、同冻结输入、同实际子任务及宿主固定补证范围');
  }
  reserveReattempt(source:BotPlanActor,input:unknown,previousId:string,reason:Exclude<z.infer<typeof botAttemptReasonSchema>,'initial'>,requestedUpstreamRework?:z.input<typeof botUpstreamReworkSchema>){
    const actor=this.actors.resolve(source),d=botReserveAttemptSchema.parse(input),previous=this.row(previousId),key=botPlanNodeKey(d.node),{current,frozen}=this.checkSource(actor,d.workRunId,key);
    if(previous.work_run_id!==d.workRunId||previous.node_key!==key)throw new Error('原尝试不属于当前续接节点');
    const upstreamRework=botUpstreamReworkSchema.optional().parse(requestedUpstreamRework);
    if(upstreamRework&&(reason!=='business-rework'||actor.nodeKey!==null))throw new Error('仅原负责人可按明确下游失败证据申请上游业务返工');
    const latest=this.latest(d.workRunId,key);
    if(upstreamRework&&latest?.previous_attempt_id===previous.id){
      return this.db.transaction(()=>{
        const reserved=this.row(latest.id),prior=this.upstreamReworkCause(reserved);
        if(this.latest(d.workRunId,key)?.id!==reserved.id||reserved.reason!=='business-rework'||!prior||
          reserved.state!=='prepared'||reserved.agent_task_id||reserved.delegation_id||
          !['running','waiting','needs-user'].includes(current.run.state)||current.run.ended_at!==null||
          current.run.current_plan_revision_id!==reserved.plan_revision_id||current.plan.requirementRevisionId!==current.work.requirement.id||
          reserved.source_actor_id!==actor.bindingId||reserved.source_task_id!==actor.taskId||
          reserved.source_run_id!==actor.runId||reserved.source_turn_id!==actor.turnId||
          reserved.contract_digest!==d.contractDigest||reserved.instruction!==d.instruction||
          this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' AND causation_id=?").get(d.workRunId,reserved.id)||
          botCanonicalDigest(this.resolveInputs(d.workRunId,key))!==reserved.input_digest||
          !this.authority?.authorizeReattempt?.(previous,reason)||this.reattemptValidator?.(previous,reason,prior)===true||
          this.reattemptValidator?.(previous,reason,upstreamRework)!==true)
          throw new Error('缺原未发行返工的有效证据续接；按原键核对');
        workEvent(this.db,reserved.work_id,d.workRunId,'upstream-rework-proof-refreshed','host',reserved.id,{upstreamRework},this.now());
        return this.view(reserved);
      }).immediate();
    }
    if(reason==='missing-output-supplement'){
      this.assertMissingOutputSource(actor,d,previous);
      // A duplicate in the actual granting source turn can only return
      // the one already prepared receipt; it never creates another attempt.
      if(latest?.previous_attempt_id===previous.id&&latest.reason===reason&&latest.source_actor_id===actor.bindingId&&latest.source_task_id===actor.taskId&&latest.source_run_id===actor.runId&&latest.source_turn_id===actor.turnId&&latest.instruction===d.instruction&&latest.contract_digest===d.contractDigest&&latest.input_digest===previous.input_digest&&
        this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND authority='host' AND kind='missing-output-supplement-reserved' AND json_extract(payload_json,'$.previousAttemptId')=? AND json_extract(payload_json,'$.nextAttemptId')=?").get(d.workRunId,previous.id,latest.id))return this.view(latest);
    }
    const interruptedDependency=previous.state==='cancelled'&&reason==='business-rework'&&!upstreamRework;
    if(latest?.id!==previous.id||previous.settled_at===null||
       !(['failed','blocked','completed'].includes(previous.state)||interruptedDependency)||!this.authority?.authorizeReattempt?.(previous,reason)||this.reattemptValidator?.(previous,reason,upstreamRework)!==true)
      throw new Error('缺原尝试明确安全终态及受权续接凭据');
    if(reason==='transient-retry'&&(previous.instruction!==d.instruction||botCanonicalDigest(this.resolveInputs(d.workRunId,key))!==previous.input_digest||current.node.contract.task.failurePolicy.automaticTransientRetry!==1||
      this.db.prepare("SELECT 1 FROM bot_execution_attempts WHERE work_run_id=? AND node_key=? AND reason='transient-retry'").get(d.workRunId,key)))
      throw new Error('相同输入临时失败最多自动重试一次');
    return this.prepare(actor,d,current,frozen,previous,reason,upstreamRework);
  }
  /** Exact host-authored next-action descriptor for the existing leader
   * notification/context. No new notification, request, or native child is
   * created while inspecting this. The actual actor still rechecks every
   * current action in reserveReattempt/beginDispatch. */
  safeTransientRetryInput(id:string){
    try{
      const old=this.row(id),current=this.plans.hostNode(old.work_run_id,old.node_key);
      if(old.state!=='failed'||old.settled_at===null||this.latest(old.work_run_id,old.node_key)?.id!==id||
        current.node.row.contract_digest!==old.contract_digest||!['running','waiting','needs-user'].includes(current.run.state)||
        current.node.contract.task.failurePolicy.automaticTransientRetry!==1||
        botCanonicalDigest(this.resolveInputs(old.work_run_id,old.node_key))!==old.input_digest||
        !this.authority?.authorizeReattempt?.(old,'transient-retry')||this.reattemptValidator?.(old,'transient-retry')!==true||
        this.db.prepare("SELECT 1 FROM bot_execution_attempts WHERE work_run_id=? AND node_key=? AND reason='transient-retry'").get(old.work_run_id,old.node_key))return null;
      return {workRunId:old.work_run_id,node:current.node.contract.ref,contractDigest:old.contract_digest,instruction:old.instruction,previousId:old.id,reason:'transient-retry' as const};
    }catch{return null;}
  }
  upstreamReworkCause(row:ExecutionAttemptRow){
    if(row.reason!=='business-rework')return null;
    const source=this.db.prepare(`SELECT json_extract(payload_json,'$.upstreamRework') AS cause FROM bot_work_events
      WHERE work_run_id=? AND causation_id=? AND kind IN ('handoff-prepared','upstream-rework-proof-refreshed') AND authority='host'
      ORDER BY seq DESC LIMIT 1`).get(row.work_run_id,row.id);
    const cause=z.object({cause:z.string().nullable()}).optional().parse(source)?.cause;
    return cause?botUpstreamReworkSchema.parse(JSON.parse(cause)):null;
  }
  private assertUpstreamReworkCause(row:ExecutionAttemptRow){
    const cause=this.upstreamReworkCause(row);
    if(cause&&(!row.previous_attempt_id||this.reattemptValidator?.(
      this.row(row.previous_attempt_id),row.reason,cause)!==true))
      throw new Error('上游返工引用的当前下游失败或实际输入已变化');
  }
  private verificationRetryPrior(row: ExecutionAttemptRow) {
    if (row.reason !== 'verification-retry') return null;
    const previous = row.previous_attempt_id ? this.row(row.previous_attempt_id) : null;
    if (!previous || previous.work_run_id !== row.work_run_id || previous.node_key !== row.node_key ||
      previous.source_task_id !== row.source_task_id || previous.plan_revision_id !== row.plan_revision_id ||
      previous.member_id !== row.member_id || previous.member_revision_id !== row.member_revision_id ||
      previous.contract_digest !== row.contract_digest || previous.input_digest !== row.input_digest ||
      this.reattemptValidator?.(previous, row.reason) !== true)
      throw Error('原复验针对的冻结版本、成员或受阻证据已变化');
    return previous;
  }
  beginDispatch(source:BotPlanActor,attemptId:string){
    return this.db.transaction(()=>{
      const actor=this.actors.resolve(source),row=this.row(attemptId);
      if(actor.bindingId!==row.source_actor_id||actor.taskId!==row.source_task_id||actor.runId!==row.source_run_id||actor.turnId!==row.source_turn_id)
        throw new Error('只允许原实际派发者核原意图');
      const {current}=this.checkSource(actor,row.work_run_id,row.node_key);
      if(!['prepared','waiting-resource'].includes(row.state))return {attempt:this.view(row),mayIssueNative:false,direct:row.agent_task_id===row.source_task_id,gitBase:null}; // never issue native again
      if(!['running','waiting','needs-user'].includes(current.run.state)||current.plan.requirementRevisionId!==current.work.requirement.id||current.node.row.contract_digest!==row.contract_digest)throw new Error('当前工作或合同禁止新派发');
      this.artifacts.assertInputsCurrent(row.work_run_id,this.inputs(row));
      this.assertUpstreamReworkCause(row);
      this.verifyReattemptReservation?.(row);
      const verificationPrior = this.verificationRetryPrior(row);
      if (verificationPrior && this.authority?.authorizeReattempt?.(verificationPrior, row.reason) !== true)
        throw Error('原复验的真实收尾或当前环境授权不可核');
      if(row.reason==='missing-output-supplement'&&(!row.previous_attempt_id||!this.db.prepare(`SELECT 1 FROM bot_work_events e
        JOIN bot_work_decisions d ON d.id=e.causation_id AND d.work_run_id=e.work_run_id AND d.action='missing-output-supplement'
        WHERE e.work_run_id=? AND e.kind='missing-output-supplement-reserved' AND e.authority='host' AND json_extract(e.payload_json,'$.previousAttemptId')=? AND json_extract(e.payload_json,'$.nextAttemptId')=?`).get(row.work_run_id,row.previous_attempt_id,row.id)))
        throw Error('原补证明确授权及唯一预留仍不可核');
      const direct=actor.memberId===row.member_id;
      if(!direct&&row.previous_attempt_id&&this.row(row.previous_attempt_id).delegation_id&&!this.authority?.verifyReattemptReceipt)
        throw new Error('原 M14 任务的受权复用回执尚不可核，不得另建子任务');
      if(!this.authority?.authorizeDispatch(actor,row,direct))throw new Error('缺真实宿主成员/资源/预算/权限准入');
      const gitBase=this.gitInputs?.dispatch(actor,row,direct)??null;
      if(direct){
        if(this.db.prepare("SELECT 1 FROM bot_execution_attempts WHERE agent_task_id=? AND agent_run_id=? AND agent_turn_id=? AND delegation_id IS NULL AND state='active'").get(actor.taskId,actor.runId,actor.turnId))throw new Error('此实际成员原回合已有活动直接尝试');
        this.db.prepare("UPDATE bot_execution_attempts SET state='active',agent_task_id=?,agent_run_id=?,agent_turn_id=? WHERE id=?").run(actor.taskId,actor.runId,actor.turnId,row.id);
        this.changeNode(row.work_run_id,row.node_key,'in-flight',row.contract_digest);
      }else this.db.prepare("UPDATE bot_execution_attempts SET state='dispatching' WHERE id=?").run(row.id);
      workEvent(this.db,row.work_id,row.work_run_id,'native-dispatch-intent','host',row.id,{direct,requestKey:row.request_key,...(gitBase?{gitBase}: {})},this.now());
      return {attempt:this.view(this.row(row.id)),mayIssueNative:!direct,direct,gitBase};
    }).immediate();
  }
  assertNativeIntent(source:BotPlanActor,attemptId:string){
    const actor=this.actors.resolve(source),row=this.row(attemptId);
    if(row.state!=='dispatching'||actor.bindingId!==row.source_actor_id||actor.taskId!==row.source_task_id||
      actor.runId!==row.source_run_id||actor.turnId!==row.source_turn_id)throw new Error('原派发意图不属于此实际来源');
    const {current}=this.checkSource(actor,row.work_run_id,row.node_key);
    if(!['running','waiting','needs-user'].includes(current.run.state)||current.plan.requirementRevisionId!==current.work.requirement.id||current.node.row.contract_digest!==row.contract_digest)throw new Error('当前原派发合同已变化');
    this.artifacts.assertInputsCurrent(row.work_run_id,this.inputs(row));
    this.assertUpstreamReworkCause(row);
    this.verifyReattemptReservation?.(row);
    this.verificationRetryPrior(row);
    return {actor,row,current,gitBase:this.gitInputs?.dispatch(actor,row,false)??null};
  }
  /** Queries the ORIGINAL M14 parent+request_key. It cannot create, infer or
   * replay a child. A late acceptance can resolve an unlinked dispatch;
   * acceptance is never evidence for an already linked unknown outcome. */
  reconcileDelegation(attemptId:string){
    return this.db.transaction(()=>{
      const row=this.row(attemptId);
      if(!['dispatching','unknown','dispatched'].includes(row.state))return this.view(row);
      // A direct logical attempt does not have a delegation receipt.
      if(row.state==='unknown'&&row.agent_task_id!==null&&row.delegation_id===null&&row.agent_attempt_id===null)return this.view(row);
      const previous=row.previous_attempt_id?this.row(row.previous_attempt_id):null;
      const reuse=previous?.delegation_id!==null&&previous?.delegation_id!==undefined&&previous.agent_attempt_id!==null;
      const raw=reuse?
        this.db.prepare('SELECT delegation_id,parent_task_id,parent_run_id,child_task_id,request_key FROM agent_delegations WHERE delegation_id=?').get(previous.delegation_id):
        this.db.prepare('SELECT delegation_id,parent_task_id,parent_run_id,child_task_id,request_key FROM agent_delegations WHERE parent_task_id=? AND request_key=?').get(row.source_task_id,row.request_key);
      const delegation=raw?z.object({delegation_id:botReferenceIdSchema,parent_task_id:botReferenceIdSchema,parent_run_id:botReferenceIdSchema,child_task_id:botReferenceIdSchema,request_key:botReferenceIdSchema}).parse(raw):null;
      let actualRaw:unknown;
      if(delegation){
        if(reuse){
          if(delegation.child_task_id!==previous.agent_task_id||delegation.delegation_id!==previous.delegation_id)throw new Error('返工必须复用原实际 M14 子任务');
          const old=z.object({ordinal:z.number().int().positive()}).parse(this.db.prepare('SELECT ordinal FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').get(previous.agent_attempt_id,delegation.delegation_id));
          const next=this.db.prepare('SELECT attempt_id,ordinal,kind,input_ref FROM agent_delegation_attempts WHERE delegation_id=? AND ordinal=?').get(delegation.delegation_id,old.ordinal+1) as {attempt_id:string;ordinal:number;kind:string;input_ref:string}|undefined;
          if(next){
            const input=z.object({requestKey:botReferenceIdSchema,sourceTaskId:botReferenceIdSchema,parentRunId:botReferenceIdSchema,parentTurnId:botReferenceIdSchema}).parse(JSON.parse(next.input_ref));
            if(next.kind!=='rework'||input.requestKey!==row.request_key||input.sourceTaskId!==row.source_task_id||input.parentRunId!==row.source_run_id||input.parentTurnId!==row.source_turn_id)
              throw new Error('原 M14 返工序号的真实派发键或来源不符');
            actualRaw=next;
          }
        }else{
          if(delegation.parent_run_id!==row.source_run_id||delegation.request_key!==row.request_key)throw new Error('M14 原受理身份冲突');
          actualRaw=this.db.prepare('SELECT attempt_id,ordinal FROM agent_delegation_attempts WHERE delegation_id=? AND ordinal=1').get(delegation.delegation_id);
        }
      }
      if(!delegation||!actualRaw){
        if(row.state==='dispatching'){
          this.db.prepare("UPDATE bot_execution_attempts SET state='unknown' WHERE id=?").run(row.id);this.changeNode(row.work_run_id,row.node_key,'unknown',row.contract_digest);
          workEvent(this.db,row.work_id,row.work_run_id,'native-dispatch-unknown','host',row.id,{requestKey:row.request_key},this.now());
        }
        return this.view(this.row(row.id));
      }
      const actual=z.object({attempt_id:botReferenceIdSchema,ordinal:z.number().int().positive()}).parse(actualRaw);
      if((row.delegation_id!==null&&row.delegation_id!==delegation.delegation_id)||(row.agent_attempt_id!==null&&row.agent_attempt_id!==actual.attempt_id)||
        (row.agent_task_id!==null&&row.agent_task_id!==delegation.child_task_id))throw new Error('原 M14 受理/尝试不一致');
      if(reuse&&!this.authority?.verifyReattemptReceipt?.(previous,row,{delegationId:delegation.delegation_id,agentAttemptId:actual.attempt_id,childTaskId:delegation.child_task_id,ordinal:actual.ordinal}))
        throw new Error('原 M14 新尝试缺实际同源回执证据');
      if(!this.db.prepare('SELECT 1 FROM agent_tasks WHERE task_id=? AND parent_task_id=?').get(delegation.child_task_id,delegation.parent_task_id))throw new Error('实际子任务所属原 M14 父子关系不符');
      if(row.delegation_id!==null||row.agent_attempt_id!==null||row.agent_task_id!==null||row.agent_run_id!==null||row.agent_turn_id!==null){
        if(!row.delegation_id||!row.agent_attempt_id||!row.agent_task_id||row.state==='dispatching')throw new Error('原 M14 受理关联不完整');
        if(row.agent_turn_id!==null&&!this.db.prepare('SELECT 1 FROM agent_delegation_attempts a JOIN agent_turns t ON t.turn_id=a.child_turn_id WHERE a.delegation_id=? AND a.attempt_id=? AND t.task_id=? AND t.turn_id=? AND (? IS NULL OR t.run_id=?)')
          .get(row.delegation_id,row.agent_attempt_id,row.agent_task_id,row.agent_turn_id,row.agent_run_id,row.agent_run_id))throw new Error('原 M14 回合关联不符');
        if(row.agent_run_id!==null&&row.agent_turn_id===null)throw new Error('原 M14 回合关联不完整');
        // The original receipt is already registered. In particular an
        // unknown actual Run/turn can only be settled by terminal authority.
        return this.view(row);
      }
      const {run,node}=this.plans.hostNode(row.work_run_id,row.node_key);
      if(node.row.contract_digest!==row.contract_digest)throw new Error('实际受理与当前封存合同不符');
      if(row.state==='dispatched')throw new Error('原 M14 已受理但未关联实际身份');
      this.actors.register({projectId:run.project_id,teamId:run.team_id,workId:row.work_id,instanceId:row.member_id,instanceRevisionId:row.member_revision_id,
        taskId:delegation.child_task_id,context:{phase:'accepted',workRunId:row.work_run_id,node:node.contract.ref}});
      this.db.prepare("UPDATE bot_execution_attempts SET state='dispatched',agent_task_id=?,delegation_id=?,agent_attempt_id=? WHERE id=?")
        .run(delegation.child_task_id,delegation.delegation_id,actual.attempt_id,row.id);
      this.changeNode(row.work_run_id,row.node_key,'in-flight',row.contract_digest);
      workEvent(this.db,row.work_id,row.work_run_id,'native-delegation-receipt','host',row.id,{delegationId:delegation.delegation_id,agentAttemptId:actual.attempt_id,childTaskId:delegation.child_task_id,requestKey:row.request_key},this.now());
      return this.view(this.row(row.id));
    }).immediate();
  }
  verifyActor(source:BotPlanActor,attemptId:string,action:AttemptAction){
    const actor=this.actors.resolve(source),row=this.row(attemptId);
    const verified=this.verifyActorContract(actor,row);
    if(!this.authority?.authorizeAction(actor,row,action))throw new Error('当前实际角色/权限/方法证明不足');
    return verified;
  }
  private verifyActorContract(actor:ActualBotActor,row:ExecutionAttemptRow){
    if(actor.workRunId!==row.work_run_id||actor.memberId!==row.member_id||actor.taskId!==row.agent_task_id||!['dispatched','active'].includes(row.state))
      throw new Error('不是该尝试获准的实际执行者');
    if(row.delegation_id!==null){
      if(actor.nodeKey!==row.node_key||!row.agent_attempt_id||
        !this.db.prepare('SELECT 1 FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=? AND child_turn_id=?').get(row.agent_attempt_id,row.delegation_id,actor.turnId))
        throw new Error('实际 M14 子任务回合与原业务尝试不符');
    }else if(row.agent_run_id!==actor.runId||row.agent_turn_id!==actor.turnId)throw new Error('直接执行的原回合已变化');
    if((row.agent_run_id!==null&&row.agent_run_id!==actor.runId)||(row.agent_turn_id!==null&&row.agent_turn_id!==actor.turnId))throw new Error('尝试的原活动 Run/turn 已变化');
    const current=this.plans.hostNode(row.work_run_id,row.node_key);
    if(current.node.row.contract_digest!==row.contract_digest)throw new Error('该尝试不属于当前有效合同');
    this.artifacts.assertInputsCurrent(row.work_run_id,this.inputs(row));
    return {actor,row,current};
  }
  hostCurrentAttempt(actor:ActualBotActor){
    if(!actor.workRunId)return null;
    const raw=actor.nodeKey?this.db.prepare("SELECT id FROM bot_execution_attempts WHERE work_run_id=? AND node_key=? AND agent_task_id=? AND state IN ('dispatched','active') ORDER BY ordinal DESC LIMIT 1").get(actor.workRunId,actor.nodeKey,actor.taskId):
      this.db.prepare("SELECT id FROM bot_execution_attempts WHERE work_run_id=? AND agent_task_id=? AND agent_run_id=? AND agent_turn_id=? AND delegation_id IS NULL AND state='active'").get(actor.workRunId,actor.taskId,actor.runId,actor.turnId);
    if(!raw){if(actor.nodeKey)throw new Error('没有当前真实子尝试');return null;}const row=this.row(z.object({id:botAttemptIdSchema}).parse(raw).id);
    return {...this.verifyActorContract(actor,row),handoff:this.handoff(row),inputs:this.inputs(row)};
  }
  activate(source:BotPlanActor,attemptId:string,action:AttemptAction){
    if(!this.db.inTransaction)throw new Error('实际尝试绑定须与业务操作同事务');
    const verified=this.verifyActor(source,attemptId,action);
    if(verified.row.state==='dispatched'){
      this.db.prepare("UPDATE bot_execution_attempts SET state='active',agent_run_id=?,agent_turn_id=? WHERE id=? AND state='dispatched'").run(verified.actor.runId,verified.actor.turnId,verified.row.id);
    }
    return {...verified,row:this.row(attemptId)};
  }
  readHandoff(source:BotPlanActor,attemptId:string){
    return this.db.transaction(()=>{
      const {actor,row}=this.activate(source,attemptId,'read-handoff'),handoff=this.handoff(row);
      workEvent(this.db,row.work_id,row.work_run_id,'handoff-read-delivered','host',row.id,{actualTaskId:actor.taskId,actualRunId:actor.runId,actualTurnId:actor.turnId,content:handoff.content,
        boundary:'host returned exact bytes; native consumption/ACL still requires original runtime proof'},this.now());
      return handoff;
    }).immediate();
  }
  /** No role text may mark a terminal. Observe original M14 rows plus host
   * drain evidence. Unknown never releases or reissues the original key. */
  cancelNeverIssuedForWork(runId:string,decisionId:string){
    if(!this.db.inTransaction||!this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE id=? AND work_run_id=? AND action='cancel'").get(decisionId,runId))
      throw new Error('取消原尝试缺本人明确处置');
    const current=this.plans.hostRun(runId);
    for(const raw of this.db.prepare("SELECT id FROM bot_execution_attempts WHERE work_run_id=? AND settled_at IS NULL AND state IN ('prepared','waiting-resource','dispatched') ORDER BY ordinal").pluck().all(runId)){
      const row=this.row(String(raw));
      let terminal:unknown;
      if(['prepared','waiting-resource'].includes(row.state)){
        if(row.agent_task_id||row.agent_run_id||row.agent_turn_id||row.delegation_id||
          this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' AND causation_id=?").get(runId,row.id))
          throw new Error('原尝试存在不明发行意图，不得假作未发行取消');
        terminal={kind:'not-dispatched',decisionId};
      }else{
        if(!row.agent_task_id||!row.agent_attempt_id||!row.delegation_id||row.agent_run_id)continue;
        const turn=z.object({task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,status:z.string(),run_id:z.null(),native_turn_id:z.null(),started_at:z.null(),ended_at:z.string()}).optional().parse(this.db.prepare(`
          SELECT t.task_id,t.turn_id,t.status,t.run_id,t.native_turn_id,t.started_at,t.ended_at
          FROM agent_delegation_attempts a JOIN agent_turns t ON t.turn_id=a.child_turn_id
          WHERE a.attempt_id=? AND a.delegation_id=? AND t.task_id=? AND t.run_id IS NULL AND t.status='canceled'`).get(row.agent_attempt_id,row.delegation_id,row.agent_task_id));
        if(!turn||row.agent_turn_id&&row.agent_turn_id!==turn.turn_id||this.db.prepare("SELECT 1 FROM bot_admissions WHERE task_id=? AND turn_id=? AND run_id IS NOT NULL").get(turn.task_id,turn.turn_id))continue;
        const event=this.db.prepare("SELECT seq FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.status')='canceled'").pluck().get(turn.task_id,turn.turn_id);
        if(!event)throw new Error('原未发行取消缺 M14 终态事件');
        terminal={kind:'not-issued',...turn,event,decisionId};
        this.db.prepare('UPDATE bot_execution_attempts SET agent_turn_id=? WHERE id=?').run(turn.turn_id,row.id);
      }
      const time=this.now();
      this.db.prepare("UPDATE bot_execution_attempts SET state='cancelled',terminal_json=?,settled_at=? WHERE id=?").run(JSON.stringify(terminal),time,row.id);
      const latest=this.latest(runId,row.node_key);
      if(latest?.id===row.id&&current.nodes.some(n=>n.row.node_key===row.node_key&&n.row.contract_digest===row.contract_digest))this.changeNode(runId,row.node_key,'cancelled',row.contract_digest);
      workEvent(this.db,row.work_id,row.work_run_id,'native-not-issued-cancelled','host',row.id,terminal,time);
    }
    if(this.db.prepare("SELECT 1 FROM bot_execution_attempts WHERE work_run_id=? AND settled_at IS NULL AND state IN ('dispatching','dispatched','active','unknown')").get(runId))
      throw new Error('仍有未核原实际尝试，不能宣称全部取消');
  }
  settleTerminal(attemptId:string){
    return this.db.transaction(()=>{
      let row=this.row(attemptId);
      if(row.settled_at!==null)return this.view(row);
      if(row.agent_task_id&&row.agent_attempt_id&&row.delegation_id&&(!row.agent_run_id||!row.agent_turn_id)){
        const actual=z.object({task_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,run_id:botReferenceIdSchema.nullable(),status:z.string()}).optional().parse(this.db.prepare(
          'SELECT t.task_id,t.turn_id,t.run_id,t.status FROM agent_delegation_attempts a JOIN agent_turns t ON t.turn_id=a.child_turn_id WHERE a.attempt_id=? AND a.delegation_id=? AND t.task_id=?').get(row.agent_attempt_id,row.delegation_id,row.agent_task_id));
        if(actual){
          if(row.agent_turn_id!==null&&row.agent_turn_id!==actual.turn_id||row.agent_run_id!==null&&row.agent_run_id!==actual.run_id)throw Error('已关联原 M14 回合身份不符');
          if(actual.run_id===null){
            // An actual M14 accepted child may fail before issuance. A
            // missing Run alone proves nothing; require positive original
            // terminal, never-issued budget and real drain from the host.
            const never={...actual,run_id:null};
            if(!['failed','canceled'].includes(actual.status)||!this.authority?.verifyNeverIssuedTerminal?.(row,never))throw Error('原未发行回合终态及实际排空仍不可核');
            const state=actual.status==='failed'?'failed':'cancelled',time=this.now(),terminal={kind:'not-issued',...never};
            this.db.prepare('UPDATE bot_execution_attempts SET agent_turn_id=?,state=?,terminal_json=?,settled_at=? WHERE id=?').run(actual.turn_id,state,JSON.stringify(terminal),time,row.id);
            this.changeNode(row.work_run_id,row.node_key,state,row.contract_digest);
            workEvent(this.db,row.work_id,row.work_run_id,'native-not-issued-terminal-verified','host',row.id,{actualTurn:terminal,attemptState:state},time);
            return this.view(this.row(row.id));
          }
          this.db.prepare('UPDATE bot_execution_attempts SET agent_run_id=?,agent_turn_id=? WHERE id=?').run(actual.run_id,actual.turn_id,row.id);row=this.row(row.id);
        }
      }
      if(!row.agent_task_id||!row.agent_run_id||!row.agent_turn_id)throw new Error('原实际尝试身份未核实');
      const turn=z.object({task_id:botReferenceIdSchema,run_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,status:z.string()}).parse(this.db.prepare('SELECT task_id,run_id,turn_id,status FROM agent_turns WHERE task_id=? AND run_id=? AND turn_id=?').get(row.agent_task_id,row.agent_run_id,row.agent_turn_id));
      if(turn.status==='unknown'){
        const node=this.plans.hostNode(row.work_run_id,row.node_key).node.row;
        if(node.contract_digest!==row.contract_digest)throw Error('原未知尝试与当前合同不符');
        if(row.state!=='unknown')this.db.prepare("UPDATE bot_execution_attempts SET state='unknown' WHERE id=?").run(row.id);
        // A later authorized attempt owns the node, even when reconciliation
        // observes the original unknown turn again.
        if(node.state!=='unknown'&&this.latest(row.work_run_id,row.node_key)?.id===row.id)this.changeNode(row.work_run_id,row.node_key,'unknown',row.contract_digest);
        return this.view(this.row(row.id));
      }
      if(!['completed','failed','canceled','interrupted'].includes(turn.status)||!this.authority?.verifyTerminal(row,turn))throw new Error('原活动/实际资源收尾仍不可核');
      const state=turn.status==='completed'?'completed':turn.status==='canceled'||turn.status==='interrupted'?'cancelled':'failed',time=this.now();
      this.db.prepare('UPDATE bot_execution_attempts SET state=?,terminal_json=?,settled_at=? WHERE id=?').run(state,JSON.stringify(turn),time,row.id);
      this.changeNode(row.work_run_id,row.node_key,state==='completed'?'waiting-gate':state==='failed'?'failed':'cancelled',row.contract_digest);
      workEvent(this.db,row.work_id,row.work_run_id,'native-terminal-verified','host',row.id,{actualTurn:turn,attemptState:state},time);
      return this.view(this.row(row.id));
    }).immediate();
  }
  terminalVerified(row:ExecutionAttemptRow){
    return row.state==='completed'&&this.recordedTerminalVerified(row,'completed');
  }
  interruptedTerminalVerified(row:ExecutionAttemptRow){
    return row.state==='cancelled'&&!!row.delegation_id&&!!row.agent_attempt_id&&this.recordedTerminalVerified(row,'interrupted');
  }
  private recordedTerminalVerified(row:ExecutionAttemptRow,status:'completed'|'interrupted'){
    if(row.settled_at===null||!row.agent_task_id||!row.agent_run_id||!row.agent_turn_id||!row.terminal_json)return false;
    const expected=z.object({task_id:botReferenceIdSchema,run_id:botReferenceIdSchema,turn_id:botReferenceIdSchema,status:z.string()}).parse(JSON.parse(row.terminal_json));
    const raw=this.db.prepare('SELECT task_id,run_id,turn_id,status FROM agent_turns WHERE task_id=? AND run_id=? AND turn_id=?').get(row.agent_task_id,row.agent_run_id,row.agent_turn_id);
    if(!raw||botCanonicalDigest(raw)!==botCanonicalDigest(expected)||expected.status!==status)return false;
    return this.authority?.verifyTerminal(row,expected)===true;
  }
  setGateState(attemptId:string,state:'waiting-gate'|'complete'|'blocked'|'failed'){
    if(!this.db.inTransaction)throw new Error('质量状态须与核验事件同事务');
    const row=this.row(attemptId),latest=this.latest(row.work_run_id,row.node_key);
    if(latest?.id!==row.id||row.state!=='completed'||row.settled_at===null)throw new Error('原实际尝试尚未安全收尾');
    this.changeNode(row.work_run_id,row.node_key,state,row.contract_digest);
  }
}
