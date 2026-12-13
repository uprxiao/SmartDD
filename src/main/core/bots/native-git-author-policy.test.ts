import {mkdirSync,mkdtempSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parse} from 'smol-toml';
import {afterEach,expect,it} from 'vitest';
import {projectNativeGitAuthorPolicy} from './native-git-author-policy';
import {nativeGitAuthorExecutable} from './native-git-author-command';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});

function fixture(){
  const root=mkdtempSync(join(realpathSync(tmpdir()),'native-author-policy-'));roots.push(root);
  const checkout=join(root,'checkout'),writerGit=join(root,'own Git'),sharedGit=join(root,'shared Git');
  for(const path of [checkout,writerGit,sharedGit])mkdirSync(path,{mode:0o700});
  writeFileSync(join(checkout,'read-only.txt'),'provided input');
  writeFileSync(join(checkout,'outside.txt'),'outside of approved scope');
  return {workspaceId:'fixture-workspace',checkout,writerGit,sharedGit,
    receiptDigest:'a'.repeat(64),commandDigest:'b'.repeat(64),readRoots:['read-only.txt'],writeRoots:['new dir/approved.txt']};
}

it('renders a single named profile with exactly the prepared worktree and private Git permissions',()=>{
  const input=fixture(),result=projectNativeGitAuthorPolicy(input);
  const {checkout,writerGit,sharedGit}=input;
  expect(result.filesystem).toMatchObject({':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny',
    [join(checkout,'read-only.txt')]:'read',[join(checkout,'new dir/approved.txt')]:'write',[writerGit]:'write',
    [sharedGit]:'deny',[nativeGitAuthorExecutable.path]:'read',[join(checkout,'.git')]:'deny',[join(checkout,'.codex')]:'deny',
    [join(writerGit,'config')]:'read',[join(writerGit,'hooks')]:'deny',[join(writerGit,'objects/info/alternates')]:'deny'});
  expect(result.filesystem[checkout]).toBeUndefined();
  expect(result.filesystem[join(checkout,'outside.txt')]).toBeUndefined();
  expect(parse(result.toml)).toEqual({default_permissions:result.profile,permissions:{[result.profile]:{filesystem:result.filesystem,network:{enabled:false}}}});
  expect(projectNativeGitAuthorPolicy({...input,readRoots:[...input.readRoots,...input.writeRoots]})).toEqual(result);
  expect(projectNativeGitAuthorPolicy({...input,commandDigest:'c'.repeat(64)}).profile).not.toBe(result.profile);
});

it('rejects overlap, protected controls and physical links in a direct project grant',()=>{
  const input=fixture();
  mkdirSync(join(input.checkout,'nested'));
  symlinkSync(input.sharedGit,join(input.checkout,'indirect'));
  expect(()=>projectNativeGitAuthorPolicy({...input,writerGit:join(input.checkout,'nested')})).toThrow('不同物理目录');
  for(const path of ['.git','nested/.git/f','nested/.codex/config.toml','nested/.agents/skills','read-?.txt','../escape'])
    expect(()=>projectNativeGitAuthorPolicy({...input,writeRoots:[path]})).toThrow();
  expect(()=>projectNativeGitAuthorPolicy({...input,writeRoots:['indirect/new.txt']})).toThrow('包含链接');
  expect(()=>projectNativeGitAuthorPolicy({...input,readRoots:['read-only.txt/missing.txt']})).toThrow('非普通文件');
  expect(()=>projectNativeGitAuthorPolicy({...input,softwareNode:join(input.checkout,'node')})).toThrow('独立只读文件');
  expect(()=>projectNativeGitAuthorPolicy({...input,softwareNode:join(input.checkout,'../bundle:local','node')})).toThrow('独立只读文件');
});
