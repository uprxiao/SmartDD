import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertPrivatePath} from './plan-contract.mjs';
import {assertProjectUnchanged,exactTurnSnapshot,exactWorkspaceRef,gitReader,sourceScope,snapshotProject,turnReceiptSql} from './exact-project-git.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(root,'/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96');
const original=JSON.parse(readFileSync(join(root,'actual-O2-closed-snapshot-extract.json'),'utf8'));
const row=original.turn,path=original.p2Project;
assert.equal(path,'/private/tmp/willyou-task-transfer-a76.4dtf3d9n/control-project');
const oldGit=gitReader(root,path);
const actual=snapshotProject(path,oldGit);
assert.equal(actual.git.head,original.fixture.p2Baseline);
assert.equal(actual.git.tree,original.fixture.p2Tree);
assert.equal(actual.git.status,'');
assert.equal(actual.git.branch,'refs/heads/main');
const baseline=structuredClone(actual);
baseline.git.refs=actual.git.branch+' '+actual.git.head;
assert(original.originalError.includes(baseline.git.refs));
assert.throws(()=>assert.deepEqual(actual,baseline),/Expected values/);
const turn={taskId:row.taskId,turnId:row.turnId,runId:row.runId,nativeTurnId:row.nativeTurnId,sourceKind:'user'};
const scope=sourceScope(actual),trees={before:actual.git.tree,after:actual.git.tree};
const permits=exactTurnSnapshot(row,turn,scope,trees,oldGit);
assert.equal(permits.size,2);
assertProjectUnchanged(baseline,actual,permits);
assertProjectUnchanged(actual,snapshotProject(path,oldGit));
assert.deepEqual(exactTurnSnapshot({...row,snapshotStatus:null,beforeRef:null,afterRef:null},turn,scope,trees,oldGit,{optional:true}),new Map());
const observations={
  otherTurn:r=>{r.turnId=randomUUID();},
  wrongTask:r=>{r.snapshotTaskId=randomUUID();},
  wrongRun:r=>{r.snapshotRunId=randomUUID();},
  wrongNativeTurn:r=>{r.nativeTurnId=randomUUID();},
  incomplete:r=>{r.snapshotStatus='incomplete';},
  wrongRoot:r=>{const x=JSON.parse(r.beforeRef);x.cwd=root;r.beforeRef=JSON.stringify(x);},
  newDirectoryInode:r=>{const x=JSON.parse(r.beforeRef);x.ino='0';r.beforeRef=JSON.stringify(x);},
  wrongTree:r=>{const x=JSON.parse(r.afterRef);x.tree='1'.repeat(40);r.afterRef=JSON.stringify(x);},
  wrongCommitDespiteSameContent:r=>{const x=JSON.parse(r.afterRef);x.commit=JSON.parse(r.beforeRef).commit;r.afterRef=JSON.stringify(x);},
  refInDifferentTurn:r=>{const x=JSON.parse(r.afterRef);x.ref='refs/willyou/turns/'+randomUUID()+'/after';r.afterRef=JSON.stringify(x);},
  allegedFileChange:r=>{r.changedFiles=JSON.stringify([{path:'docs/result.txt'}]);},
};
for(const [name,mutate] of Object.entries(observations)){
  const invalid=structuredClone(row);
  mutate(invalid);
  assert.throws(()=>exactTurnSnapshot(invalid,turn,scope,trees,oldGit),undefined,name);
}
const projects={
  overwrittenBranch:x=>{x.git.refs=x.git.refs.replace(baseline.git.head,'f'.repeat(40));},
  changedHead:x=>{x.git.head='a'.repeat(40);},
  sameHeadDifferentBranch:x=>{x.git.branch='refs/heads/other';},
  removedRef:x=>{x.git.refs=x.git.refs.split('\n').slice(1).join('\n');},
  extraSameTurnRef:x=>{x.git.refs+='\nrefs/willyou/turns/'+turn.turnId+'/other '+baseline.git.head;},
  extraParticipantRef:x=>{x.git.refs+='\nrefs/willyou/turns/'+randomUUID()+'/before '+baseline.git.head;},
  unrelatedTag:x=>{x.git.refs+='\nrefs/tags/outside '+baseline.git.head;},
  changedFile:x=>{x.fileDigests[0][1]='a'.repeat(64);},
  changedMode:x=>{x.fileDigests[0][2]^=0o111;},
  changedPhysicalRoot:x=>{x.origin.inode='123';},
  changedPhysicalChildDirectory:x=>{x.directories[0].inode='123';},
};
for(const [name,mutate] of Object.entries(projects)){
  const invalid=structuredClone(actual);
  mutate(invalid);
  assert.throws(()=>assertProjectUnchanged(baseline,invalid,permits),undefined,name);
}
assert.throws(()=>assertProjectUnchanged(actual,actual,permits),/cannot replace/);
assert.throws(()=>turnReceiptSql("more-than-a-uuid"));
assert(!turnReceiptSql(turn.turnId).includes("selection_json"));
assert.equal(assertPrivatePath(root,join(root,'control-project')),join(root,'control-project'));
for(const invalid of [path,root,root+'/../willyou-task-transfer-a76.4dtf3d9n/control-project',root+'/../']){
  assert.throws(()=>assertPrivatePath(root,invalid));
}

