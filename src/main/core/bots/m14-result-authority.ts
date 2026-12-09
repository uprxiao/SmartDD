import {z} from 'zod';
import {createHash} from 'node:crypto';
import type {AgentStore} from '../agent/agent-store';
import {botActualResultKeySchema,botActualResultProofSchema,type BotActualResultProof} from '@shared/bot-execution';
import type {ResultAuthority,ActualResultPart} from './result-service';
import type {ExecutionAttemptRow} from './attempt-service';
import {botCanonicalDigest} from './content-store';

const receiptSchema=z.object({sourceKind:z.literal('child_result'),delegationId:z.string(),childTaskId:z.string(),attemptId:z.string(),
  status:z.enum(['completed','failed','canceled']),sourceItemIds:z.array(z.string()).max(4096).refine(v=>new Set(v).size===v.length)});
const sha=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex');
type OriginalPart=ActualResultPart&{taskId:string;itemId:string};

/** Observe the existing M14 durable result card, and independently resolve
 * every original assistant item by exact child turn and retained body.
 * Parent notification delivery and business consumption remain distinct. */
export class M14ResultAuthority implements ResultAuthority{
  constructor(private readonly store:AgentStore,private readonly consumer?:ResultAuthority['verifyConsumer']){}
  private actual(attempt:ExecutionAttemptRow,key:z.infer<typeof botActualResultKeySchema>,collect?:(parts:OriginalPart[])=>void){
    if(!attempt.delegation_id||key.taskId!==attempt.agent_task_id||key.attemptId!==attempt.agent_attempt_id)throw new Error('原结果不属于实际 M14 尝试');
    const row=z.object({delegation_id:z.string(),parent_task_id:z.string(),child_task_id:z.string(),result_revision:z.number().int(),
      ordinal:z.number().int().positive(),child_turn_id:z.string(),input_ref:z.string(),notified_at:z.string()}).parse(this.store.sqlite.prepare(`
      SELECT d.delegation_id,d.parent_task_id,d.child_task_id,d.result_revision,a.ordinal,a.child_turn_id,a.input_ref,a.notified_at
      FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id
      WHERE d.delegation_id=? AND d.child_task_id=? AND a.attempt_id=?`).get(attempt.delegation_id,key.taskId,key.attemptId));
    const revision=Number(this.store.sqlite.prepare('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=? AND ordinal<=? AND notified_at IS NOT NULL').pluck().get(row.delegation_id,row.ordinal));
    if(revision!==key.resultRevision||row.result_revision<revision)throw new Error('不是该原 M14 尝试的真实结果修订');
    const observedAt=Date.parse(row.notified_at);if(!Number.isFinite(observedAt))throw new Error('原结果时间不可核');
    const originalDigest=botCanonicalDigest({key,delegationId:row.delegation_id,parentTaskId:row.parent_task_id,childTurnId:row.child_turn_id,notifiedAt:row.notified_at});
    const base={key,originalDigest,observedAt,receiptRef:'m14-result:'+key.attemptId+':'+key.resultRevision};
    const unknown=()=>botActualResultProofSchema.parse({...base,status:'unknown',fullOutput:null});
    const cards=z.array(z.object({item_id:z.string()})).parse(this.store.sqlite.prepare(`
      SELECT item_id FROM agent_items WHERE task_id=? AND type='notification' AND json_extract(payload_ref,'$.sourceKind')='child_result'
      AND json_extract(payload_ref,'$.delegationId')=? AND json_extract(payload_ref,'$.attemptId')=?`).all(row.parent_task_id,row.delegation_id,key.attemptId));
    if(cards.length!==1)return unknown();
    let card:ReturnType<AgentStore['readItemBody']>;
    try{card=this.store.readItemBody(row.parent_task_id,cards[0].item_id,{verifyFresh:true});}catch{return unknown();}
    if(!card)return unknown();
    let cardBody:unknown,originalInput:unknown;
    try{cardBody=JSON.parse(card.text);originalInput=JSON.parse(row.input_ref);}catch{return unknown();}
    const parsed=receiptSchema.safeParse(cardBody);if(!parsed.success||Boolean((cardBody as {storedTruncated?:boolean;truncated?:boolean}).storedTruncated||(cardBody as {truncated?:boolean}).truncated))return unknown();
    const result=parsed.data;
    if(result.childTaskId!==row.child_task_id||result.delegationId!==row.delegation_id||result.attemptId!==key.attemptId)return unknown();
    const input=z.object({followUps:z.array(z.string()).max(256).optional()}).safeParse(originalInput);
    if(!input.success)return unknown();
    const turnIds=[row.child_turn_id,...(input.data.followUps??[])];
    if(new Set(turnIds).size!==turnIds.length)throw new Error('原结果回合重复');
    const turns=turnIds.map(id=>this.store.inputForTurn(id));
    if(turns.some(t=>!t||t.task_id!==key.taskId||!t.ended_at||['accepted','started','dispatching','unknown'].includes(t.status)))return unknown();
    if(result.status==='completed'&&turns.some(t=>t?.status!=='completed'))return unknown();
    // The M14 result summary is bounded. Recompute the full original
    // assistant item list instead of using the 24 KiB summary as evidence.
    const actualItems=z.array(z.object({item_id:z.string(),payload_ref:z.string(),terminal_state:z.string().nullable()})).parse(this.store.sqlite.prepare(`
      SELECT item_id,payload_ref,terminal_state FROM agent_items WHERE task_id=? AND type='assistant_message'
      AND turn_id IN (${turnIds.map(()=>'?').join(',')}) ORDER BY ordinal LIMIT 4097`).all(row.child_task_id,...turnIds));
    const exactIds=new Set(actualItems.map(i=>i.item_id)),cardIds=new Set(result.sourceItemIds);
    // The original M14 notification may be bounded to its last 500 items.
    // Independently resolving every retained item in the exact original
    // attempt can recover the full body even from that bounded summary.
    let complete=actualItems.length<=4096&&[...cardIds].every(id=>exactIds.has(id));
    const parts:{id:string;revision:number;digest:string}[]=[];
    const originalParts:OriginalPart[]=collect?[{ref:'m14-result-card:'+cards[0].item_id,kind:'receipt',taskId:row.parent_task_id,itemId:cards[0].item_id,revision:card.revision,digest:sha(card.text),bytes:Buffer.byteLength(card.text)}]:[];
    for(const item of actualItems){
      try{
        const body=this.store.readItemBody(row.child_task_id,item.item_id,{verifyFresh:true}),raw=JSON.parse(item.payload_ref) as {truncated?:boolean;storedTruncated?:boolean;artifact?:unknown};
        if(!body||(raw.truncated||raw.storedTruncated)&&!raw.artifact){complete=false;continue;}
        const original=z.object({text:z.string()}).passthrough().safeParse(JSON.parse(body.text));
        if(!original.success||item.terminal_state!=='completed'||original.data.storedTruncated===true||original.data.truncated===true||
          original.data.streamTruncated===true||original.data.streamPartial===true){complete=false;continue;}
        const digest=sha(body.text);
        parts.push({id:item.item_id,revision:body.revision,digest});
        if(collect)originalParts.push({ref:'m14-result-item:'+item.item_id,kind:'assistant-item',taskId:row.child_task_id,itemId:item.item_id,revision:body.revision,digest,bytes:Buffer.byteLength(body.text)});
      }catch{complete=false;}
    }
    const fullOutput={ref:'m14-complete-result:'+key.attemptId,digest:botCanonicalDigest({card:sha(card.text),parts}),complete};
    if(complete)collect?.(originalParts);
    return botActualResultProofSchema.parse({...base,receiptRef:cards[0].item_id,status:'received',fullOutput});
  }
  resolve(attempt:ExecutionAttemptRow,key:z.infer<typeof botActualResultKeySchema>){return this.actual(attempt,key);}
  verifyRetained(attempt:ExecutionAttemptRow,proof:BotActualResultProof){
    try{return botCanonicalDigest(this.actual(attempt,proof.key))===botCanonicalDigest(proof);}catch{return false;}
  }
  private exactParts(attempt:ExecutionAttemptRow,proof:BotActualResultProof){
    let parts:OriginalPart[]|undefined;
    const current=this.actual(attempt,proof.key,v=>parts=v);
    if(!parts||current.fullOutput?.complete!==true||botCanonicalDigest(current)!==botCanonicalDigest(proof))throw Error('原结果全文清单或原修订目前不可核');
    return parts;
  }
  private publicPart({ref,kind,revision,digest,bytes}:OriginalPart):ActualResultPart{return {ref,kind,revision,digest,bytes};}
  originalManifest(attempt:ExecutionAttemptRow,proof:BotActualResultProof){
    return this.exactParts(attempt,proof).map(part=>this.publicPart(part));
  }
  originalPart(attempt:ExecutionAttemptRow,proof:BotActualResultProof,ref:string,offset:number){
    const p=this.exactParts(attempt,proof).find(v=>v.ref===ref);
    if(!p)throw Error('指定原件不属于当前精确结果');
    if(!Number.isSafeInteger(offset)||offset<0||offset>p.bytes)throw Error('指定原件读取偏移不合法');
    const body=this.store.readItemBody(p.taskId,p.itemId,{verifyFresh:true});
    if(!body||body.revision!==p.revision||sha(body.text)!==p.digest||Buffer.byteLength(body.text)!==p.bytes)throw Error('原件已变化，不能用当前版本替代');
    const bytes=Buffer.from(body.text,'utf8'),end=Math.min(offset+32*1024,bytes.length);
    return {...this.publicPart(p),offset,nextOffset:end<bytes.length?end:null,base64:bytes.subarray(offset,end).toString('base64')};
  }
  verifyConsumer(...args:Parameters<ResultAuthority['verifyConsumer']>){return this.consumer?.(...args)===true;}
}
