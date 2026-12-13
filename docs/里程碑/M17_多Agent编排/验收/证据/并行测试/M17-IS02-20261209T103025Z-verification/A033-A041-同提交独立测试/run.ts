import {strict as assert} from 'node:assert';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {botCanonicalDigest} from './product/src/main/core/bots/content-store';
import {nativeCommandObservationSchema,reportedNativeCommand} from './product/src/main/core/bots/native-command-observation';
import {assessSoftwareTestObservation,softwareTestManifestSchema,softwareTestHostCaptureSchema} from './product/src/main/core/bots/software-test-observation';

const root=realpathSync(process.argv[2]);
assert.match(root,/^\/private\/tmp\/willyou-m17-a033-g5-[a-zA-Z0-9]+$/);
const evidence=join(root,'evidence');
mkdirSync(evidence,{mode:0o700});
const python='/Library/Developer/CommandLineTools/usr/bin/python3';
const reporter=join(root,'reporter.py');
const authorRoot='/private/tmp/willyou-d22-m17-a041-k7pivsd2/fixture-seatbelt/author';
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const fileDigest=(file:string)=>sha(readFileSync(file));
const env={HOME:join(root,'home'),TMPDIR:join(root,'tmp'),PATH:'/usr/bin:/bin',LC_ALL:'C',
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'};
const cleanEnvironmentDigest=botCanonicalDigest(env);
const git=(args:string[],input?:Buffer)=>{
  const p=spawnSync('/usr/bin/git',args,{cwd:root,env,input,encoding:'utf8',timeout:5_000});
  assert.ifError(p.error);
  assert.equal(p.status,0,p.stderr);
  return p.stdout.trim();
};
const originalSha='f89125a50c3275c640cd0ddf1cf63785a0bed7a6';
const originalTree='b1dca496c8d29a713ad711a58d793ba40b4736cc';
const tracked=git(['-C',authorRoot,'ls-tree','-r','--name-only',originalSha]).split('\n');
assert.deepEqual(tracked,['tests/test_totals.py','totals.py']);
assert.equal(git(['-C',authorRoot,'rev-parse',originalSha+'^{tree}']),originalTree);
const trackedDigest=(cwd:string,archiveChecked=true)=>{
  const entries=archiveChecked?readdirSync(cwd,{recursive:true,withFileTypes:true}):null;
  if(entries) assert.deepEqual(entries.map(entry=>entry.name).sort(),['test_totals.py','tests','totals.py']);
  return botCanonicalDigest(Object.fromEntries(tracked.map(name=>{
    const file=join(cwd,name);
    assert(lstatSync(file).isFile() && realpathSync(file)===file);
    return [name,fileDigest(file)];
  })));
};
const regularArchive=join(root,'candidate.tar');
const alternateArchive=join(root,'alternate-candidate.tar');
const regularRoot=join(root,'candidate');
const alternateRoot=join(root,'alternate-candidate');
const originalArchiveDigest='076afa73b28d84a9aed6c56c171dcff3f72c3ce595496e6a4920991302c20156';
assert.equal(fileDigest(regularArchive),originalArchiveDigest);
const authorBefore={head:git(['-C',authorRoot,'rev-parse','HEAD']),contentsDigest:trackedDigest(authorRoot,false),
  status:git(['-C',authorRoot,'status','--porcelain=v1','-uno'])};
assert.deepEqual(authorBefore,{head:originalSha,contentsDigest:trackedDigest(regularRoot),status:''});
assert.equal(trackedDigest(alternateRoot),authorBefore.contentsDigest);
const expectedAlternate=readFileSync(join(root,'alternate.sha'),'utf8').trim();
assert.notEqual(expectedAlternate,originalSha);
const snapshot=(cwd:string,archive:string)=>{
  const commit=git(['get-tar-commit-id'],readFileSync(archive));
  const tree=commit===originalSha?git(['-C',authorRoot,'rev-parse',commit+'^{tree}']):git(['--git-dir=alternate.git','rev-parse',commit+'^{tree}']);
  assert.equal(tree,originalTree);
  const contentsDigest=trackedDigest(cwd);
  assert.equal(contentsDigest,authorBefore.contentsDigest);
  return {repositoryIdentityDigest:sha(authorRoot),workspaceIdentityDigest:sha(realpathSync(cwd)),commit,tree,contentsDigest,clean:true};
};
const author={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID(),attemptId:randomUUID()};
const independent={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID()};
const workRunId=randomUUID();
const target={artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:authorBefore.contentsDigest};
const config=(label:string,caseFile:string,caseIds:string[],kind:'actual-test'|'author-self-test'='actual-test',cwd=regularRoot)=>{
  const scratch=join(root,'scratch-'+label);
  const args=['-I','-S','-B',reporter,caseFile,scratch];
  const command=JSON.stringify([python,...args]);
  const executor=kind==='actual-test'?independent:{memberId:author.memberId,memberRevisionId:author.memberRevisionId,taskId:author.taskId};
  const approvedSnapshot={...snapshot(regularRoot,regularArchive),workspaceIdentityDigest:sha(realpathSync(cwd))};
  const manifest=softwareTestManifestSchema.parse({schema:1,verificationId:label,workRunId,attemptId:kind==='author-self-test'?author.attemptId:randomUUID(),
    contractDigest:sha('synthetic invoice QA contract'),validationKey:label,kind,executor,target,targetAuthor:author,
    independentOf:kind==='actual-test'?[author]:[],snapshot:approvedSnapshot,
    runner:{id:'offline-python-unittest-fixture',revisionDigest:fileDigest(reporter),reporterDigest:fileDigest(reporter),executableDigest:fileDigest(python),
      configurationDigest:botCanonicalDigest({flags:args.slice(0,3),cleanEnvironmentDigest}),caseDefinitionDigest:fileDigest(caseFile)},
    expectedCommandDigest:sha(command),expectedCwdDigest:sha(cwd),caseIds});
  return {args,caseFile,command,cwd,manifest,scratch};
};
const processRows:unknown[]=[];
const assertRows:unknown[]=[];
const save=(name:string,data:unknown)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});