const checkoutControl=mkdtempSync(join(root,'workspace-guard-'));
const main=join(checkoutControl,'project'),worktrees=join(checkoutControl,'worktrees');
const checkout=join(worktrees,'exact-author');
for(const dir of [main,worktrees,checkout])mkdirSync(dir,{mode:0o700});
const shellGit=(dir,...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',dir,...args],{
  encoding:'utf8',timeout:4000,env:{PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp'),
    GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',
    GIT_AUTHOR_NAME:'I356 fixture',GIT_AUTHOR_EMAIL:'i356@example.invalid',
    GIT_COMMITTER_NAME:'I356 fixture',GIT_COMMITTER_EMAIL:'i356@example.invalid'},
}).trim();
shellGit(main,'-c','init.templateDir=','init','-q','--initial-branch=main');
writeFileSync(join(main,'value.txt'),'initial\n',{mode:0o600});
shellGit(main,'add','value.txt');
shellGit(main,'-c','commit.gpgsign=false','commit','-qm','initial control');
const readMain=gitReader(root,main),before=snapshotProject(main,readMain);
shellGit(main,'worktree','add','-q','-b','main_willyou_exact-author',checkout,before.git.head);
writeFileSync(join(checkout,'value.txt'),'isolated implementation\n',{mode:0o600});
shellGit(checkout,'add','value.txt');
shellGit(checkout,'-c','commit.gpgsign=false','commit','-qm','controlled isolated author candidate');
const author={taskId:randomUUID()};
const stable={workspaceId:randomUUID(),taskId:author.taskId,repoRoot:main,state:'ready',baseCommit:before.git.head,
  path:checkout,branch:'main_willyou_exact-author'};
const proof={workspaceId:stable.workspaceId,baseCommit:before.git.head,commitSha:shellGit(checkout,'rev-parse','HEAD')};
const declared=exactWorkspaceRef(root,stable,proof,author,before,worktrees);
assertProjectUnchanged(before,snapshotProject(main,readMain),new Map([declared.ref]));
const worktreeNegatives=[
  [{...stable,taskId:randomUUID()},proof],
  [{...stable,repoRoot:path},proof],
  [{...stable,path},proof],
  [{...stable,branch:'main'},proof],
  [stable,{...proof,baseCommit:proof.commitSha}],
  [stable,{...proof,commitSha:before.git.head}],
];
for(const [workspace,candidate] of worktreeNegatives)
  assert.throws(()=>exactWorkspaceRef(root,workspace,candidate,author,before,worktrees));

console.log(JSON.stringify({closedOriginalGitReplayed:true,unadjustedAssertionFails:true,originalTwoExactRefs:[...permits],
  recheckNoChangeComparedWithAllRefs:true,actualPrivateLinkedWorktreePositive:true,controls:{
    originalReceiptRejects:Object.keys(observations),fullProjectRejects:Object.keys(projects),pathRejects:4,workspaceRejects:worktreeNegatives.length,
  },roots:[checkoutControl,main,checkout],appStarted:false,providerCalls:0,openedAuthentication:false},null,2));
