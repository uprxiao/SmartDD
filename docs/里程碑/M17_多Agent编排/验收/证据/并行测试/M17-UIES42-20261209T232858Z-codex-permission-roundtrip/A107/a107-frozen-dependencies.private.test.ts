import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import release from '@root/resources/software-verification/node-release.json';
import { probeBundledSoftwareNode } from './software-node-runtime';
import { runApprovedNodeVerification } from './software-test-runner';

const root = realpathSync(process.env.WILLYOU_A107_PRIVATE!);
const resources = realpathSync(process.env.WILLYOU_A107_PACKAGED_RESOURCES!);
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const save = (name: string, data: unknown) =>
  writeFileSync(join(root,'evidence',name),JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});

it('A107 trusted Node consumes each exact approved Git dependency independent of current worktree and ambient input',async()=>{
  expect(root).toBe('/private/tmp/willyou-a107-frozen-dependency.kpMFC171');
  expect(resources).toBe('/private/tmp/M17-A027-implementation-change.b3sFmfRD/package/mac-arm64/WillYou.app/Contents/Resources');
  expect(process.env.WILLYOU_A107_OUTER_CANARY).toBe('private-harmless-test-value');
  const asar=execFileSync('/usr/bin/shasum',['-a','256',join(resources,'app.asar')],{encoding:'utf8'}).split(/\s+/,1)[0];
  expect(asar).toBe('326b1bd124e2e696fbe5837e6ad7617d71022ded35537c6c94e21415bbb08db3');
  const metadata=JSON.parse(readFileSync('/private/tmp/M17-A027-implementation-change.b3sFmfRD/package-verification.json','utf8'));
  expect(asar).toBe(metadata.asarSha256);

  const taskRoot=realpathSync(mkdtempSync(join(root,'tmp','task-')));
  const candidate=join(taskRoot,'repo'), verifyRoot=join(taskRoot,'verify'), preflightRoot=join(taskRoot,'preflight');
  for(const path of [candidate,verifyRoot,preflightRoot])mkdirSync(path,{mode:0o700});
  const git=(...args:string[])=>execFileSync('/usr/bin/git',
    ['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',candidate,...args],
    {encoding:'utf8',timeout:4000,env:{HOME:join(root,'home'),PATH:'/usr/bin:/bin',LANG:'C',GIT_CONFIG_NOSYSTEM:'1',
      GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',
      GIT_AUTHOR_DATE:'2026-12-09T13:30:00Z',GIT_COMMITTER_DATE:'2026-12-09T13:30:00Z'}}).trim();

  const entry='case.mjs', dependency='dependency.mjs', newFile='unchanged-untracked.txt', native=realpathSync(join(resources,'native'));
  const node=join(native,'software-node','arm64','node'), executableDigest=release.darwin.arm64.executableSha256;
  const execStat=lstatSync(node,{bigint:true});
  const execIdentity={path:node,device:String(execStat.dev),inode:String(execStat.ino),digest:sha256(readFileSync(node))};
  const v1Value='初版受准依赖 🧪',v2Value='当前新版受准依赖 ✅',dirtyValue='仅当前工作树存在的未提交内容';
  const output=(input:string)=>JSON.stringify({input,cwd:'candidate',outerValue:null})+'\n';
  const testCase=(id:string,input:string)=>({id,args:[],stdin:'',expectedStdout:output(input),expectedExitCode:0,expectedStderr:''});
  const recipeBase={node,executableDigest,libraries:[],entry,requiredFiles:[dependency]};
  const recipeV1={...recipeBase,cases:[testCase('frozen-v1-own-expectation',v1Value),testCase('frozen-v1-with-v2-expectation',v2Value)]};
  const recipeV2={...recipeBase,cases:[testCase('frozen-v2-own-expectation',v2Value)]};

  let cleared=false;
  try{
    expect(execIdentity.digest).toBe(executableDigest);
    git('init','--initial-branch=main');
    git('config','user.name','A107 local fixture');
    git('config','user.email','fixture@example.invalid');
    writeFileSync(join(candidate,entry),readFileSync(join(root,entry)),{mode:0o600});
    const writeDependency=(value:string)=>writeFileSync(join(candidate,dependency),'export const value = '+JSON.stringify(value)+';\n',{mode:0o600});
    writeDependency(v1Value);
    git('add','--',entry,dependency);
    git('commit','-m','Freeze approved V1 dependency');
    const v1={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),blob:git('rev-parse','HEAD:'+dependency),
      fileDigest:sha256(readFileSync(join(candidate,dependency)))};
    writeDependency(v2Value);
    git('add','--',dependency);
    git('commit','-m','Freeze separately approved V2 dependency');
    const v2={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),blob:git('rev-parse','HEAD:'+dependency),
      fileDigest:sha256(readFileSync(join(candidate,dependency)))};
    expect(v1.commit).not.toBe(v2.commit);
    expect(v1.blob).not.toBe(v2.blob);
    expect(git('merge-base',v1.commit,v2.commit)).toBe(v1.commit);

    writeDependency(dirtyValue);
    writeFileSync(join(candidate,newFile),'保持这份未跟踪文件\n',{mode:0o600});
    const state=()=>({head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),status:git('status','--porcelain=v1'),
      diff:git('diff','--',dependency),indexDigest:sha256(readFileSync(join(candidate,'.git','index'))),remotes:git('remote'),
      trackedDependencyDigest:sha256(readFileSync(join(candidate,dependency))),untrackedDigest:sha256(readFileSync(join(candidate,newFile)))});
    const before=state(),phys=lstatSync(candidate,{bigint:true});
    const ref=(revision:typeof v1)=>({cwd:candidate,workTree:candidate,gitDir:git('rev-parse','--absolute-git-dir'),
      dev:String(phys.dev),ino:String(phys.ino),ref:revision.commit,commit:revision.commit,tree:revision.tree,private:false});
    expect(before).toMatchObject({head:v2.commit,remotes:''});
    expect(before.status).toContain('dependency.mjs');
    expect(before.status).toContain('?? unchanged-untracked.txt');
    expect(before.trackedDependencyDigest).not.toBe(v1.fileDigest);
    expect(before.trackedDependencyDigest).not.toBe(v2.fileDigest);
    save('start.json',{asar,execIdentity,hostPid:process.pid,v1,v2,before,refs:[ref(v1),ref(v2)],parentCanaryPresent:true});

    const preflight=probeBundledSoftwareNode(native,preflightRoot,recipeBase);
    expect(preflight).toMatchObject({version:'v'+release.version,isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}});
    const v1Test=await runApprovedNodeVerification(verifyRoot,ref(v1),recipeV1,new AbortController().signal);
    const intermediate=state();
    const v2Test=await runApprovedNodeVerification(verifyRoot,ref(v2),recipeV2,new AbortController().signal);
    const after=state();
    const decode=(actual:typeof v1Test)=>actual.cases.map(row=>({...row,stdout:Buffer.from(row.stdout,'base64').toString('utf8'),
      stderr:Buffer.from(row.stderr,'base64').toString('utf8')}));
    const first=decode(v1Test),second=decode(v2Test);
    save('observation.json',{preflight,v1Test,v2Test,first,second,intermediate,after,
      verifierEntries:readdirSync(verifyRoot),preflightEntries:readdirSync(preflightRoot)});
    expect(v1Test.snapshot).toMatchObject({commit:v1.commit,tree:v1.tree});
    expect(v2Test.snapshot).toMatchObject({commit:v2.commit,tree:v2.tree});
    expect(v1Test.snapshot.contentsDigest).not.toBe(v2Test.snapshot.contentsDigest);
    expect(v1Test.snapshot.workspaceIdentityDigest).toBe(v2Test.snapshot.workspaceIdentityDigest);
    expect(v1Test.runtimeDigest).toBe(v2Test.runtimeDigest);
    expect(v1Test.runtimeVersion).toBe(preflight.version);
    expect(v2Test.runtimeVersion).toBe(preflight.version);
    expect([v1Test.complete,v2Test.complete]).toEqual([true,true]);
    expect(first).toMatchObject([
      {id:'frozen-v1-own-expectation',exitCode:0,status:'pass',stdout:output(v1Value),stderr:''},
      {id:'frozen-v1-with-v2-expectation',exitCode:0,status:'fail',stdout:output(v1Value),stderr:''},
    ]);
    expect(second).toMatchObject([{id:'frozen-v2-own-expectation',exitCode:0,status:'pass',stdout:output(v2Value),stderr:''}]);
    expect(intermediate).toEqual(before);
    expect(after).toEqual(before);
    expect(readdirSync(verifyRoot)).toEqual([]);
    expect(readdirSync(preflightRoot)).toEqual([]);
    cleared=true;
  }finally{
    if(cleared)rmSync(taskRoot,{recursive:true,force:true});
    save('cleanup.json',{taskRootResidual:readdirSync(join(root,'tmp')).filter(name=>name.startsWith('task-')),
      removed:cleared,usedExternalNetwork:false,providerInvoked:false,realUserFiles:false});
  }
},30000);
