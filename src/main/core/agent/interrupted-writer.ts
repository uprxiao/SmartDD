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
export function interruptedWriterHistory(store:AgentStore,taskId:string,checkout:string,anchor:ManagedNativeGitResume){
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
    if(!binding||binding.cwd_identity!==checkout||run?.state!=='stopped'||run.error_code!=='HOST_INTERRUPTED'||!run.ended_at||
      db.prepare('SELECT 1 FROM capability_runs WHERE task_id=? AND rowid>(SELECT rowid FROM capability_runs WHERE run_id=?)').get(taskId,anchor.runId)||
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
