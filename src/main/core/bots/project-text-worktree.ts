import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {isAbsolute,join,relative} from 'node:path';
import {z} from 'zod';
import {botDigestSchema} from '@shared/bot-config';
import {botCanonicalDigest} from './content-store';
import {BotProjectSnapshotInputs,projectSnapshotFilePathSchema,projectSnapshotReadGrantSchema,projectTextWorktreePolicyId} from './project-snapshot-inputs';
export {projectTextWorktreePolicyId,projectTextWorktreeAccess} from './project-snapshot-inputs';

// A write grant is a separate host fact. A project-source read grant alone
// must never be accepted as permission to construct a writable candidate.
const oid=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const path=z.string().regex(/^[A-Za-z0-9_./-]+$/).pipe(projectSnapshotFilePathSchema);
export const projectTextWriteGrantSchema=z.object({
  policy:z.literal(projectTextWorktreePolicyId),snapshot:projectSnapshotReadGrantSchema,nodeKey:z.string().min(1).max(256),
  writePaths:z.array(path).min(1).max(32).refine(p=>new Set(p).size===p.length,'原写入路径重复'),
}).strict();
export type ProjectTextWriteGrant=z.infer<typeof projectTextWriteGrantSchema>;
const edit=z.object({path,expectedDigest:botDigestSchema,text:z.string().max(512*1024)}).strict().refine(e=>{
  const bytes=Buffer.from(e.text,'utf8');return bytes.length<=512*1024&&!e.text.includes('\0')&&bytes.toString('utf8')===e.text;
},'只支持有界完整 UTF8 文本替换');
export const projectTextEditsSchema=z.array(edit).min(1).max(32).refine(e=>new Set(e.map(v=>v.path)).size===e.length,'原编辑路径重复');
const root=z.object({path:z.string(),device:z.string(),inode:z.string()}).strict();
export const projectTextCandidatePhysicalSchema=z.object({worktree:root,checkoutAuthority:root}).strict();
export type ProjectTextCandidatePhysical=z.infer<typeof projectTextCandidatePhysicalSchema>;
export const projectTextEditIntentSchema=z.array(z.object({path,expectedDigest:botDigestSchema,digest:botDigestSchema,bytes:z.number().int().nonnegative().max(512*1024)}).strict()).min(1).max(32)
  .refine(e=>new Set(e.map(v=>v.path)).size===e.length,'原编辑路径重复');
export function projectTextEditIntent(raw:unknown){
  return projectTextEditIntentSchema.parse(projectTextEditsSchema.parse(raw).map(e=>({path:e.path,expectedDigest:e.expectedDigest,digest:sha(Buffer.from(e.text,'utf8')),bytes:Buffer.byteLength(e.text,'utf8')})))
    .sort((a,b)=>a.path.localeCompare(b.path));
}
const editFact=z.object({path,oldBlob:oid,oldDigest:botDigestSchema,blob:oid,digest:botDigestSchema,bytes:z.number().int().nonnegative().max(512*1024)}).strict();
export const projectTextCandidateSchema=z.object({
  intentId:z.string().uuid(),grantDigest:botDigestSchema,projectRoot:root,worktree:root,checkoutAuthority:root,branch:z.string(),
  baseCommit:oid,commit:oid,edits:z.array(editFact).min(1).max(32),treeDigest:botDigestSchema,
}).strict();
export type ProjectTextCandidate=z.infer<typeof projectTextCandidateSchema>;
type GitEntry={path:string;mode:'100644'|'100755';blob:string;size:number};
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const equal=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const absent=(p:string)=>{try{lstatSync(p);return false;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return true;throw e;}};
const physical=(p:string)=>{
  const actual=realpathSync(p),s=lstatSync(p,{bigint:true});
  if(actual!==p||!s.isDirectory()||s.isSymbolicLink())throw Error('原实际目录物理身份变化');
  return {path:p,device:String(s.dev),inode:String(s.ino)};
};
const within=(parent:string,child:string)=>{const r=relative(parent,child);return r===''||!isAbsolute(r)&&r!=='..'&&!r.startsWith('../');};
// Git opens the null character device read/write. It is not a persistent
// file-write grant. No other write destination or network action is added.
export const PROJECT_TEXT_CHECKOUT_PROFILE='(version 1)\n(allow default)\n(deny network*)\n(deny file-write* (require-all (require-not (subpath (param "PROJECT_ROOT"))) (require-not (subpath (param "RECOVERY_ROOT"))) (require-not (literal "/dev/null"))))\n';

