import {createHash,randomUUID} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,mkdirSync,openSync,readFileSync,readdirSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {basename,dirname,isAbsolute,join,resolve} from 'node:path';
import type Database from 'better-sqlite3';
import {z} from 'zod';
import type {BotMethodRegistryInfo} from '@shared/managed-capabilities';
import {botSeedId} from './seed-id';
import rawManifest from '@root/resources/bot-methods/manifest.json';

const sha=(body:Buffer|string)=>createHash('sha256').update(body).digest('hex');
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const fileName=z.enum(['SKILL.md','CHECKS.md','NOTICE.json','LICENSE']);
const manifest=z.object({schema:z.literal(1),source:z.string().min(1),methods:z.array(z.object({
  key:z.string().regex(/^[a-z][a-z0-9-]{0,100}$/),version:z.string().regex(/^\d+\.\d+\.\d+$/),source:z.string().min(1),sourceCommit:z.string().nullable(),
  license:z.string().min(1),packageDigest:digest,files:z.partialRecord(fileName,digest),
}).strict()).length(27)}).strict().parse(rawManifest);
const contents=import.meta.glob('@root/resources/bot-methods/*/{SKILL.md,CHECKS.md,NOTICE.json,LICENSE}',{query:'?raw',import:'default',eager:true}) as Record<string,string>;
type Entry=typeof manifest.methods[number];
type PackageFile={name:z.infer<typeof fileName>;sha256:string;bytes:Buffer};
export type OfficialMethodInstallationResult={id:string;key:string;packageDigest:string;available:boolean;reason:string|null};
export interface PreparedOfficialMethodInstallation {
  readonly capabilityIds:ReadonlySet<string>;
  publish(requireComplete:boolean):OfficialMethodInstallationResult[];
}
type RegistryRow=Record<string,unknown>&{source_scope:string;kind:string;runner:string;source_path:string;version:string|null;project_root:string|null;auto_approve:number};
const unverifiedPackageIssues=JSON.stringify(['bot_package_unverified']);
const ordered=(files:Record<string,string>)=>Object.fromEntries(Object.entries(files).sort(([a],[b])=>a<b?-1:a>b?1:0));
const packageDigest=(files:Record<string,string>)=>sha(JSON.stringify(ordered(files)));
export const officialMethodId=(key:string)=>botSeedId('official-method',key);
const methods=new Map(manifest.methods.map(e=>[officialMethodId(e.key),e]));
if(methods.size!==27)throw new Error('官方方法目录的稳定 ID 不唯一');
for(const e of methods.values()){
  if(!e.files['SKILL.md']||!e.files['CHECKS.md']||!e.files['NOTICE.json']||e.sourceCommit&&!e.files.LICENSE||
     packageDigest(e.files)!==e.packageDigest)throw new Error('官方方法包清单不完整：'+e.key);
}
const requiredRoot=(path:string)=>{
  const stat=lstatSync(path);
  if(!stat.isDirectory()||stat.isSymbolicLink()||realpathSync(path)!==path)throw new Error('官方方法包不是原受管目录');
};
const existing=(path:string)=>{try{lstatSync(path);return true;}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return false;throw error;}};
function openFile(path:string,name:PackageFile['name']):PackageFile{
  const prior=lstatSync(path);
  if(!prior.isFile()||prior.isSymbolicLink()||prior.nlink!==1||prior.size>1024*1024)throw new Error('官方方法包含非普通文档或链接');
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const live=fstatSync(fd);
    if(!live.isFile()||live.nlink!==1||live.dev!==prior.dev||live.ino!==prior.ino||live.size!==prior.size)throw new Error('官方方法原文件发生变化');
    const bytes=readFileSync(fd);
    if(bytes.length!==live.size||bytes.length===0||bytes.length>1024*1024||!Buffer.from(bytes.toString('utf8'),'utf8').equals(bytes))throw new Error('官方方法文档不是完整 UTF-8 正文');
    return {name,sha256:sha(bytes),bytes};
  }finally{closeSync(fd);}
}
function exactTree(root:string,expectedDigest:string){
  requiredRoot(root);const names=readdirSync(root).sort();
  if(names.length<3||names.length>4||!names.includes('SKILL.md')||!names.includes('CHECKS.md')||!names.includes('NOTICE.json'))throw new Error('官方方法包缺必要文件或包含非批准的附属内容');
  const files=names.map(n=>openFile(join(root,n),fileName.parse(n))),hashes=Object.fromEntries(files.map(f=>[f.name,f.sha256]));
  if(packageDigest(hashes)!==expectedDigest)throw new Error('官方方法完整包摘要不符');
  return files;
}
function bundledFile(e:Entry,name:string){
  const found=Object.entries(contents).filter(([path])=>path.endsWith('/bot-methods/'+e.key+'/'+name));
  if(found.length!==1||sha(found[0][1])!==e.files[name as PackageFile['name']])throw new Error('官方冻结方法源缺失或摘要不符：'+e.key+'/'+name);
  return found[0][1];
}

