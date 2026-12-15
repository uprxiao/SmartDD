import {createHash} from 'node:crypto';
import {posix} from 'node:path';
import {codexManagedMcpCatalogVersion} from '../agent/codex-managed-mcp-catalog';

interface FixedCandidateInputs {
  platform:NodeJS.Platform;
  arch:string;
  version:string;
  gitExecutable:string;
  codexExecutableDigest:string;
  writerGit:string;
  checkout:string;
  sourceHead:string;
  privateWorkdir?:boolean;
  shell?:'/bin/sh'|'/bin/zsh';
}

export const nativeCommandExecutableDigest='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2';
export const nativeGitAuthorExecutable=Object.freeze({
  path:'/Applications/Xcode.app/Contents/Developer/usr/bin/git',
  digests:Object.freeze([
    '775851091335fd0f0e3eba68e92667b95115208e57ad5ca312936d10edb9ffd3',
    // Xcode 27.3 (27C47), Apple Git-157, arm64.
    '5a2701e55d3e440d1dea1ede8a5444eebdcd238fc620f205fe2b7b43269ddc65',
  ]),
});
const sha=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex');

function pathWord(path:string){
  if(!path.startsWith('/')||/[^A-Za-z0-9_./ -]/u.test(path)||posix.normalize(path)!==path||path.endsWith('/'))
    throw Error('固定 Git 命令需要已核绝对物理路径');
  return path.includes(' ')?'"'+path+'"':path;
}

/** Exact wire and receipt representation observed with this native build.
 * Input, worktree, Git directory and parent come from the host preparation. */
export function fixedCandidateCommand(input:FixedCandidateInputs){
  if(input.platform!=='darwin'||input.arch!=='arm64'||input.version!==codexManagedMcpCatalogVersion||
      input.codexExecutableDigest!==nativeCommandExecutableDigest||input.gitExecutable!==nativeGitAuthorExecutable.path)
    throw Error('当前原生执行器与固定 Git 命令回执不匹配');
  if(!/^[a-f0-9]{40}$/u.test(input.sourceHead))throw Error('固定 Git 命令的原基线不可核');
  const git=pathWord(input.gitExecutable),writer=pathWord(input.writerGit),checkout=pathWord(input.checkout);
  const candidate=pathWord(posix.join(input.writerGit,'willyou-candidate'));
  const worktree=input.privateWorkdir?'':` --work-tree=${checkout}`;
  const launcher=`${git} --no-optional-locks -c core.hooksPath=/dev/null --git-dir=${writer}${worktree}`;
  const cmd=`${launcher} update-ref HEAD "$(cat ${candidate})" ${input.sourceHead} && ${launcher} rev-parse HEAD`;
  // The pinned writer exposes only zsh in its private exec-server environment.
  const shell=input.shell??(input.privateWorkdir?'/bin/zsh':'/bin/sh');
  const nativeCommand=`${shell} -c '${cmd}'`;
  return {toolInput:{cmd,shell,login:false as const,max_output_tokens:1024,...(input.privateWorkdir?{workdir:input.writerGit}:{})},
    expected:{commandDigest:sha(nativeCommand),cwdDigest:sha(input.privateWorkdir?input.writerGit:input.checkout)},nativeCommand,requestScriptDigest:sha(cmd)};
}
