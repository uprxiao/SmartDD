import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
import {fixedCandidateCommand,nativeGitAuthorExecutable} from './native-git-author-command';

const input={platform:'darwin' as const,arch:'arm64',version:'0.173.0',gitExecutable:nativeGitAuthorExecutable.path,
  codexExecutableDigest:'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2',
  writerGit:'/private/tmp/author fixture/writer.git',checkout:'/private/tmp/checkout fixture',
  sourceHead:'744a6c9660214f6060905c23a4aa0c7d001a1fe7'};

it('keeps the original and Apple Git-157 pins immutable and rejects unregistered digests',()=>{
  const {digests}=nativeGitAuthorExecutable;
  expect(Object.isFrozen(digests)).toBe(true);
  for(const digest of [
    '775851091335fd0f0e3eba68e92667b95115208e57ad5ca312936d10edb9ffd3',
    '5a2701e55d3e440d1dea1ede8a5444eebdcd238fc620f205fe2b7b43269ddc65',
  ]){
    expect(digests).toContain(digest);
    expect(digests).not.toContain(digest.slice(0,-1)+'0');
  }
});

it('binds the pinned native command representation to the private Git directory and old parent',()=>{
  const prefix='/Applications/Xcode.app/Contents/Developer/usr/bin/git --no-optional-locks -c core.hooksPath=/dev/null --git-dir="/private/tmp/author fixture/writer.git" --work-tree="/private/tmp/checkout fixture"';
  const cmd=prefix+' update-ref HEAD "$(cat "/private/tmp/author fixture/writer.git/willyou-candidate")" 744a6c9660214f6060905c23a4aa0c7d001a1fe7 && '+prefix+' rev-parse HEAD';
  const nativeCommand=`/bin/sh -c '${cmd}'`;
  const actual=fixedCandidateCommand(input);
  expect(actual.toolInput).toEqual({cmd,shell:'/bin/sh',login:false,max_output_tokens:1024});
  expect(actual.nativeCommand).toBe(nativeCommand);
  expect(actual.expected.commandDigest).toBe(createHash('sha256').update(nativeCommand).digest('hex'));
  expect(fixedCandidateCommand({...input,sourceHead:'a'.repeat(40)}).expected.commandDigest).not.toBe(actual.expected.commandDigest);
});

it('uses the explicit private working directory for the ref command without traversing the checkout',()=>{
  const actual=fixedCandidateCommand({...input,privateWorkdir:true});
  const legacy=fixedCandidateCommand({...input,privateWorkdir:true,shell:'/bin/sh'});
  expect(actual.toolInput.workdir).toBe(input.writerGit);
  expect(actual.toolInput.shell).toBe('/bin/zsh');
  expect(actual.nativeCommand).toBe(`/bin/zsh -c '${actual.toolInput.cmd}'`);
  expect(actual.toolInput.cmd).not.toContain('--work-tree');
  expect(actual.toolInput.cmd).toContain('--git-dir="'+input.writerGit+'"');
  expect(actual.expected.cwdDigest).toBe(createHash('sha256').update(input.writerGit).digest('hex'));
  expect(actual.expected.commandDigest).not.toBe(fixedCandidateCommand(input).expected.commandDigest);
  expect(legacy.toolInput.cmd).toBe(actual.toolInput.cmd);
  expect(legacy.expected.cwdDigest).toBe(actual.expected.cwdDigest);
  expect(legacy.nativeCommand).toBe(`/bin/sh -c '${actual.toolInput.cmd}'`);
  expect(legacy.expected.commandDigest).not.toBe(actual.expected.commandDigest);
});

it('rejects unverified Git or native executables and nonliteral filesystem inputs',()=>{
  for(const change of [{gitExecutable:'/usr/bin/git'},{gitExecutable:'/tmp/git'},{codexExecutableDigest:'f'.repeat(64)},{version:'0.174.0'},
    {arch:'x64'},{platform:'linux' as const},{writerGit:'/private/tmp/checkout/../writer.git'},
    {checkout:'/private/tmp/not literal\ncheckout'},{checkout:"/private/tmp/checkout's"},{sourceHead:'a'.repeat(64)}])
    expect(()=>fixedCandidateCommand({...input,...change})).toThrow();
});
