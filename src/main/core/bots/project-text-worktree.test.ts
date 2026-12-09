import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {afterEach,describe,expect,it} from 'vitest';
import {BotProjectSnapshotInputs} from './project-snapshot-inputs';
import {BotProjectTextWorktree,projectTextWorktreePolicyId,type ProjectTextWriteGrant} from './project-text-worktree';

const roots:string[]=[];
const sha=(text:string)=>createHash('sha256').update(text).digest('hex');
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function fixture(){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'wy-text-worktree-')));roots.push(root);
  const repo=join(root,'project'),home=join(root,'candidates');mkdirSync(repo);mkdirSync(home,{mode:0o700});chmodSync(home,0o700);
  const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['-C',cwd,'-c','core.hooksPath=/dev/null',...args],{
    encoding:'utf8',timeout:8000,env:{PATH:'/usr/bin:/bin',HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'},
  }).trim();
  git(repo,'init','-q');git(repo,'config','user.name','Local candidate fixture');git(repo,'config','user.email','fixture@example.invalid');
  mkdirSync(join(repo,'src'));writeFileSync(join(repo,'src','version.txt'),'version=1\n');writeFileSync(join(repo,'README.md'),'unmodified fixture\n');
  git(repo,'add','--','src/version.txt','README.md');git(repo,'commit','-qm','base');
  const commit=git(repo,'rev-parse','HEAD'),snapshots=new BotProjectSnapshotInputs(),candidate=new BotProjectTextWorktree(home,snapshots);
  const grant=():ProjectTextWriteGrant=>({policy:projectTextWorktreePolicyId,snapshot:snapshots.capture(repo,[{nodeKey:'writer',paths:['src/version.txt']}]),nodeKey:'writer',writePaths:['src/version.txt']});
  const approved=grant(),edits=[{path:'src/version.txt',expectedDigest:sha('version=1\n'),text:'version=2\n'}];
  return {root,repo,home,git,commit,snapshots,candidate,approved,edits,grant};
}

describe('bounded host text candidate primitive (real Git and physical isolated workspace)',()=>{
  it('rejects a read-only grant, unapproved path, changed original digest, duplicate path and cancelled authority before any actual write',()=>{
    const f=fixture(),id=randomUUID();
    expect(()=>f.candidate.inspect(f.approved.snapshot as unknown as ProjectTextWriteGrant,f.edits)).toThrow();
    expect(()=>f.candidate.inspect(f.approved,[{path:'README.md',expectedDigest:sha('unmodified fixture\n'),text:'not allowed'}])).toThrow('原获准写入路径');
    expect(()=>f.candidate.inspect(f.approved,[{...f.edits[0],expectedDigest:'f'.repeat(64)}])).toThrow('原获准写入路径');
    expect(()=>f.candidate.inspect(f.approved,[...f.edits,...f.edits])).toThrow();
    expect(()=>f.candidate.create(f.approved,id,f.edits,()=>{throw Error('original authorization withdrawn');})).toThrow('original authorization withdrawn');
    expect(existsSync(join(f.home,id))).toBe(false);
    expect(f.git(f.repo,'for-each-ref','--format=%(refname)','refs/heads/willyou-managed-')).toBe('');
    expect(f.git(f.repo,'rev-parse','HEAD')).toBe(f.commit);
    expect(f.git(f.repo,'status','--porcelain')).toBe('');
  });
  it('blocks unsupported checkout attributes and nonordinary committed trees before a candidate mutation',()=>{
    const f=fixture();
    writeFileSync(join(f.repo,'.gitattributes'),'*.txt text\n');f.git(f.repo,'add','--','.gitattributes');f.git(f.repo,'commit','-qm','attributes');
    expect(()=>f.candidate.inspect(f.grant(),f.edits)).toThrow('checkout 属性');
    f.git(f.repo,'rm','--','.gitattributes');f.git(f.repo,'commit','-qm','drop attributes');
    f.git(f.repo,'config','core.attributesFile',join(f.root,'fixture-attrs'));
    expect(()=>f.candidate.inspect(f.grant(),f.edits)).toThrow();
    f.git(f.repo,'config','--unset','core.attributesFile');
    symlinkSync('README.md',join(f.repo,'ordinary-link'));f.git(f.repo,'add','--','ordinary-link');f.git(f.repo,'commit','-qm','fixture link');
    expect(()=>f.candidate.inspect(f.grant(),f.edits)).toThrow('非普通文件');
  });
  const actual=process.platform==='darwin'&&process.env.WILLYOU_PROJECT_TEXT_NATIVE==='1'?it:it.skip;
  actual('creates a real linked, clean candidate from the original frozen commit without touching dirty original bytes or moving its HEAD',()=>{
    const f=fixture(),id=randomUUID();
    // A real later commit and dirty original text are NOT candidate inputs.
    writeFileSync(join(f.repo,'README.md'),'later live commit\n');f.git(f.repo,'add','--','README.md');f.git(f.repo,'commit','-qm','later');
    const later=f.git(f.repo,'rev-parse','HEAD');writeFileSync(join(f.repo,'src','version.txt'),'uncommitted version=99\n');
    let authorityChecks=0;
    const r=f.candidate.create(f.approved,id,f.edits,()=>{authorityChecks++;});
    expect(authorityChecks).toBeGreaterThan(5);
    expect(r.baseCommit).toBe(f.commit);expect(r.commit).not.toBe(f.commit);
    expect(f.git(r.worktree.path,'rev-parse','HEAD')).toBe(r.commit);
    expect(f.git(r.worktree.path,'status','--porcelain=v1','--untracked-files=all')).toBe('');
    expect(f.git(r.worktree.path,'rev-parse','--git-common-dir')).not.toBe('');
    expect(f.git(r.worktree.path,'diff-tree','--no-commit-id','--name-only','-r',r.baseCommit,r.commit)).toBe('src/version.txt');
    expect(readFileSync(join(r.worktree.path,'README.md'),'utf8')).toBe('unmodified fixture\n');
    expect(readFileSync(join(r.worktree.path,'src','version.txt'),'utf8')).toBe('version=2\n');
    expect(f.git(f.repo,'rev-parse','HEAD')).toBe(later);
    expect(readFileSync(join(f.repo,'src','version.txt'),'utf8')).toBe('uncommitted version=99\n');
    expect(f.candidate.verify(f.approved,r)).toEqual(r);
    expect(()=>f.candidate.create(f.approved,id,f.edits,()=>{})).toThrow('原候选意图');
    expect(()=>f.candidate.verify(f.approved,{...r,edits:[{...r.edits[0],digest:'a'.repeat(64)}]})).toThrow();
    writeFileSync(join(r.worktree.path,'src','version.txt'),'changed candidate bytes\n');
    expect(()=>f.candidate.verify(f.approved,r)).toThrow();
    expect(f.git(f.repo,'rev-parse','HEAD')).toBe(later);
  },60000);
});
