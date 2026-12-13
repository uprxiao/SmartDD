import { createHash } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

/** Managed candidates and their independent verifier must use one local object store. */
export function exactLocalGitObjectStore(commonDirectory:string) {
  const path=join(commonDirectory,'objects'),stat=lstatSync(path,{bigint:true});
  if(!stat.isDirectory()||realpathSync(path)!==path)throw Error('Git 对象库物理身份不可核');
  for(const name of ['alternates','http-alternates']) {
    try { lstatSync(join(path,'info',name)); }
    catch(error) { if((error as NodeJS.ErrnoException).code==='ENOENT')continue;throw error; }
    throw Error('软件 Git 成果需要同一已核本地 Git 对象库');
  }
  return {path,device:String(stat.dev),inode:String(stat.ino)};
}

export function assertGitObjectIdentity(type:'commit'|'tree'|'blob',objectId:string,bytes:Buffer): void {
  const algorithm=objectId.length===64?'sha256':'sha1';
  const actual=createHash(algorithm).update(`${type} ${bytes.length}\0`).update(bytes).digest('hex');
  if(actual!==objectId)throw Error(`原 Git ${type} 标识与完整对象字节不符`);
}
