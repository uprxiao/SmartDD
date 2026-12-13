import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {BotProjectSnapshotInputs} from './project-snapshot-inputs';
import {observeRegisteredGitCheckout} from '../agent/registered-workspace-cleanup';

const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');

it('A103 packed linked repository keeps the project input authority on exact approved paths and owners',()=>{
  const report=process.env.WILLYOU_PACKED_EVIDENCE;
  if(!report?.startsWith('/private/tmp/willyou-a103-packed-read.'))throw Error('Private evidence root required');
  const root=realpathSync(mkdtempSync(join(tmpdir(),'packed-fixture-'))),main=join(root,'registered'),linked=join(root,'linked-author');
  mkdirSync(main);mkdirSync(join(main,'input'));mkdirSync(join(main,'other-work'));
  const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['--no-pager','--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',cwd,...args],{
    encoding:'utf8',timeout:5000,maxBuffer:65536,stdio:['ignore','pipe','pipe'],
    env:{PATH:'/usr/bin:/bin',LANG:'C',HOME:root,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',
      GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_REPLACE_OBJECTS:'1',GIT_AUTHOR_NAME:'Synthetic input initializer',
      GIT_AUTHOR_EMAIL:'scope-fixture@example.invalid',GIT_COMMITTER_NAME:'Synthetic input initializer',GIT_COMMITTER_EMAIL:'scope-fixture@example.invalid'},
  }).trim();
  const first='input/first.md',second='input/second.md',restricted='other-work/restricted.md',alias='other-work/same-object.md';
  const allowedPaths=[first,second],allPaths=[first,second,restricted,alias];
  const firstText=Buffer.from('冻结的第一份批准材料。\n');
  const secondText=Buffer.from('固定第二份材料 Ω\n');
  const deniedText=Buffer.from('Independent harmless test material outside the approved grant.\n');
  const diskFacts=(cwd:string)=>{const stat=lstatSync(cwd,{bigint:true});return {
    root:realpathSync(cwd),device:String(stat.dev),inode:String(stat.ino),
    head:git(cwd,'rev-parse','HEAD'),tree:git(cwd,'rev-parse','HEAD^{tree}'),gitDir:git(cwd,'rev-parse','--absolute-git-dir'),
    common:git(cwd,'rev-parse','--path-format=absolute','--git-common-dir'),status:git(cwd,'status','--porcelain=v1'),
  };};
  try{
    git(main,'init','--initial-branch=main');
    for(const [path,bytes] of [[first,firstText],[second,secondText],[restricted,deniedText],[alias,firstText]] as const)writeFileSync(join(main,path),bytes,{flag:'wx'});
    git(main,'add','--',...allPaths);git(main,'commit','-m','Freeze synthetic A103 project source');
    git(main,'repack','-a','-d');git(main,'worktree','add','-b','private-author-fixture',linked);
    const projected=join(root,'separate-approved-inputs-only');
    mkdirSync(projected);mkdirSync(join(projected,'input'));
    git(projected,'init','--initial-branch=main');
    writeFileSync(join(projected,first),firstText,{flag:'wx'});writeFileSync(join(projected,second),secondText,{flag:'wx'});
    git(projected,'add','--',...allowedPaths);git(projected,'commit','-m','Initialize a separate repository with the approved fixture bytes');
    const original={main:diskFacts(main),linked:diskFacts(linked),separate:diskFacts(projected)};
    const packRoot=join(original.main.common,'objects','pack');
    const packs=readdirSync(packRoot).filter(path=>path.endsWith('.pack'));
    expect(packs).toHaveLength(1);
    const pack=join(packRoot,packs[0]),index=pack.replace(/\.pack$/,'.idx'),stat=lstatSync(pack,{bigint:true});
    const contentObjects=Object.fromEntries(allPaths.map(path=>[path,git(main,'rev-parse',`HEAD:${path}`)]));
    const entries=git(main,'verify-pack','-v',index).split('\n').filter(row=>/^[a-f0-9]{40,64}\s+blob\s/.test(row));
    for(const id of new Set(Object.values(contentObjects))){
      expect(entries.some(row=>row.startsWith(id+' '))).toBe(true);
      expect(existsSync(join(original.main.common,'objects',id.slice(0,2),id.slice(2)))).toBe(false);
    }
    expect(original.linked.common).toBe(original.main.common);
    expect(original.linked.gitDir.startsWith(original.main.common+'/worktrees/')).toBe(true);
    expect(original.linked.head).toBe(original.main.head);
    expect(original.separate.common).not.toBe(original.main.common);
    expect(original.separate.head).not.toBe(original.main.head);
    const registeredGit=observeRegisteredGitCheckout({path:linked,repo_root:main});
    expect(registeredGit).toMatchObject({checkout:{path:linked},repo:{path:main},common:{path:original.main.common},gitDir:{path:original.linked.gitDir}});
    expect(contentObjects[alias]).toBe(contentObjects[first]);
    expect(contentObjects[restricted]).not.toBe(contentObjects[first]);
    const authority=new BotProjectSnapshotInputs('/usr/bin/git'),logicalAuthor='author-x-work',requests=[{nodeKey:logicalAuthor,paths:allowedPaths}];
    const grant=authority.capture(main,requests);
    expect(authority.verifyRequests(grant,requests)).toEqual(grant);
    const read=authority.inputs(grant,logicalAuthor,allowedPaths);
    expect(read.map(v=>({path:v.path,commit:v.commit,blob:v.blob,digest:v.digest,bytes:v.bytes.toString('utf8')}))).toEqual([
      {path:first,commit:original.main.head,blob:contentObjects[first],digest:sha(firstText),bytes:firstText.toString('utf8')},
      {path:second,commit:original.main.head,blob:contentObjects[second],digest:sha(secondText),bytes:secondText.toString('utf8')},
    ]);
    const attempt=(call:()=>unknown)=>{try{call();return {denied:false};}catch(error){return {denied:true,error:String(error)};}};
    const denied={
      protectedDistinctBlob:attempt(()=>authority.inputs(grant,logicalAuthor,[first,restricted])),
      protectedSameBlobAlias:attempt(()=>authority.inputs(grant,logicalAuthor,[alias,second])),
      foreignNode:attempt(()=>authority.inputs(grant,'author-other-work',allowedPaths)),
      changedFrozenRequests:attempt(()=>authority.verifyRequests(grant,[{nodeKey:logicalAuthor,paths:[alias,second]}])),
      privateGitPath:attempt(()=>authority.inputs(grant,logicalAuthor,['.git/HEAD',second])),
      linkedCarrierAsAuthorityProject:attempt(()=>authority.capture(linked,requests)),
      separateCommonAsOriginalCheckout:attempt(()=>observeRegisteredGitCheckout({path:projected,repo_root:main})),
    };
    for(const proof of Object.values(denied))expect(proof.denied).toBe(true);
    expect(denied.protectedSameBlobAlias.error).toContain('确切项目文件及原根不符');
    expect(denied.foreignNode.error).toContain('确切项目文件及原根不符');
    expect(denied.separateCommonAsOriginalCheckout.error).toContain('共用对象目录不符');
    const unchanged={main:diskFacts(main),linked:diskFacts(linked),separate:diskFacts(projected)};
    expect(unchanged).toEqual(original);
    expect(lstatSync(pack,{bigint:true}).ino).toBe(stat.ino);
    writeFileSync(join(report,'packed-author-and-inputs.json'),JSON.stringify({scope:'stock native Git on harmless synthetic fixture, actual production host read gate, no direct native author or permission changes',
      gitVersion:git(main,'--version'),before:original,after:unchanged,
      pack:{path:pack,device:String(stat.dev),inode:String(stat.ino),objectIds:contentObjects,objectMetadata:entries},
      facts:{distinctUnapprovedBlobAndApprovedBlobsSamePhysicalPack:true,unapprovedAliasMatchesApprovedBlob:true,
        deniedRawBytesNeverReadThroughGrant:true,approvedFilesReturned:read.map(({bytes,...entry})=>({...entry,bytes:bytes.length}))},
      grant,registeredGit,denied},null,2)+'\n',{mode:0o600,flag:'wx'});
  }finally{rmSync(root,{recursive:true,force:true});}
},20000);
