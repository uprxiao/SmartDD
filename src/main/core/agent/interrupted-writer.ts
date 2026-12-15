import type Database from 'better-sqlite3';
import {z} from 'zod';
import type {ProcessIdentity,ProcessIdentityReader} from '../applications/process-identity';

const identity=z.object({pid:z.number().int().positive(),startedAt:z.string().regex(/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/)}).strict();
const key=(p:ProcessIdentity)=>p.pid+':'+p.startedAt;
const digest=z.string().regex(/^[0-9a-f]{64}$/);
const launch=z.object({workerId:z.string().uuid(),runId:z.string(),taskId:z.string(),turnId:z.string(),
  bindingId:z.string(),generation:z.number().int().positive(),preparation:digest,permitDigest:digest}).strict();
const attached=launch.extend({root:identity});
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
    const group=processes.ownedGroup?.(root);
    if(group?.state!=='stopped'||group.processes.length)return null;
    const descendants=[...children.values()],all=[root,...descendants];
    const states=processes.states?.(all)??all.map(p=>processes.state(p));
    if(states.length!==all.length||!all.every((_,i)=>states[i]==='stopped'))return null;
    return {workerId:armed.workerId,root,descendants};
  }catch{return null;}
}