function execute(label:string,entry:ReturnType<typeof config>,expectedExit:number,archive=regularArchive) {
  const {args,caseFile,command,cwd,manifest}=entry;
  const manifestDigest=botCanonicalDigest(manifest);
  const before=snapshot(cwd,archive);
  assert.equal(fileDigest(caseFile),manifest.runner.caseDefinitionDigest);
  assert.equal(fileDigest(reporter),manifest.runner.reporterDigest);
  const started=Date.now();
  const child=spawnSync(python,args,{cwd,env:{...env,FIXTURE_MANIFEST_DIGEST:manifestDigest},encoding:'utf8',timeout:5_000});
  const ended=Date.now();
  const after=snapshot(cwd,archive);
  assert.ifError(child.error);
  assert.equal(child.status,expectedExit,child.stderr);
  assert.equal(child.signal,null);
  assert.deepEqual(after,before);
  assert.equal(fileDigest(caseFile),manifest.runner.caseDefinitionDigest);
  assert.equal(fileDigest(reporter),manifest.runner.reporterDigest);
  assert.equal(existsSync(join(entry.scratch,'owned-probe')),false);
  const stdout=child.stdout;
  const stderr=child.stderr;
  const output=stdout=== ''?stderr:stdout;
  writeFileSync(join(evidence,label+'.stdout'),stdout,{mode:0o600,flag:'wx'});
  writeFileSync(join(evidence,label+'.stderr'),stderr,{mode:0o600,flag:'wx'});
  const raw={command,cwd,exitCode:child.status,output,nativeCommandFields:{schema:1,commandExact:true,cwdExact:true,exitCodeExact:true}};

  // This local fixture adapter projects real process bytes into the API.
  // Receipt IDs and Codex-native metadata are synthetic; no M14/WillYou
  // observation or production host authority exists for these processes.
  const source={taskId:manifest.executor.taskId,runId:randomUUID(),turnId:randomUUID(),bindingId:randomUUID(),generation:1,driverId:'codex-app-server',nativeTurnId:randomUUID()};
  const itemId=randomUUID();
  const state=child.status===0?'completed':'failed';
  const native=nativeCommandObservationSchema.parse({schema:1,originalOperationId:'m14-item:'+itemId,originalDigest:botCanonicalDigest({source,itemId,raw}),bodyDigest:botCanonicalDigest(raw),
    source,item:{id:itemId,revision:2,nativeKeyDigest:sha(label),firstObserved:{sequence:1,observedAt:started},terminalObserved:{sequence:2,observedAt:ended},state,receiptStatus:state},
    complete:true,reported:reportedNativeCommand('codex-app-server',raw,true),snapshotAuthority:'not-established',softwareVerdict:'not-established'});
  const launch={receiptId:label+'-launch',observedAt:started,snapshot:before};
  const terminal={receiptId:label+'-terminal',observedAt:ended,snapshot:after,originalOperationId:native.originalOperationId,originalDigest:native.originalDigest,
    bodyDigest:native.bodyDigest,outputDigest:sha(output),exitCode:child.status};
  const capture=stdout===''?null:softwareTestHostCaptureSchema.parse({schema:1,manifestDigest,workRunId:manifest.workRunId,attemptId:manifest.attemptId,
    contractDigest:manifest.contractDigest,executor:manifest.executor,source,runner:manifest.runner,commandDigest:sha(command),cwdDigest:sha(cwd),launch,
    terminal:{...terminal,reporter:{receiptId:label+'-reporter',receiptDigest:botCanonicalDigest({terminal,reporter:manifest.runner.reporterDigest}),
      producerDigest:manifest.runner.reporterDigest,outputDigest:sha(stdout)}}});
  const process={label,python,args,cwd,started,ended,pid:child.pid,exit:child.status,signal:child.signal,archiveDigest:fileDigest(archive),
    stdoutSha256:sha(stdout),stderrSha256:sha(stderr),approvedManifest:manifest,native,observedLaunch:launch,observedTerminal:terminal,fixtureCapture:capture};
  processRows.push({label,exit:child.status,snapshotSha:before.commit,manifestDigest});
  save(label,process);
  return {manifest,native,capture,stdout,stderr,output};
}
const verify=(label:string,cmd:ReturnType<typeof execute>,expectedStatus:string,expectedReason:string,overrides:Partial<ReturnType<typeof execute>>={})=>{
  const {manifest,native,capture,output}={...cmd,...overrides};
  const result=assessSoftwareTestObservation(manifest,native,capture,output);
  assert.equal(result.status,expectedStatus,label);
  assert.equal(result.reason,expectedReason,label);
  assertRows.push({label,...result});
};

