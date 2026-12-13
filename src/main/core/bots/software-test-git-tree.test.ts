import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { readSoftwareTestGitTree } from './software-test-git-tree';

const created:string[]=[];
afterEach(()=>{for(const path of created.splice(0))rmSync(path,{recursive:true,force:true});});

function repository(){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'willyou-software-git-')));
  created.push(root);
  const git=(...args:string[])=>execFileSync('/usr/bin/git',args,{cwd:root,env:{PATH:'/usr/bin:/bin',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'},stdio:['ignore','pipe','pipe']});
  git('init','-q');git('config','user.name','Isolation Fixture');git('config','user.email','fixture@example.invalid');
  const commit=()=>{
    git('add','--all');git('commit','-qm','Freeze verification fixture');
    const rev=(value:string)=>git('rev-parse',value).toString().trim(),head=rev('HEAD'),stat=statSync(root,{bigint:true});
    return {cwd:root,workTree:root,gitDir:join(root,'.git'),dev:String(stat.dev),ino:String(stat.ino),ref:head,commit:head,tree:rev('HEAD^{tree}'),private:false};
  };
  return {root,git,commit};
}

it.skipIf(process.platform==='win32')('reads the complete exact commit for software verification despite archive substitutions and checkout edits',async()=>{
  const {root,git,commit}=repository();
  writeFileSync(join(root,'.gitattributes'),'hidden.dat export-ignore\nstamp.txt export-subst\n');
  const binary=Buffer.from([65,0,255,10]);
  writeFileSync(join(root,'hidden.dat'),binary);
  writeFileSync(join(root,'stamp.txt'),'raw $Format:%H$\n');
  writeFileSync(join(root,'run.mjs'),'// frozen entry\n',{mode:0o700});
  const ref=commit();
  writeFileSync(join(root,'stamp.txt'),'different worktree bytes\n');
  const archive=git('archive',ref.commit);
  const tar=(...args:string[])=>execFileSync('/usr/bin/tar',args,{input:archive,encoding:'utf8'});
  expect(tar('-tf','-').split('\n')).not.toContain('hidden.dat');
  expect(tar('-xOf','-','stamp.txt')).toBe('raw '+ref.commit+'\n');
  // The source repository's local config and any includes are not needed to read Git objects.
  const config=join(root,'.git','config'),saved=readFileSync(config);
  writeFileSync(join(root,'.git','private-config'),'invalid local Git configuration\n');
  git('config','--local','include.path','private-config');
  expect(()=>git('status','--porcelain')).toThrow();
  const snapshot=await readSoftwareTestGitTree(ref,new AbortController().signal);
  const files=new Map(snapshot.files.map(file=>[file.path,file]));
  expect(files.get('hidden.dat')?.bytes).toEqual(binary);
  expect(files.get('stamp.txt')?.bytes.toString()).toBe('raw $Format:%H$\n');
  expect(files.get('run.mjs')?.executable).toBe(true);
  expect(snapshot).toMatchObject({commit:ref.commit,tree:ref.tree});
  writeFileSync(config,saved);
  expect(git('status','--porcelain').toString()).toBe(' M stamp.txt\n');
});

it.skipIf(process.platform==='win32')('blocks a mismatched frozen tree and a mode that cannot be exported as an exact ordinary file',async()=>{
  const {root,commit}=repository();
  writeFileSync(join(root,'regular.txt'),'ordinary content\n');
  const first=commit(),signal=new AbortController().signal;
  symlinkSync('regular.txt',join(root,'linked.txt'));
  const later=commit();
  await expect(readSoftwareTestGitTree({...first,tree:later.tree},signal)).rejects.toThrow('已封存工作副本及 Git 树不符');
  await expect(readSoftwareTestGitTree(later,signal)).rejects.toThrow('无法物理封存的文件类型');
  await expect(readSoftwareTestGitTree(first,signal)).resolves.toMatchObject({tree:first.tree});
});
