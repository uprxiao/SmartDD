import {createHash} from 'node:crypto';
import {z} from 'zod';
import {botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botReferenceIdSchema} from '@shared/bot-config';
import {botArtifactRefSchema,botAttemptIdSchema} from '@shared/bot-execution';
import {botWorkRunIdSchema} from '@shared/bot-work';
import {botCanonicalDigest} from './content-store';
import {nativeCommandObservationSchema,nativeCommandSourceSchema} from './native-command-observation';

const id=botReferenceIdSchema,hash=botDigestSchema;
const oid=z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/);
const sha=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const eq=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const unique=(values:readonly string[])=>new Set(values).size===values.length;
const owner=z.object({memberId:botInstanceIdSchema,memberRevisionId:botInstanceRevisionIdSchema,taskId:id}).strict();
const authorScope=owner.extend({attemptId:botAttemptIdSchema}).strict();
const runner=z.object({id,revisionDigest:hash,executableDigest:hash,configurationDigest:hash,caseDefinitionDigest:hash,reporterDigest:hash}).strict();
const snapshot=z.object({repositoryIdentityDigest:hash,workspaceIdentityDigest:hash,commit:oid,tree:oid,contentsDigest:hash,clean:z.literal(true)}).strict();
const overlaps=(a:z.infer<typeof owner>,b:z.infer<typeof owner>)=>a.memberId===b.memberId||a.taskId===b.taskId;
const sameOwner=(a:z.infer<typeof owner>,b:z.infer<typeof owner>)=>a.memberId===b.memberId&&a.memberRevisionId===b.memberRevisionId&&a.taskId===b.taskId;

/** Main-only candidate contract for an already authorized software test.
 * Its runner, case definition, target, expected command and physical
 * snapshot must come from frozen host-approved data, never from stdout,
 * native command text, a model's desired verdict or an arbitrary IPC call.
 * Digests are identities, not instructions to execute a command. */
export const softwareTestManifestSchema=z.object({
  schema:z.literal(1),verificationId:id,workRunId:botWorkRunIdSchema,attemptId:botAttemptIdSchema,
  contractDigest:hash,validationKey:id,kind:z.enum(['author-self-test','actual-test']),executor:owner,
  target:botArtifactRefSchema,targetAuthor:authorScope,independentOf:z.array(authorScope).max(128),
  snapshot,runner,expectedCommandDigest:hash,expectedCwdDigest:hash,
  caseIds:z.array(id).min(1).max(256).refine(unique,'原验证清单用例编号重复'),
}).strict().superRefine((m,ctx)=>{
  const valid=m.kind==='author-self-test'?
    sameOwner(m.executor,m.targetAuthor)&&m.attemptId===m.targetAuthor.attemptId&&m.independentOf.length===0:
    m.independentOf.some(a=>eq(a,m.targetAuthor))&&m.independentOf.every(a=>!overlaps(a,m.executor));
  if(!valid)ctx.addIssue({code:'custom',path:['executor'],message:'原作者或独立执行身份不可核'});
});
export type SoftwareTestManifest=z.infer<typeof softwareTestManifestSchema>;

/** Separate trusted host capture is indispensable. It must be obtained
 * from an approved runner/physical authorization that observes the actual
 * immutable inputs at launch AND termination, not by looking at HEAD
 * after a native tool exited. No such runner is authorized by this module. */
export const softwareTestHostCaptureSchema=z.object({
  schema:z.literal(1),manifestDigest:hash,workRunId:botWorkRunIdSchema,attemptId:botAttemptIdSchema,
  contractDigest:hash,executor:owner,source:nativeCommandSourceSchema,runner,
  commandDigest:hash,cwdDigest:hash,
  launch:z.object({receiptId:id,observedAt:z.number().int().nonnegative(),snapshot}).strict(),
  terminal:z.object({receiptId:id,observedAt:z.number().int().nonnegative(),snapshot,
    originalOperationId:id,originalDigest:hash,bodyDigest:hash,outputDigest:hash,exitCode:z.number().int(),
    // The actual trusted reporter must itself own these exact result
    // bytes. An arbitrary JSON printed by the project under test is not
    // such a receipt; the future host authority must establish it.
    reporter:z.object({receiptId:id,receiptDigest:hash,producerDigest:hash,outputDigest:hash}).strict()}).strict(),
}).strict().refine(r=>unique([r.launch.receiptId,r.terminal.receiptId,r.terminal.reporter.receiptId])&&r.launch.observedAt<=r.terminal.observedAt,'原执行开始及终态回执不可核');
export type SoftwareTestHostCapture=z.infer<typeof softwareTestHostCaptureSchema>;

const reportSchema=z.object({format:z.literal('willyou-software-result-v1'),manifestDigest:hash,
  cases:z.array(z.object({id,status:z.enum(['passed','failed','skipped'])}).strict()).min(1).max(256),
}).strict();
const blocked=(reason:string)=>({status:'blocked' as const,reason});
const unknown=(reason:string)=>({status:'unknown' as const,reason});

