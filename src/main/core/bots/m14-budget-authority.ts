import {z} from 'zod';
import type {AgentStore} from '../agent/agent-store';
import type {BudgetAuthority,BotBudgetService} from './budget-service';
import {botCanonicalDigest} from './content-store';
import {readClaudeEstimateForTurn} from '../agent/claude-client-estimate-ledger';
import type {ClaudeClientEstimate} from '../agent/claude-client-estimate';
import {readCodexUsageForTurn} from '../agent/codex-thread-usage-ledger';

const estimateStatus=(usage:ClaudeClientEstimate['usage'],conflicted:boolean)=>conflicted?'conflicted' as const:
  !usage?'unknown' as const:usage.estimateMicros!==null&&usage.tokens!==null?'known' as const:'partial' as const;
const reportedModels=(o:ClaudeClientEstimate)=>o.totals.models.map(({model,provider,canonicalModel,costBasis})=>({model,provider,canonicalModel,costBasis}));

/** Host-observed original turn ending. A persisted terminal event and the
 * matching M14 turn are required; a caller cannot invent a receipt ID,
 * substitute a different turn, or infer a result from notifications. */
export function originalM14TurnTerminal(store:AgentStore,taskId:string,turnId:string){
  const turn=store.inputForTurn(turnId);
  if(!turn||turn.task_id!==taskId||!turn.ended_at||!['completed','failed','interrupted','unknown','canceled'].includes(turn.status))return null;
  const event=z.object({seq:z.number().int().positive(),payload:z.string(),created_at:z.string()}).optional().parse(store.sqlite.prepare(`
    SELECT seq,payload,created_at FROM agent_events WHERE task_id=? AND event_type='turn.ended' AND json_extract(payload,'$.turnId')=? ORDER BY seq DESC LIMIT 1`).get(taskId,turnId));
  if(!event)return null;
  const body=z.object({turnId:z.string(),status:z.string()}).parse(JSON.parse(event.payload));
  if(body.turnId!==turnId||body.status!==turn.status)return null;
  const identity={taskId,turnId,runId:turn.run_id,nativeTurnId:turn.native_turn_id,status:turn.status,startedAt:turn.started_at,endedAt:turn.ended_at,
    errorCode:turn.error_code,eventSeq:event.seq,eventTime:event.created_at};
  return {receiptId:'m14-turn-terminal:'+turnId+':'+event.seq,digest:botCanonicalDigest(identity),turn,identity};
}
/** Host evidence that the original accepted turn never crossed the durable
 * managed native issue boundary. Physical process/descendant drain is still
 * an independent prerequisite for releasing or reopening that admission. */
