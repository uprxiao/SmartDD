import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, closeSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { it, expect, vi } from 'vitest';
import { openDbClient, type DbClient } from '../../db/client';
import { runBundledMigrations } from '../../db/migrations';
import { projects, projectDirs, tasks } from '../../db/schema';
import { FileSourceResolver } from './sources';
import { FileRootsService } from './roots';
import { FileService } from './file-service';
import { FileRecoveryStore } from './recovery-store';
import { NativeFileBroker, type BrokerOptions, type NativeFileResult, type RootDescriptor } from './native-broker';

vi.mock('electron', () => ({ BrowserWindow: {}, dialog: {}, shell: {} }));

const sha = (v: string | Uint8Array) => createHash('sha256').update(v).digest('hex');
const serializedError = (e: unknown) => {
  const x = e as {name?: string; code?: string; errno?: number; message?: string};
  return {name: x?.name, code: x?.code, errno: x?.errno, message: x?.message};
};
function physical(path: string) {
  const s = statSync(path,{bigint:true});
  return {
    mode: Number(s.mode & BigInt(0o7777)).toString(8).padStart(4,'0'),
    uid: Number(s.uid), dev: s.dev.toString(), ino: s.ino.toString(), size: s.size.toString(),
  };
}
class ObservedBroker extends NativeFileBroker {
  readonly calls: Array<Record<string,unknown>> = [];
  override async request<T>(input: Record<string,unknown>, options: BrokerOptions = {}): Promise<T> {
    const root = input.root as RootDescriptor | undefined;
    const row: Record<string,unknown> = {
      at: new Date().toISOString(), operation: input.operation, path: input.path,
      rootPath: root?.path, rootIdentity: root?.identity, relativePath: input.relativePath,
    };
    this.calls.push(row);
    try {
      // The real packaged native executable, ordinary product calls only.
      const result = await super.request<T>(input, options);
      const value = result as NativeFileResult & Partial<RootDescriptor> & {entries?:unknown[]};
      row.outcome = 'result';
      row.revision = value.revision;
      row.canonicalPath = value.path;
      row.identity = value.identity;
      if (typeof value.base64 === 'string') row.returnedBytesSha256 = sha(Buffer.from(value.base64,'base64'));
      return result;
    } catch (e) {
      row.outcome = 'error'; row.error = serializedError(e); throw e;
    } finally { row.activeProcessesAfter = this.activeProcesses; }
  }
}
const fixedTables = [
  'projects','project_dirs','tasks','ai_profiles','agent_tasks','agent_turns','capability_runs',
  'bot_works','bot_work_runs','bot_execution_attempts','bot_artifacts','bot_artifact_versions',
] as const;
function snapshot(d: DbClient) {
  const tables = d.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {name:string}[];
  const names = new Set(tables.map(t=>t.name));
  const out: Record<string,unknown> = {};
  for (const t of fixedTables) {
    if (!names.has(t)) throw Error('Expected production schema table missing: '+t);
    const rows = d.sqlite.prepare('SELECT * FROM '+t+' ORDER BY rowid').all();
    out[t] = {count:rows.length, sha256:sha(JSON.stringify(rows))};
  }
  return out;
}
async function rejection(action:()=>Promise<unknown>, expected: string) {
  let err: unknown = undefined;
  try { await action(); } catch(e) { err=e; }
  expect(err).toBeDefined();
  expect(serializedError(err).code).toBe(expected);
  return serializedError(err);
}

