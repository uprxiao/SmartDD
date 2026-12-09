import type Database from 'better-sqlite3';
import {z} from 'zod';
import {claudeClientEstimateSchema,matchesClaudeEstimatePredecessor,verifyClaudeClientEstimate,type ClaudeClientEstimate} from './claude-client-estimate';

const key=z.string().min(1).max(512);
const hex=z.string().regex(/^[0-9a-f]{64}$/);
const positive=z.number().int().positive();
const terminalStatus=z.enum(['completed','failed','interrupted']);
const storedSchema=z.object({
  taskId:key,turnId:key,runId:key,bindingId:key,generation:positive,nativeTurnId:key,dispatchSeq:positive,startedSeq:positive,
  terminalStatus,
  observation:claudeClientEstimateSchema,
}).strict();
export type StoredClaudeClientEstimate=z.infer<typeof storedSchema>;
type RecordWithSeq={seq:number;terminalSeq:number;payload:StoredClaudeClientEstimate};
type DB=Database.Database;
const rawEventSchema=z.object({seq:positive,payload:z.string()});
const dispatchSchema=z.object({turnId:key,runId:key,nativePromptUuid:z.string().uuid()}).passthrough();
const startedSchema=z.object({turnId:key,nativeTurnId:key}).passthrough();
const terminalSchema=z.object({turnId:key,status:terminalStatus}).passthrough();
const durableIdentitySchema=z.object({task_id:key,run_id:key,native_turn_id:key,status:terminalStatus,
  binding_id:key,generation:positive,native_id:z.string().uuid(),native_confirmed_at:key}).passthrough();

function originalIdentity(db:DB,turnId:string,observation:ClaudeClientEstimate){
  const r=durableIdentitySchema.safeParse(db.prepare(`
    SELECT t.task_id,t.run_id,t.native_turn_id,t.status,r.binding_id,r.generation,b.native_id,b.native_confirmed_at
    FROM agent_turns t JOIN capability_runs r ON r.run_id=t.run_id AND r.task_id=t.task_id
    JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=t.task_id
    WHERE t.turn_id=? AND r.driver_id='claude-sdk' AND b.driver_id='claude-sdk'`).get(turnId));
  if(!r.success||r.data.native_id!==observation.nativeSessionId||!r.data.native_turn_id.startsWith(observation.nativeSessionId+':'))return null;
  const row=r.data;
  if(row.status!=='interrupted'&&(row.status==='completed')!==(observation.totals.subtype==='success'&&!observation.totals.isError))return null;
  const dispatchRows=db.prepare(`
    SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.dispatching'
      AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.runId')=? ORDER BY seq DESC LIMIT 2`).all(row.task_id,turnId,row.run_id);
  if(dispatchRows.length!==1)return null;
  const dispatch=rawEventSchema.safeParse(dispatchRows[0]);
  if(!dispatch.success)return null;
  const p=dispatchSchema.safeParse(JSON.parse(dispatch.data.payload));
  if(!p.success||p.data.turnId!==turnId||p.data.runId!==row.run_id||p.data.nativePromptUuid!==observation.nativePromptUuid)return null;
  const startedRows=db.prepare(`SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.started'
    AND json_extract(payload,'$.turnId')=? ORDER BY seq DESC LIMIT 2`).all(row.task_id,turnId);
  if(startedRows.length!==1)return null;
  const started=rawEventSchema.safeParse(startedRows[0]);
  if(!started.success||started.data.seq<=dispatch.data.seq)return null;
  const s=startedSchema.safeParse(JSON.parse(started.data.payload));
  if(!s.success||s.data.turnId!==turnId||s.data.nativeTurnId!==row.native_turn_id)return null;
  return {taskId:row.task_id,turnId,runId:row.run_id,bindingId:row.binding_id,generation:row.generation,nativeTurnId:row.native_turn_id,
    dispatchSeq:dispatch.data.seq,startedSeq:started.data.seq,terminalStatus:row.status};
}
/** The store calls this inside the original terminal write transaction,
 * after updating the actual turn and before publishing the terminal event. */
