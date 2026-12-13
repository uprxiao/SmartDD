import {createHash} from 'node:crypto';
import {posix} from 'node:path';

type VerifiedInputs = {
  platform: NodeJS.Platform;
  arch: string;
  version: string;
  gitExecutable: string;
  codexExecutableDigest: string;
  writerGit: string;
  checkout: string;
  sourceHead: string;
};

const digest=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex');

function fixedPathWord(path:string){
  if(!path.startsWith('/')||/[^A-Za-z0-9_./ -]/.test(path)||posix.normalize(path)!==path||path.endsWith('/'))
    throw new Error('当前固定 Git 命令仅可使用已核绝对路径字形');
  return path.includes(' ')?'"'+path+'"':path;
}

export function fixedCandidateCommand(input:VerifiedInputs){
  if(input.platform!=='darwin'||input.arch!=='arm64'||input.version!=='0.173.0'||
    input.codexExecutableDigest!=='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2')
    throw new Error('未核当前执行器的原生命令字节');
  if(input.sourceHead.length!==40||/[^a-f0-9]/.test(input.sourceHead))
    throw new Error('未核当前真实 Git 基线');
  const git=fixedPathWord(input.gitExecutable);
  const writerGit=fixedPathWord(input.writerGit);
  const checkout=fixedPathWord(input.checkout);
  const candidateFile=fixedPathWord(posix.join(input.writerGit,'willyou-candidate'));
  const launcher=git+' --no-optional-locks -c core.hooksPath=/dev/null --git-dir='+writerGit+' --work-tree='+checkout;
  const cmd=launcher+' update-ref HEAD "$(cat '+candidateFile+')" '+input.sourceHead+' && '+launcher+' rev-parse HEAD';
  const shell='/bin/sh';
  // The pinned native runtime emitted this exact display for the approved
  // shell/command grammar. It is not a builder for arbitrary shell source.
  const nativeCommand=shell+" -c '"+cmd+"'";
  return {toolInput:{cmd,shell,login:false as const,max_output_tokens:1024},
    expected:{commandDigest:digest(nativeCommand),cwdDigest:digest(input.checkout)},
    nativeCommand,requestScriptDigest:digest(cmd)};
}
