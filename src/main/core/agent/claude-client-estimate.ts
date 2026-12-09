import {createHash} from 'node:crypto';
import {z} from 'zod';

// The installed SDK reports cumulative query-pipeline estimates, not charges.
// A native result alone is not a per-turn estimate. Retain only bounded
// numerical facts and exact native identities; never retain prompt/result text.
const uuid=z.string().uuid();
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const digestSchema=z.string().regex(/^[0-9a-f]{64}$/);
const costUsd=z.number().nonnegative().max(Number.MAX_SAFE_INTEGER/1e6);
const modelTotalsSchema=z.object({
  model:z.string().min(1).max(256),inputTokens:count,outputTokens:count,
  cacheReadInputTokens:count,cacheCreationInputTokens:count,
  provider:z.string().min(1).max(128).nullable(),
  canonicalModel:z.string().min(1).max(256).nullable(),
  costUsd,costBasis:z.enum(['list','managed','unknown','unreported']),
}).strict();
const totalsSchema=z.object({
  subtype:z.enum(['success','error_during_execution','error_max_turns','error_max_budget_usd','error_max_structured_output_retries']),
  numTurns:count,totalCostUsd:costUsd,models:z.array(modelTotalsSchema).max(64),
  startupFailure:z.boolean(),isError:z.boolean(),
}).strict();
const usageSchema=z.object({estimateMicros:count.positive().nullable(),tokens:count.positive().nullable(),
  currency:z.literal('USD').nullable()}).strict().refine(u=>(u.estimateMicros!==null)===(u.currency!==null)&&(u.estimateMicros!==null||u.tokens!==null));
export const claudeClientEstimateSchema=z.object({
  source:z.literal('claude-sdk-client-estimate-v1'),
  nativeSessionId:uuid,nativePromptUuid:uuid,nativeResultUuid:uuid,resultIndex:count,
  totals:totalsSchema,rawDigest:digestSchema,
  previous:z.object({resultIndex:count,nativeResultUuid:uuid,digest:digestSchema}).strict().nullable(),
  baseline:z.enum(['fresh-query','previous-result','unknown']),
  usage:usageSchema.nullable(),
  digest:digestSchema,
}).strict();
export type ClaudeClientEstimate=z.infer<typeof claudeClientEstimateSchema>;
type Totals=z.infer<typeof totalsSchema>;
type ModelTotals=z.infer<typeof modelTotalsSchema>;
type Raw=Pick<ClaudeClientEstimate,'nativeSessionId'|'nativePromptUuid'|'nativeResultUuid'|'resultIndex'|'totals'|'rawDigest'>;
const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'
  ?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,canonical(v)])):value;
export const claudeEstimateDigest=(value:unknown)=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const safeAdd=(a:number,b:number)=>Number.isSafeInteger(a+b)?a+b:NaN;
const micros=(usd:number)=>Math.round(usd*1e6);
const tokenSum=(m:ModelTotals)=>[m.inputTokens,m.outputTokens,m.cacheReadInputTokens,m.cacheCreationInputTokens].reduce(safeAdd,0);

