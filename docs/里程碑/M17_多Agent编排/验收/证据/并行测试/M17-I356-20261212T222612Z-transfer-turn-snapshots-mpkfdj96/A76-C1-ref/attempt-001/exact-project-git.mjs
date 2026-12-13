import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs';
import {join,relative} from 'node:path';

const oid=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function gitReader(root,path){
  return (...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-C',path,...args],{
    encoding:'utf8',timeout:4000,env:{PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp'),
      GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',LC_ALL:'C'},
  }).trim();
}
export function physicalIdentity(path){
  assert.equal(realpathSync(path),path);
  const x=lstatSync(path,{bigint:true});
  assert(x.isDirectory()&&!x.isSymbolicLink());
  return {path,device:String(x.dev),inode:String(x.ino),mode:Number(x.mode&0o777n)};
}
export function snapshotProject(path,git){
  const origin=physicalIdentity(path);
  const fileDigests=[],directories=[];
  function visit(directory){
    for(const name of readdirSync(directory).sort()){
      if(directory===path&&name==='.git')continue;
      const child=join(directory,name),st=lstatSync(child);
      assert(!st.isSymbolicLink()&&(st.isDirectory()||st.isFile()));
      if(st.isDirectory()){
        directories.push(physicalIdentity(child));
        visit(child);
      }else{
        assert(fileDigests.length<128&&st.size<=1024*1024);
        fileDigests.push([relative(path,child),createHash('sha256').update(readFileSync(child)).digest('hex'),st.mode&0o777]);
      }
    }
  }
  visit(path);
  assert.equal(git('rev-parse','--show-toplevel'),path);
  const gitDir=physicalIdentity(git('rev-parse','--absolute-git-dir'));
  assert.equal(gitDir.path,join(path,'.git'));
  return {origin,directories,fileDigests,gitDir,git:{
    head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),branch:git('symbolic-ref','HEAD'),
    status:git('status','--porcelain=v1','--untracked-files=all'),remote:git('remote'),
    refs:git('for-each-ref','--format=%(refname) %(objectname)'),
  }};
}
function parseRefs(raw){
  const entries=raw?raw.split('\n').map(line=>line.split(' ')):[];
  assert(entries.every(([ref,hash,...rest])=>ref?.startsWith('refs/')&&oid.test(hash)&&!rest.length));
  const map=new Map(entries);
  assert.equal(map.size,entries.length);
  return map;
}

// Compare every reference. Permissions extend only to exact verified new refs.
export function assertProjectUnchanged(before,after,expectedAdditions=new Map()){
  const {refs:beforeRefs,...beforeGit}=before.git,{refs:afterRefs,...afterGit}=after.git;
  assert.deepEqual({...after,git:afterGit},{...before,git:beforeGit},'project HEAD, branch, working files and physical identities');
  const expected=parseRefs(beforeRefs);
  for(const [ref,commit] of expectedAdditions){
    assert(!expected.has(ref),'new receipt cannot replace a baseline ref');
    assert(oid.test(commit));
    expected.set(ref,commit);
  }
  assert.deepEqual(parseRefs(afterRefs),expected,'all original refs plus exact authorized new references');
}

export function turnReceiptSql(turnId){
  assert(uuid.test(turnId));
  return `SELECT t.turn_id AS turnId,t.task_id AS taskId,t.run_id AS runId,t.source_kind AS sourceKind,t.status AS turnStatus,
    t.native_turn_id AS nativeTurnId,c.task_id AS snapshotTaskId,c.run_id AS snapshotRunId,c.status AS snapshotStatus,
    c.before_ref AS beforeRef,c.after_ref AS afterRef,c.changed_files_json AS changedFiles
    FROM agent_turns t LEFT JOIN agent_turn_changes c ON c.turn_id=t.turn_id WHERE t.turn_id='${turnId}'`;
}

function snapshotRef(raw,side,turnId,scope,expectedTree,git){
  const x=JSON.parse(raw),name=`refs/willyou/turns/${turnId}/${side}`;
  assert.deepEqual([x.cwd,x.workTree,x.gitDir,x.dev,x.ino,x.private],
    [scope.path,scope.path,scope.gitDir,scope.device,scope.inode,false],'snapshot physical checkout differs');
  assert.deepEqual([x.ref,x.tree],[name,expectedTree],'snapshot ref or tree differs');
  assert(oid.test(x.commit));
  const rawCommit=git('cat-file','commit',x.commit);
  const [headers,message]=rawCommit.split('\n\n');
  assert.equal(message,`WillYou observed turn ${turnId} ${side}`);
  assert.match(headers,/^author WillYou <snapshot@willyou\.invalid> /m);
  assert.match(headers,/^committer WillYou <snapshot@willyou\.invalid> /m);
  assert(!headers.split('\n').some(line=>line.startsWith('parent ')));
  assert.equal(headers.split('\n')[0],'tree '+x.tree);
  return [name,x.commit];
}

export function exactTurnSnapshot(row,turn,where,trees,git,{optional=false,unchanged=true}={}){
  const {taskId,turnId,sourceKind,nativeTurnId}=turn;
  assert(uuid.test(taskId)&&uuid.test(turnId));
  assert(row&&nativeTurnId&&uuid.test(row.runId));
  assert.deepEqual([row.taskId,row.turnId,row.sourceKind,row.nativeTurnId,row.turnStatus],
    [taskId,turnId,sourceKind,nativeTurnId,'completed']);
  if(turn.runId)assert.equal(row.runId,turn.runId);
  if(optional&&!row.beforeRef&&!row.afterRef&&[null,'none','incomplete'].includes(row.snapshotStatus))return new Map();
  assert.deepEqual([row.snapshotTaskId,row.snapshotRunId,row.snapshotStatus],[taskId,row.runId,'complete']);
  if(unchanged)assert.deepEqual(JSON.parse(row.changedFiles),[]);
  return new Map(['before','after'].map(side=>snapshotRef(row[side+'Ref'],side,turnId,where,trees[side],git)));
}

export function sourceScope(project){
  return {...project.origin,gitDir:project.gitDir.path};
}

export function exactWorkspaceRef(root,workspace,proof,author,before,ownedWorktrees){
  assert(uuid.test(author.taskId)&&uuid.test(proof.workspaceId));
  assert.deepEqual([workspace.workspaceId,workspace.taskId,workspace.repoRoot,workspace.state,workspace.baseCommit],
    [proof.workspaceId,author.taskId,before.origin.path,'ready',proof.baseCommit]);
  assert.equal(workspace.baseCommit,before.git.head);
  assert(workspace.path.startsWith(ownedWorktrees+'/')&&workspace.path!==before.origin.path);
  const physical=physicalIdentity(workspace.path);
  assert.equal(physical.mode&0o077,0);
  const git=gitReader(root,workspace.path);
  assert.equal(git('rev-parse','--show-toplevel'),workspace.path);
  assert.equal(git('rev-parse','--path-format=absolute','--git-common-dir'),before.gitDir.path);
  const gitDir=git('rev-parse','--absolute-git-dir');
  assert(gitDir.startsWith(join(before.gitDir.path,'worktrees')+'/')&&realpathSync(gitDir)===gitDir);
  assert.equal(git('check-ref-format','--branch',workspace.branch),workspace.branch);
  const branch='refs/heads/'+workspace.branch;
  assert.equal(git('symbolic-ref','HEAD'),branch);
  assert.equal(git('rev-parse','HEAD'),proof.commitSha);
  assert(oid.test(proof.commitSha));
  return {physical,gitDir,afterTree:git('rev-parse','HEAD^{tree}'),ref:[branch,proof.commitSha]};
}
