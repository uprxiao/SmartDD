import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {basename,dirname,join} from 'node:path';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

const exec=promisify(execFile);
export const helperRoot=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(helperRoot,'/private/tmp/willyou-a058-post-continue.i5j9tg6f');
export const originalRuntime='/private/tmp/willyou-a071-f3-start.5ceuwt4k/owned-node-a058';
const stageFile='/private/tmp/willyou-a071-f3-start.5ceuwt4k/live-evidence/selected-terminal.json';
const bundle='/private/tmp/willyou-supplement-package.ms1rdqtf/package/mac-arm64/WillYou.app';
const appImage=join(bundle,'Contents/MacOS/WillYou');
const packageVerification='4a34db24111c4549aaafddef66b1901b7fee56c8bab22a4a71b75b0a2b34562b';
const appImageHash='09a4588230d7f674d17e3381478020fce7b7eea337826658e98857e7f2b5ebaa';
const appAsarHash='91a4a0a4260785f1afeea37c5f2522e6555027beb1a2ee98aa4506047b8c73ac';
const phase='a058-f3-final-cleanup';
const validId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const born=/^darwin-proc-v1:[1-9][0-9]*:[0-9]{1,6}$/;
const digest=/^[a-f0-9]{64}$/;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export function fileIdentity(path,directory=false){
  assert.equal(realpathSync(path),path);
  const stat=lstatSync(path,{bigint:true});
  assert(directory?stat.isDirectory():stat.isFile());
  assert.equal(stat.uid,BigInt(process.getuid()));
  return {device:String(stat.dev),inode:String(stat.ino)};
}

export function roster(tasks,allowed){
  assert(Array.isArray(tasks)&&allowed instanceof Set);
  const busy=tasks.filter(task=>['working','waiting'].includes(task.status));
  const ids=busy.map(task=>task.taskId).sort();
  assert(ids.length<=16&&new Set(ids).size===ids.length&&ids.every(id=>validId.test(id)&&allowed.has(id)),
    'A working or waiting task is outside the exact original F3 Work roster');
  return ids;
}
export function verifyPair(quit,agentQuota){
  assert.equal(quit.phase,phase);
  assert.equal(quit.caseId,'M17-A058');
  assert.equal(quit.nonce,agentQuota.nonce);
  assert.equal(quit.pid,agentQuota.pid);
  assert.equal(quit.birth,agentQuota.birth);
  assert.equal(quit.expectedAgents,agentQuota.expectedAgents);
  assert.equal(quit.callCount,1);
  assert([0,1].includes(quit.foregroundRequests));
  assert(Number.isSafeInteger(quit.stableMilliseconds)&&quit.stableMilliseconds>=3000&&quit.stableMilliseconds<=18000);
  assert.equal(quit.axResult,0);
}
export async function confirmOriginalCut(cut,{acknowledged,expectedExitOwner}){
  assert.equal(acknowledged,true);
  assert.deepEqual(cut.owner,expectedExitOwner);
  assert(cut.expectedTaskIds?.length&&digest.test(cut.beforeExitSha256));
  assert.deepEqual(fileIdentity(cut.dbFile),cut.snapshotDataIdentity);
  const helper=join(helperRoot,'confirm-final');
  fileIdentity(helper);
  assert.equal(hash(readFileSync(helper)),cut.nativeSeal.binarySha256);
  const t={schema:1,caseId:'M17-A058',phase,nonce:randomUUID(),controllerPid:process.pid,pid:cut.owner.pid,birth:cut.owner.startedAt,
    executable:appImage,executableSha256:appImageHash,asarSha256:appAsarHash,manifestSha256:packageVerification,userData:cut.userData,
    databaseIdentity:cut.snapshotDataIdentity,userDataIdentity:fileIdentity(cut.userData,true),beforeExitSha256:cut.beforeExitSha256,
    expectedAgents:cut.expectedTaskIds.length,expectedTaskIds:cut.expectedTaskIds,quitAcknowledged:true,issuedAtMs:Date.now()};
  const ticket=join(helperRoot,'quit-approved-'+t.nonce+'.json');
  writeFileSync(ticket,JSON.stringify(t,null,2)+'\n',{mode:0o600,flag:'wx'});
  const receiptPath=join(helperRoot,'quit-native-'+t.nonce+'.json');
  let stdout;
  try{
    ({stdout}=await exec(helper,['--confirm',ticket],{timeout:21200,encoding:'utf8',maxBuffer:16*1024}));
    const result=JSON.parse(stdout);
    verifyPair(result,t);
    writeFileSync(receiptPath,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
    return {...result,ticketSha256:hash(readFileSync(ticket)),receiptPath};
  }catch(error){
    const failure={status:'stopped-or-result-unknown',nonce:t.nonce,pid:t.pid,code:error.code??null,
      signal:error.signal??null,stderr:String(error.stderr??error.message).slice(0,600),rawOutput:String(error.stdout??stdout??'').slice(0,600)};
    writeFileSync(receiptPath,JSON.stringify(failure,null,2)+'\n',{mode:0o600,flag:'wx'});
    throw Error('Exact original native quit confirmation did not yield a positive receipt. No retry or fallback. See '+basename(receiptPath));
  }
}
