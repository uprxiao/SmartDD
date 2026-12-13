import {execFileSync} from 'node:child_process';
import {lstatSync,mkdirSync,mkdtempSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {assertBundledSoftwareNode,probeBundledSoftwareNode} from './software-node-runtime';
import {assessSoftwareVerificationCases,nodeVerificationCasesSchema,runApprovedNodeVerification,softwareVerificationCaseResultSchema,softwareVerificationEnvironmentReceipt} from './software-test-runner';
import release from '../../../../resources/software-verification/node-release.json';

const origin=realpathSync(process.env.TMPDIR!);
it('runs committed bytes, records actual TCP denial and removes only the private snapshot',async()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'software-snapshot-')));
  expect(root.startsWith(origin+'/')).toBe(true);
  const repository=join(root,'project'),verification=join(root,'verification'),entry='control.mjs';
  const resources=process.env.WY_PACKAGE_RESOURCES!,node=join(resources,'software-node/arm64/node');
  const runtime={node,executableDigest:release.darwin.arm64.executableSha256,libraries:[]};
  assertBundledSoftwareNode(resources,runtime);
  try{
    mkdirSync(repository,{mode:0o700});mkdirSync(verification,{mode:0o700});
    const env={PATH:'/usr/bin:/bin',HOME:root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',
      GIT_ALLOW_PROTOCOL:'',GIT_AUTHOR_NAME:'Software verifier fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',
      GIT_COMMITTER_NAME:'Software verifier fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'};
    const git=(...args:string[])=>execFileSync('/usr/bin/git',args,{cwd:repository,encoding:'utf8',env}).trim();
    git('init','--quiet','--template=','--initial-branch=main');
    writeFileSync(join(repository,entry),[
      "import {createServer} from 'node:net';",
      "if(process.argv[2]==='control'){process.stdout.write('已启动\\n');process.stderr.write('进度\\n');}else{",
      "const server=createServer().once('error',error=>process.stdout.write(error.code+'\\n'));",
      "server.listen({host:'127.0.0.1',port:0},()=>server.close(()=>process.stdout.write('opened\\n')));",
      "}",
    ].join('\n'),{flag:'wx',mode:0o600});
    git('add','--',entry);git('commit','--quiet','-m','Host-local software verification fixture');
    const commit=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}'),physical=lstatSync(repository,{bigint:true});
    const cases=[{id:'offline-control',stdin:'',args:['control'],expectedStdout:'已启动\n',expectedStderr:'进度\n',expectedExitCode:0},
      {id:'denied-listen',stdin:'',args:['listen'],expectedStdout:'EPERM\n',expectedExitCode:0}];
    const ref={cwd:repository,gitDir:join(repository,'.git'),workTree:repository,
      dev:String(physical.dev),ino:String(physical.ino),ref:commit,commit,tree,private:false};
    const recipe={...runtime,entry,cases};
    const accepted=probeBundledSoftwareNode(resources,verification,runtime);
    const sealed=softwareVerificationEnvironmentReceipt(recipe,accepted);
    const drift=softwareVerificationEnvironmentReceipt(recipe,{...accepted,version:'v24.0.0'});
    expect(drift.id).toBe(sealed.id);
    expect(drift.digest).not.toBe(sealed.digest);
    await expect(runApprovedNodeVerification(verification,ref,recipe,AbortSignal.timeout(15000),drift.digest))
      .rejects.toMatchObject({reason:'isolation-not-proven'});
    expect(readdirSync(verification)).toEqual([]);
    const result=await runApprovedNodeVerification(verification,ref,recipe,AbortSignal.timeout(15000),sealed.digest);
    expect(result.environmentDigest).toBe(sealed.digest);
    expect(result.complete).toBe(true);
    expect(result.isolation.tcpLoopbackDenied).toBe(true);
    expect(result.snapshot).toMatchObject({commit,tree});
    expect(result.cases.map(item=>[item.id,item.status,Buffer.from(item.stdout,'base64').toString()])).toEqual([
      ['offline-control','pass','已启动\n'],['denied-listen','pass','EPERM\n'],
    ]);
    expect(assessSoftwareVerificationCases(result.cases.map(item=>softwareVerificationCaseResultSchema.parse(item)),nodeVerificationCasesSchema.parse(cases),result.complete)).toBe('pass');
    expect(git('rev-parse','HEAD')).toBe(commit);expect(git('status','--porcelain')).toBe('');
    expect(readdirSync(verification)).toEqual([]);
    writeFileSync(join(origin,'environment-proof.json'),JSON.stringify({sealed,drift,reason:'isolation-not-proven'},null,2)+'\n',{flag:'wx',mode:0o600});
    writeFileSync(join(origin,'snapshot-proof.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  }finally{rmSync(root,{recursive:true});}
},20000);