export function originalM14NeverIssued(store:AgentStore,taskId:string,turnId:string){
  const turn=store.inputForTurn(turnId);
  if(!turn||turn.task_id!==taskId||turn.status!=='accepted'||turn.run_id!==null||turn.native_turn_id!==null||turn.started_at!==null||turn.ended_at!==null)return null;
  const claim=z.object({id:z.string(),work_id:z.string(),owner_epoch:z.string(),budget_operation_id:z.string(),issued_at:z.null()}).optional().parse(store.sqlite.prepare(`
    SELECT a.id,a.work_id,a.owner_epoch,a.budget_operation_id,b.issued_at FROM bot_admissions a JOIN bot_budget_operations b ON b.id=a.budget_operation_id
    WHERE a.task_id=? AND a.turn_id=? AND a.run_id IS NULL AND a.state IN ('unknown','released') AND b.issued_at IS NULL AND b.state IN ('reserved','cancelled','unknown')`).get(taskId,turnId));
  if(!claim)return null;
  const acquisition=z.object({id:z.string(),seq:z.number(),payload_json:z.string()}).optional().parse(store.sqlite.prepare("SELECT id,seq,payload_json FROM bot_work_events WHERE work_id=? AND kind='member-admission-acquired' AND causation_id=? ORDER BY seq DESC LIMIT 1").get(claim.work_id,claim.id));
  if(!acquisition)return null;
  const facts=z.object({ownerEpoch:z.string(),budgetOperationId:z.string()}).parse(JSON.parse(acquisition.payload_json));
  if(facts.ownerEpoch!==claim.owner_epoch||facts.budgetOperationId!==claim.budget_operation_id||
    store.sqlite.prepare("SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=? AND seq>?").get(claim.work_id,claim.id,acquisition.seq)||
    store.sqlite.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").get(taskId,turnId))return null;
  const accepted=z.object({seq:z.number(),payload:z.string()}).optional().parse(store.sqlite.prepare("SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='turn.accepted' AND json_extract(payload,'$.turnId')=? ORDER BY seq DESC LIMIT 1").get(taskId,turnId));
  if(!accepted||JSON.parse(accepted.payload).clientInputId!==turn.client_input_id)return null;
  const identity={taskId,turnId,clientInputId:turn.client_input_id,acceptedAt:turn.accepted_at,acceptEvent:accepted.seq,acquisitionId:acquisition.id,...claim};
  return {receiptId:'m14-turn-not-issued:'+acquisition.id,digest:botCanonicalDigest(identity),turn,identity};
}

/** Only host-managed turn counts are enforceable here. A proven native
 * client estimate is observational accounting, never a reservation or charge. */
export class M14ManagedTurnBudget implements BudgetAuthority{
  constructor(private readonly store:AgentStore){}
  quote(){return {currency:null,estimateMicros:null,hardMaximumMicros:null,hardEnforcement:null,source:'宿主只核管理回合；供应商计量/硬费用不可核'};}
  verifyHardEnforcement(){return false;}
  private codexObservation(operation:ReturnType<BotBudgetService['view']>,actual:NonNullable<ReturnType<typeof originalM14TurnTerminal>>){
    if(operation.issuedAt===null||actual.turn.status!=='completed'||!actual.turn.run_id)return null;
    try{
      const input=operation.input,db=this.store.sqlite,observation=readCodexUsageForTurn(db,input.taskId,input.turnId,actual.turn.run_id,actual.identity.eventSeq);
      if(!observation)return null;
      const p=observation.payload;
      if(p.nativeTurnId!==actual.turn.native_turn_id||p.profileId!==input.profileId||p.model!==input.model||p.effort!==input.effort)return null;
      const rows=db.prepare('SELECT id,work_id,run_id,request_json FROM bot_admissions WHERE budget_operation_id=? AND task_id=? AND turn_id=? LIMIT 2')
        .all(operation.id,input.taskId,input.turnId);
      if(rows.length!==1)return null;
      const claim=z.object({id:z.string(),work_id:z.string(),run_id:z.string(),request_json:z.string()}).parse(rows[0]);
      if(claim.work_id!==input.workId||claim.run_id!==p.runId||botCanonicalDigest(JSON.parse(claim.request_json))!==botCanonicalDigest(input))return null;
      if(db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND authority='host'
        AND causation_id=? AND json_extract(payload_json,'$.actualRunId')=? AND json_extract(payload_json,'$.actualTurnId')=? LIMIT 2`)
        .all(input.workId,claim.id,p.runId,p.turnId).length!==1)return null;
      const provenance={kind:'codex-reported-thread-delta-v1' as const,eventSeq:observation.seq,digest:p.digest,
        nativeThreadId:p.nativeThreadId,nativeTurnId:p.nativeTurnId,previousDigest:p.previous?.digest??null,baseline:p.baseline,status:observation.status,
        unit:'reported-thread-tokens' as const,coverage:'observed-cumulative-delta' as const};
      return {tokens:observation.tokens,provenance};
    }catch{return null;}
  }
  uncertainUsage(operation:ReturnType<BotBudgetService['view']>){
    if(operation.usage?.codexUsage){
      const actual=originalM14TurnTerminal(this.store,operation.input.taskId,operation.input.turnId);
      if(!actual||actual.receiptId!==operation.usage.originalReceiptId||actual.digest!==operation.usage.originalDigest)return true;
      const current=this.codexObservation(operation,actual);
      return !current||current.provenance.status==='conflicted'||current.tokens!==operation.usage.tokens||
        botCanonicalDigest(current.provenance)!==botCanonicalDigest(operation.usage.codexUsage);
    }
    const ref=operation.usage?.clientEstimate;if(!ref)return false;
    const actual=originalM14TurnTerminal(this.store,operation.input.taskId,operation.input.turnId);
    if(!actual||actual.receiptId!==operation.usage!.originalReceiptId||!actual.turn.run_id)return true;
    const current=readClaudeEstimateForTurn(this.store.sqlite,actual.turn.task_id,actual.turn.turn_id,actual.turn.run_id,actual.identity.eventSeq);
    if(!current||!current.valid||current.seq!==ref.eventSeq||current.payload.observation.digest!==ref.digest||
      current.payload.observation.nativeResultUuid!==ref.nativeResultUuid||current.conflicted||ref.status==='conflicted'||
      ref.previousDigest!==(current.payload.observation.previous?.digest??null)||
      botCanonicalDigest(ref.reportedModels)!==botCanonicalDigest(reportedModels(current.payload.observation)))return true;
    return ref.status!==estimateStatus(current.usage,false)||(current.usage?.estimateMicros??null)!==operation.usage!.estimateMicros||
      (current.usage?.tokens??null)!==operation.usage!.tokens||(current.usage?.currency??null)!==operation.usage!.currency;
  }
  usage(operation:ReturnType<BotBudgetService['view']>,actualReceiptId:string){
    const unissued=originalM14NeverIssued(this.store,operation.input.taskId,operation.input.turnId);
    if(unissued?.receiptId===actualReceiptId&&unissued.identity.budget_operation_id===operation.id&&operation.issuedAt===null)
      return {originalReceiptId:actualReceiptId,originalDigest:unissued.digest,outcome:'not-issued' as const,tokens:null,estimateMicros:null,chargedMicros:null,currency:null,source:'原接受回合未跨宿主管理发行边界；实际资源排空另核'};
    const actual=originalM14TurnTerminal(this.store,operation.input.taskId,operation.input.turnId);
    if(!actual||actual.receiptId!==actualReceiptId)throw new Error('原实际预算回合终结记录不可核');
    const claim=z.object({run_id:z.string().nullable()}).parse(this.store.sqlite.prepare('SELECT run_id FROM bot_admissions WHERE budget_operation_id=? AND task_id=? AND turn_id=?').get(operation.id,operation.input.taskId,operation.input.turnId));
    const {turn}=actual;
    if(claim.run_id!==null&&claim.run_id!==turn.run_id)throw new Error('原预算发行与实际回合运行不符');
    const confirmedIssued=operation.issuedAt!==null&&claim.run_id!==null&&turn.run_id===claim.run_id&&!!turn.native_turn_id&&!!turn.started_at&&turn.status!=='unknown';
    const neverIssued=operation.issuedAt===null&&claim.run_id===null&&turn.run_id===null&&turn.native_turn_id===null&&turn.started_at===null&&['failed','canceled'].includes(turn.status);
    const outcome=confirmedIssued?'issued-terminal' as const:neverIssued?'not-issued' as const:'unknown' as const;
    if(confirmedIssued&&turn.run_id){
      const observed=readClaudeEstimateForTurn(this.store.sqlite,turn.task_id,turn.turn_id,turn.run_id,actual.identity.eventSeq);
      if(observed){
        const o=observed.payload.observation,usage=observed.usage;
        return {originalReceiptId:actual.receiptId,originalDigest:actual.digest,outcome,tokens:usage?.tokens??null,estimateMicros:usage?.estimateMicros??null,chargedMicros:null,currency:usage?.currency??null,
          source:'M14 原回合及原发行身份；Claude SDK 客户端 query pipeline 累积估算/用量的可核差额，非账单或供应商金额硬限',
          clientEstimate:{kind:'claude-sdk-client-estimate-v1' as const,eventSeq:observed.seq,digest:o.digest,nativeResultUuid:o.nativeResultUuid,
            previousDigest:o.previous?.digest??null,status:estimateStatus(usage,observed.conflicted),reportedModels:reportedModels(o)}};
      }
      const codex=this.codexObservation(operation,actual);
      if(codex)return {originalReceiptId:actual.receiptId,originalDigest:actual.digest,outcome,tokens:codex.tokens,
        estimateMicros:null,chargedMicros:null,currency:null,
        source:'M14 原回合及原发行身份；Codex 同一原生线程可核观察累计差额，非全部供应商 token 或账单',
        codexUsage:codex.provenance};
    }
    return {originalReceiptId:actual.receiptId,originalDigest:actual.digest,outcome,tokens:null,estimateMicros:null,chargedMicros:null,currency:null,
      source:'M14 原回合及原发行身份；只核宿主管理次数，不确认供应商实际费用'};
  }
}