export function prepareStoredClaudeEstimate(db:DB,turnId:string,value:unknown):StoredClaudeClientEstimate|null{
  try{
    const observation=verifyClaudeClientEstimate(value);if(!observation)return null;
    const identity=originalIdentity(db,turnId,observation);if(!identity)return null;
    const payload=storedSchema.parse({...identity,observation});
    // A truncated event never becomes an amount. Leave old/unsupported
    // observations unknown instead of writing a partial proof as known.
    return Buffer.byteLength(JSON.stringify(payload))<=24*1024?payload:null;
  }catch{return null;}
}
function validateRecord(db:DB,raw:unknown):RecordWithSeq|null{
  try{
    const row=rawEventSchema.parse(raw),payload=storedSchema.parse(JSON.parse(row.payload));
    const observation=verifyClaudeClientEstimate(payload.observation);
    if(!observation)return null;
    const identity=originalIdentity(db,payload.turnId,observation);
    if(!identity||Object.entries(identity).some(([k,v])=>payload[k as keyof typeof identity]!==v)||payload.startedSeq>=row.seq)return null;
    const terminalRows=db.prepare(`SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.ended'
      AND json_extract(payload,'$.turnId')=? ORDER BY seq DESC LIMIT 2`).all(payload.taskId,payload.turnId);
    if(terminalRows.length!==1)return null;
    const terminal=rawEventSchema.safeParse(terminalRows[0]);
    if(!terminal.success||terminal.data.seq<=row.seq)return null;
    const t=terminalSchema.safeParse(JSON.parse(terminal.data.payload));
    if(!t.success||t.data.turnId!==payload.turnId||t.data.status!==payload.terminalStatus)return null;
    return {seq:row.seq,terminalSeq:terminal.data.seq,payload};
  }catch{return null;}
}
function byDigest(db:DB,taskId:string,runId:string,digest:string){
  const rows=db.prepare(`SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-observed'
    AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.observation.digest')=? ORDER BY seq LIMIT 2`).all(taskId,runId,digest);
  return rows.length===1?validateRecord(db,rows[0]):null;
}
/** Observed conflicts are append-only and never alter the original terminal or
 * a previously settled amount. Only the exact existing native observation
 * of this host run may acquire a competing-value receipt. */
export function prepareClaudeEstimateConflict(db:DB,taskId:string,runId:string,original:unknown,candidateRawDigest:unknown){
  const observation=verifyClaudeClientEstimate(original),candidate=hex.safeParse(candidateRawDigest);
  if(!observation||!candidate.success||candidate.data===observation.rawDigest)return null;
  const record=byDigest(db,taskId,runId,observation.digest);if(!record)return null;
  const p=record.payload;
  if(db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-conflict'
    AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.originalDigest')=?
    AND json_extract(payload,'$.candidateRawDigest')=?`).get(taskId,runId,observation.digest,candidate.data))return null;
  return {taskId,turnId:p.turnId,runId,bindingId:p.bindingId,generation:p.generation,originalEventSeq:record.seq,
    originalDigest:observation.digest,originalRawDigest:observation.rawDigest,candidateRawDigest:candidate.data};
}
function trace(db:DB,start:RecordWithSeq){
  const seen=new Set<string>();let cur=start,conflicted=false;
  for(let n=0;n<512;n++){
    const p=cur.payload,o=p.observation;
    if(seen.has(o.digest))return {valid:false,conflicted};
    seen.add(o.digest);
    if(db.prepare(`SELECT 1 FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-conflict'
      AND json_extract(payload,'$.runId')=? AND json_extract(payload,'$.originalEventSeq')=?
      AND json_extract(payload,'$.originalDigest')=?`).get(p.taskId,p.runId,cur.seq,o.digest))conflicted=true;
    if(!o.previous)return {valid:true,conflicted};
    const previous=byDigest(db,p.taskId,p.runId,o.previous.digest);
    if(!previous||previous.seq>=cur.seq||previous.payload.bindingId!==p.bindingId||previous.payload.generation!==p.generation||
      !matchesClaudeEstimatePredecessor(o,previous.payload.observation))return {valid:false,conflicted};
    cur=previous;
  }
  return {valid:false,conflicted};
}
export function readClaudeEstimateForTurn(db:DB,taskId:string,turnId:string,runId:string,terminalSeq:number){
  const rows=db.prepare(`SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.client-estimate-observed'
    AND json_extract(payload,'$.turnId')=? AND json_extract(payload,'$.runId')=? ORDER BY seq LIMIT 2`).all(taskId,turnId,runId);
  if(rows.length!==1)return null;
  const record=validateRecord(db,rows[0]);if(!record||record.terminalSeq!==terminalSeq)return null;
  const checked=trace(db,record);
  return {...record,...checked,usage:checked.valid&&!checked.conflicted?record.payload.observation.usage:null};
}
