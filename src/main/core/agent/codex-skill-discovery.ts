import { createHash } from 'node:crypto';
import { closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync } from 'node:fs';
import { isAbsolute } from 'node:path';

/** DEV99 actual 0.173.0/darwin-arm64 local skills/list and linked-source
 * discovery/removal. This is deliberately NOT an application adapter grade,
 * native permission, MCP/CLI authorization, or skill consumption proof. */
export const codexSkillDiscoveryBaseline='DEV99-codex-0.173.0-darwin-arm64-skill-list-v1' as const;
export function supportsCodexSkillOnlyDiscovery(version:string|null|undefined,platform=process.platform,arch=process.arch){
  return version==='0.173.0'&&platform==='darwin'&&arch==='arm64';
}
type Selected={id:string;name:string;sourcePath:string};
type Projected={configured:readonly string[];references:readonly {name:string;path:string}[];issues:readonly {id:string;reason:string}[]};
type FileIdentity={canonicalPath:string;device:string;inode:string;bytes:string;digest:string};
export type CodexSkillDiscoveryRef=Readonly<{id:string;name:string;path:string;sourcePath:string}&FileIdentity>;
export type CodexSkillDiscoveryExpectation=Readonly<{baseline:typeof codexSkillDiscoveryBaseline;refs:readonly CodexSkillDiscoveryRef[]}>;
type NativeSkillScope='user'|'repo'|'system'|'admin';
const nativeScope=(scope:unknown):scope is NativeSkillScope=>scope==='user'||scope==='repo'||scope==='system'||scope==='admin';
export type CodexSkillDiscoveryReceipt=Readonly<{baseline:typeof codexSkillDiscoveryBaseline;kind:'listed';cwd:string;refs:readonly (CodexSkillDiscoveryRef&{nativePath:string;nativeScope:NativeSkillScope})[]}>;

function exactFile(path:string):FileIdentity{
  if(!isAbsolute(path)||/[\0\r\n]/.test(path))throw Error('Skill 原文件不是准确绝对路径');
  const canonicalPath=realpathSync(path),before=lstatSync(canonicalPath,{bigint:true});
  if(!before.isFile()||before.isSymbolicLink()||before.size>2n*1024n*1024n)throw Error('Skill 原文件不是可核普通文档');
  const fd=openSync(canonicalPath,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const opened=fstatSync(fd,{bigint:true});
    const sameMetadata=(a:typeof before,b:typeof before)=>a.isFile()&&b.isFile()&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
    if(!sameMetadata(before,opened))throw Error('Skill 原文件在核对时变化');
    const bytes=Buffer.alloc(Number(opened.size));let offset=0;
    while(offset<bytes.length){const n=readSync(fd,bytes,offset,bytes.length-offset,offset);if(!n)throw Error('Skill 原文件在核对时变化');offset+=n;}
    if(readSync(fd,Buffer.alloc(1),0,1,offset)!==0)throw Error('Skill 原文件在核对时变化');
    const after=fstatSync(fd,{bigint:true}),named=lstatSync(canonicalPath,{bigint:true});
    if(!sameMetadata(opened,after)||!sameMetadata(after,named)||BigInt(bytes.length)!==after.size||realpathSync(path)!==canonicalPath)throw Error('Skill 原文件在核对时变化');
    return {canonicalPath,device:String(after.dev),inode:String(after.ino),bytes:String(after.size),digest:createHash('sha256').update(bytes).digest('hex')};
  }finally{closeSync(fd);}
}
const sameFile=(a:FileIdentity,b:FileIdentity)=>a.canonicalPath===b.canonicalPath&&a.device===b.device&&a.inode===b.inode&&a.bytes===b.bytes&&a.digest===b.digest;
const exactClass=(a:Selected,b:CodexSkillDiscoveryRef)=>a.id===b.id&&a.name===b.name&&a.sourcePath===b.sourcePath;

/** Caller supplies the current explicit registry selections and existing
 * owned projection result, never arbitrary model-supplied paths. */
