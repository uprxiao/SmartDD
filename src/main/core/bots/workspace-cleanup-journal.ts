import type Database from 'better-sqlite3';
import {z} from 'zod';
import {botWorkspaceCleanupSchema} from '@shared/bot-workspace-cleanup';
import {botDigestSchema,botReferenceIdSchema} from '@shared/bot-config';
import {botArtifactRefSchema} from '@shared/bot-execution';
import {registeredCleanupFactsSchema,workspacePathsOverlap} from '../agent/registered-workspace-cleanup';
import {botCanonicalDigest} from './content-store';

const proof=z.object({receiptId:botReferenceIdSchema,digest:botDigestSchema}).strict();
const commit=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const historicalArtifact=z.object({ref:botArtifactRefSchema,taskId:botReferenceIdSchema,attemptId:botReferenceIdSchema,
  base:commit,head:commit,receiptDigest:botDigestSchema}).strict();
export const workspaceCleanupEvidenceSchema=z.object({
  physical:registeredCleanupFactsSchema,delivery:proof,domainDigest:botDigestSchema,
  historicalArtifacts:z.array(historicalArtifact).min(1).max(256),
}).strict();
export type WorkspaceCleanupEvidence=z.infer<typeof workspaceCleanupEvidenceSchema>;
const acceptedSchema=z.object({request:botWorkspaceCleanupSchema,evidence:workspaceCleanupEvidenceSchema,intentDigest:botDigestSchema}).strict();
const terminalSchema=z.object({requestEventId:botReferenceIdSchema,intentDigest:botDigestSchema,
  state:z.enum(['removed','retained','unknown']),reason:z.string().min(1).max(2000),receiptDigest:botDigestSchema}).strict();
const eventRow=z.object({id:botReferenceIdSchema,seq:z.number().int().positive(),work_id:botReferenceIdSchema,work_run_id:botReferenceIdSchema,
  causation_id:botReferenceIdSchema,authority:z.string(),payload_json:z.string(),persisted_at:z.number().int()}).passthrough();
type DB=Database.Database;
export function workspaceCleanupPreviewDigest(request:{workRunId:string;workspaceId:string;expectedVersion:number},evidence:WorkspaceCleanupEvidence){
  return botCanonicalDigest({workRunId:request.workRunId,workspaceId:request.workspaceId,expectedVersion:request.expectedVersion,evidence});
}
function accepted(raw:unknown){
  const row=eventRow.parse(raw),value=acceptedSchema.parse(JSON.parse(row.payload_json));
  const {request,evidence,intentDigest}=value;
  if(row.authority!=='local-user'||row.work_id!==request.workId||row.work_run_id!==request.workRunId||row.causation_id!==request.clientRequestId||
    evidence.physical.workspaceId!==request.workspaceId||workspaceCleanupPreviewDigest(request,evidence)!==request.previewDigest||
    botCanonicalDigest({request,evidence})!==intentDigest)throw Error('原清理确认回执摘要或作用域不符');
  return {...row,...value};
}
function terminal(db:DB,original:ReturnType<typeof accepted>){
  const rows=db.prepare("SELECT * FROM bot_work_events WHERE kind='workspace-cleanup-terminal' AND causation_id=? ORDER BY seq LIMIT 2").all(original.id);
  if(!rows.length)return null;if(rows.length!==1)throw Error('原清理有多个无法区分的终态');
  const row=eventRow.parse(rows[0]),t=terminalSchema.parse(JSON.parse(row.payload_json));
  const {receiptDigest,...body}=t;
  if(row.authority!=='host'||row.work_id!==original.work_id||row.work_run_id!==original.work_run_id||row.seq<=original.seq||
    t.requestEventId!==original.id||t.intentDigest!==original.intentDigest||botCanonicalDigest(body)!==receiptDigest)
    throw Error('原清理终态回执摘要或作用域不符');
  return {id:row.id,at:row.persisted_at,...t};
}
export function workspaceCleanupByKey(db:DB,workId:string,key:string){
  const rows=db.prepare("SELECT * FROM bot_work_events WHERE kind='workspace-cleanup-requested' AND work_id=? AND causation_id=? ORDER BY seq LIMIT 2").all(workId,key);
  if(!rows.length)return null;if(rows.length!==1)throw Error('原清理请求键不唯一');
  const original=accepted(rows[0]);return {original,terminal:terminal(db,original)};
}
export function workspaceCleanupHistory(db:DB,workspaceId:string){
  const rows=db.prepare("SELECT * FROM bot_work_events WHERE kind='workspace-cleanup-requested' AND json_extract(payload_json,'$.request.workspaceId')=? ORDER BY seq").all(workspaceId);
  return rows.map(row=>{const original=accepted(row);return {original,terminal:terminal(db,original)};});
}
export function unresolvedWorkspaceCleanup(db:DB,workspaceId:string){
  return workspaceCleanupHistory(db,workspaceId).find(v=>!v.terminal||v.terminal.state==='unknown')??null;
}
export function workspaceCleanupHold(db:DB,physicalPath:string){
  // Unknown effect remains held across a host restart. There is never a
  // new effect just because an old request did not return a terminal result.
  try{
    return db.prepare("SELECT * FROM bot_work_events WHERE kind='workspace-cleanup-requested'").all().some(row=>{
      const original=accepted(row),end=terminal(db,original);
      return (!end||end.state==='unknown')&&workspacePathsOverlap(original.evidence.physical.checkout.path,physicalPath);
    });
  }catch{return true;}
}
export function archivedWorkspaceCleanup(db:DB,workspaceId:string,workId:string,workRunId:string){
  const all=workspaceCleanupHistory(db,workspaceId);
  const success=all.filter(r=>r.terminal?.state==='removed'&&r.original.work_id===workId&&r.original.work_run_id===workRunId);
  if(success.length!==1||all.some(r=>!r.terminal||r.terminal.state==='unknown'))return null;
  return success[0];
}
