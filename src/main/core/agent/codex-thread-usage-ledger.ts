import type Database from 'better-sqlite3';
import {z} from 'zod';
import {codexUsageProtocol,codexUsageKey,codexUsageDigestSchema,codexUsageDispatchSchema,codexUsageNativeIdentitySchema,
  codexUsageSampleSchema,codexUsageBreakdownSchema,codexUsageDigest,codexUsageIncrement,codexUsageSampleFeasible,normalizeCodexUsage,
  type CodexUsageNativeIdentity,type CodexUsageBreakdown} from './codex-thread-usage';

type DB=Database.Database;
const seq=z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const key=codexUsageKey,digest=codexUsageDigestSchema;
const scopeSchema=z.object({taskId:key,runId:key,bindingId:key,generation:seq,nativeThreadId:key,profileId:key}).strict();
const identitySchema=scopeSchema.extend({turnId:key,nativeTurnId:key,clientInputId:key,model:z.string().min(1).max(256).nullable(),
  effort:z.string().min(1).max(64).nullable(),readySeq:seq,dispatchSeq:seq,startedSeq:seq,resumed:z.boolean(),protocol:z.literal(codexUsageProtocol)}).strict();
type Scope=z.infer<typeof scopeSchema>;
type Identity=z.infer<typeof identitySchema>;
const sampleRef=z.object({seq,digest}).strict();
const previousRef=z.object({turnId:key,seq,digest,terminalSeq:seq}).strict();
const observationSchema=identitySchema.extend({sample:codexUsageSampleSchema,digest}).strict();
const MAX_SAMPLES=192,MAX_CHAIN=256;
const sealSchema=identitySchema.extend({samples:z.array(sampleRef).max(MAX_SAMPLES),end:codexUsageBreakdownSchema.nullable(),
  baseline:z.enum(['fresh-zero','previous-endpoint','unproven']),previous:previousRef.nullable(),
  tokens:z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),digest}).strict();
type Seal=z.infer<typeof sealSchema>;
type RecordWithSeq={seq:number;terminalSeq:number;payload:Seal};
type Memo=Map<string,RecordWithSeq|null>;
const eventRow=z.object({seq,payload:z.string()});
const rowIdentity=z.object({turn_id:key,task_id:key,run_id:key,client_input_id:key,native_turn_id:key,
  started_at:key,status:z.enum(['started','completed'])}).passthrough();