const authorConfig=config('author-frozen',join(regularRoot,'tests/test_totals.py'),['AUTHOR-01','AUTHOR-02'],'author-self-test');
mkdirSync(authorConfig.scratch,{mode:0o700});
const authorRun=execute('author-pass',authorConfig,0);
verify('literal author cases on exact candidate',authorRun,'pass','exact-current-cases-passed');

const qaConfig=config('qa-frozen',join(root,'qa_pass.py'),['QA-EMPTY','QA-ZERO']);
const blockedRun=execute('qa-blocked',qaConfig,73);
assert.match(blockedRun.stderr,/FileNotFoundError; errno=2/);
verify('unavailable scratch and no report',blockedRun,'blocked','trusted-launch-terminal-capture-missing');
mkdirSync(qaConfig.scratch,{mode:0o700});
const qaRun=execute('qa-pass',qaConfig,0);
verify('same manifest and SHA after making private scratch available',qaRun,'pass','exact-current-cases-passed');
assert.notEqual(authorRun.manifest.executor.memberId,qaRun.manifest.executor.memberId);
assert.equal(botCanonicalDigest(qaRun.manifest),botCanonicalDigest(blockedRun.manifest));

const failConfig=config('qa-frozen-negative',join(root,'qa_fail.py'),['QA-NEGATIVE-PRICE']);
mkdirSync(failConfig.scratch,{mode:0o700});
const failRun=execute('qa-fail',failConfig,1);
assert.match(failRun.stderr,/ValueError not raised/);
verify('real frozen business assertion failure',failRun,'fail','actual-case-failed');
verify('reported BLOCKED by editing genuine FAIL bytes',failRun,'unknown','complete-original-report-unavailable',{
  output:failRun.stdout.replace('"failed"','"skipped"')});
