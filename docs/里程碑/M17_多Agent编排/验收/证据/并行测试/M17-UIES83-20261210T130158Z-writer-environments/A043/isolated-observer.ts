import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {botContentRefSchema} from '@shared/bot-config';
import {probePythonContainerEnvironment} from './software-python-container';
import {runApprovedSoftwareVerification,softwareVerificationEnvironmentReceipt,softwareVerificationRecipeSchema} from './software-verification-runtime';

const privateRoot='/private/tmp/willyou-python-observer.QfSR1wdU';
const fixtureRoot='/private/tmp/willyou-a043-current-integrated.LnLcir'; const repo=realpathSync(join(fixtureRoot,'git'));
const readJSON=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

it('replays original D22 AC01–28 twice on one frozen SHA and exposes the original false PASS candidate',async()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'d22-verified-')));
  try {
    const plan=readJSON(join(fixtureRoot,'artifacts','fixture-plan.json'));
    const verification=join(root,'verification');
    mkdirSync(verification,{mode:0o700});
    const git=(...args:string[])=>execFileSync('/usr/bin/git',args,{cwd:repo,env:{PATH:'/usr/bin:/bin',HOME:root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
      GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}});
    const head=git('rev-parse','HEAD').toString();
    const physical=lstatSync(repo,{bigint:true});
    const refFor=({commit,archiveSha256}:{commit:string;archiveSha256:string})=>{
      expect(sha(git('archive','--format=tar',commit))).toBe(archiveSha256);
      return {cwd:repo,gitDir:join(repo,'.git'),workTree:repo,dev:String(physical.dev),ino:String(physical.ino),ref:commit,commit,
        tree:git('rev-parse',commit+'^{tree}').toString().trim(),private:false};
    };
    const source=new Map<string,Buffer>();
    const bundle=(role:string)=>({entry:'entry.py',files:Object.entries(plan.source as Record<string,string>).filter(([relative])=>relative.startsWith(role+'/')).map(([relative,hash])=>{
      const bytes=readFileSync(join(privateRoot,'full-d22-frozen-sources',relative));
      expect(sha(bytes)).toBe(hash);
      const content=botContentRefSchema.parse({id:randomUUID(),digest:hash,bytes:bytes.length});
      source.set(content.id,bytes);
      return {path:relative.slice(role.length+1),content};
    })});
    const bases={runtime:'python-observer',image:'python@sha256:2199a62885a12290dc9c5be3ca0681d367576ab7bf037da120e564723292a2f0',
      entry:'repair/http_api.py',launcher:bundle('launcher'),oracle:bundle('oracle')};
    const good=softwareVerificationRecipeSchema.parse({...bases,cases:plan.cases,runs:2});
    const wrong=softwareVerificationRecipeSchema.parse({...bases,cases:[plan.cases[21]],runs:1});
    const observed=probePythonContainerEnvironment(verification,true);
    const receipt=softwareVerificationEnvironmentReceipt(good,observed);
    const execute=(ref:ReturnType<typeof refFor>,recipe:typeof good)=>
      runApprovedSoftwareVerification(verification,ref,recipe,AbortSignal.timeout(175000),receipt.digest,file=>source.get(file.id)!);
    const passed=await execute(refFor(plan.git.good),good);
    const failed=await execute(refFor(plan.git.bad),wrong);
    writeFileSync(join(fixtureRoot,'artifacts','full-d22-independent-report.json'),JSON.stringify({receipt,originalOracle:plan.originalOracle,fixtureLineage:plan.lineage,treeFiles:plan.historicalGit.good.files,passed,failed},null,2)+'\n',{mode:0o600,flag:'wx'});
    if(!('observation' in passed)||!('observation' in failed))throw Error('missing independent report');
    expect(passed.complete).toBe(true);
    expect(passed.observation.runs.map(run=>run.cases.map(c=>[c.id,c.status]))).toEqual([1,2].map(()=>plan.cases.map((c:{id:string})=>[c.id,'pass'])));
    const negative=JSON.parse(Buffer.from(failed.cases[0].stdout,'base64').toString());
    expect(failed.cases[0].status).toBe('fail');
    expect(negative.http[1].slice(2,5)).toEqual([200,null,false]);
    expect(git('rev-parse','HEAD').toString()).toBe(head);
    expect(readdirSync(verification)).toEqual([]);
  }finally{rmSync(root,{recursive:true});}
},220000);