function oneEvent(db:DB,taskId:string,kind:string,jsonKey:'runId'|'turnId',value:string){
  const rows=db.prepare(`SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type=? AND json_extract(payload,'$.${jsonKey}')=? ORDER BY seq LIMIT 2`).all(taskId,kind,value);
  return rows.length===1?eventRow.parse(rows[0]):null;
}
function runScope(db:DB,taskId:string,runId:string):Scope|null{
  const row=db.prepare(`SELECT r.task_id AS taskId,r.run_id AS runId,r.binding_id AS bindingId,r.generation,
    b.native_id AS nativeThreadId,b.profile_id AS profileId FROM capability_runs r
    JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=r.task_id
    WHERE r.task_id=? AND r.run_id=? AND r.driver_id='codex-app-server' AND b.driver_id='codex-app-server'
      AND b.native_confirmed_at IS NOT NULL`).get(taskId,runId);
  const checked=scopeSchema.safeParse(row);return checked.success?checked.data:null;
}
function originalIdentity(db:DB,turnId:string):Identity|null{
  const checked=rowIdentity.safeParse(db.prepare('SELECT * FROM agent_turns WHERE turn_id=?').get(turnId));
  return checked.success?dispatchIdentity(db,checked.data):null;
}
// Reuse the dispatch chain without treating a restart as a metered terminal.
export function interruptedCodexIdentity(db:DB,turnId:string){
  const checked=rowIdentity.extend({status:z.literal('unknown'),error_code:z.literal('HOST_RESTARTED'),
    source_kind:z.literal('delegation'),ended_at:key}).safeParse(db.prepare('SELECT * FROM agent_turns WHERE turn_id=?').get(turnId));
  if(!checked.success)return null;
  const identity=dispatchIdentity(db,checked.data);
  if(!identity)return null;
  const ended=oneEvent(db,identity.taskId,'turn.ended','turnId',turnId);
  if(!ended||ended.seq<=identity.startedSeq)return null;
  const end=JSON.parse(ended.payload);
  if(end.status!=='unknown'||end.errorCode!=='HOST_RESTARTED')return null;
  return {...identity,endSeq:ended.seq};
}
function dispatchIdentity(db:DB,t:Pick<z.infer<typeof rowIdentity>,'turn_id'|'task_id'|'run_id'|'native_turn_id'|'client_input_id'>):Identity|null{
  const turnId=t.turn_id,scope=runScope(db,t.task_id,t.run_id);if(!scope)return null;
  // A native turn shared by steered, automatic or multiple host inputs has
  // no exact per-operation accounting identity.
  if(db.prepare('SELECT turn_id FROM agent_turns WHERE run_id=? AND native_turn_id=? LIMIT 2').all(t.run_id,t.native_turn_id).length!==1)return null;
  const ready=oneEvent(db,t.task_id,'run.session_ready','runId',t.run_id);
  const accepted=oneEvent(db,t.task_id,'turn.accepted','turnId',turnId),dispatch=oneEvent(db,t.task_id,'turn.dispatching','turnId',turnId),
    started=oneEvent(db,t.task_id,'turn.started','turnId',turnId);
  if(!ready||!accepted||!dispatch||!started||ready.seq>=dispatch.seq||accepted.seq>=dispatch.seq||dispatch.seq>=started.seq)return null;
  const r=z.object({runId:key,bindingId:key,resumed:z.boolean(),background:z.boolean(),codexUsageProtocol:z.literal(codexUsageProtocol)}).passthrough().parse(JSON.parse(ready.payload));
  const a=z.object({turnId:key,clientInputId:key}).passthrough().parse(JSON.parse(accepted.payload));
  const d=z.object({turnId:key,runId:key,codexUsageChoice:codexUsageDispatchSchema}).passthrough().parse(JSON.parse(dispatch.payload));
  const s=z.object({turnId:key,nativeTurnId:key,codexUsageStart:codexUsageNativeIdentitySchema}).passthrough().parse(JSON.parse(started.payload));
  if(r.runId!==scope.runId||r.bindingId!==scope.bindingId||
    a.turnId!==turnId||a.clientInputId!==t.client_input_id||d.turnId!==turnId||d.runId!==scope.runId||
    d.codexUsageChoice.clientInputId!==t.client_input_id||s.turnId!==turnId||s.nativeTurnId!==t.native_turn_id||
    s.codexUsageStart.clientInputId!==t.client_input_id||s.codexUsageStart.nativeThreadId!==scope.nativeThreadId)return null;
  return identitySchema.parse({...scope,turnId,nativeTurnId:t.native_turn_id,clientInputId:t.client_input_id,
    model:d.codexUsageChoice.model,effort:d.codexUsageChoice.effort,readySeq:ready.seq,dispatchSeq:dispatch.seq,startedSeq:started.seq,
    resumed:r.resumed,protocol:codexUsageProtocol});
}
function equalIdentity(i:Identity,value:Identity){return Object.entries(i).every(([k,v])=>value[k as keyof Identity]===v);}
function observedRows(db:DB,i:Identity,before:number){
  return db.prepare(`SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-observed'
    AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? AND seq<? ORDER BY seq LIMIT ?`)
    .all(i.taskId,i.runId,i.turnId,before,MAX_SAMPLES+1);
}
function sampleAlreadyObserved(db:DB,i:Identity,value:string){
  return !!db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-observed'
    AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.digest')=?`).get(i.taskId,i.runId,i.turnId,value);
}
function hasGap(db:DB,scope:Scope,after:number,before:number){
  return !!db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='binding.codex-usage-gap'
    AND json_extract(payload,'$.runId')=? AND seq>? AND seq<?`).get(scope.taskId,scope.runId,after,before);
}
function otherTurnEvent(db:DB,i:Identity,after:number,before:number){
  return db.prepare(`SELECT e.seq,json_extract(e.payload,'$.turnId') AS turnId FROM agent_events e
    LEFT JOIN agent_turns t ON t.task_id=e.task_id AND t.turn_id=json_extract(e.payload,'$.turnId')
    WHERE e.task_id=? AND json_extract(e.payload,'$.turnId')<>? AND e.seq>? AND e.seq<?
      AND ((e.event_type='turn.dispatching' AND json_extract(e.payload,'$.runId')=?)
        OR (e.event_type IN ('turn.started','turn.steered') AND t.run_id=?)) ORDER BY e.seq DESC LIMIT 1`)
    .get(i.taskId,i.turnId,after,before,i.runId,i.runId) as {seq:number;turnId:string}|undefined;
}
function gap(db:DB,scope:Scope,nativeTurnId:string|null,reason:string){
  // One barrier per logical boundary/reason is enough. A repeated invalid
  // notification must not flood durable events or hide a later new barrier.
  const boundary=(db.prepare(`SELECT COALESCE(MAX(seq),0) FROM agent_events WHERE task_id=?
    AND event_type IN ('run.session_ready','turn.dispatching','turn.started','turn.ended','turn.steered')`).pluck().get(scope.taskId) as number);
  if(db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='binding.codex-usage-gap'
    AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.boundary')=? AND json_extract(payload,'$.reason')=?`)
    .get(scope.taskId,scope.runId,boundary,reason))return null;
  return {type:'binding.codex-usage-gap',payload:{...scope,nativeTurnId,boundary,reason}};
}

