import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,copyFileSync,existsSync,realpathSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {botCanonicalDigest} from './product/src/main/core/bots/content-store';
import {nativeCommandObservationSchema,reportedNativeCommand} from './product/src/main/core/bots/native-command-observation';
import {assessSoftwareTestObservation,softwareTestManifestSchema,softwareTestHostCaptureSchema} from './product/src/main/core/bots/software-test-observation';

const root=realpathSync(process.argv[2]);
assert.equal(root,'/private/tmp/willyou-m17-a107-umedrsGZ');
const cwd=realpathSync(join(root,'candidate')),depRoot=join(root,'dependency');
const lockedDependency=join(root,'exact_dependency.py'),installedDependency=join(depRoot,'will_you_a107_exact.py');
const python=realpathSync('/Library/Developer/CommandLineTools/usr/bin/python3'),reporter=join(root,'qa_reporter.py'),evidence=join(root,'evidence');
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const file=(value:string)=>sha(readFileSync(value));
const save=(name:string,value:unknown)=>writeFileSync(join(evidence,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
const env={PATH:'/usr/bin:/bin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),LC_ALL:'C'};
const caseId='QA-库存📦 "货架" \\';
const expectedDigest=file(lockedDependency);
const archive=readFileSync(join(root,'candidate.tar'));
const gitSha='f89125a50c3275c640cd0ddf1cf63785a0bed7a6';
const gitTree='b1dca496c8d29a713ad711a58d793ba40b4736cc';
assert.equal(sha(archive),'076afa73b28d84a9aed6c56c171dcff3f72c3ce595496e6a4920991302c20156');
assert.equal(execFileSync('/usr/bin/git',['get-tar-commit-id'],{cwd,env,input:archive,encoding:'utf8'}).trim(),gitSha);
const snapshot=()=>({repositoryIdentityDigest:sha('original synthetic invoice repository'),workspaceIdentityDigest:sha(cwd),commit:gitSha,tree:gitTree,
 contentsDigest:botCanonicalDigest({'totals.py':file(join(cwd,'totals.py')),'tests/test_totals.py':file(join(cwd,'tests/test_totals.py'))}),clean:true as const});
const targetAuthor={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID(),attemptId:randomUUID()};
const executor={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID()};
const workRunId=randomUUID(),attemptId=randomUUID(),targetId=randomUUID(),versionId=randomUUID();
function approval(mode:string){
 const args=['-I','-S','-B',reporter,mode,depRoot],command=JSON.stringify([python,...args]),snap=snapshot();
 const manifest=softwareTestManifestSchema.parse({schema:1,verificationId:mode,workRunId,attemptId,validationKey:mode,contractDigest:sha('a107 private fixture contract'),
   kind:'actual-test',executor,target:{artifactId:targetId,versionId,ordinal:1,digest:snap.contentsDigest},targetAuthor,independentOf:[targetAuthor],
   caseIds:[caseId],snapshot:snap,runner:{id:'a107-private-reader',revisionDigest:file(reporter),executableDigest:file(python),
     configurationDigest:botCanonicalDigest({env,expectedDigest}),caseDefinitionDigest:botCanonicalDigest({caseId,mode}),reporterDigest:file(reporter)},
   expectedCommandDigest:sha(command),expectedCwdDigest:sha(cwd)});
 return {args,command,manifest};
}
type Approval=ReturnType<typeof approval>;
const results:unknown[]=[];
async function run(label:string,a:Approval,expectedExit:number,expectedTransportBoundary:boolean){
 const md=botCanonicalDigest(a.manifest),pre=snapshot(),started=Date.now(),preDep=existsSync(installedDependency)?file(installedDependency):null;
 assert.equal(file(python),a.manifest.runner.executableDigest);
 assert.equal(file(reporter),a.manifest.runner.reporterDigest);
 if(preDep)assert.equal(preDep,expectedDigest);
 const native=spawn(python,a.args,{cwd,env:{...env,A107_CASE_ID:caseId,A107_MANIFEST:md},stdio:['pipe','pipe','pipe']});
 const out:Buffer[]=[],err:Buffer[]=[];
 let ackedAt=0,total=0;
 native.stdout.on('data',(chunk:Buffer)=>{
   out.push(chunk);
   total+=chunk.length;
   if(expectedTransportBoundary&&!ackedAt){ackedAt=total;native.stdin.end('+');}
 });
 native.stderr.on('data',(chunk:Buffer)=>err.push(chunk));
 if(!expectedTransportBoundary)native.stdin.end();
 const {exit,signal}=await new Promise<{exit:number|null;signal:string|null}>((resolve,reject)=>{
   const timeout=setTimeout(()=>{native.kill();reject(Error('Own fixture child exceeded timeout'));},5_000);
   native.once('error',error=>{clearTimeout(timeout);reject(error);});
   native.once('close',(exit,signal)=>{clearTimeout(timeout);resolve({exit,signal});});
 });
 assert.equal(signal,null);
 assert.equal(exit,expectedExit);
 const stdout=Buffer.concat(out),stderr=Buffer.concat(err),post=snapshot(),ended=Date.now();
 assert.deepEqual(post,pre);
 assert.equal(existsSync(installedDependency)?file(installedDependency):null,preDep);
 if(expectedTransportBoundary){
    assert(out.length>=2);
    assert.equal(ackedAt,stdout.indexOf(Buffer.from('📦'))+2);
 } else assert.equal(ackedAt,0);
 const decode=(bytes:Buffer)=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const output=decode(stdout.length?stdout:stderr);
 for(const [name,b] of [['stdout',stdout],['stderr',stderr]] as const)
   writeFileSync(join(evidence,label+'.'+name),b,{mode:0o600,flag:'wx'});
 const source={taskId:executor.taskId,runId:randomUUID(),turnId:randomUUID(),bindingId:randomUUID(),generation:1,driverId:'codex-app-server' as const,nativeTurnId:randomUUID()};
 const itemId=randomUUID(),state=exit===0?'completed':'failed',raw={command:a.command,cwd,exitCode:exit,output,nativeCommandFields:{schema:1,commandExact:true,cwdExact:true,exitCodeExact:true}};
 // All receipt IDs and the Codex observation wrapper are synthetic.
 // The process and original stream bytes originate with the local fixture.
 const observation=(complete:boolean)=>nativeCommandObservationSchema.parse({schema:1,originalOperationId:'m14-item:'+itemId,originalDigest:botCanonicalDigest({source,itemId,raw}),
   bodyDigest:botCanonicalDigest(raw),source,item:{id:itemId,revision:2,nativeKeyDigest:sha(label),firstObserved:{sequence:1,observedAt:started},
   terminalObserved:{sequence:2,observedAt:ended},state,receiptStatus:state},complete,reported:reportedNativeCommand('codex-app-server',raw,complete),
   snapshotAuthority:'not-established',softwareVerdict:'not-established'});
 const local=observation(true);
 const capture=stdout.length===0?null:softwareTestHostCaptureSchema.parse({schema:1,manifestDigest:md,workRunId,attemptId,contractDigest:a.manifest.contractDigest,executor,source,runner:a.manifest.runner,
   commandDigest:a.manifest.expectedCommandDigest,cwdDigest:a.manifest.expectedCwdDigest,launch:{receiptId:label+'-launch',observedAt:started,snapshot:pre},
   terminal:{receiptId:label+'-terminal',observedAt:ended,snapshot:post,originalOperationId:local.originalOperationId,originalDigest:local.originalDigest,bodyDigest:local.bodyDigest,
     outputDigest:sha(stdout),exitCode:exit,reporter:{receiptId:label+'-reporter',receiptDigest:botCanonicalDigest({pid:native.pid,sha256:sha(stdout)}),
       producerDigest:a.manifest.runner.reporterDigest,outputDigest:sha(stdout)}}});
 const processEvidence={label,pid:native.pid,exit,signal,starts:started,ends:ended,command:a.command,manifestDigest:md,preDep,stdoutSha256:sha(stdout),
   stderrSha256:sha(stderr),stdoutChunkSizes:out.map(c=>c.length),stdoutChunksBase64:out.map(c=>c.toString('base64')),utf8AcknowledgedAt:ackedAt,localCapture:capture};
 save(label,processEvidence);
 return {local,capture,observation,output,out,stderr:decode(stderr),processEvidence};
}
function check(label:string,a:Approval,r:Awaited<ReturnType<typeof run>>,status:string,reason:string,opts:{output?:string;truncated?:boolean}={}){
 const result=assessSoftwareTestObservation(a.manifest,opts.truncated?r.observation(false):r.local,r.capture,opts.output??r.output);
 assert.deepEqual([result.status,result.reason],[status,reason],label);
 results.push({label,...result});
}
async function main(){
 const normal=approval('normal');
 const missing=await run('missing-dependency',normal,78,false);
 assert.match(missing.stderr,/ModuleNotFoundError \(will_you_a107_exact\)/);
 check('same fixed QA with dependency missing',normal,missing,'blocked','trusted-launch-terminal-capture-missing');
 copyFileSync(lockedDependency,installedDependency);
 assert.equal(file(installedDependency),expectedDigest);
 const intact=await run('restored-dependency',normal,0,true);
 assert.equal(missing.processEvidence.manifestDigest,intact.processEvidence.manifestDigest);
 assert.equal(missing.processEvidence.command,intact.processEvidence.command);
 const mistyped=intact.out.map(chunk=>chunk.toString('utf8')).join('');
 assert.notEqual(mistyped,intact.output);
 assert(mistyped.includes('\uFFFD'));
 writeFileSync(join(evidence,'chunk-decoder-original-error.txt'),mistyped,{mode:0o600,flag:'wx'});
 check('real multi-byte chunking rejected by per-chunk decoding',normal,intact,'unknown','complete-original-report-unavailable',{output:mistyped});
 assert.equal(JSON.parse(intact.output).cases[0].id,caseId);
 check('same exact reporter bytes recovered by strict joined decoding',normal,intact,'pass','exact-current-cases-passed');
 const truncated=approval('truncated'),cut=await run('truncated-reporter',truncated,0,false);
 check('truncated process report with actual exit 0',truncated,cut,'blocked','report-format-invalid');
 check('producer declared truncated native capture',truncated,cut,'unknown','native-command-incomplete',{truncated:true});
 const wrongSchema=approval('wrong-schema'),bad=await run('wrong-report-schema',wrongSchema,0,true);
 check('complete actual output uses incorrect report data shape',wrongSchema,bad,'blocked','report-format-or-manifest-invalid');
 const failure=approval('business-fail'),failed=await run('business-assertion',failure,1,true);
 assert.match(failed.stderr,/AssertionError/);
 check('actual QA assertion failure with fully valid report',failure,failed,'fail','actual-case-failed');
 save('summary',{scope:'actual local child processes and raw reports with synthetic original/native/host metadata; evaluator only',localPackageSha:expectedDigest,
   sourceCommit:'8acea80a7f27a85499dd20c9b18f88c815c0c067',candidate:snapshot(),results});
 console.log(JSON.stringify({total:results.length,results:results.map(r=>({label:r.label,status:r.status,reason:r.reason}))}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