/**
 * Bounded local Git candidate primitive. It is intentionally not a model
 * tool: the caller must have a separately verified write grant and a durable
 * original effect intent before invoking create(). No raw native commands,
 * shell, network, hooks, dependency installation, user working-tree writes,
 * push or merge are performed. An interrupted/occupied intent is never
 * reconstructed by issuing a second write operation.
 */
export class BotProjectTextWorktree{
  constructor(private readonly candidateRoot:string,private readonly snapshots=new BotProjectSnapshotInputs(),private readonly git='/usr/bin/git'){}
  private run(cwd:string,args:string[],input?:Buffer,maxBuffer=2*1024*1024,confined?:{worktree:string;authority:string}){
    try{
      const command=['-C',cwd,'-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','core.attributesFile=/dev/null','-c','protocol.allow=never','--no-pager',...args];
      if(confined&&(process.platform!=='darwin'||!lstatSync('/dev/null').isCharacterDevice()||realpathSync('/dev/null')!=='/dev/null'))throw Error('当前平台未核候选 checkout 写入隔离');
      return execFileSync(confined?'/usr/bin/sandbox-exec':this.git,confined?['-D','PROJECT_ROOT='+confined.worktree,'-D','RECOVERY_ROOT='+confined.authority,'-p',PROJECT_TEXT_CHECKOUT_PROFILE,this.git,...command]:command,{
        env:{PATH:'/usr/bin:/bin',LANG:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',
          GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_ATTR_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_AUTHOR_NAME:'WillYou managed workspace',GIT_AUTHOR_EMAIL:'managed-workspace@willyou.invalid',
          GIT_COMMITTER_NAME:'WillYou managed workspace',GIT_COMMITTER_EMAIL:'managed-workspace@willyou.invalid'},
        input,encoding:'buffer',maxBuffer,timeout:12000,stdio:[input?'pipe':'ignore','pipe','pipe'],
      });
    }catch{throw Error('原有界本地 Git 操作未获确切回执：'+(args.find(s=>!s.startsWith('--git-dir=')&&!s.startsWith('--work-tree='))??'git')+(confined?'（系统写入隔离）':''));}
  }
  private text(cwd:string,...args:string[]){return this.run(cwd,args).toString('utf8').trim();}
  private branch(intentId:string){return 'willyou-managed-'+z.string().uuid().parse(intentId).replaceAll('-','');}
  private candidatePath(intentId:string){return join(this.candidateRoot,z.string().uuid().parse(intentId));}
  private checkoutPath(intentId:string){return this.candidatePath(intentId)+'.checkout';}
  private privateRoot(){
    const p=physical(this.candidateRoot);if(lstatSync(p.path).mode&0o077)throw Error('候选工作副本登记根不具独立私有权限');return p;
  }
  // This first policy rejects repositories requiring filters, external
  // helpers, config includes, exotic storage or unproved checkout behavior.
  private config(grant:ProjectTextWriteGrant){
    const dir=grant.snapshot.repository.gitDir.path,config=join(dir,'config'),s=lstatSync(config);
    if(!s.isFile()||s.isSymbolicLink()||realpathSync(config)!==config||s.size>128*1024||
      !absent(join(dir,'info','attributes'))||!absent(join(dir,'config.worktree')))throw Error('原 Git 配置或属性不属于安全文本候选范围');
    const bytes=this.run(grant.snapshot.root.path,['config','--no-includes','--file',config,'--null','--list']),value=bytes.toString('utf8');
    if(!Buffer.from(value).equals(bytes)||!value.endsWith('\0'))throw Error('原 Git 本地配置字节不可核');
    const entries=value.slice(0,-1).split('\0');
    for(const entry of entries){
      const split=entry.indexOf('\n');if(split<1)throw Error('原 Git 配置项不可核');
      const key=entry.slice(0,split).toLowerCase(),val=entry.slice(split+1);
      const basic=/^core\.(repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks)$/.test(key);
      const inert=/^user\.(name|email)$/.test(key)||/^remote\.[a-z0-9_.-]+\.(url|fetch)$/.test(key)||/^branch\.[a-z0-9_./-]+\.(remote|merge)$/.test(key);
      if(!basic&&!inert||basic&&key==='core.bare'&&val!=='false'||basic&&key==='core.repositoryformatversion'&&val!=='0'||
        val.includes('\0')||/[\r\n]/.test(val))throw Error('原 Git 配置含未核候选工作副本行为：'+key);
    }
    return sha(readFileSync(config));
  }
  private tree(cwd:string,commit:string):GitEntry[]{
    oid.parse(commit);
    const bytes=this.run(cwd,['ls-tree','-r','-z','--full-tree',commit],undefined,1024*1024),body=bytes.toString('utf8');
    if(!Buffer.from(body).equals(bytes)||!body.endsWith('\0'))throw Error('原提交树路径字节不可核');
    const rows=body.slice(0,-1).split('\0'),names=new Set<string>(),sizes=new Map<string,number>();let total=0;
    if(!rows.length||rows.length>256)throw Error('原文本候选工作副本文件数超限');
    return rows.map(row=>{
      const match=/^(100644|100755) blob ([a-f0-9]{40}(?:[a-f0-9]{24})?)\t([^\0]+)$/.exec(row);
      if(!match)throw Error('原提交树含非普通文件或子模块，当前候选策略不予创建');
      const p=path.parse(match[3]),key=p.normalize('NFKC').toLowerCase(),leaf=p.split('/').at(-1)!.toLowerCase();
      if(names.has(key)||['.gitattributes','.gitmodules','.lfsconfig'].includes(leaf))throw Error('原提交树含未证路径冲突或 checkout 属性');
      for(const prior of names)if(prior.startsWith(key+'/')||key.startsWith(prior+'/'))throw Error('原提交树具有不兼容目录路径');
      names.add(key);const blob=oid.parse(match[2]);
      let size=sizes.get(blob);if(size===undefined){
        const actual=this.text(cwd,'cat-file','-s',blob);
        if(!/^\d+$/.test(actual)||Number(actual)>512*1024)throw Error('原候选树含超限对象');
        size=Number(actual);sizes.set(blob,size);
      }
      total+=size;if(total>8*1024*1024)throw Error('原文本候选树总大小超限');
      return {path:p,mode:match[1] as GitEntry['mode'],blob,size};
    });
  }
  private scope(raw:ProjectTextWriteGrant){
    const grant=projectTextWriteGrantSchema.parse(raw),base=grant.snapshot.root.path,home=this.privateRoot();
    if(within(base,home.path)||within(home.path,base))throw Error('候选工作副本与原项目物理根不能相互包含');
    if(!equal(physical(base),grant.snapshot.root)||grant.snapshot.repository.gitDir.path!==join(base,'.git')||
      grant.snapshot.repository.objects.path!==join(base,'.git','objects')||!equal(physical(grant.snapshot.repository.gitDir.path),grant.snapshot.repository.gitDir)||
      !equal(physical(grant.snapshot.repository.objects.path),grant.snapshot.repository.objects))throw Error('原项目冻结仓库物理根不可核');
    const config=this.config(grant);
    const approved=this.snapshots.inputs(grant.snapshot,grant.nodeKey,grant.writePaths);
    if(!equal(physical(base),grant.snapshot.root))throw Error('原项目根不是冻结写入授权');
    const entries=this.tree(base,grant.snapshot.commit);
    for(const file of approved)if(!entries.some(e=>e.path===file.path&&e.blob===file.blob))throw Error('原写入文件和冻结提交树不符');
    return {grant,home,config,approved,entries};
  }
  private worktree(raw:ProjectTextWriteGrant,intentId:string){
    const grant=projectTextWriteGrantSchema.parse(raw),p=physical(this.candidatePath(intentId)),home=this.privateRoot();
    if(!within(home.path,p.path)||lstatSync(p.path).mode&0o077||
      realpathSync(this.text(p.path,'rev-parse','--show-toplevel'))!==p.path||
      realpathSync(this.text(p.path,'rev-parse','--path-format=absolute','--git-common-dir'))!==grant.snapshot.repository.gitDir.path||
      this.text(p.path,'symbolic-ref','--quiet','HEAD')!=='refs/heads/'+this.branch(intentId))throw Error('实际独立候选工作副本的登记、身份或权限不可核');
    return p;
  }
  private checkoutAuthority(grant:ProjectTextWriteGrant,intentId:string){
    const p=physical(this.checkoutPath(intentId)),s=lstatSync(p.path),config=join(p.path,'config'),alternates=join(p.path,'objects','info','alternates');
    if(s.mode&0o077||physical(join(p.path,'objects')).path!==join(p.path,'objects')||physical(join(p.path,'objects','info')).path!==join(p.path,'objects','info')||
      !lstatSync(config).isFile()||lstatSync(config).isSymbolicLink()||realpathSync(config)!==config||
      !lstatSync(alternates).isFile()||lstatSync(alternates).isSymbolicLink()||realpathSync(alternates)!==alternates||
      readFileSync(alternates,'utf8')!==grant.snapshot.repository.objects.path+'\n'||!absent(join(p.path,'info','attributes'))||!absent(join(p.path,'config.worktree')))
      throw Error('独立 checkout 权威配置、对象来源或物理身份不可核');
    const configLines=this.run(p.path,['config','--no-includes','--file',config,'--null','--list']).toString('utf8').split('\0').filter(Boolean);
    if(configLines.some(line=>!/^core\.(repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks)\n(?:0|true|false)$/.test(line))||
      !configLines.includes('core.bare\ntrue'))throw Error('独立 checkout 权威含非固定本地配置');
    return p;
  }
  private index(cwd:string,args:string[]=[]){
    const bytes=this.run(cwd,[...args,'ls-files','-s','-z'],undefined,1024*1024),body=bytes.toString('utf8');
    if(!Buffer.from(body).equals(bytes)||!body.endsWith('\0'))throw Error('实际候选索引不可核');
    return body.slice(0,-1).split('\0').map(row=>{
      const match=/^(100644|100755) ([a-f0-9]{40}(?:[a-f0-9]{24})?) 0\t([^\0]+)$/.exec(row);
      if(!match)throw Error('实际候选索引含非正常文件状态');
      return {mode:match[1],blob:oid.parse(match[2]),path:path.parse(match[3])};
    }).sort((a,b)=>a.path.localeCompare(b.path));
  }
  private verifyFiles(p:string,entries:GitEntry[]){
    const expected=new Map(entries.map(e=>[e.path,e])),found=new Set<string>();let visited=0;
    const walk=(relativePath:string)=>{
      const dir=relativePath?join(p,relativePath):p;
      if(realpathSync(dir)!==dir||!lstatSync(dir).isDirectory())throw Error('候选实际目录身份已变化');
      for(const leaf of readdirSync(dir)){
        if(++visited>1024)throw Error('候选工作文件或未登记目录超出边界');
        const key=relativePath?relativePath+'/'+leaf:leaf,file=join(p,key),s=lstatSync(file);
        if(s.isSymbolicLink()||realpathSync(file)!==file)throw Error('候选工作副本含未核链接');
        if(key==='.git'){if(!s.isFile())throw Error('候选 Git 登记文件不可核');continue;}
        if(s.isDirectory()){
          if(!entries.some(e=>e.path.startsWith(key+'/')))throw Error('候选工作副本存在未登记目录');
          walk(key);continue;
        }
        const e=expected.get(key);
        if(!s.isFile()||!e||s.size!==e.size||Boolean(s.mode&0o111)!==(e.mode==='100755'))throw Error('候选实际工作文件与封存记录不符');
        const original=this.run(p,['cat-file','blob',e.blob],undefined,512*1024+1);
        if(!readFileSync(file).equals(original))throw Error('候选实际工作文件字节与封存 Git 对象不符');
        found.add(key);
      }
    };
    walk('');
    if(found.size!==expected.size)throw Error('候选实际工作文件缺少已封存文件');
  }
  /** Read-only preflight, not a grant or a Work/attempt receipt. */
  inspect(raw:ProjectTextWriteGrant,edits:unknown){
    const s=this.scope(raw),changes=projectTextEditsSchema.parse(edits).map(e=>{
      const original=s.approved.find(a=>a.path===e.path),bytes=Buffer.from(e.text,'utf8');
      if(!original||original.digest!==e.expectedDigest||sha(bytes)===original.digest)throw Error('原获准写入路径、原字节摘要或变更内容不符');
      return {path:e.path,oldBlob:original.blob,oldDigest:original.digest,mode:s.entries.find(t=>t.path===e.path)!.mode,bytes,digest:sha(bytes)};
    }).sort((a,b)=>a.path.localeCompare(b.path));
    return {...s,changes};
  }
  create(raw:ProjectTextWriteGrant,intent:string,edits:unknown,beforeEffect:()=>void,onPhysical?:(facts:ProjectTextCandidatePhysical)=>void){
    const intentId=z.string().uuid().parse(intent),s=this.inspect(raw,edits),base=s.grant.snapshot.root.path,target=this.candidatePath(intentId),branch=this.branch(intentId);
    const checkout=this.checkoutPath(intentId);
    if(process.platform!=='darwin'||s.grant.snapshot.commit.length!==40||/[\r\n]/.test(s.grant.snapshot.repository.objects.path))throw Error('当前原仓库/平台尚未核实际安全 checkout');
    if(!absent(target)||!absent(checkout)||this.text(base,'for-each-ref','--format=%(refname)','refs/heads/'+branch))throw Error('原候选意图路径或分支已存在，只核原收据，不重复写入');
    const headBefore=oid.parse(this.text(base,'rev-parse','--verify','HEAD^{commit}'));
    const gate=()=>{
      beforeEffect();
      if(!equal(this.privateRoot(),s.home)||!equal(physical(base),s.grant.snapshot.root)||this.config(s.grant)!==s.config)throw Error('原候选授权目录或 Git 配置已变化');
    };
    gate();this.run(base,['worktree','add','--no-checkout','-b',branch,'--',target,s.grant.snapshot.commit]);
    if(realpathSync(target)!==target||lstatSync(target).isSymbolicLink())throw Error('新增实际工作副本身份不可核');
    chmodSync(target,0o700);const original=this.worktree(s.grant,intentId);
    const workGate=()=>{gate();if(!equal(this.worktree(s.grant,intentId),original))throw Error('原候选工作副本物理身份已变化');};
    workGate();this.run(target,['read-tree',s.grant.snapshot.commit]);
    const facts=s.changes.map(e=>{
      workGate();const blob=oid.parse(this.run(target,['hash-object','-w','--no-filters','--stdin'],e.bytes).toString('utf8').trim());
      workGate();this.run(target,['update-index','--cacheinfo',e.mode+','+blob+','+e.path]);
      return {path:e.path,oldBlob:e.oldBlob,oldDigest:e.oldDigest,blob,digest:e.digest,bytes:e.bytes.length};
    });
    workGate();const tree=oid.parse(this.text(target,'write-tree'));
    // Repository configuration is mutable and can name checkout filters.
    // Use a distinct host-owned, empty Git configuration and exact tree
    // objects for the checkout; never run the original repo's filters.
    workGate();mkdirSync(checkout,{mode:0o700});this.run(checkout,['init','--bare','--template=','-q']);
    workGate();writeFileSync(join(checkout,'objects','info','alternates'),s.grant.snapshot.repository.objects.path+'\n',{flag:'wx',mode:0o600});
    const authority=this.checkoutAuthority(s.grant,intentId);
    workGate();onPhysical?.({worktree:original,checkoutAuthority:authority});
    const checkoutGate=()=>{workGate();if(!equal(authority,this.checkoutAuthority(s.grant,intentId)))throw Error('独立 checkout 权威身份变化');};
    const isolated=['--git-dir='+checkout,'--work-tree='+target];
    checkoutGate();this.run(checkout,[...isolated,'read-tree',tree]);
    checkoutGate();this.run(checkout,[...isolated,'checkout-index','--all'],undefined,2*1024*1024,{worktree:target,authority:checkout});
    workGate();const commit=oid.parse(this.text(target,'commit-tree',tree,'-p',s.grant.snapshot.commit,'-m','WillYou managed text candidate','-m','WillYou-Intent: '+intentId));
    workGate();this.run(target,['update-ref','refs/heads/'+branch,commit,s.grant.snapshot.commit]);
    if(this.text(base,'rev-parse','--verify','HEAD^{commit}')!==headBefore)throw Error('原项目 HEAD 在构建候选期间变化，保留原候选待核');
    const candidate=projectTextCandidateSchema.parse({intentId,grantDigest:botCanonicalDigest(s.grant),projectRoot:s.grant.snapshot.root,worktree:original,checkoutAuthority:authority,branch,
      baseCommit:s.grant.snapshot.commit,commit,edits:facts,treeDigest:botCanonicalDigest(this.tree(target,commit))});
    return this.verify(s.grant,candidate);
  }
  /** Re-check a known candidate only; never executes the original write. */
  verify(raw:ProjectTextWriteGrant,receipt:unknown){
    const s=this.scope(raw),r=projectTextCandidateSchema.parse(receipt),p=this.worktree(s.grant,r.intentId);
    const authority=this.checkoutAuthority(s.grant,r.intentId),isolated=['--git-dir='+authority.path,'--work-tree='+p.path];
    if(r.grantDigest!==botCanonicalDigest(s.grant)||!equal(r.projectRoot,s.grant.snapshot.root)||!equal(r.worktree,p)||r.branch!==this.branch(r.intentId)||
      !equal(r.checkoutAuthority,authority)||
      r.baseCommit!==s.grant.snapshot.commit||this.text(p.path,'rev-parse','--verify','HEAD^{commit}')!==r.commit||
      this.text(p.path,'show','-s','--no-show-signature','--format=%P',r.commit)!==r.baseCommit||
      this.text(p.path,'show','-s','--no-show-signature','--format=%B',r.commit).split('\n').filter(x=>x==='WillYou-Intent: '+r.intentId).length!==1)
      throw Error('候选物理工作副本、原提交父版本或实际干净收据不可核');
    const actual=this.tree(p.path,r.commit);
    if(r.treeDigest!==botCanonicalDigest(actual))throw Error('候选实际提交树摘要不符');
    const expected=actual.map(({path,blob,mode})=>({path,blob,mode})).sort((a,b)=>a.path.localeCompare(b.path));
    if(!equal(this.index(p.path),expected)||!equal(this.index(authority.path,isolated),expected))
      throw Error('实际候选索引或工作文件与封存提交不符');
    // Verify actual bytes and identities without asking the mutable local
    // repository to run status/clean conversion filters.
    this.verifyFiles(p.path,actual);
    const changes=this.run(p.path,['diff-tree','--no-commit-id','--no-ext-diff','--name-only','--no-renames','-r','-z',r.baseCommit,r.commit]).toString('utf8').split('\0').filter(Boolean).sort();
    if(!equal(changes,r.edits.map(e=>e.path).sort())||new Set(r.edits.map(e=>e.path)).size!==r.edits.length)throw Error('候选实际变更路径不是原申报写入清单');
    for(const e of r.edits){
      const original=s.approved.find(a=>a.path===e.path),old=s.entries.find(a=>a.path===e.path),now=actual.find(a=>a.path===e.path);
      if(!original||!old||!now||original.blob!==e.oldBlob||original.digest!==e.oldDigest||old.mode!==now.mode||now.blob!==e.blob||
        sha(this.run(p.path,['cat-file','blob',e.blob],undefined,512*1024+1))!==e.digest||now.size!==e.bytes)throw Error('候选实际文件、原输入或新字节摘要不符');
    }
    return r;
  }
  /** Observe a possibly completed original intent after response loss. The
   * already recorded physical identities and exact new text hashes are
   * mandatory; no path adoption, checkout, ref update or other new effect. */
  observe(raw:ProjectTextWriteGrant,intent:string,recordedPhysical:unknown,rawEdits:unknown){
    const s=this.scope(raw),intentId=z.string().uuid().parse(intent),original=projectTextCandidatePhysicalSchema.parse(recordedPhysical);
    const p=this.worktree(s.grant,intentId),authority=this.checkoutAuthority(s.grant,intentId),edits=projectTextEditIntentSchema.parse(rawEdits);
    if(!equal(p,original.worktree)||!equal(authority,original.checkoutAuthority))throw Error('原候选意图已登记物理身份不符');
    const commit=oid.parse(this.text(p.path,'rev-parse','--verify','HEAD^{commit}')),tree=this.tree(p.path,commit);
    const facts=edits.map(e=>{
      const source=s.approved.find(a=>a.path===e.path),now=tree.find(a=>a.path===e.path);
      if(!source||source.digest!==e.expectedDigest||!now||now.size!==e.bytes||e.expectedDigest===e.digest||
        sha(this.run(p.path,['cat-file','blob',now.blob],undefined,512*1024+1))!==e.digest)throw Error('原候选意图精确新旧字节仍待核实');
      return {path:e.path,oldBlob:source.blob,oldDigest:source.digest,blob:now.blob,digest:e.digest,bytes:e.bytes};
    });
    return this.verify(s.grant,{intentId,grantDigest:botCanonicalDigest(s.grant),projectRoot:s.grant.snapshot.root,worktree:p,checkoutAuthority:authority,branch:this.branch(intentId),
      baseCommit:s.grant.snapshot.commit,commit,edits:facts,treeDigest:botCanonicalDigest(tree)});
  }
}