function rawResult(value:unknown,sessionId:string):Raw|null{
  if(!value||typeof value!=='object')return null;
  const m=value as Record<string,unknown>;
  if(m.type!=='result'||m.session_id!==sessionId||m.parent_tool_use_id||
    m.queued_turn_count!==undefined&&m.queued_turn_count!==0)return null;
  if(m.user_message_uuid!==undefined&&typeof m.user_message_uuid!=='string'||
    typeof m.is_error!=='boolean'||m.subtype!=='success'&&!m.is_error)return null;
  const single=typeof m.user_message_uuid==='string'?m.user_message_uuid:null;
  const many=m.user_message_uuids;
  if(many!==undefined&&(!Array.isArray(many)||many.length!==1||typeof many[0]!=='string'))return null;
  const prompt=single??(Array.isArray(many)?many[0]:null);
  if(!prompt||single&&Array.isArray(many)&&many[0]!==single)return null;
  const identity=z.object({nativeSessionId:uuid,nativePromptUuid:uuid,nativeResultUuid:uuid,resultIndex:count}).safeParse({
    nativeSessionId:sessionId,nativePromptUuid:prompt,nativeResultUuid:m.uuid,resultIndex:m.result_index,
  });
  if(!identity.success||!m.modelUsage||typeof m.modelUsage!=='object'||Array.isArray(m.modelUsage))return null;
  const entries=Object.entries(m.modelUsage);if(entries.length>64)return null;
  const models=entries.sort(([a],[b])=>a<b?-1:a>b?1:0).map(([model,entry])=>{
    const v=entry&&typeof entry==='object'?entry as Record<string,unknown>:{};
    return {model,inputTokens:v.inputTokens,outputTokens:v.outputTokens,cacheReadInputTokens:v.cacheReadInputTokens,
      cacheCreationInputTokens:v.cacheCreationInputTokens,provider:v.provider??null,canonicalModel:v.canonicalModel??null,
      costUsd:v.costUSD,costBasis:v.costBasis===undefined?'unreported':v.costBasis};
  });
  const totals=totalsSchema.safeParse({subtype:m.subtype,numTurns:m.num_turns,totalCostUsd:m.total_cost_usd,models,isError:m.is_error,
    startupFailure:m.startup_failure_reason!==undefined&&m.startup_failure_reason!==null});
  if(!totals.success)return null;
  const data={...identity.data,totals:totals.data};
  return {...data,rawDigest:claudeEstimateDigest(data)};
}
function cumulativeCounters(t:Totals){
  return !t.startupFailure&&t.models.length>0&&t.numTurns>0&&
    t.models.every(m=>Number.isSafeInteger(tokenSum(m)));
}
function consistentAmount(t:Totals){
  if(!cumulativeCounters(t)||t.totalCostUsd<=0)return false;
  const amount=micros(t.totalCostUsd),costs=t.models.reduce((a,m)=>safeAdd(a,micros(m.costUsd)),0);
  return Number.isSafeInteger(amount)&&amount>0&&Number.isSafeInteger(costs)&&Math.abs(amount-costs)<=t.models.length;
}
function difference(current:Totals,previous:Totals|null):ClaudeClientEstimate['usage']{
  if(!cumulativeCounters(current)||previous&&!cumulativeCounters(previous))return null;
  const before=new Map(previous?.models.map(m=>[m.model,m])??[]);
  let tokens=0,priced=consistentAmount(current)&&(!previous||consistentAmount(previous));
  for(const model of current.models){
    const p=before.get(model.model);before.delete(model.model);
    const changes=[model.inputTokens-(p?.inputTokens??0),model.outputTokens-(p?.outputTokens??0),
      model.cacheReadInputTokens-(p?.cacheReadInputTokens??0),model.cacheCreationInputTokens-(p?.cacheCreationInputTokens??0)];
    const delta=micros(model.costUsd)-micros(p?.costUsd??0);
    if(changes.some(n=>n<0)||delta<0)return null;
    const sum=changes.reduce(safeAdd,0);if(!Number.isSafeInteger(sum))return null;
    if(sum||delta){
      // The SDK explicitly distinguishes list/managed prices from guesses.
      // No model-price assumption, unreported basis, crash zero or reset counts.
      if(!['list','managed'].includes(model.costBasis)||delta<=0)priced=false;
      tokens=safeAdd(tokens,sum);
    }
  }
  if(before.size)return null; // A missing cumulative model is not a zero.
  const estimateMicros=micros(current.totalCostUsd)-micros(previous?.totalCostUsd??0);
  if(!Number.isSafeInteger(tokens)||tokens<=0)return null;
  // A positive reported token delta is independently observable even if the
  // client's price basis or numeric amount is unavailable. Neither is billing.
  const estimated=priced&&Number.isSafeInteger(estimateMicros)&&estimateMicros>0;
  return {estimateMicros:estimated?estimateMicros:null,tokens,currency:estimated?'USD':null};
}
export function verifyClaudeClientEstimate(value:unknown):ClaudeClientEstimate|null{
  const p=claudeClientEstimateSchema.safeParse(value);if(!p.success)return null;
  const {digest,rawDigest,nativeSessionId,nativePromptUuid,nativeResultUuid,resultIndex,totals,...other}=p.data;
  const raw={nativeSessionId,nativePromptUuid,nativeResultUuid,resultIndex,totals};
  if(rawDigest!==claudeEstimateDigest(raw)||digest!==claudeEstimateDigest({...raw,rawDigest,...other})||
    (p.data.baseline==='previous-result')!==!!p.data.previous||
    p.data.baseline==='unknown'&&p.data.usage!==null||
    p.data.previous&&p.data.previous.resultIndex+1!==resultIndex)return null;
  if(p.data.baseline==='fresh-query'&&(resultIndex!==0||claudeEstimateDigest(p.data.usage)!==claudeEstimateDigest(difference(totals,null))))return null;
  return p.data;
}
export function matchesClaudeEstimatePredecessor(value:ClaudeClientEstimate,prior:ClaudeClientEstimate){
  return value.baseline==='previous-result'&&value.nativeSessionId===prior.nativeSessionId&&
    value.nativePromptUuid!==prior.nativePromptUuid&&value.nativeResultUuid!==prior.nativeResultUuid&&
    value.previous?.digest===prior.digest&&value.previous.nativeResultUuid===prior.nativeResultUuid&&
    value.previous.resultIndex===prior.resultIndex&&
    claudeEstimateDigest(value.usage)===claudeEstimateDigest(difference(value.totals,prior.totals));
}
export type ClaudeEstimateObservation={kind:'observed';receipt:ClaudeClientEstimate}|{kind:'duplicate'}|
  {kind:'conflict';original:ClaudeClientEstimate;candidateRawDigest:string}|{kind:'unknown'}|{kind:'unmatched'};

