import {createHash,randomUUID} from 'node:crypto';
import {closeSync,fsyncSync,linkSync,lstatSync,openSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {requirePrivateDirectory} from '../ai/agent-launch-files';
import {codexWriterEnvironmentsToml,verifyCodexWriterConfiguration} from './codex-managed-writer-policy';
import type {ManagedNativeGitLaunchPolicy} from './managed-work-boundary';

function exists(path:string){
  try{lstatSync(path);return true;}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return false;throw error;}
}

/** A retry can use the same files and native history without replacing a
 * previously approved file. Unexpected contents always stop startup. */
export function materializeCodexWriterConfiguration(userData:string,stateRoot:string,policy:ManagedNativeGitLaunchPolicy){
  const base=realpathSync(userData);
  const {configSha256}=policy.permit.codex;
  if(!/^[a-f0-9]{32}$/u.test(relative(join(base,'agents','codex'),stateRoot))||
    createHash('sha256').update(policy.configToml).digest('hex')!==configSha256)
    throw Error('原作者配置超出私有状态根或摘要不符');
  requirePrivateDirectory(base,stateRoot);
  const assertNoStoredCredentials=()=>{
    if(exists(join(stateRoot,'auth.json')))throw Error('原作者配置含非选定的本机登录凭据');
  };
  assertNoStoredCredentials();
  for(const [name,bytes] of [['config.toml',policy.configToml],['environments.toml',codexWriterEnvironmentsToml]]){
    const target=join(stateRoot,name);
    if(exists(target))continue;
    const temporary=join(stateRoot,'.willyou-'+randomUUID()+'.tmp');
    const fd=openSync(temporary,'wx',0o600);
    try{
      try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}
      try{linkSync(temporary,target);}
      catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
    }finally{unlinkSync(temporary);}
  }
  const assertConfiguration=verifyCodexWriterConfiguration(stateRoot,configSha256);
  return ()=>{assertNoStoredCredentials();assertConfiguration();};
}