export function freezeCodexSkillDiscovery(selected:readonly Selected[],projection:Projected):CodexSkillDiscoveryExpectation{
  const ids=new Set(selected.map(s=>s.id)),names=new Set(selected.map(s=>s.name));
  if(!selected.length||ids.size!==selected.length||names.size!==selected.length||projection.issues.some(issue=>!projection.configured.includes(issue.id))||
    projection.configured.length!==selected.length||new Set(projection.configured).size!==selected.length||projection.configured.some(id=>!ids.has(id))||
    projection.references.length!==selected.length||new Set(projection.references.map(r=>r.name)).size!==selected.length)
    throw Error('本次已选 Skill 未完成唯一准确的目录投影');
  const refs=selected.map(s=>{
    if(!s.name||s.name.length>200||/[\0\r\n]/.test(s.name))throw Error('Skill 名称不可核');
    const linked=projection.references.find(r=>r.name===s.name);if(!linked)throw Error('所选 Skill 缺少目录投影');
    const source=exactFile(s.sourcePath),target=exactFile(linked.path);
    if(!sameFile(source,target))throw Error('所选 Skill 的实际投影不是原来源');
    return {id:s.id,name:s.name,sourcePath:s.sourcePath,path:linked.path,...source};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {baseline:codexSkillDiscoveryBaseline,refs};
}

function assertFiles(expected:CodexSkillDiscoveryExpectation){
  if(expected.baseline!==codexSkillDiscoveryBaseline||!expected.refs.length)throw Error('无当前 Skill 发现合同');
  for(const ref of expected.refs)if(!sameFile(exactFile(ref.sourcePath),ref)||!sameFile(exactFile(ref.path),ref))throw Error('原 Skill 文件或投影已变化，须重新核对');
}
export function assertCodexSkillDiscoveryCurrent(expected:CodexSkillDiscoveryExpectation,selected:readonly Selected[]){
  if(selected.length!==expected.refs.length||new Set(selected.map(s=>s.id)).size!==selected.length||!expected.refs.every(r=>selected.some(s=>exactClass(s,r))))
    throw Error('所选 Skill 已变化，须重新打开当前任务的原生会话');
  assertFiles(expected);
}

function readCurrentNativeSkillList(cwd:string,listed:unknown){
  const canonicalCwd=realpathSync(cwd),data=(listed as {data?:unknown})?.data;
  if(!Array.isArray(data)||data.length!==1||typeof data[0]?.cwd!=='string'||!isAbsolute(data[0].cwd)||realpathSync(data[0].cwd)!==canonicalCwd||!Array.isArray(data[0]?.skills)||
    !Array.isArray(data[0]?.errors)||data[0].errors.length)
    throw Error('实际原生 Skill 目录返回的项目或结构不符');
  const skills=data[0].skills as {name?:unknown;path?:unknown;enabled?:unknown;scope?:unknown}[];
  if(skills.some(s=>!s||typeof s.name!=='string'||typeof s.path!=='string'||!isAbsolute(s.path)||typeof s.enabled!=='boolean'||!nativeScope(s.scope)))throw Error('实际原生 Skill 目录不完整');
  return {canonicalCwd,skills:skills as {name:string;path:string;enabled:boolean;scope:NativeSkillScope}[]};
}
export function assertCodexNoProjectSkills(cwd:string,listed:unknown){
  if(readCurrentNativeSkillList(cwd,listed).skills.some(s=>s.enabled&&s.scope==='repo'))throw Error('通用任务检测到原生项目 Skill 仍启用');
}

/** The actual app-server reports canonical symlink targets in 0.173.0.
 * Only the exact originally selected, unchanged physical file may satisfy
 * a discovery request. Unrelated native/user skills are not managed by us. */
export function confirmCodexSkillDiscovery(expected:CodexSkillDiscoveryExpectation,cwd:string,listed:unknown,excludeProject=false):CodexSkillDiscoveryReceipt{
  assertFiles(expected);
  const {canonicalCwd,skills}=readCurrentNativeSkillList(cwd,listed);
  if(excludeProject&&skills.some(s=>s.enabled===true&&s.scope==='repo'))throw Error('通用任务检测到原生项目 Skill 仍启用');
  const refs=expected.refs.map(ref=>{
    const found=skills.filter(s=>s?.name===ref.name&&s.enabled===true);
    if(found.length!==1||typeof found[0].path!=='string'||(found[0].path!==ref.path&&found[0].path!==ref.canonicalPath)||!sameFile(exactFile(found[0].path),ref))
      throw Error('已选 Skill 未在实际原生目录唯一发现：'+ref.name);
    return {...ref,nativePath:found[0].path,nativeScope:found[0].scope};
  });
  assertFiles(expected);
  return {baseline:expected.baseline,kind:'listed',cwd:canonicalCwd,refs};
}

export function assertCodexSkillDiscoveryReceipt(expected:CodexSkillDiscoveryExpectation,cwd:string,receipt:CodexSkillDiscoveryReceipt|undefined){
  if(!receipt||receipt.kind!=='listed'||receipt.baseline!==expected.baseline||receipt.cwd!==realpathSync(cwd)||receipt.refs.length!==expected.refs.length)
    throw Error('缺本次实际原生 Skill 目录发现回执');
  for(const [i,ref] of expected.refs.entries()){
    const actual=receipt.refs[i];
    if(!actual||actual.id!==ref.id||actual.name!==ref.name||actual.path!==ref.path||actual.sourcePath!==ref.sourcePath||!sameFile(actual,ref)||
      (actual.nativePath!==ref.path&&actual.nativePath!==ref.canonicalPath)||!nativeScope(actual.nativeScope)||!sameFile(exactFile(actual.nativePath),ref))throw Error('实际原生 Skill 发现回执不属于本次原选择');
  }
  assertFiles(expected);
}
