import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {runApprovedNodeVerification} from './software-test-runner';
const fixture='/private/tmp/willyou-a041-exact-fixture-gAC8Jo/node-fixture';
const spec=JSON.parse(readFileSync(join(fixture,'result.json'),'utf8'));
const evidence='/private/tmp/willyou-a041-run.NuTGnpmv/evidence';
const root=join(evidence,'private-runs');
mkdirSync(root,{recursive:true,mode:0o700});
const recipe={node:spec.nodePath,executableDigest:spec.nodeExecutableSha256,libraries:JSON.parse(readFileSync(join(evidence,'runtime-libraries.json'),'utf8')),entry:'tally.mjs',requiredFiles:['input.json','rules/limit.txt'],
  cases:[{id:'due-count',stdin:'',args:[],expectedStdout:'{"due_count":3}\n',expectedExitCode:0}]};
const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:{PATH:'/usr/bin:/bin',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'},encoding:'utf8'}).trim();
function snapshot(cwd:string){
  const stat=lstatSync(cwd,{bigint:true}),commit=git(cwd,'rev-parse','HEAD');
  return {cwd,workTree:cwd,gitDir:git(cwd,'rev-parse','--absolute-git-dir'),dev:String(stat.dev),ino:String(stat.ino),ref:commit,commit,tree:git(cwd,'rev-parse','HEAD^{tree}'),private:false};
}
it('runs the actual approved Node recipe under OS isolation using direct committed objects',async()=>{
  const stats=[];
  for(const name of ['pass','fail','blocked','archive-attributes']){
    const cwd=join(fixture,'worktrees',name),ref=snapshot(cwd);
    try{
      const result=await runApprovedNodeVerification(root,ref,recipe,new AbortController().signal);
      stats.push({name,ref,headUnchanged:git(cwd,'rev-parse','HEAD')===ref.commit,worktreeStatus:git(cwd,'status','--porcelain'),result});
    }catch(error){stats.push({name,ref,error:String(error),headUnchanged:git(cwd,'rev-parse','HEAD')===ref.commit,worktreeStatus:git(cwd,'status','--porcelain')});}
  }
  const authorBytes=stats.map(({name,ref})=>{
    const files=spec.cases[name].identity.workingBytes;
    const actual=Object.fromEntries(Object.keys(files).map(path=>[path,createHash('sha256').update(readFileSync(join(ref.cwd,path))).digest('hex')]));
    return {name,before:files,after:actual,unchanged:JSON.stringify(actual)===JSON.stringify(files)};
  });
  expect(authorBytes.every(row=>row.unchanged)).toBe(true);
  writeFileSync(join(evidence,'system-results.json'),JSON.stringify({stats,authorBytes,remainingPrivateRuns:readdirSync(root)},null,2)+'\n',{mode:0o600});
  expect(stats).toMatchObject([{result:{complete:true,runtimeVersion:spec.nodeVersion,isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true},cases:[{status:'pass',exitCode:0}]}},{result:{complete:true,cases:[{status:'fail',exitCode:0}]}},
    {error:expect.stringContaining('必要文件不存在')},{result:{complete:true,runtimeVersion:spec.nodeVersion,isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true},cases:[{status:'pass',exitCode:0}]}}]);
  expect(readdirSync(root)).toEqual([]);
},30000);
