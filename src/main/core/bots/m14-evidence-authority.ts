import {createHash} from 'node:crypto';
import {z} from 'zod';
import type {AgentStore} from '../agent/agent-store';
import {botEvidenceProofSchema,type BotEvidenceProof} from '@shared/bot-execution';
import type {ActualBotActor} from './actor-service';
import type {ExecutionAttemptRow} from './attempt-service';
import type {EvidenceAuthority} from './evidence-service';
import {botCanonicalDigest} from './content-store';
import {nativeCommandObservationSchema,nativeCommandSourceSchema,reportedNativeCommand,type NativeCommandObservation} from './native-command-observation';

const prefix='m14-item:';
type Source={taskId:string;runId:string;turnId:string};
const marker=z.object({version:z.literal(1),source:z.enum(['codex-item','claude-result','claude-background','acp-tool']),key:z.string().min(1),status:z.string(),complete:z.boolean()}).strict();
const eligible=['command_execution','file_search','tool_call','file_change','web_search'];
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');

/** Raw native operation authority, not a professional quality oracle.
 * Only current original M14 tool items in the bound Task/Run/Turn are
 * eligible. A process exit or native tool success never supplies a
 * validation/reviewer dimension, a current artifact ref or a change fact. */
export class M14EvidenceAuthority implements EvidenceAuthority{
  constructor(private readonly store:AgentStore){}
  owns(ref:string){return ref.startsWith(prefix);}
  private scope(source:Source,attempt:ExecutionAttemptRow){
    if(attempt.agent_task_id!==source.taskId||attempt.agent_run_id!==null&&attempt.agent_run_id!==source.runId||
      attempt.agent_turn_id!==null&&attempt.agent_turn_id!==source.turnId)throw Error('原操作不属于本实际尝试');
    if(attempt.delegation_id){
      if(!attempt.agent_attempt_id||!this.store.sqlite.prepare(`
        SELECT 1 FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id
        WHERE d.delegation_id=? AND d.child_task_id=? AND a.attempt_id=? AND a.child_turn_id=?`).get(attempt.delegation_id,source.taskId,attempt.agent_attempt_id,source.turnId))throw Error('原操作不属于本实际委派回合');
    }else if(attempt.agent_run_id!==source.runId||attempt.agent_turn_id!==source.turnId)throw Error('原直接操作回合不可核');
    return z.object({binding_id:z.string(),generation:z.number().int().positive(),driver_id:z.string(),native_turn_id:z.string().min(1)}).parse(this.store.sqlite.prepare(`
      SELECT r.binding_id,r.generation,r.driver_id,t.native_turn_id FROM capability_runs r
      JOIN agent_turns t ON t.task_id=r.task_id AND t.run_id=r.run_id
      JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=r.task_id
      WHERE r.task_id=? AND r.run_id=? AND t.turn_id=? AND t.started_at IS NOT NULL AND b.native_confirmed_at IS NOT NULL`).get(source.taskId,source.runId,source.turnId));
  }
  private retained(source:Source,attempt:ExecutionAttemptRow,ref:string){
    if(!this.owns(ref)||!z.uuid().safeParse(ref.slice(prefix.length)).success)throw Error('原操作引用不合法');
    const scope=this.scope(source,attempt),itemId=ref.slice(prefix.length),db=this.store.sqlite;
    const item=z.object({type:z.string(),revision:z.number().int().positive(),native_key:z.string(),terminal_state:z.string(),payload_ref:z.string(),updated_at:z.string()}).parse(db.prepare(`
      SELECT type,revision,native_key,terminal_state,payload_ref,updated_at FROM agent_items
      WHERE item_id=? AND task_id=? AND run_id=? AND turn_id=? AND node_id IS NULL AND terminal_state IS NOT NULL`).get(itemId,source.taskId,source.runId,source.turnId));
    if(!eligible.includes(item.type))throw Error('不是实际原生工具回执');
    const body=this.store.readItemBody(source.taskId,itemId,{verifyFresh:true});
    if(!body||body.revision!==item.revision)throw Error('原实际操作正文或修订不可核');
    const raw=z.record(z.string(),z.unknown()).parse(JSON.parse(body.text)),receipt=marker.parse(raw.nativeReceipt);
    const allowed=scope.driver_id==='codex-app-server'?receipt.source==='codex-item':scope.driver_id==='claude-sdk'?receipt.source.startsWith('claude-'):scope.driver_id==='antigravity-acp'?receipt.source==='acp-tool':false;
    if(!allowed||item.native_key!==scope.binding_id+':'+scope.generation+':'+receipt.key)throw Error('原生操作来源/身份不符');
    const event=z.object({seq:z.number().int().positive(),created_at:z.string()}).parse(db.prepare(`
      SELECT seq,created_at FROM agent_events WHERE task_id=? AND item_id=? AND revision=? AND event_type IN ('item.created','item.updated') ORDER BY seq DESC LIMIT 1`).get(source.taskId,itemId,item.revision));
    const time=Date.parse(event.created_at);
    if(!Number.isFinite(time))throw Error('原操作事件时间不可核');
    const complete=receipt.complete&&Object.hasOwn(raw,'output')&&raw.output!==null&&raw.output!==undefined&&
      !raw.truncated&&!raw.storedTruncated&&!raw.streamPartial&&!raw.streamTruncated&&!raw.outputTruncated&&['completed','failed','declined'].includes(receipt.status)&&
      ['completed','failed'].includes(item.terminal_state);
    const exit=typeof raw.exitCode==='number'&&Number.isSafeInteger(raw.exitCode)?raw.exitCode:null;
    // Nonzero is a raw negative command result even if the overall native
    // turn later says completed. Success without a positive exit/known raw
    // data is not inferred. These observations are deliberately untyped
    // for business gates.
    const status=!complete?'unknown':(exit!==null&&item.type==='command_execution'&&exit!==0||receipt.status==='failed'||receipt.status==='declined'||item.terminal_state==='failed')?'fail':
      item.type==='command_execution'&&exit===0&&receipt.status==='completed'&&item.terminal_state==='completed'?'pass':'unknown';
    const digest=hash(body.text);
    const identity={taskId:source.taskId,runId:source.runId,turnId:source.turnId};
    const proof=botEvidenceProofSchema.parse({originalOperationId:ref,originalDigest:botCanonicalDigest({source:identity,scope,itemId,revision:item.revision,nativeKey:item.native_key,eventSeq:event.seq,digest}),
      observedAt:time,fullOutput:{ref:ref+':r'+item.revision,digest,complete},
      observations:[{kind:'other',key:ref,target:null,status,changeFact:null,
        detail:'M14 原生工具回执 · '+item.type+' · 原状态 '+receipt.status+(exit===null?'':' · 退出码 '+exit)+(complete?' · 原接收正文完整':' · 原正文/终态不完整')+'；不是专业验收或业务通过'}]});
    return {identity,scope,itemId,item,raw,receipt,event,time,digest,complete,proof};
  }
  private original(source:Source,attempt:ExecutionAttemptRow,ref:string):BotEvidenceProof{
    return this.retained(source,attempt,ref).proof;
  }
  private actorOriginal(actor:ActualBotActor,attempt:ExecutionAttemptRow,operationRef:string){
    if(actor.workRunId!==attempt.work_run_id||actor.memberId!==attempt.member_id||actor.memberRevisionId!==attempt.member_revision_id)throw Error('原操作不属于本成员版本');
    return this.retained(actor,attempt,operationRef);
  }
  resolve(actor:ActualBotActor,attempt:ExecutionAttemptRow,operationRef:string){
    return this.actorOriginal(actor,attempt,operationRef).proof;
  }
  private command(r:ReturnType<M14EvidenceAuthority['retained']>):NativeCommandObservation|null{
    if(r.item.type!=='command_execution')return null;
    const driverId=nativeCommandSourceSchema.shape.driverId.parse(r.scope.driver_id);
    const first=z.object({seq:z.number().int().positive(),created_at:z.string()}).safeParse(this.store.sqlite.prepare(`
      SELECT seq,created_at FROM agent_events WHERE task_id=? AND item_id=? AND event_type='item.created' ORDER BY seq LIMIT 1`).get(r.identity.taskId,r.itemId));
    const firstTime=first.success?Date.parse(first.data.created_at):NaN;
    return nativeCommandObservationSchema.parse({schema:1,originalOperationId:r.proof.originalOperationId,originalDigest:r.proof.originalDigest,bodyDigest:r.digest,
      source:{...r.identity,bindingId:r.scope.binding_id,generation:r.scope.generation,driverId,nativeTurnId:r.scope.native_turn_id},
      item:{id:r.itemId,revision:r.item.revision,nativeKeyDigest:hash(r.item.native_key),
        firstObserved:first.success&&Number.isFinite(firstTime)?{sequence:first.data.seq,observedAt:firstTime}:null,
        terminalObserved:{sequence:r.event.seq,observedAt:r.time},state:r.item.terminal_state,receiptStatus:r.receipt.status},
      complete:r.complete,reported:reportedNativeCommand(driverId,r.raw,r.complete),snapshotAuthority:'not-established',softwareVerdict:'not-established'});
  }
  /** Main-only accessor for a future trusted software verifier. It re-reads
   * the full original item and exact actual attempt; no output or path is
   * supplied by a model and no command is executed. */
  commandObservation(actor:ActualBotActor,attempt:ExecutionAttemptRow,ref:string){
    const command=this.command(this.actorOriginal(actor,attempt,ref));
    if(!command)throw Error('原引用不是已核实际原生命令回执');
    return command;
  }
  verifyRetained(source:Source,attempt:ExecutionAttemptRow,proof:BotEvidenceProof){
    try{return botCanonicalDigest(this.original(source,attempt,proof.originalOperationId))===botCanonicalDigest(proof);}catch{return false;}
  }
  list(actor:ActualBotActor,attempt:ExecutionAttemptRow,before:number){
    this.scope(actor,attempt);
    const rows=z.array(z.object({item_id:z.string(),ordinal:z.number().int(),type:z.string(),external:z.number()})).parse(this.store.sqlite.prepare(`
      SELECT item_id,ordinal,type,CASE WHEN json_extract(payload_ref,'$.artifact.file') IS NULL THEN 0 ELSE 1 END AS external FROM agent_items WHERE task_id=? AND run_id=? AND turn_id=? AND node_id IS NULL
      AND terminal_state IS NOT NULL AND type IN ('command_execution','file_search','tool_call','file_change','web_search') AND ordinal<?
      ORDER BY ordinal DESC LIMIT 31`).all(actor.taskId,actor.runId,actor.turnId,before));
    const page=rows.slice(0,30).map(row=>{
      const ref=prefix+row.item_id;
      if(row.external)return {operationRef:ref,type:row.type,ordinal:row.ordinal,status:'unknown' as const,complete:false,detail:'原接收正文在独立文件中，选定此原引用登记时重新核全文'};
      try{const original=this.actorOriginal(actor,attempt,ref),proof=original.proof;
        let command:NativeCommandObservation|null=null;try{command=this.command(original);}catch{/* Raw proof remains independently usable; no command observation is inferred. */}
        return {operationRef:ref,type:row.type,ordinal:row.ordinal,status:proof.observations[0].status,complete:proof.fullOutput?.complete===true,detail:proof.observations[0].detail,...(command?{command}:{})};}
      catch{return {operationRef:ref,type:row.type,ordinal:row.ordinal,status:'unknown' as const,complete:false,detail:'原生回执不完整或当前不可核'};}
    });
    return {entries:page,before:rows.length>30?page.at(-1)!.ordinal:null};
  }
}

/** Semantic validators may implement other exact, approved operation
 * references; never downgrade a failed M14 reference to another source. */
export function composeM14Evidence(raw:M14EvidenceAuthority,semantic:EvidenceAuthority):EvidenceAuthority{
  return {
    resolve:(actor,attempt,ref)=>raw.owns(ref)?raw.resolve(actor,attempt,ref):semantic.resolve(actor,attempt,ref),
    verifyRetained:(source,attempt,proof)=>raw.owns(proof.originalOperationId)?raw.verifyRetained(source,attempt,proof):semantic.verifyRetained?.(source,attempt,proof)===true,
    list:(actor,attempt,before)=>raw.list(actor,attempt,before),
  };
}
