import {botCanonicalDigest} from '../bots/content-store';
import type {AgentStore} from './agent-store';
import type {ManagedNativeGitResume} from './managed-work-boundary';
import {interruptedCodexIdentity} from './codex-thread-usage-ledger';
import {managedContextTransportSchema} from './managed-context';
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,openSync,readFileSync,realpathSync} from 'node:fs';
import {dirname,join} from 'node:path';
import type Database from 'better-sqlite3';
import {z} from 'zod';
import type {ProcessIdentity,ProcessIdentityReader} from '../applications/process-identity';

const identity=z.object({pid:z.number().int().positive(),startedAt:z.string().regex(/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/)}).strict();
const key=(p:ProcessIdentity)=>p.pid+':'+p.startedAt;
const digest=z.string().regex(/^[0-9a-f]{64}$/);
const launch=z.object({workerId:z.string().uuid(),runId:z.string(),taskId:z.string(),turnId:z.string(),
  bindingId:z.string(),generation:z.number().int().positive(),preparation:digest,permitDigest:digest}).strict();
const receiptSchema=z.object({directory:z.string().regex(/^turn-[A-Za-z0-9]{6}$/),dev:z.string().regex(/^\d+$/),ino:z.string().regex(/^\d+$/)}).strict();
export type WriterReceipt=z.infer<typeof receiptSchema>;
const attached=launch.extend({root:identity,receipt:receiptSchema.optional()});
const exitSchema=z.object({schema:z.literal(1),exitCode:z.literal(0),root:identity,descendants:z.array(identity).min(1).max(255)}).strict();

export function readWriterExit(workers:string,receipt:WriterReceipt,root:ProcessIdentity){
  const file=join(workers,receiptSchema.parse(receipt).directory,'exit.json');
  if(realpathSync(file)!==file)return null;
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stat=fstatSync(fd,{bigint:true});
    if(!stat.isFile()||stat.nlink!==1n||stat.size>65536n||(stat.mode&0o777n)!==0o600n||
      String(stat.dev)!==receipt.dev||String(stat.ino)!==receipt.ino)return null;
    const raw=readFileSync(fd,'utf8');
    const after=fstatSync(fd,{bigint:true});
    if(!raw.endsWith('\n')||stat.ctimeNs!==after.ctimeNs||stat.size!==after.size)return null;
    const record=exitSchema.parse(JSON.parse(raw));
    if(key(record.root)!==key(root)||new Set(record.descendants.map(p=>p.pid)).size!==record.descendants.length)return null;
    return record.descendants;
  }finally{closeSync(fd);}
}
const snapshot=attached.extend({descendants:z.array(identity).max(256)});
export type InterruptedWriter={workId:string;workRunId:string;attemptId:string;runId:string;taskId:string;
  turnId:string;bindingId:string;generation:number};

/** Diagnostic only. A sample can miss a process created after the last poll.
 * Never treat this as a normal exit, effect receipt, or permission to retry. */
export function observeInterruptedWriter(db:Database.Database,scope:InterruptedWriter,processes:ProcessIdentityReader){
  try{
    const events=db.prepare(`SELECT kind,payload_json FROM bot_work_events
      WHERE work_id=? AND work_run_id=? AND causation_id=? AND authority='host'
        AND kind GLOB 'native-git-author-worker-*' ORDER BY seq LIMIT 260`)
      .all(scope.workId,scope.workRunId,scope.attemptId) as {kind:string;payload_json:string}[];
    // One launch, one attachment, initial sample and at most 256 additions.
    if(events.length<3||events.length>259||events[0].kind!=='native-git-author-worker-armed'||
      events[1].kind!=='native-git-author-worker-attached')return null;
    const armed=launch.parse(JSON.parse(events[0].payload_json));
    if(armed.taskId!==scope.taskId||armed.runId!==scope.runId||armed.turnId!==scope.turnId||
      armed.bindingId!==scope.bindingId||armed.generation!==scope.generation)return null;
    const sameLaunch=(event:typeof armed)=>Object.entries(armed).every(([field,value])=>event[field as keyof typeof armed]===value);
    const bound=attached.parse(JSON.parse(events[1].payload_json));
    if(!sameLaunch(bound))return null;
    const root=bound.root,children=new Map<string,ProcessIdentity>();
    for(const [i,event] of events.slice(2).entries()){
      if(event.kind!=='native-git-author-worker-descendants')return null;
      const sample=snapshot.parse(JSON.parse(event.payload_json));
      if(!sameLaunch(sample)||key(root)!==key(sample.root)||i>0&&!sample.descendants.length)return null;
      for(const child of sample.descendants){
        if(root.pid===child.pid||children.has(key(child))||children.size>=256)return null;
        children.set(key(child),child);
      }
    }
    // Old launches without a supervisor remain diagnostic only. A new
    // launch must also account for children first seen at host EOF.
    if(bound.receipt){
      const last=readWriterExit(join(dirname(realpathSync(db.name)),'bot-native-workers'),bound.receipt,root);
      if(!last)return null;
      for(const child of last){
        if(child.pid===root.pid)return null;
        children.set(key(child),child);
      }
      if(children.size>256)return null;
    }
    const group=processes.ownedGroup?.(root);
    if(group?.state!=='stopped'||group.processes.length)return null;
    const descendants=[...children.values()],all=[root,...descendants];
    const states=processes.states?.(all)??all.map(p=>processes.state(p));
    if(states.length!==all.length||!all.every((_,i)=>states[i]==='stopped'))return null;
    return {workerId:armed.workerId,root,descendants,verifiedExit:!!bound.receipt};
  }catch{return null;}
}

