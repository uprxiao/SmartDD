import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { botContentIdSchema, botContentRefSchema, botReferenceIdSchema, type BotContentRef } from '@shared/bot-config';

const ownerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('template'), id: botReferenceIdSchema, projectId: z.null() }).strict(),
  z.object({ kind: z.literal('instance'), id: botReferenceIdSchema, projectId: botReferenceIdSchema }).strict(),
  z.object({ kind: z.literal('team'), id: botReferenceIdSchema, projectId: botReferenceIdSchema }).strict(),
  z.object({ kind: z.literal('work'), id: botReferenceIdSchema, projectId: botReferenceIdSchema }).strict(),
  z.object({ kind: z.literal('memory-private'), id: botReferenceIdSchema, projectId: botReferenceIdSchema }).strict(),
  z.object({ kind: z.literal('memory-team'), id: botReferenceIdSchema, projectId: botReferenceIdSchema }).strict(),
]);
export type BotContentOwner = z.infer<typeof ownerSchema>;
const contentKindSchema = z.enum(['soul','scope','sop','avatar','requirement','attachment','handoff','artifact','evidence','memory']);
export type BotContentKind = z.infer<typeof contentKindSchema>;
const kindAllowed=(owner:BotContentOwner,kind:BotContentKind)=>owner.kind==='work'?['requirement','attachment','handoff','artifact','evidence'].includes(kind):
  owner.kind==='memory-private'||owner.kind==='memory-team'?kind==='memory':['soul','scope','sop','avatar'].includes(kind);