/** Pure normalization of separately proven host facts. It deliberately
 * returns an assessment, NOT a BotEvidenceProof, and does not register a
 * gate, launch anything, query a path, or trust a caller-provided grant.
 * Only a real host authority that establishes the immutable manifest and
 * launch/terminal capture may subsequently turn it into durable evidence.
 * Missing authority, raw M14 success, or a model's report alone cannot. */
export function assessSoftwareTestObservation(approvedManifest:unknown,nativeCommand:unknown,verifiedHostCapture:unknown|null,originalReportText:string|null){
  const manifest=softwareTestManifestSchema.safeParse(approvedManifest);
  if(!manifest.success)return blocked('frozen-manifest-invalid');
  const m=manifest.data,manifestDigest=botCanonicalDigest(m),raw=nativeCommandObservationSchema.safeParse(nativeCommand);
  if(!raw.success)return unknown('native-command-unverified');
  const command=raw.data,c=command.reported;
  if(!command.complete||c.fieldProvenance!=='codex-native-fields-v1'||!c.commandDigest||!c.cwdDigest||c.exitCode===null||!c.outputDigest||c.outputBytes===null||
    command.item.receiptStatus!=='completed'&&command.item.receiptStatus!=='failed')return unknown('native-command-incomplete');
  const captured=softwareTestHostCaptureSchema.safeParse(verifiedHostCapture);
  if(!captured.success)return blocked('trusted-launch-terminal-capture-missing');
  const h=captured.data,end=h.terminal;
  if(h.manifestDigest!==manifestDigest||h.workRunId!==m.workRunId||h.attemptId!==m.attemptId||h.contractDigest!==m.contractDigest||
    !eq(h.executor,m.executor)||h.source.taskId!==m.executor.taskId||!eq(h.source,command.source)||!eq(h.runner,m.runner))return blocked('frozen-runner-or-owner-mismatch');
  if(h.commandDigest!==m.expectedCommandDigest||h.cwdDigest!==m.expectedCwdDigest||h.commandDigest!==c.commandDigest||h.cwdDigest!==c.cwdDigest||
    end.originalOperationId!==command.originalOperationId||end.originalDigest!==command.originalDigest||end.bodyDigest!==command.bodyDigest||
    end.outputDigest!==c.outputDigest||end.exitCode!==c.exitCode)return blocked('original-command-identity-mismatch');
  if(end.reporter.producerDigest!==m.runner.reporterDigest||end.reporter.outputDigest!==c.outputDigest)return blocked('trusted-reporter-identity-mismatch');
  if(!eq(h.launch.snapshot,m.snapshot)||!eq(end.snapshot,m.snapshot))return blocked('actual-snapshot-not-frozen-target');
  if(typeof originalReportText!=='string'||Buffer.byteLength(originalReportText,'utf8')>2*1024*1024||
    Buffer.byteLength(originalReportText,'utf8')!==c.outputBytes||sha(originalReportText)!==c.outputDigest)return unknown('complete-original-report-unavailable');
  let parsed:unknown;try{parsed=JSON.parse(originalReportText);}catch{return blocked('report-format-invalid');}
  const check=reportSchema.safeParse(parsed);
  if(!check.success||check.data.manifestDigest!==manifestDigest)return blocked('report-format-or-manifest-invalid');
  // The fixed reporter format is unambiguous canonical JSON (optionally
  // with a terminal LF). This also rejects duplicate object keys, which
  // JSON.parse alone silently collapses into the last such key.
  const canonical=JSON.stringify(check.data);
  if(originalReportText!==canonical&&originalReportText!==canonical+'\n')return blocked('report-format-or-manifest-invalid');
  const rows=check.data.cases;
  if(!unique(rows.map(r=>r.id))||rows.length!==m.caseIds.length||rows.some(r=>!m.caseIds.includes(r.id)))return blocked('actual-case-set-not-exact');
  // This is the independently captured report of the frozen runner, not
  // an arbitrary process exit. Preserve a concrete case failure even if
  // an inconsistent runner exited 0. No skipped/empty or nonzero success
  // result can be upgraded to software PASS.
  const facts=m.caseIds.map(id=>rows.find(r=>r.id===id)!);
  const counts={passed:facts.filter(r=>r.status==='passed').length,failed:facts.filter(r=>r.status==='failed').length,skipped:facts.filter(r=>r.status==='skipped').length};
  const status=counts.failed?'fail':counts.skipped||end.exitCode!==0||command.item.state!=='completed'||command.item.receiptStatus!=='completed'?'blocked':'pass';
  const reason=counts.failed?'actual-case-failed':counts.skipped?'actual-case-skipped':status==='pass'?'exact-current-cases-passed':'runner-did-not-complete-successfully';
  return {status:status as 'pass'|'fail'|'blocked',reason,kind:m.kind,key:m.validationKey,target:m.target,manifestDigest,
    originalOperationId:command.originalOperationId,originalDigest:command.originalDigest,reportDigest:c.outputDigest,exitCode:end.exitCode,cases:facts,counts};
}