/** An exact main-thread native notification is either a bounded numerical
 * observation, a late conflict of that original turn, or a continuity gap.
 * No provider text, commands or other native payloads are retained here. */
export function prepareCodexUsageObservation(db:DB,taskId:string,runId:string,value:unknown){
  const scope=runScope(db,taskId,runId);if(!scope||!value||typeof value!=='object')return null;
  const raw=value as Record<string,unknown>;if(raw.threadId!==scope.nativeThreadId)return null;
  const native=key.safeParse(raw.turnId),nativeTurnId=native.success?native.data:null;
  const normalized=normalizeCodexUsage(value);
  const rows=nativeTurnId?db.prepare('SELECT turn_id,status FROM agent_turns WHERE task_id=? AND run_id=? AND native_turn_id=? LIMIT 2').all(taskId,runId,nativeTurnId) as {turn_id:string;status:string}[]:[];
  let i:Identity|null=null;
  if(rows.length===1)try{i=originalIdentity(db,rows[0].turn_id);}catch{/* scope exists, original identity did not verify */}
  if(!i)return gap(db,scope,nativeTurnId,'unattributed-or-ambiguous');
  if(normalized&&sampleAlreadyObserved(db,i,normalized.digest))return null;
  if(rows[0].status==='completed'){
    const original=oneEvent(db,taskId,'turn.codex-usage-sealed','turnId',i.turnId);
    if(!original)return gap(db,scope,nativeTurnId,'unsealed-late');
    const prior=sealSchema.safeParse(JSON.parse(original.payload));if(!prior.success||!equalIdentity(i,prior.data))return gap(db,scope,nativeTurnId,'unproven-seal');
    const candidateDigest=normalized?.digest??codexUsageDigest({invalidUsage:true});
    if(db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-conflict'
      AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.candidateDigest')=?`)
      .get(taskId,runId,i.turnId,candidateDigest))return null;
    return {type:'turn.codex-usage-conflict',payload:{...i,originalEventSeq:original.seq,originalDigest:prior.data.digest,
      candidateDigest,candidateSample:normalized?.sample??null,reason:'late-or-competing-native-observation'}};
  }
  if(!normalized)return gap(db,scope,nativeTurnId,'invalid-counters');
  if(observedRows(db,i,Number.MAX_SAFE_INTEGER).length>=MAX_SAMPLES)return gap(db,scope,nativeTurnId,'sample-limit');
  return {type:'turn.codex-usage-observed',payload:observationSchema.parse({...i,sample:normalized.sample,digest:normalized.digest})};
}