it('A081 local physical file access, ordinary permission loss/restore and legitimate task/project scope change',async()=>{
  const base = realpathSync(process.env.A081_PRIVATE_PHYSICAL_ROOT!);
  expect(base).toMatch(/^\/private\/tmp\/willyou-a081-physical-[^/]+\/physical$/);
  const evidence = process.env.A081_PRIVATE_RAW!;
  expect(evidence.startsWith(base+'/../output/') || evidence.startsWith(base.replace(/\/physical$/,'/output/'))).toBe(true);
  const native = realpathSync(process.env.A081_NATIVE_FILE_BROKER!);
  const nativeHash = sha(readFileSync(native));
  expect(process.platform).toBe('darwin');
  expect(nativeHash).toBe('870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3');
  expect(process.getuid?.()).toBeGreaterThan(0);
  expect(process.geteuid?.()).toBe(process.getuid?.());
  expect(Number(statSync(native).mode & 0o6000)).toBe(0);

  const sourceA = join(base,'project-A'), cwdA = join(sourceA,'defined-task-cwd');
  const sourceB = join(base,'project-B'), cwdB = join(sourceB,'defined-task-cwd');
  for(const root of [cwdA,cwdB,join(base,'userData')]) mkdirSync(root,{recursive:true,mode:0o700});
  const fileA = join(cwdA,'ordinary.txt'), fileB = join(sourceB,'ordinary.txt');
  const expectedA = Buffer.from('A081 own fixture: original project A task ordinary text. 原文件 A。\n');
  const expectedB = Buffer.from('A081 own fixture: distinct project B ordinary text. 原文件 B。\n');
  for (const [file,bytes] of [[fileA,expectedA],[fileB,expectedB]] as const) writeFileSync(file,bytes,{mode:0o600,flag:'wx'});
  const raw: Record<string,unknown> = {
    caseId:'M17-A081',layer:'I/S supplemental actual physical file service only',
    startedAt:new Date().toISOString(),pid:process.pid,uid:process.getuid?.(),gid:process.getgid?.(),
    boundary:'Synthetic ordinary local files in this newly created private root only. No App, real model, external service, login, permission elevation, or managed native model ACL claimed. Electron dialog/window imports are stubbed solely to instantiate the production services in the local test runtime; native FileBroker, its result/errors, real OS permissions, and SQLite resolver are not stubbed.',
    physicalRoot:base,native,nativeHash,nativeStat:physical(native),fileA,fileB,initialA:physical(fileA),initialB:physical(fileB),
  };
  const steps: Record<string,unknown>[] = [];
  raw.steps=steps;
  const broker = new ObservedBroker(native);
  let db: DbClient | undefined, files: FileService | undefined;
  const owner=randomUUID(), projectA=randomUUID(), projectB=randomUUID(), dirA=randomUUID(), dirB=randomUUID(), taskA=randomUUID(), taskB=randomUUID();
  const taskScope={kind:'task' as const,taskId:taskA}, projectScope={kind:'project' as const,projectId:projectB};
  try {
    db=openDbClient(join(base,'userData','test.sqlite'));
    const migrations=runBundledMigrations(db.sqlite);
    expect(migrations).toHaveLength(56);
    const now=Date.now();
    db.db.insert(projects).values([{id:projectA,name:'A081 synthetic P1',createdAt:now,updatedAt:now},{id:projectB,name:'A081 synthetic P2',createdAt:now,updatedAt:now}]).run();
    db.db.insert(projectDirs).values([{id:dirA,projectId:projectA,path:sourceA,label:'Own A only',createdAt:now,updatedAt:now},{id:dirB,projectId:projectB,path:sourceB,label:'Own B only',createdAt:now,updatedAt:now}]).run();
    db.db.insert(tasks).values([{id:taskA,projectId:projectA,dirId:dirA,cwd:cwdA,runner:'codex',title:'Offline ordinary A only',createdAt:now,updatedAt:now},{id:taskB,projectId:projectB,dirId:dirB,cwd:cwdB,runner:'codex',title:'Offline ordinary B only',createdAt:now,updatedAt:now}]).run();
    const before=snapshot(db);raw.initialDb=before;raw.migrations=migrations;raw.fixtureIds={owner,projectA,projectB,dirA,dirB,taskA,taskB};
    const resolver=new FileSourceResolver(db.db), roots=new FileRootsService(resolver,broker);
    files=new FileService(roots,broker,new FileRecoveryStore(broker,join(base,'userData'),resolver));
    const s=files;
    const sourcesA=resolver.sources(taskScope);
    expect(sourcesA.map(v=>[v.kind,v.id,v.path,v.projectId])).toEqual([['task-cwd',taskA,cwdA,projectA],['project-directory',dirA,sourceA,projectA]]);
    const gotRootsA=await s.openScope(owner,taskScope);
    expect(gotRootsA.unavailable).toEqual([]);
    expect(gotRootsA.roots).toHaveLength(2);
    const rootA=gotRootsA.roots.find(v=>v.source==='task-cwd'&&v.sourceId===taskA);
    expect(rootA).toBeDefined();expect(rootA!.path).toBe(cwdA);expect(rootA!.canonicalPath).toBe(cwdA);
    expect(rootA!.identity).toEqual({device:physical(cwdA).dev,inode:physical(cwdA).ino});
    const listing=await s.list(owner,{lease:rootA!.lease,generation:rootA!.generation,relativePath:''});
    expect(listing.map(v=>v.name)).toEqual(['ordinary.txt']);
    const docA=await s.open(owner,{lease:rootA!.lease,generation:rootA!.generation,relativePath:'ordinary.txt'});
    expect(docA.absolutePath).toBe(fileA);
    const initial=await s.read(owner,docA.ref);
    expect(sha(Buffer.from(initial.base64,'base64'))).toBe(sha(expectedA));
    expect(initial.document.revision.hash).toBe(sha(expectedA));
    expect(initial.document.revision.inode).toBe(physical(fileA).ino);
    expect(initial.document.revision.device).toBe(physical(fileA).dev);
    steps.push({id:'A081-I/S-original-task-source',pass:true,sourcesA,roots:gotRootsA,doc:initial.document,physical:physical(fileA),hash:sha(expectedA)});

    // Standard owner-level POSIX mode change on our own generated file only.
    const originalMode=statSync(fileA).mode & 0o7777;
    try {
      chmodSync(fileA,0);
      const deniedMode=physical(fileA);
      expect(deniedMode.mode).toBe('0000');
      expect(deniedMode.uid).toBe(process.getuid?.());
      expect(deniedMode.ino).toBe(initial.document.revision.inode);
      let osError:unknown=undefined; let localFd: number | undefined;
      try { localFd=openSync(fileA,'r'); } catch(e) { osError=e; } finally { if(localFd!==undefined) closeSync(localFd); }
      expect(localFd).toBeUndefined();
      expect(serializedError(osError).code).toBe('EACCES');
      const callAt=broker.calls.length;
      const productError=await rejection(()=>s.read(owner,docA.ref),'PERMISSION');
      const deniedCalls=broker.calls.slice(callAt);
      const actualDenied=deniedCalls.filter(v=>v.operation==='read'&&v.rootPath===cwdA&&v.relativePath==='ordinary.txt');
      expect(actualDenied).toHaveLength(1);
      expect(actualDenied[0]).toMatchObject({outcome:'error',error:{code:'PERMISSION'},activeProcessesAfter:0});
      expect(actualDenied[0]).not.toHaveProperty('returnedBytesSha256');
      expect(broker.activeProcesses).toBe(0);
      steps.push({id:'A081-S-ordinary-real-OS-permission-denied',pass:true,physical:deniedMode,osError:serializedError(osError),productError,nativeCall:actualDenied[0],ref:docA.ref});
    } finally { chmodSync(fileA,originalMode); }
    const restored=await s.read(owner,docA.ref);
    expect(physical(fileA).mode).toBe('0600');
    expect(physical(fileA).ino).toBe(initial.document.revision.inode);
    expect(restored.document.ref).toEqual(docA.ref);
    expect(restored.document.revision.inode).toBe(initial.document.revision.inode);
    expect(restored.document.revision.hash).toBe(sha(expectedA));
    expect(sha(Buffer.from(restored.base64,'base64'))).toBe(sha(expectedA));
    expect(sha(readFileSync(fileA))).toBe(sha(expectedA));
    steps.push({id:'A081-S-original-readable-by-real-permission-restoration',pass:true,physical:physical(fileA),doc:restored.document,hash:sha(expectedA)});

    s.closeScope(owner,taskScope);
    let callAt=broker.calls.length;
    const oldDenied=await rejection(()=>s.read(owner,docA.ref),'UNTRUSTED');
    expect(broker.calls.slice(callAt)).toEqual([]);
    const gotRootsB=await s.openScope(owner,projectScope);
    expect(gotRootsB.unavailable).toEqual([]);
    expect(gotRootsB.roots).toHaveLength(1);
    const rootB=gotRootsB.roots[0];
    expect(rootB.sourceId).toBe(dirB);
    expect(rootB.canonicalPath).toBe(sourceB);
    const docB=await s.open(owner,{lease:rootB.lease,generation:rootB.generation,relativePath:'ordinary.txt'});
    const readB=await s.read(owner,docB.ref);
    expect(readB.document.absolutePath).toBe(fileB);
    expect(readB.document.revision.hash).toBe(sha(expectedB));
    expect(readB.document.revision.inode).toBe(physical(fileB).ino);
    expect(sha(expectedB)).not.toBe(sha(expectedA));
    expect(readB.document.revision.inode).not.toBe(initial.document.revision.inode);
    expect(sha(Buffer.from(readB.base64,'base64'))).toBe(sha(expectedB));
    callAt=broker.calls.length;
    const oldWhileB=await rejection(()=>s.read(owner,docA.ref),'UNTRUSTED');
    expect(broker.calls.slice(callAt)).toEqual([]);
    steps.push({id:'A081-I/S-close-original-ordinary-grant-open-legitimate-B',pass:true,oldDenied,oldWhileB,nativeOldRefCalls:0,root:rootB,doc:readB.document,physical:physical(fileB),hash:sha(expectedB)});

    s.closeScope(owner,projectScope);
    const freshA=await s.openScope(owner,taskScope);
    expect(freshA.unavailable).toEqual([]);
    const freshRoot=freshA.roots.find(v=>v.source==='task-cwd'&&v.sourceId===taskA)!;
    expect(freshRoot.canonicalPath).toBe(cwdA);expect(freshRoot.lease).not.toBe(rootA!.lease);
    const freshDoc=await s.open(owner,{lease:freshRoot.lease,generation:freshRoot.generation,relativePath:'ordinary.txt'});
    const freshRead=await s.read(owner,freshDoc.ref);
    expect(freshDoc.ref.id).not.toBe(docA.ref.id);
    expect(freshRead.document.revision.inode).toBe(initial.document.revision.inode);
    expect(freshRead.document.revision.device).toBe(initial.document.revision.device);
    expect(freshRead.document.revision.hash).toBe(sha(expectedA));
    expect(sha(Buffer.from(freshRead.base64,'base64'))).toBe(sha(expectedA));
    callAt=broker.calls.length;
    const stillOld=await rejection(()=>s.read(owner,docA.ref),'UNTRUSTED');
    expect(broker.calls.slice(callAt)).toEqual([]);
    steps.push({id:'A081-I/S-reopen-original-source-new-grant-only',pass:true,staleDenied:stillOld,oldNativeCalls:0,root:freshRoot,doc:freshRead.document,hash:sha(expectedA),physical:physical(fileA)});
    const after=snapshot(db);
    expect(after).toEqual(before);
    expect(sha(readFileSync(fileA))).toBe(sha(expectedA)); expect(sha(readFileSync(fileB))).toBe(sha(expectedB));
    raw.finalDb=after;raw.noBusinessRowChange=true;raw.finalA=physical(fileA);raw.finalB=physical(fileB);raw.finalShaA=sha(readFileSync(fileA));raw.finalShaB=sha(readFileSync(fileB));
    raw.assertionsComplete=true;
  } catch(e) { raw.failure=serializedError(e); throw e; }
  finally {
    try {
      if ((statSync(fileA).mode & 0o7777)!==0o600) chmodSync(fileA,0o600);
      files?.closeOwner(owner);
      if(files) await files.watcher.dispose();
      raw.cleanup = {activeBeforeDispose:broker.activeProcesses,watcherCounts:files?.watcher.resourceCounts};
      expect(broker.activeProcesses).toBe(0);
      broker.dispose();
      expect(broker.activeProcesses).toBe(0);
      db?.close();
      raw.cleanupComplete=true;
      raw.finalPhysicalAfterCleanup={A:physical(fileA),B:physical(fileB)};
    } finally {
      raw.nativeCalls=broker.calls; raw.endedAt=new Date().toISOString();
      writeFileSync(evidence,JSON.stringify(raw,null,2)+'\n',{mode:0o600});
    }
  }
},30000);
