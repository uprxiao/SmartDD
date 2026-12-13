import {afterEach,describe,expect,it} from 'vitest';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {BotProjectSnapshotInputs} from './project-snapshot-inputs';

const roots:string[]=[];
afterEach(()=>{for(const p of roots.splice(0))rmSync(p,{recursive:true,force:true});});
function fixture(){
  const base=realpathSync(mkdtempSync(join(tmpdir(),'wy-project-snapshot-')));roots.push(base);
  const root=join(base,'repo');mkdirSync(root);mkdirSync(join(root,'src'));
  const git=(...args:string[])=>execFileSync('git',['-C',root,...args],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',LANG:'C',HOME:base,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'},stdio:['ignore','pipe','pipe']}).trim();
  git('init','--initial-branch=main');git('config','user.name','Synthetic fixture');git('config','user.email','fixture@example.test');
  const source='export const add = (a: number, b: number) => a + b;\n// 库存差额：-3 件\n';
  const path='src/[计算] 示例.ts';
  writeFileSync(join(root,path),source);writeFileSync(join(root,'other.txt'),'Other node original');
  writeFileSync(join(root,'.env'),'synthetic private fixture, never offer');
  writeFileSync(join(root,'binary'),Buffer.from([0x00,0xff]));
  writeFileSync(join(root,'empty.ts'),'');
  symlinkSync('other.txt',join(root,'pointer.ts'));
  git('add','--all');git('commit','-m','synthetic committed source');
  const inputs=new BotProjectSnapshotInputs(),head=git('rev-parse','HEAD');
  return {base,root,path,source,git,inputs,head};
}
describe('exact approved local Git source input policy (real isolated repository, no model)',()=>{
  it('freezes the exact committed ordinary file by node; new HEAD and uncommitted work do not substitute the original bytes',()=>{
    const f=fixture(),req=[{nodeKey:'review',paths:[f.path,'empty.ts']},{nodeKey:'other',paths:['other.txt']}];
    const frozen=f.inputs.capture(f.root,req);
    expect(frozen.commit).toBe(f.head);expect(frozen.files).toHaveLength(3);
    const first=f.inputs.inputs(frozen,'review',[f.path,'empty.ts']);
    expect(first.find(x=>x.path===f.path)?.bytes.toString()).toBe(f.source);
    expect(first.find(x=>x.path==='empty.ts')?.bytes.length).toBe(0);
    expect(first.find(x=>x.path===f.path)?.digest).toBe(createHash('sha256').update(f.source).digest('hex'));
    expect(()=>f.inputs.inputs(frozen,'review',['other.txt'])).toThrow('确切项目文件');
    expect(()=>f.inputs.inputs(frozen,'unapproved',[f.path])).toThrow('确切项目文件');
    writeFileSync(join(f.root,f.path),'new committed text');f.git('add','--',f.path);f.git('commit','-m','advance fixture HEAD');
    writeFileSync(join(f.root,f.path),'dirty working tree bytes');
    expect(f.inputs.verifyRequests(frozen,req)).toEqual(frozen);
    expect(f.inputs.inputs(frozen,'review',[f.path,'empty.ts'])).toEqual(first);
    expect(readFileSync(join(f.root,f.path),'utf8')).toBe('dirty working tree bytes');
    expect(f.inputs.capture(f.root,req).commit).not.toBe(frozen.commit);
  });
  it('reads a multi-file approved snapshot in place and validates reused blob bytes per path',()=>{
    const f=fixture();
    const paths=Array.from({length:26},(_,i)=>'src/procedure-'+i+'.txt');
    for(const path of paths)writeFileSync(join(f.root,path),'file #'+path+'\r\n下一行\n');
    const duplicate='src/same bytes.txt';
    writeFileSync(join(f.root,duplicate),readFileSync(join(f.root,paths[0])));
    f.git('add','--','src');f.git('commit','-m','freeze many independent inputs');
    const requested=[...paths,duplicate,'empty.ts'];
    const git=join(f.base,'instrumented-git');
    writeFileSync(git,`#!/bin/sh
printf '%s\\n' "$*" >> "$(dirname "$0")/git-calls"
exec /usr/bin/git "$@"
`,{mode:0o700});
    const inputs=new BotProjectSnapshotInputs(git);
    const frozen=inputs.capture(f.root,[{nodeKey:'one',paths:requested}]);
    const current=inputs.inputs(frozen,'one',requested);
    const commands=readFileSync(join(f.base,'git-calls'),'utf8').split('\n');
    expect(commands.filter(command=>command.includes(' ls-tree '))).toHaveLength(2);
    expect(commands.filter(command=>command.includes(' cat-file '))).toHaveLength(2);
    expect(current).toHaveLength(requested.length);
    for(const item of current){
      expect(item.bytes).toEqual(readFileSync(join(f.root,item.path)));
      expect(item.digest).toBe(createHash('sha256').update(item.bytes).digest('hex'));
    }
    const first=current.find(item=>item.path===paths[0])!,alias=current.find(item=>item.path===duplicate)!;
    expect(alias.blob).toBe(first.blob);
    first.bytes.fill(0);expect(alias.bytes).toEqual(readFileSync(join(f.root,duplicate)));
    const other=current.find(item=>item.path===paths[1])!;
    const altered={...frozen,files:frozen.files.map(a=>a.path===duplicate?{...a,blob:other.blob,digest:other.digest,bytes:other.bytes.length}:a)};
    expect(()=>f.inputs.inputs(altered,'one',requested)).toThrow('文件身份或完整字节不符');
  });
  it('fails closed for untracked/secret/traversal/root/directory/symlink/binary and replaced physical root, without adding permissions',()=>{
    const f=fixture(),r=(path:string)=>[{nodeKey:'one',paths:[path]}];
    const valid=f.inputs.capture(f.root,r(f.path));
    for(const path of ['.','../outside','/tmp/source','.git/config','.env','pointer.ts','binary','src','not-tracked.ts']){
      expect(()=>f.inputs.capture(f.root,r(path))).toThrow();
    }
    expect(()=>f.inputs.capture(join(f.root,'src'),r(f.path))).toThrow('准确登记');
    expect(()=>f.inputs.verifyRequests(valid,r('other.txt'))).toThrow('原已授权');
    expect(()=>f.inputs.inputs({...valid,files:valid.files.map(x=>({...x,digest:'a'.repeat(64)}))},'one',[f.path])).toThrow('完整字节');
    mkdirSync(join(f.root,'.git','objects','info'),{recursive:true});
    writeFileSync(join(f.root,'.git','objects','info','alternates'),join(f.base,'synthetic-only-alternate'));
    expect(()=>f.inputs.verifyRequests(valid,r(f.path))).toThrow();
    rmSync(join(f.root,'.git','objects','info','alternates'));
    expect(f.inputs.inputs(valid,'one',[f.path])[0].bytes.toString()).toBe(f.source);
    renameSync(f.root,f.root+'-original');mkdirSync(f.root);
    expect(()=>f.inputs.inputs(valid,'one',[f.path])).toThrow();
    expect(readFileSync(join(f.root+'-original',f.path),'utf8')).toBe(f.source);
  });
});