const objectSchema = z.object({ kind: contentKindSchema, ref: botContentRefSchema }).strict().refine(object=>object.kind==='attachment'||object.ref.bytes<=2*1024*1024,'Bot 正文或图片过大');
const preparedSchema = z.object({
  operationId: z.string().uuid(), owner: ownerSchema, objects: z.array(objectSchema).min(1).max(4),
}).strict();
export type PreparedBotContent = z.infer<typeof preparedSchema>;
const rowSchema = z.object({
  id: botContentIdSchema, owner_kind: z.enum(['template','instance','team','work','memory-private','memory-team']), owner_id: botReferenceIdSchema,
  project_id: botReferenceIdSchema.nullable(), content_kind: contentKindSchema,
  digest: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive().max(20*1024*1024),
});
const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
function sortedJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedJson);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([key,item]) => [key, sortedJson(item)]));
  return value;
}
export function botCanonicalDigest(value: unknown): string {
  const normalized = JSON.stringify(sortedJson(value));
  if (normalized === undefined) throw new Error('不能序列化配置');
  return sha(normalized);
}
const ownerKey = (owner: BotContentOwner) => botCanonicalDigest(owner);
function ensureDirectory(path: string, create: boolean): string {
  if (create) {
    try { mkdirSync(path,{ mode:0o700 }); }
    catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
    }
  }
  const st=lstatSync(path);
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Bot 私有内容目录身份无效');
  return realpathSync(path);
}
function childDirectory(parent: string, segment: string, create: boolean): string {
  if (!/^[a-z0-9-]+$/.test(segment)) throw new Error('Bot 内容目录标识无效');
  const child=join(parent,segment);
  const real=ensureDirectory(child,create);
  if (relative(parent,real)!==segment) throw new Error('Bot 内容目录越界');
  return real;
}
function readExact(path: string, ref: BotContentRef): Buffer {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try {
    const st=fstatSync(fd);
    if (!st.isFile() || st.size!==ref.bytes) throw new Error('Bot 内容对象长度或类型不符');
    const bytes=readFileSync(fd);
    if (bytes.length!==ref.bytes || sha(bytes)!==ref.digest) throw new Error('Bot 内容对象摘要不符');
    return bytes;
  } finally { closeSync(fd); }
}
function syncDirectory(path:string):void {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}
function writeExclusive(path: string, bytes: Buffer): void {
  const fd=openSync(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try { writeFileSync(fd,bytes);fsyncSync(fd); } finally { closeSync(fd); }
}

/**
 * Private immutable byte objects with a durable SQLite prepare/commit journal.
 * No caller provides a filesystem path. Only a committed metadata row belonging
 * to the requested scope can be read. A crash before DB commit can leave bytes
 * on disk but cannot advance an active revision or turn them into usable data.
 */
export class BotContentStore {
  constructor(private readonly db: Database.Database, private readonly configuredRoot: string, private readonly now: () => number=Date.now) {}
  private root(create: boolean): string {
    // configuredRoot comes only from the host userData path, not IPC.
    const absolute=resolve(this.configuredRoot);
    if (create) mkdirSync(absolute,{recursive:true,mode:0o700});
    return ensureDirectory(absolute,false);
  }
  private ownerDir(owner: BotContentOwner, create: boolean): string {
    return childDirectory(childDirectory(this.root(create),'objects',create),ownerKey(owner),create);
  }
  private getObjectPath(owner: BotContentOwner, ref: BotContentRef): string {
    return join(this.ownerDir(owner,false),ref.id);
  }
  prepare(rawOwner: BotContentOwner, files: readonly { kind:BotContentKind; bytes:Buffer }[]): PreparedBotContent {
    if(this.db.inTransaction)throw new Error('Bot 内容准备须在独立持久化事务完成');
    const owner=ownerSchema.parse(rawOwner);
    if (!files.length || files.length>4 || new Set(files.map(f=>f.kind)).size!==files.length) throw new Error('Bot 内容集合无效');
    if(files.some(f=>!kindAllowed(owner,f.kind)))throw new Error('Bot 内容类型与 owner 不符');
    const prepared=preparedSchema.parse({
      operationId:randomUUID(),owner,
      objects:files.map(f=>({kind:f.kind,ref:{id:randomUUID(),digest:sha(f.bytes),bytes:f.bytes.length}})),
    });
    this.db.prepare('INSERT INTO bot_content_operations (id,owner_kind,owner_id,project_id,state,manifest_json,created_at) VALUES (?,?,?,?,?,?,?)')
      .run(prepared.operationId,owner.kind,owner.id,owner.projectId,'prepared',JSON.stringify(prepared),this.now());
    try {
      const root=this.root(true);
      const stage=childDirectory(childDirectory(root,'stage',true),prepared.operationId,true);
      const destination=this.ownerDir(owner,true);
      for (const f of files) {
        const item=prepared.objects.find(object=>object.kind===f.kind);
        if (!item) throw new Error('Bot 内容清单不完整');
        const stagingFile=join(stage,item.ref.id), finalFile=join(destination,item.ref.id);
        writeExclusive(stagingFile,f.bytes);
        readExact(stagingFile,item.ref);
        // link is atomic and refuses an existing destination, unlike rename-overwrite.
        linkSync(stagingFile,finalFile);
        readExact(finalFile,item.ref);
        unlinkSync(stagingFile);
      }
      syncDirectory(destination);syncDirectory(stage);
      // Every staged link has already moved to its unique final object; the
      // empty staging directory no longer participates in commit/recovery.
      rmdirSync(stage);syncDirectory(childDirectory(root,'stage',false));
      return prepared;
    } catch (error) {
      this.abort(prepared.operationId);
      throw error;
    }
  }
  /** Must run inside the same transaction as the revision pointer change. */
  register(preparedInput: PreparedBotContent): void {
    if (!this.db.inTransaction) throw new Error('Bot 内容提交必须关联版本事务');
    const p=preparedSchema.parse(preparedInput);
    const operation=z.object({ state:z.enum(['prepared','committed','aborted']),manifest_json:z.string() }).parse(
      this.db.prepare('SELECT state,manifest_json FROM bot_content_operations WHERE id=?').get(p.operationId),
    );
    if(operation.state!=='prepared'||botCanonicalDigest(JSON.parse(operation.manifest_json))!==botCanonicalDigest(p)) throw new Error('Bot 内容准备记录不一致');
    const put=this.db.prepare('INSERT INTO bot_content_objects (id,operation_id,owner_kind,owner_id,project_id,content_kind,digest,bytes,created_at) VALUES (?,?,?,?,?,?,?,?,?)');
    for (const {kind,ref} of p.objects) {
      readExact(this.getObjectPath(p.owner,ref),ref);
      put.run(ref.id,p.operationId,p.owner.kind,p.owner.id,p.owner.projectId,kind,ref.digest,ref.bytes,this.now());
    }
    const updated=this.db.prepare("UPDATE bot_content_operations SET state='committed',settled_at=? WHERE id=? AND state='prepared'").run(this.now(),p.operationId);
    if(updated.changes!==1)throw new Error('Bot 内容提交冲突');
  }
  abort(operationId: string): void {
    this.db.prepare("UPDATE bot_content_operations SET state='aborted',settled_at=? WHERE id=? AND state='prepared'").run(this.now(),operationId);
    // Only the confirmed aborted owner may collect its own never-registered
    // immutable temporary objects. Ambiguous/prepared bytes remain untouched.
    if(!this.db.inTransaction)this.cleanupAborted(operationId);
  }
  private cleanupAborted(operationId:string){
    let removed=0;const retained:string[]=[];
    const missing=(e:unknown)=>e instanceof Error&&'code' in e&&e.code==='ENOENT';
    try{
      const operation=z.object({id:z.string().uuid(),owner_kind:z.string(),owner_id:z.string(),project_id:z.string().nullable(),manifest_json:z.string()}).optional().parse(
        this.db.prepare("SELECT id,owner_kind,owner_id,project_id,manifest_json FROM bot_content_operations WHERE id=? AND state='aborted'").get(operationId));
      if(!operation)return {removed,retained};
      const p=preparedSchema.parse(JSON.parse(operation.manifest_json));
      if(p.operationId!==operation.id||p.owner.kind!==operation.owner_kind||p.owner.id!==operation.owner_id||p.owner.projectId!==operation.project_id||
        p.objects.some(o=>!kindAllowed(p.owner,o.kind))||this.db.prepare('SELECT 1 FROM bot_content_objects WHERE operation_id=?').get(p.operationId))
        return {removed,retained:[operationId+': ownership-or-registration-uncertain']};
      const dirs:{path:string;staging:boolean}[]=[];
      try{dirs.push({path:this.ownerDir(p.owner,false),staging:false});}catch(e){if(!missing(e))retained.push(operationId+': object-directory-uncertain');}
      try{dirs.push({path:childDirectory(childDirectory(this.root(false),'stage',false),p.operationId,false),staging:true});}catch(e){if(!missing(e))retained.push(operationId+': stage-directory-uncertain');}
      for(const {path,staging} of dirs){
        for(const {ref} of p.objects){
          if(this.db.prepare('SELECT 1 FROM bot_content_objects WHERE id=?').get(ref.id)){retained.push(ref.id+': object-is-registered');continue;}
          const file=join(path,ref.id);
          try{
            const before=lstatSync(file);if(before.isSymbolicLink()||!before.isFile())throw new Error('identity');
            readExact(file,ref);
            const after=lstatSync(file);if(before.dev!==after.dev||before.ino!==after.ino||after.isSymbolicLink()||before.size!==after.size||before.mtimeMs!==after.mtimeMs)throw new Error('identity changed');
            unlinkSync(file);removed++;
          }catch(e){if(!missing(e))retained.push(ref.id+': bytes-or-path-uncertain');}
        }
        if(staging)try{rmdirSync(path);}catch(e){if(!missing(e))retained.push(operationId+': stage-not-empty');}
      }
    }catch{retained.push(operationId+': manifest-or-owner-uncertain');}
    return {removed,retained};
  }
  recoverAborted(kinds:readonly BotContentOwner['kind'][]){
    if(this.db.inTransaction)throw new Error('未登记临时对象清理须独立于业务事务');
    // The caller knows the physical store associated with these owner kinds.
    // No directory scan or retention clock can promote/delete unknown work.
    const rows=z.array(z.object({id:z.string().uuid(),owner_kind:z.string()})).parse(this.db.prepare("SELECT id,owner_kind FROM bot_content_operations WHERE state='aborted'").all());
    return rows.filter(r=>kinds.some(k=>k===r.owner_kind)).map(r=>({id:r.id,...this.cleanupAborted(r.id)}));
  }
  private committedLocation(rawOwner: BotContentOwner, kind:BotContentKind, input:BotContentRef) {
    const owner=ownerSchema.parse(rawOwner),ref=botContentRefSchema.parse(input);
    if(!kindAllowed(owner,kind)||(kind!=='attachment'&&ref.bytes>2*1024*1024))throw new Error('Bot 内容类型或大小不符');
    const raw=this.db.prepare('SELECT o.id,o.owner_kind,o.owner_id,o.project_id,o.content_kind,o.digest,o.bytes FROM bot_content_objects o JOIN bot_content_operations p ON p.id=o.operation_id AND p.state=\'committed\' WHERE o.id=?').get(ref.id);
    if(!raw)throw new Error('Bot 内容未处于有效提交状态');
    const row=rowSchema.parse(raw);
    if(row.owner_kind!==owner.kind||row.owner_id!==owner.id||row.project_id!==owner.projectId||
       row.content_kind!==kind||row.digest!==ref.digest||row.bytes!==ref.bytes) throw new Error('Bot 内容归属或版本不符');
    return {root:this.ownerDir(owner,false),relativePath:ref.id,ref};
  }
  read(rawOwner: BotContentOwner, kind:BotContentKind, input:BotContentRef): Buffer {
    const location=this.committedLocation(rawOwner,kind,input);
    return readExact(join(location.root,location.relativePath),location.ref);
  }
  /** Host-only, exact committed attachment; never a caller-supplied path or
   * a general filesystem root grant. The FileService verifies the same hash
   * when reading this single private document. */
  attachmentLocation(owner:BotContentOwner,ref:BotContentRef){
    const location=this.committedLocation(owner,'attachment',ref);
    return {root:location.root,relativePath:location.relativePath};
  }
  artifactLocation(owner:BotContentOwner,ref:BotContentRef){
    const location=this.committedLocation(owner,'artifact',ref);
    return {root:location.root,relativePath:location.relativePath};
  }
  /** Diagnostic view only. Never activate or delete a prepared operation based
   * on its age/name. Confirmed aborted exact owners are separate. */
  unsettled() {
    return z.array(z.object({ id:z.string(), owner_kind:z.string(), owner_id:z.string(), project_id:z.string().nullable(),
      state:z.literal('prepared'), created_at:z.number() })).parse(this.db.prepare("SELECT id,owner_kind,owner_id,project_id,state,created_at FROM bot_content_operations WHERE state='prepared' ORDER BY created_at,id").all());
  }
}