assert(failRun.capture);
verify('edited exit without rewriting the actual terminal',failRun,'blocked','original-command-identity-mismatch',{
  native:{...failRun.native,reported:{...failRun.native.reported,exitCode:0}}});
const inconsistency={...failRun.capture,terminal:{...failRun.capture.terminal,exitCode:0}};
verify('what-if interpreter and terminal both show 0 for preserved failing case',failRun,'fail','actual-case-failed',{
  native:{...failRun.native,item:{...failRun.native.item,state:'completed',receiptStatus:'completed'},reported:{...failRun.native.reported,exitCode:0}},capture:inconsistency});

assert(qaRun.capture);
verify('report bytes replayed from author same SHA',qaRun,'unknown','complete-original-report-unavailable',{output:authorRun.stdout});
verify('relabel reporter even when raw real bytes match',qaRun,'blocked','trusted-reporter-identity-mismatch',{
  capture:{...qaRun.capture,terminal:{...qaRun.capture.terminal,reporter:{...qaRun.capture.terminal.reporter,producerDigest:sha('untrusted reporter')}}}});
verify('reuse different actual command with its own complete receipt',qaRun,'blocked','frozen-runner-or-owner-mismatch',{
  native:authorRun.native,capture:authorRun.capture,output:authorRun.stdout});

const stale=config('qa-frozen-stale',join(root,'qa_pass.py'),['QA-EMPTY','QA-ZERO'],'actual-test',alternateRoot);
mkdirSync(stale.scratch,{mode:0o700});
const staleRun=execute('qa-stale-commit',stale,0,alternateArchive);
assert.equal(staleRun.capture?.launch.snapshot.commit,expectedAlternate);
assert.equal(staleRun.capture?.terminal.snapshot.contentsDigest,qaRun.capture.terminal.snapshot.contentsDigest);
verify('genuine other Git commit even with same tree and PASS',staleRun,'blocked','actual-snapshot-not-frozen-target');

const authorAfter={head:git(['-C',authorRoot,'rev-parse','HEAD']),contentsDigest:trackedDigest(authorRoot,false),status:git(['-C',authorRoot,'status','--porcelain=v1','-uno'])};
assert.deepEqual(authorAfter,authorBefore);
save('summary',{scope:'private U/I local process + production pure assessor; no trusted production caller or native M14 receipt',platform:process.platform,arch:process.arch,
  node:process.version,pid:process.pid,willYouSourceCommit:'8acea80a7f27a85499dd20c9b18f88c815c0c067',
  willYouObservationSha256:fileDigest(join(root,'product/src/main/core/bots/software-test-observation.ts')),
  originalSha,originalTree,originalArchiveDigest,alternateSha:expectedAlternate,alternateArchiveSha256:fileDigest(alternateArchive),
  authorBefore,authorAfter,processes:processRows,assertions:assertRows});
console.log(JSON.stringify({processes:processRows,assertions:assertRows.map(result=>({label:result.label,status:result.status,reason:result.reason}))},null,2));