// Local continuity only. A later authorized resume still needs the supplier
// to confirm the exact thread and original turn before any fresh input.
export function interruptedWriterHistory(store:AgentStore,taskId:string,checkout:string,anchor:ManagedNativeGitResume,successorOwner?:string){
  try{
    const db=store.sqlite,original=interruptedCodexIdentity(db,anchor.turnId);
    if(!original||original.taskId!==taskId||original.runId!==anchor.runId||
      original.bindingId!==anchor.bindingId||original.generation!==anchor.generation)return null;
    const task=store.task(taskId);
    if(!task||task.archived_at!==null||task.cwd!==checkout)return null;
    const selected=JSON.parse(task.selection_json);
    if(selected.driverId!=='codex-app-server'||selected.profileId!==original.profileId||
      selected.model!==original.model||(selected.effort??null)!==original.effort)return null;
    const binding=store.binding(anchor.bindingId),run=store.run(anchor.runId);
    const newer=db.prepare('SELECT * FROM capability_runs WHERE task_id=? AND rowid>(SELECT rowid FROM capability_runs WHERE run_id=?) LIMIT 2')
      .all(taskId,anchor.runId) as NonNullable<ReturnType<AgentStore['run']>>[];
    // Revalidation during worker start and turn issue sees the just-opened
    // successor. No unrelated, ended or additional Run may intervene.
    if(newer.length&&(!successorOwner||newer.length!==1||newer[0].owner_instance_id!==successorOwner||
      newer[0].binding_id!==anchor.bindingId||newer[0].generation!==anchor.generation+1||
      !['preparing','prepared','active'].includes(newer[0].state)||newer[0].ended_at!==null||newer[0].revocation_state!=='open'))return null;
    if(!binding||binding.cwd_identity!==checkout||run?.state!=='stopped'||run.error_code!=='HOST_INTERRUPTED'||!run.ended_at||
      db.prepare("SELECT 1 FROM agent_turns WHERE run_id=? AND rowid>(SELECT rowid FROM agent_turns WHERE turn_id=?)").get(anchor.runId,anchor.turnId)||
      db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type='binding.portable_reset' AND json_extract(payload,'$.bindingId')=?").get(taskId,anchor.bindingId))return null;
    const events=db.prepare(`SELECT seq,event_type,payload FROM agent_events WHERE task_id=? AND json_extract(payload,'$.runId')=?
      AND event_type IN ('managed_context.launch_observed','managed_context.transport') ORDER BY seq LIMIT 3`)
      .all(taskId,anchor.runId) as {seq:number;event_type:string;payload:string}[];
    if(events.length!==2||events[0].event_type!=='managed_context.launch_observed'||events[1].event_type!=='managed_context.transport'||
      events[1].seq>=original.readySeq)return null;
    const [launch,transport]=events.map(event=>JSON.parse(event.payload));
    if([launch,transport].some(e=>e.driverId!=='codex-app-server'||e.bindingId!==original.bindingId||e.generation!==original.generation)||
      launch.effectiveConfigurationDigest!==anchor.effectiveDigest||launch.writerResume?.schema!==1||
      launch.writerResume.preparedDigest!==anchor.preparedDigest||transport.nativeConfirmed!==true||
      transport.nativeId!==original.nativeThreadId||transport.capabilityProofId!==launch.capabilityProofId||
      transport.capabilityProofDigest!==launch.capabilityProofDigest)return null;
    managedContextTransportSchema.parse(transport.transport);
    const item=db.prepare(`SELECT item_id,revision,type FROM agent_items WHERE task_id=? AND run_id=? AND turn_id=?
      AND type IN ('assistant_message','file_change','command_execution','tool_call') AND terminal_state='completed'
      AND native_key IS NOT NULL ORDER BY rowid DESC LIMIT 1`).get(taskId,anchor.runId,anchor.turnId);
    if(!item)return null;
    const historyDigest=createHash('sha256').update(JSON.stringify({original,checkout,stateRoot:binding.state_root,launch,transport,item})).digest('hex');
    return {...anchor,historyDigest};
  }catch{return null;}
}

// A queued system input alone is not permission to reuse an interrupted
// author. Resolve the durable chain again while its new slot is claimed.
export function claimedWriterContinuation(store:AgentStore,taskId:string,turnId:string){
  const rows=store.sqlite.prepare(`SELECT n.id AS attemptId,o.id AS previousId,o.agent_turn_id AS previousTurn,
    o.agent_run_id AS previousRun,a.drain_proof_json AS drain,a.drain_proof_digest AS drainDigest,
    q.owner_epoch AS owner, json_extract(a.drain_proof_json,'$.unknownPrivateDrain.writer.workerId') AS workerId,
    json_extract(a.drain_proof_json,'$.unknownPrivateDrain.writer.workspaceId') AS workspaceId,
    json_extract(a.drain_proof_json,'$.unknownPrivateDrain.writer.draftDigest') AS draftDigest
    FROM bot_admissions q JOIN agent_turns t ON t.task_id=q.task_id AND t.turn_id=q.turn_id
    JOIN bot_execution_attempts n ON n.id=q.attempt_id AND n.work_run_id=q.work_run_id AND n.work_id=q.work_id
    JOIN bot_execution_attempts o ON o.id=n.previous_attempt_id AND o.work_run_id=n.work_run_id
    JOIN bot_work_runs r ON r.id=n.work_run_id AND r.current_plan_revision_id=n.plan_revision_id
    JOIN agent_delegation_attempts m ON m.attempt_id=n.agent_attempt_id AND m.child_turn_id=t.turn_id AND m.delegation_id=n.delegation_id
    JOIN bot_admissions a ON a.attempt_id=o.id AND a.task_id=q.task_id AND a.turn_id=o.agent_turn_id AND a.run_id=o.agent_run_id
    JOIN bot_work_events e ON e.work_run_id=r.id AND e.causation_id=n.id AND e.kind='host-writer-resume-reserved' AND e.authority='host'
    JOIN bot_work_decisions d ON d.work_run_id=r.id AND d.id=json_extract(e.payload_json,'$.decisionId')
    JOIN bot_work_events u ON u.work_run_id=r.id AND u.causation_id=d.id AND u.kind='work-user-decision' AND u.authority='local-user'
    WHERE q.task_id=? AND q.turn_id=? AND q.state='claimed' AND q.run_id IS NULL AND q.budget_operation_id IS NOT NULL
      AND r.state='running' AND r.ended_at IS NULL AND t.source_kind='system' AND t.status IN ('accepted','dispatching')
      AND t.client_input_id='delegate-'||m.attempt_id AND m.kind='rework' AND m.notified_at IS NULL
      AND json_extract(m.input_ref,'$.writerDecisionId')=d.id AND json_extract(m.input_ref,'$.requestKey')=n.request_key
      AND json_extract(m.input_ref,'$.text')=json_extract(t.input_ref,'$.text')
      AND n.state='dispatched' AND n.reason='verified-resume' AND n.agent_task_id=q.task_id AND n.member_id=q.member_id
      AND o.state='unknown' AND o.settled_at IS NULL AND o.agent_task_id=q.task_id AND o.delegation_id=n.delegation_id
      AND o.node_key=n.node_key AND o.member_id=n.member_id AND o.member_revision_id=n.member_revision_id
      AND o.plan_revision_id=n.plan_revision_id AND o.contract_digest=n.contract_digest AND o.input_digest=n.input_digest
      AND a.state='released' AND a.work_run_id=r.id AND a.drain_proof_digest=json_extract(e.payload_json,'$.drainDigest')
      AND o.id=json_extract(e.payload_json,'$.previousAttemptId') AND u.seq<e.seq
      AND json_extract(u.payload_json,'$.proof.digest')=json_extract(e.payload_json,'$.proof.digest')
      AND d.action='continue' AND d.id=(SELECT id FROM bot_work_decisions WHERE work_run_id=r.id ORDER BY rowid DESC LIMIT 1)
    LIMIT 2`).all(taskId,turnId);
  if(rows.length!==1)return null;
  const parsed=z.object({attemptId:z.string(),previousId:z.string(),previousTurn:z.string(),previousRun:z.string(),
    drain:z.string(),drainDigest:z.string(),owner:z.string(),workerId:z.string().uuid(),workspaceId:z.string(),
    draftDigest:z.string().regex(/^[a-f0-9]{64}$/)}).safeParse(rows[0]);
  if(!parsed.success||botCanonicalDigest(JSON.parse(parsed.data.drain))!==parsed.data.drainDigest)return null;
  const preparations=store.sqlite.prepare(`SELECT payload_json FROM bot_work_events WHERE authority='host'
    AND kind='native-git-registration-prepared' AND causation_id=? LIMIT 2`).pluck().all(parsed.data.attemptId);
  if(preparations.length>1)return null;
  const prepared=preparations.length?JSON.parse(String(preparations[0])):null;
  if(prepared&&(prepared.taskId!==taskId||prepared.turnId!==turnId||prepared.workspaceId!==parsed.data.workspaceId))return null;
  return {...parsed.data,preparedDigest:prepared?botCanonicalDigest(prepared):null};
}