/** A product package is not a grant or proof of native loading. The registry
 * stores one stable identity; complete immutable versions live outside every
 * ordinary CLI/project skill-discovery root, without links or scripts. */
export class OfficialBotMethods{
  private readonly root:string;
  constructor(private readonly db:Database.Database,private readonly userData:string){
    if(!isAbsolute(userData))throw new Error('官方方法需实际用户数据根');
    this.root=join(resolve(userData),'bot-methods');
  }
  officialId(key:string){const id=officialMethodId(key);if(!methods.has(id))throw new Error('非官方方法逻辑键');return id;}
  owns(id:string){return methods.has(id);}
  private physicalRoot(create=false){
    const parent=realpathSync(this.userData),root=join(parent,basename(this.root));
    if(create)mkdirSync(root,{recursive:true,mode:0o700});
    requiredRoot(root);return root;
  }
  private locate(key:string,hash:string,create=false){
    digest.parse(hash);const keyDir=join(this.physicalRoot(create),key);
    if(create)mkdirSync(keyDir,{recursive:true,mode:0o700});
    requiredRoot(keyDir);return join(keyDir,hash);
  }
  private materialize(e:Entry){
    const path=this.locate(e.key,e.packageDigest,true);
    if(existing(path)){exactTree(path,e.packageDigest);return path;}
    const staging=join(dirname(path),'.install-'+randomUUID());
    mkdirSync(staging,{mode:0o700});
    try{
      for(const name of Object.keys(e.files))writeFileSync(join(staging,name),bundledFile(e,name),{flag:'wx',mode:0o400});
      exactTree(staging,e.packageDigest);
      if(!existing(path))renameSync(staging,path); // never replace an already-present immutable version
      exactTree(path,e.packageDigest);return path;
    }finally{if(existing(staging))rmSync(staging,{recursive:true,force:true});}
  }
  private registryRow(id:string){
    const row=this.db.prepare('SELECT * FROM capability_registry WHERE id=?').get(id) as RegistryRow|undefined;
    if(row&&(row.source_scope!=='bot-method'||row.kind!=='skill'||row.runner!=='codex'||row.project_root!==null||row.auto_approve!==0))
      throw new Error('官方方法稳定 ID 与其他 Registry 来源或权限冲突');
    return row;
  }
  /** Materialize immutable bytes first; publish the Registry pointers only
   * inside the same transaction as the official role and team revisions. */
  prepareInstallation():PreparedOfficialMethodInstallation{
    if(this.db.inTransaction)throw Error('官方方法预备必须在独立事务前');
    const prior=new Map([...methods.keys()].map(id=>[id,this.registryRow(id)]));
    const root=join(realpathSync(this.userData),basename(this.root));
    const result=[...methods].map(([id,e])=>{
      let present=false,path=join(root,e.key,e.packageDigest),reason:string|null=null;
      try{path=this.materialize(e);present=true;}catch(error){reason=error instanceof Error?error.message:'官方方法包不可用';}
      return {id,e,path,present,reason};
    });
    const advancesInstalledDistribution=[...prior.values()].some(Boolean)&&result.some(x=>{
      const old=prior.get(x.id);
      return !old||old.source_path!==join(x.path,'SKILL.md')||old.version!==x.e.version;
    });
    return {capabilityIds:new Set(methods.keys()),publish:(requireComplete)=>{
      if(!this.db.inTransaction)throw Error('官方方法登记必须与原版本事务一起提交');
      const verified=result.map(x=>{
        if(JSON.stringify(this.registryRow(x.id))!==JSON.stringify(prior.get(x.id)))throw Error('官方方法 Registry 原位置或权限已变化');
        if(!x.present)return x;
        try{
          const path=this.locate(x.e.key,x.e.packageDigest);
          if(path!==x.path)throw Error('官方方法包原物理位置已变化');
          exactTree(path,x.e.packageDigest);
          return x;
        }catch(error){
          return {...x,present:false,reason:error instanceof Error?error.message:'官方方法包不可用'};
        }
      });
      if((requireComplete||advancesInstalledDistribution)&&verified.some(x=>!x.present))
        throw Error('官方方法升级缺完整包，保留原登记和模板版本：'+verified.filter(x=>!x.present).map(x=>x.e.key).join('、'));
      const put=this.db.prepare(`INSERT INTO capability_registry(id,kind,name,runner,source_path,source_scope,project_root,source_label,version,validity,issues,managed,enabled,auto_approve,present,discovered_at,scanned_at)
        VALUES(?,'skill',?,'codex',?,'bot-method',NULL,?,?,?, ?,1,1,0,?,?,?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,source_path=excluded.source_path,source_label=excluded.source_label,version=excluded.version,
        validity=excluded.validity,issues=excluded.issues,present=excluded.present,scanned_at=excluded.scanned_at WHERE capability_registry.source_scope='bot-method'`);
      const now=Date.now();
      for(const x of verified)if(put.run(x.id,x.e.key,join(x.path,'SKILL.md'),'WillYou 官方方法 · '+x.e.source,x.e.version,x.present?'valid':'invalid',
        x.reason?unverifiedPackageIssues:'[]',x.present?1:0,now,now).changes!==1)throw new Error('官方方法 Registry 写入竞争');
      return verified.map(x=>({id:x.id,key:x.e.key,packageDigest:x.e.packageDigest,available:x.present,reason:x.reason}));
    }};
  }
  install(){
    const prepared=this.prepareInstallation();
    return this.db.transaction(()=>prepared.publish(false)).immediate();
  }
  /** Current registry proof, not a statement that a specific driver consumed a
   * Skill. Re-hash all files; never trust a stale DB present flag. */
  status(id:string):BotMethodRegistryInfo|null{
    const e=methods.get(id);if(!e)return null;
    const base={key:e.key,packageDigest:e.packageDigest,version:e.version,source:e.source,sourceCommit:e.sourceCommit,license:e.license,files:ordered(e.files)};
    try{this.read(id,e.packageDigest,false);return {...base,available:true,reason:null};}
    catch(error){return {...base,available:false,reason:error instanceof Error?error.message:'官方方法包未核'};}
  }
  /** An already-frozen plan may access that exact old package digest from the
   * immutable store; callers must supply the actual accepted plan identity.
   * No native placement or execution is performed by this method. */
  read(id:string,expectedDigest:string,allowFrozen:boolean){
    return this.readRegisteredPackage(id,expectedDigest,allowFrozen);
  }
  /** Repair only the verified registration of a package restored to its
   * exact frozen bytes. The caller commits this with the original Work decision. */
  recheckFrozenRegistration(id:string,expectedDigest:string){
    if(!this.db.inTransaction)throw Error('必需方法重新登记须与原 Work 处置同事务');
    return this.readRegisteredPackage(id,expectedDigest,true,true);
  }
  private readRegisteredPackage(id:string,expectedDigest:string,allowFrozen:boolean,recheck=false){
    const e=methods.get(id);if(!e)throw new Error('当前方法不是受准官方来源');
    digest.parse(expectedDigest);
    if(!allowFrozen&&expectedDigest!==e.packageDigest)throw new Error('当前 Registry 完整包版本不符');
    const current=this.registryRow(id);
    if(!current||current.managed!==1||current.enabled!==1)
      throw new Error('当前官方方法 Registry 引用不可用');
    const path=this.locate(e.key,expectedDigest);
    if(expectedDigest===e.packageDigest&&(current.source_path!==join(path,'SKILL.md')||current.version!==e.version))
      throw new Error('当前官方方法版本或登记路径尚未提交');
    const registrationUnavailable=expectedDigest===e.packageDigest&&(current.present!==1||current.validity!=='valid');
    if(registrationUnavailable&&(!recheck||current.present!==0||current.validity!=='invalid'||current.issues!==unverifiedPackageIssues))
      throw Error('当前官方方法登记不可用，需完整包校验后重新登记');
    const files=exactTree(path,expectedDigest);
    const notice=z.object({methodKey:z.string(),version:z.string(),runtimeDependencies:z.array(z.never()),executableFiles:z.array(z.never())}).passthrough().parse(JSON.parse(files.find(f=>f.name==='NOTICE.json')!.bytes.toString('utf8')));
    if(notice.methodKey!==e.key||expectedDigest===e.packageDigest&&notice.version!==e.version)throw new Error('官方方法身份与实际包版本不符');
    if(registrationUnavailable){
      const updated=this.db.prepare(`UPDATE capability_registry SET validity='valid',issues='[]',present=1,scanned_at=?
        WHERE id=? AND source_scope='bot-method' AND source_path=? AND version=? AND managed=1 AND enabled=1 AND auto_approve=0
        AND present=0 AND validity='invalid' AND issues=?`).run(Date.now(),id,current.source_path,current.version,unverifiedPackageIssues);
      if(updated.changes!==1)throw Error('官方方法原登记已变化');
    }
    return {id,key:e.key,version:notice.version,packageDigest:expectedDigest,root:path,files};
  }
}
