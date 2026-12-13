import {lstatSync} from 'node:fs';
import {basename,join,relative} from 'node:path';
import {botProjectRelativePathSchema} from '@shared/bot-plan';
import {exactWorkspaceDirectory,workspacePathsOverlap} from '../agent/registered-workspace-cleanup';
import {codexWriterConfigurationToml,codexWriterEnvironmentsToml,codexWriterFilesystemDefaults,exactCodexWriterPath} from '../agent/codex-managed-writer-policy';
import type {NativeGitAuthorPermit} from '../agent/driver';
import {botCanonicalDigest} from './content-store';
import {nativeGitAuthorExecutable} from './native-git-author-command';

interface AuthorPolicyInput {
  workspaceId:string;
  checkout:string;
  writerGit:string;
  sharedGit:string;
  readRoots:readonly string[];
  writeRoots:readonly string[];
  receiptDigest:string;
  commandDigest:string;
  softwareNode?:string;
}

type Filesystem=NonNullable<NativeGitAuthorPermit['codex']>['filesystem'];

function checkedRoot(path:string){
  if(!exactCodexWriterPath(path))throw Error('原 Git 作者权限需要准确的物理目录');
  return exactWorkspaceDirectory(path).path;
}

function checkedProjectPath(checkout:string,requested:string){
  if(requested==='.')return checkout;
  const path=botProjectRelativePathSchema.parse(requested),segments=path.split('/');
  if(segments.some(segment=>['.git','.codex','.agents'].includes(segment.toLowerCase())))
    throw Error('作者权限不得直接授权 Git 或原生配置路径');
  const target=join(checkout,path);
  if(!exactCodexWriterPath(target)||relative(checkout,target)!==path)throw Error('作者权限路径不是准确的项目相对路径');
  // A writer may create a new file. Any existing component still has to
  // belong to this checkout and use the literal path declared by the plan.
  let at=checkout;
  for(const [index,segment] of segments.entries()){
    at=join(at,segment);
    try{
      const stat=lstatSync(at);
      if(stat.isSymbolicLink()||(!stat.isDirectory()&&(index<segments.length-1||!stat.isFile())))
        throw Error('作者权限路径包含链接或非普通文件');
    }catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')break;throw error;}
  }
  return target;
}

/** Compile the exact named filesystem policy for one prepared Git author.
 * The caller supplies only the physical roots and paths read from host receipts. */
export function projectNativeGitAuthorPolicy(input:AuthorPolicyInput){
  const checkout=checkedRoot(input.checkout),writer=checkedRoot(input.writerGit),shared=checkedRoot(input.sharedGit);
  if(workspacePathsOverlap(checkout,writer)||workspacePathsOverlap(checkout,shared)||workspacePathsOverlap(writer,shared))
    throw Error('作者工作副本、私有 Git 和共享 Git 必须属于不同物理目录');
  if(!input.workspaceId||!input.writeRoots.length||
      ![input.receiptDigest,input.commandDigest].every(digest=>/^[a-f0-9]{64}$/u.test(digest)))
    throw Error('作者权限缺原工作副本、准备收据、固定命令或写入路径');
  const grants:Record<string,Filesystem[string]>={...codexWriterFilesystemDefaults};
  for(const path of input.readRoots)grants[checkedProjectPath(checkout,path)]='read';
  for(const path of input.writeRoots)grants[checkedProjectPath(checkout,path)]='write';
  // Private Git metadata can record objects, index and refs. It cannot add
  // an alternate, install hooks or rewrite its trusted local configuration.
  grants[writer]='write';
  grants[nativeGitAuthorExecutable.path]='read';
  const softwareNode=input.softwareNode;
  if(softwareNode){
    if(!exactCodexWriterPath(softwareNode)||softwareNode.includes(':')||basename(softwareNode)!=='node'||
      [checkout,writer,shared].some(root=>workspacePathsOverlap(root,softwareNode)))
      throw Error('作者验证运行器须为软件包内的独立只读文件');
    grants[softwareNode]='read';
  }
  grants[join(writer,'config')]='read';
  for(const path of [shared,join(checkout,'.git'),join(checkout,'.codex'),join(checkout,'.agents'),
    join(writer,'hooks'),join(writer,'config.lock'),join(writer,'config.worktree'),join(writer,'objects','info','alternates'),
    join(writer,'objects','info','http-alternates')]){
    if(!exactCodexWriterPath(path))throw Error('作者保护路径不是准确的物理路径');
    grants[path]='deny';
  }
  const filesystem:Filesystem=Object.freeze(Object.fromEntries(Object.entries(grants).sort(([a],[b])=>a<b?-1:a>b?1:0)));
  const profile='wy_author_'+botCanonicalDigest({workspaceId:input.workspaceId,receiptDigest:input.receiptDigest,commandDigest:input.commandDigest,filesystem}).slice(0,24);
  return {profile,filesystem,environmentsToml:codexWriterEnvironmentsToml,
    toml:codexWriterConfigurationToml(profile,filesystem)};
}
