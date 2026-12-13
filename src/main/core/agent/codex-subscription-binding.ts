import {createHash} from 'node:crypto';
import {z} from 'zod';
import type {AgentModelOption} from '@shared/agent-model-choice';
import {DriverError,type DriverExecutable} from './driver';
import type {JsonlRpcPeer} from './jsonl-rpc';

// This is the actual account/routing envelope observed with the local
// official 0.173.0 app-server. The old display-cache identity is not an
// execution identity. No credential, user ID, email or routing origin is
// returned to callers or retained in a Work receipt.
export const codexSubscriptionBindingVersion='0.173.0';
const checkPhase=z.enum(['open','before-issue']);
const checkFailure=z.enum(['account-unverified','account-mismatch','account-revision-changed','native-ended','account-read-failed','account-read-timeout']);
export const codexSubscriptionObservationSchema=z.discriminatedUnion('matched',[
  z.object({phase:checkPhase,matched:z.literal(true)}).strict(),
  z.object({phase:checkPhase,matched:z.literal(false),reason:checkFailure}).strict(),
]);
export type CodexSubscriptionObservation=z.infer<typeof codexSubscriptionObservationSchema>;
export type CodexSubscriptionFailureReason=z.infer<typeof checkFailure>;
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const nonempty=z.string().min(1).max(1024).refine(s=>s.trim()===s&&!/[\x00-\x1f\x7f]/.test(s));
const effort=z.string().regex(/^[a-z][a-z0-9_-]{0,23}$/);
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const accountSchema=z.object({requiresOpenaiAuth:z.literal(true),userId:nonempty,account:z.object({
  type:z.literal('chatgpt'),email:nonempty.nullable(),planType:nonempty.refine(s=>s!=='unknown'),workspaceName:nonempty.nullable().optional(),
}),workspaceRouting:z.object({chatgptAccountId:nonempty,backendOrigin:nonempty.refine(s=>{
  try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}
}),accountRoutingOverride:z.enum(['NO_CONSTRAINT','us','us_cr'])})});
export function codexSubscriptionAccountFingerprint(raw:unknown):string|undefined{
  const parsed=accountSchema.safeParse(raw);if(!parsed.success)return undefined;
  const {userId,account,workspaceRouting:r}=parsed.data;
  return sha([userId,account.email,account.planType,account.workspaceName??null,r.chatgptAccountId,r.backendOrigin,r.accountRoutingOverride]);
}
export async function readCodexSubscriptionAccount(peer:Pick<JsonlRpcPeer,'call'>,phase:'open'|'current'='current'){
  const firstMs=3500;
  const read=(ms:number)=>peer.call<unknown>('account/read',{refreshToken:false},ms);
  let account:unknown;
  try{account=await read(firstMs);}
  catch(error){
    if(!(error instanceof DriverError)||error.code!=='TIMEOUT')throw error;
    // Only the first lookup on a cold process shares a 15s budget across
    // both requests. The peer drops the first ID when it expires. Subsequent
    // identity checks and model catalogue reads keep their usual limits.
    account=await read(phase==='open'?15_000-firstMs:firstMs);
  }
  return codexSubscriptionAccountFingerprint(account);
}
export const codexAccountIdentityChanged=(name:string)=>['account/updated','account/login/completed','account/gatewayOAuth/changed'].includes(name);
export function boundCodexAccount(fingerprint:string,exe:DriverExecutable){
  return sha([hash.parse(fingerprint),exe.path,exe.version]);
}

export const codexSubscriptionBindingSchema=z.object({schema:z.literal(1),version:z.literal(codexSubscriptionBindingVersion),
  profileId:nonempty,scopeDigest:hash,accountDigest:hash,model:nonempty.refine(s=>s!=='default'&&s.length<=256),
  requestedEffort:effort.nullable(),effectiveEffort:effort,offeringDigest:hash,profileScopeDigest:hash.optional(),
}).strict().refine(v=>v.requestedEffort===null||v.requestedEffort===v.effectiveEffort);
export type CodexSubscriptionBinding=z.infer<typeof codexSubscriptionBindingSchema>;
export type LiveCodexSubscriptionCatalog={accountFingerprint:string;models:AgentModelOption[]};
/** Preserve the original per-directory native continuation key. Profile
 * qualification is an additional observation, independent of that key. */
export function codexSubscriptionContinuationBinding(binding:CodexSubscriptionBinding){
  const {profileScopeDigest:_profileScopeDigest,...continuation}=binding;
  return continuation;
}
/** Stable account/target identity. Full actual launch still includes and
 * checks scopeDigest, which also contains per-CWD isolation projection. */
export function codexSubscriptionTargetSubject(binding:CodexSubscriptionBinding){
  const b=codexSubscriptionBindingSchema.parse(binding);
  return sha([b.schema,b.version,b.profileId,b.accountDigest,b.model,b.requestedEffort,b.effectiveEffort,b.offeringDigest,
    ...(b.profileScopeDigest?[b.profileScopeDigest]:[])]);
}

/** Exactly one offering, with the selected effort (or a confirmed native
 * default). The stable binding is a target/identity observation, never a
 * qualification for native ACLs, tools, compaction or effects. */
export function bindCodexSubscriptionTarget(input:{profileId:string;scopeDigest:string;profileScopeDigest?:string;executable:DriverExecutable;model:string;effort:string|null;catalog:LiveCodexSubscriptionCatalog}):CodexSubscriptionBinding{
  const rows=input.catalog.models.filter(m=>m.id===input.model);
  if(rows.length!==1||input.model==='default')throw new DriverError('REJECTED','当前订阅目录没有唯一原目标模型；不自动使用其他模型');
  const row=rows[0],levels=[...new Set(row.efforts)].sort(),selected=input.effort??row.defaultEffort;
  if(!selected||!levels.includes(selected)||!effort.safeParse(selected).success)throw new DriverError('REJECTED','当前订阅目录未确认原目标推理档位');
  if(input.executable.version!==codexSubscriptionBindingVersion)throw new DriverError('UNSUPPORTED','当前 Codex 订阅账号绑定协议尚未核证');
  return Object.freeze(codexSubscriptionBindingSchema.parse({schema:1,version:input.executable.version,profileId:input.profileId,scopeDigest:input.scopeDigest,
    accountDigest:boundCodexAccount(input.catalog.accountFingerprint,input.executable),model:input.model,requestedEffort:input.effort,effectiveEffort:selected,
    offeringDigest:sha([row.id,levels,row.defaultEffort??null]),...(input.profileScopeDigest?{profileScopeDigest:input.profileScopeDigest}:{})}));
}