/** One query owns its own contiguous cumulative baseline. A resumed query or
 * gap establishes an observation, not a fictitious zero. */
export class ClaudeClientEstimateObserver{
  private previous?:ClaudeClientEstimate;
  private byPrompt=new Map<string,ClaudeClientEstimate>();
  private byResult=new Map<string,ClaudeClientEstimate>();
  constructor(private fresh:boolean){}
  invalidate(){this.fresh=false;this.previous=undefined;}
  observe(value:unknown,sessionId:string,promptUuid?:string):ClaudeEstimateObservation{
    const frame=value&&typeof value==='object'?value as Record<string,unknown>:null;
    if(frame?.type==='result'&&typeof frame.session_id==='string'&&frame.session_id!==sessionId)return {kind:'unmatched'};
    const current=rawResult(value,sessionId);
    if(!current){
      // Attribution does not depend on the availability of accounting fields.
      // Older results may have no echo; a positive echo for a different send
      // must not complete the current send merely because usage is missing.
      if(promptUuid&&frame?.type==='result'){
        const echoed=Array.isArray(frame.user_message_uuids)?frame.user_message_uuids:
          typeof frame.user_message_uuid==='string'?[frame.user_message_uuid]:[];
        if(echoed.length&&echoed.every(v=>typeof v==='string')&&!echoed.includes(promptUuid))return {kind:'unmatched'};
      }
      if(promptUuid)this.invalidate();return {kind:'unknown'};
    }
    const old=this.byPrompt.get(current.nativePromptUuid)??this.byResult.get(current.nativeResultUuid);
    if(old){
      if(current.rawDigest===old.rawDigest)return {kind:'duplicate'};
      this.invalidate();return {kind:'conflict',original:old,candidateRawDigest:current.rawDigest};
    }
    if(current.nativePromptUuid!==promptUuid)return {kind:'unmatched'};
    const p=this.previous,contiguous=!!p&&p.resultIndex+1===current.resultIndex&&
      p.nativeSessionId===current.nativeSessionId&&cumulativeCounters(p.totals);
    const baseline=this.fresh&&current.resultIndex===0?'fresh-query' as const:
      contiguous?'previous-result' as const:'unknown' as const;
    const fixed={source:'claude-sdk-client-estimate-v1' as const,...current,baseline,
      previous:baseline==='previous-result'&&p?{resultIndex:p.resultIndex,nativeResultUuid:p.nativeResultUuid,digest:p.digest}:null,
      usage:baseline==='unknown'?null:difference(current.totals,baseline==='previous-result'&&p?p.totals:null)};
    const receipt=claudeClientEstimateSchema.parse({...fixed,digest:claudeEstimateDigest(fixed)});
    // A valid positive cumulative observation may serve as a later anchor,
    // even if this turn has no provable cost delta. Zero/startup faults never do.
    this.previous=cumulativeCounters(current.totals)&&current.totals.models.some(m=>tokenSum(m)>0)?receipt:undefined;this.fresh=false;
    this.byPrompt.set(current.nativePromptUuid,receipt);
    this.byResult.set(current.nativeResultUuid,receipt);
    if(this.byPrompt.size>512){
      const oldest=this.byPrompt.keys().next().value!,old=this.byPrompt.get(oldest)!;
      this.byPrompt.delete(oldest);this.byResult.delete(old.nativeResultUuid);
    }
    return {kind:'observed',receipt};
  }
}
