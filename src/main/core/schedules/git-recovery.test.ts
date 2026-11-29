import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {retryScheduledGitPull} from './git-recovery';
import {buildScheduleToolReport} from './run-evidence';

it('only fast-forwards a clean exact repository, refusing dirty, outside or arbitrary commands',async()=>{
  const root=mkdtempSync(join(tmpdir(),'willyou-git-retry-'));
  const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{
    git(root,'init','--bare','upstream.git');
    git(root,'clone','upstream.git','source');const source=join(root,'source');
    const commit=(content:string)=>{writeFileSync(join(source,'fixture.txt'),content);git(source,'add','fixture.txt');git(source,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m',content);git(source,'push');};
    commit('first');const work=join(root,'work');mkdirSync(work);git(work,'clone',join(root,'upstream.git'),'repo');const repo=join(work,'repo');
    commit('second');const signal=new AbortController().signal;
    expect(await retryScheduledGitPull(work,'git -C repo pull --ff-only',signal)).toMatchObject({exitCode:0});
    expect(git(repo,'rev-parse','HEAD')).toBe(git(source,'rev-parse','HEAD'));
    const head=git(repo,'rev-parse','HEAD');commit('third');writeFileSync(join(repo,'local.txt'),'keep');
    expect(await retryScheduledGitPull(work,'git -C repo pull --ff-only',signal)).toMatchObject({skipped:true});
    expect(git(repo,'rev-parse','HEAD')).toBe(head);
    symlinkSync(source,join(work,'outside'));
    for(const cmd of ['git -C outside pull --ff-only','git -C .. pull --ff-only','git -C repo pull --force','git -C repo pull --ff-only; echo unsafe','git pull --ff-only'])expect(await retryScheduledGitPull(work,cmd,signal)).toMatchObject({skipped:true});
  }finally{rmSync(root,{recursive:true,force:true});}
});

it('keeps identical independent calls separate, and attaches retries only to an exact original',()=>{
  const original=(id:string,code:number)=>({itemId:id,taskId:'task',type:'tool_call',ordinal:1,terminal:'completed',payload:{input:{CommandLine:'git pull --ff-only'},output:{exit_code:code,output:'error: curl 18 partial file'}}});
  const a=original('first',1),b=original('other',0);
  expect(buildScheduleToolReport([a,b])).toMatchObject({total:2,succeeded:1,failed:1,entries:[{attempts:1,recoveryEligible:false},{attempts:1,recoveryEligible:false}]});
  const retry={...original('retry',0),payload:{...original('retry',0).payload,hostRecovery:true,recoveryOf:'first'}};
  expect(buildScheduleToolReport([a,retry])).toMatchObject({total:1,succeeded:1,failed:0,entries:[{itemId:'first',attempts:2}]});
});
