import {createHash} from 'node:crypto';
import {z} from 'zod';
import {botDigestSchema,botReferenceIdSchema} from '@shared/bot-config';

const digest=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const ref=botReferenceIdSchema;
const time=z.number().int().nonnegative();
const sequence=z.number().int().positive();
export const nativeCommandSourceSchema=z.object({
  taskId:ref,runId:ref,turnId:ref,bindingId:ref,generation:sequence,
  driverId:z.enum(['codex-app-server','claude-sdk','antigravity-acp']),nativeTurnId:ref,
}).strict();
const observationPoint=z.object({sequence,observedAt:time}).strict();

/** This is a read-only description of a retained native command item, not
 * a command launch, a project grant or a software-test receipt. In
 * particular a reported cwd and an observed event time do not establish
 * the physical working tree that supplied the executed code. */
export const nativeCommandObservationSchema=z.object({
  schema:z.literal(1),originalOperationId:z.string().refine(v=>v.startsWith('m14-item:')&&z.uuid().safeParse(v.slice(9)).success),
  originalDigest:botDigestSchema,bodyDigest:botDigestSchema,
  source:nativeCommandSourceSchema,
  item:z.object({id:z.string().uuid(),revision:sequence,nativeKeyDigest:botDigestSchema,
    firstObserved:observationPoint.nullable(),terminalObserved:observationPoint,
    state:z.string().min(1).max(256),receiptStatus:z.string().min(1).max(256)}).strict(),
  complete:z.boolean(),
  reported:z.object({fieldProvenance:z.enum(['codex-native-fields-v1','legacy-projection','unsupported-driver']),commandDigest:botDigestSchema.nullable(),cwdDigest:botDigestSchema.nullable(),
    exitCode:z.number().int().nullable(),outputDigest:botDigestSchema.nullable(),outputBytes:z.number().int().nonnegative().nullable()}).strict(),
  snapshotAuthority:z.literal('not-established'),softwareVerdict:z.literal('not-established'),
}).strict().refine(o=>o.originalOperationId==='m14-item:'+o.item.id&&(!o.item.firstObserved||o.item.firstObserved.sequence<=o.item.terminalObserved.sequence),'原命令项及观察顺序不符')
  .refine(o=>(o.reported.outputDigest===null)===(o.reported.outputBytes===null)&&(o.complete||o.reported.outputDigest===null),'原完整输出观察不符')
  .refine(o=>o.source.driverId==='codex-app-server'?o.reported.fieldProvenance!=='unsupported-driver'&&
    (o.reported.fieldProvenance==='codex-native-fields-v1'||o.reported.commandDigest===null&&o.reported.cwdDigest===null&&o.reported.exitCode===null):
    o.reported.fieldProvenance==='unsupported-driver'&&o.reported.commandDigest===null&&o.reported.cwdDigest===null&&o.reported.exitCode===null&&o.reported.outputDigest===null,
    '当前执行器或旧投影没有可核整数退出和命令身份投影');

export type NativeCommandObservation=z.infer<typeof nativeCommandObservationSchema>;
const fieldMarker=z.object({schema:z.literal(1),commandExact:z.boolean(),cwdExact:z.boolean(),exitCodeExact:z.boolean()}).strict();

/** Only the currently observed Codex protocol supplies these explicit
 * command/cwd/exit fields in our terminal projection. A number appearing
 * in a Claude or ACP response, or textual `exit code` in stdout, cannot
 * be promoted to an OS exit observation. Never return raw command text,
 * reported paths or output via the catalogue. */
export function reportedNativeCommand(driverId:NativeCommandObservation['source']['driverId'],raw:Record<string,unknown>,complete:boolean){
  const codex=driverId==='codex-app-server';
  const marker=codex?fieldMarker.safeParse(raw.nativeCommandFields):null,fields=marker?.success?marker.data:null;
  const stringDigest=(v:unknown)=>typeof v==='string'&&v.length?digest(v):null;
  const output=codex&&complete&&typeof raw.output==='string'?raw.output:null;
  const fieldProvenance:NativeCommandObservation['reported']['fieldProvenance']=!codex?'unsupported-driver':fields?'codex-native-fields-v1':'legacy-projection';
  return {fieldProvenance,commandDigest:fields?.commandExact?stringDigest(raw.command):null,cwdDigest:fields?.cwdExact?stringDigest(raw.cwd):null,
    exitCode:fields?.exitCodeExact&&typeof raw.exitCode==='number'&&Number.isSafeInteger(raw.exitCode)?raw.exitCode:null,
    outputDigest:output===null?null:digest(output),outputBytes:output===null?null:Buffer.byteLength(output,'utf8')};
}
