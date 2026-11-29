import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {realpathSync,statSync} from 'node:fs';
import {join,sep} from 'node:path';
export const SCHEDULE_GIT_RETRY_LIMIT=2;
export const SCHEDULE_GIT_RETRY_DELAY_MS=60_000;
export type GitRecoveryResult={exitCode:number|null;output:string;uncertain?:boolean;skipped?:boolean};
export type GitRecoveryExecutor=(cwd:string,command:string,signal:AbortSignal)=>Promise<GitRecoveryResult>;
const run=promisify(execFile);
export async function retryScheduledGitPull(cwd:string,command:string,signal:AbortSignal):Promise<GitRecoveryResult>{
  // Only this finite, non-forcing operation is supported; never execute arbitrary
  // model shell text or change the plan's permissions/account.
  const match=/^git(?: -C ([A-Za-z0-9_.-]+))? pull --ff-only$/.exec(command);
  if(!match||match[1]==='..')return{exitCode:null,output:'不是可自动重试的 Git 操作',skipped:true};
  let target:string;
  try{const root=realpathSync(cwd);target=realpathSync(match[1]?join(root,match[1]):root);if(target!==root&&!target.startsWith(root+sep)||!statSync(target).isDirectory())throw Error();}
  catch{return{exitCode:null,output:'原工作目录不可用或超出任务目录',skipped:true};}
  const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'};
  const git=(args:string[],timeout=15_000)=>run('git',['-C',target,...args],{env,signal,timeout,maxBuffer:1024*1024,encoding:'utf8'});
  try{
    const top=(await git(['rev-parse','--show-toplevel'])).stdout.trim();
    if(realpathSync(top)!==target)throw Error();
    if((await git(['status','--porcelain'])).stdout.trim())return{exitCode:null,output:'存在本地修改或未跟踪文件，未做自动重试',skipped:true};
    await git(['rev-parse','--verify','@{upstream}']);
  }catch{return{exitCode:null,output:'无法核对仓库、上游或本地状态，未做自动重试',skipped:true};}
  if(signal.aborted)return{exitCode:null,output:'重试已取消',skipped:true};
  try{const result=await git(['pull','--ff-only'],180_000);return{exitCode:0,output:(result.stdout+'\n'+result.stderr).slice(-64_000)};}
  catch(error){const e=error as {code?:number|string;killed?:boolean;stdout?:string;stderr?:string};const exitCode=typeof e.code==='number'?e.code:null;return{exitCode,output:(String(e.stdout??'')+'\n'+String(e.stderr??'')).slice(-64_000)||'Git 重试未正常结束',...(exitCode===null||e.killed||signal.aborted?{uncertain:true}:{})};}
}