function samplesAt(db:DB,i:Identity,before:number){
  const rows=observedRows(db,i,before);if(rows.length>MAX_SAMPLES)return null;
  const refs:z.infer<typeof sampleRef>[]=[];let end:CodexUsageBreakdown|null=null,first:z.infer<typeof codexUsageSampleSchema>|null=null;
  const seen=new Set<string>();
  for(const raw of rows){
    const row=eventRow.parse(raw),p=observationSchema.parse(JSON.parse(row.payload));
    if(row.seq<=i.startedSeq||!equalIdentity(i,p)||codexUsageDigest(p.sample)!==p.digest||seen.has(p.digest)||
      !codexUsageSampleFeasible(p.sample)||end&&!codexUsageIncrement(end,p.sample))return null;
    seen.add(p.digest);refs.push({seq:row.seq,digest:p.digest});first??=p.sample;end=p.sample.total;
  }
  return {refs,end,first};
}
function hasConflict(db:DB,r:RecordWithSeq,before:number){
  return !!db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='turn.codex-usage-conflict'
    AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.turnId')=? AND seq<?`)
    .get(r.payload.taskId,r.payload.runId,r.payload.turnId,before);
}
function traceConflicted(db:DB,r:RecordWithSeq,before:number,memo:Memo,depth:number):boolean{
  for(let n=depth;n<MAX_CHAIN;n++){
    if(hasConflict(db,r,before))return true;
    const p=r.payload.previous;if(!p)return false;
    const previous=validateSeal(db,r.payload.taskId,p.turnId,r.payload.runId,memo,n+1);
    if(!previous||previous.seq!==p.seq||previous.terminalSeq!==p.terminalSeq||previous.payload.digest!==p.digest)return true;
    r=previous;
  }
  return true;
}
function buildSeal(db:DB,i:Identity,before:number,memo:Memo,depth:number):Seal{
  const samples=samplesAt(db,i,before);
  let end:CodexUsageBreakdown|null=null,baseline:Seal['baseline']='unproven',previous:Seal['previous']=null,tokens:number|null=null;
  if(samples?.end&&samples.first&&!hasGap(db,i,i.dispatchSeq,before)&&!otherTurnEvent(db,i,i.dispatchSeq,before)){
    end=samples.end;
    const old=otherTurnEvent(db,i,0,i.dispatchSeq);
    if(!old&&!i.resumed&&!hasGap(db,i,0,i.dispatchSeq)&&codexUsageIncrement(undefined,samples.first)){
      baseline='fresh-zero';tokens=end.totalTokens>0?end.totalTokens:null;
    }else if(old&&depth<MAX_CHAIN){
      const r=validateSeal(db,i.taskId,old.turnId,i.runId,memo,depth+1);
      if(r?.payload.end&&r.terminalSeq<i.dispatchSeq&&!hasGap(db,i,r.terminalSeq,i.dispatchSeq)&&
        !traceConflicted(db,r,before,memo,depth+1)&&codexUsageIncrement(r.payload.end,samples.first)){
        baseline='previous-endpoint';previous={turnId:r.payload.turnId,seq:r.seq,digest:r.payload.digest,terminalSeq:r.terminalSeq};
        const delta=end.totalTokens-r.payload.end.totalTokens;tokens=delta>0?delta:null;
      }
    }
  }
  const body={...i,samples:samples?.refs??[],end,baseline,previous,tokens};
  return sealSchema.parse({...body,digest:codexUsageDigest(body)});
}
function validateSeal(db:DB,taskId:string,turnId:string,runId:string,memo:Memo,depth:number):RecordWithSeq|null{
  if(depth>=MAX_CHAIN)return null;
  if(memo.has(turnId))return memo.get(turnId)??null;
  memo.set(turnId,null);
  try{
    const row=oneEvent(db,taskId,'turn.codex-usage-sealed','turnId',turnId),terminal=oneEvent(db,taskId,'turn.ended','turnId',turnId);
    if(!row||!terminal||terminal.seq<=row.seq)return null;
    const i=originalIdentity(db,turnId),stored=sealSchema.parse(JSON.parse(row.payload));
    const t=z.object({turnId:key,status:z.literal('completed')}).passthrough().parse(JSON.parse(terminal.payload));
    if(!i||i.taskId!==taskId||i.runId!==runId||!equalIdentity(i,stored)||i.turnId!==t.turnId||row.seq<=i.startedSeq||
      db.prepare("SELECT status FROM agent_turns WHERE turn_id=?").pluck().get(turnId)!=='completed')return null;
    const rebuilt=buildSeal(db,i,row.seq,memo,depth);
    if(rebuilt.digest!==stored.digest||codexUsageDigest(rebuilt)!==codexUsageDigest(stored))return null;
    const record={seq:row.seq,terminalSeq:terminal.seq,payload:stored};memo.set(turnId,record);return record;
  }catch{return null;}
}

/** Called inside AgentStore's original completed-turn transaction, only
 * with the adapter's direct matching native terminal marker. */
export function prepareStoredCodexUsage(db:DB,turnId:string,marker:CodexUsageNativeIdentity){
  try{
    const t=codexUsageNativeIdentitySchema.parse(marker),i=originalIdentity(db,turnId);
    if(!i||i.nativeThreadId!==t.nativeThreadId||i.clientInputId!==t.clientInputId||
      db.prepare('SELECT status FROM agent_turns WHERE turn_id=?').pluck().get(turnId)!=='completed')return null;
    const before=seq.parse((db.prepare('SELECT COALESCE(MAX(seq),0)+1 FROM agent_events WHERE task_id=?').pluck().get(i.taskId) as number));
    return buildSeal(db,i,before,new Map(),0);
  }catch{return null;}
}
export function readCodexUsageForTurn(db:DB,taskId:string,turnId:string,runId:string,terminalSeq:number){
  const memo:Memo=new Map(),r=validateSeal(db,taskId,turnId,runId,memo,0);
  if(!r||r.terminalSeq!==terminalSeq)return null;
  const conflicted=traceConflicted(db,r,Number.MAX_SAFE_INTEGER,memo,0),tokens=conflicted?null:r.payload.tokens;
  return {...r,conflicted,tokens,status:conflicted?'conflicted' as const:tokens!==null?'known' as const:'unknown' as const};
}
