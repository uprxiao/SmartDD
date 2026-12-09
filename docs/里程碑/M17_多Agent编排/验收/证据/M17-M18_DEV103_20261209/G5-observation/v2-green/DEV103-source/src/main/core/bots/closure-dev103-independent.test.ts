import {randomUUID,createHash} from 'node:crypto';
import {describe,it,expect} from 'vitest';
import {TimelineProjector} from '../agent/timeline';
import {botCanonicalDigest} from './content-store';
import {reportedNativeCommand,nativeCommandObservationSchema} from './native-command-observation';
import {assessSoftwareTestObservation,softwareTestManifestSchema,softwareTestHostCaptureSchema} from './software-test-observation';

// Independent benign synthetic facts only. No command, native executable,
// provider, App, external path, software-test authority, or actual project.
const sha=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
function project(command:unknown,cwd:unknown,output:unknown,exit:unknown){
  const p=new TimelineProjector('codex-app-server',Date.now,true,true);
  const [item]=p.project({type:'item.completed',itemType:'commandExecution',nativeItemId:'synthetic-observation',
    payload:{id:'synthetic-observation',type:'commandExecution',command,cwd,aggregatedOutput:output,exitCode:exit,status:'completed'}});
  expect(item.type).toBe('command_execution');
  const raw=item.payload as Record<string,unknown>;
  const complete=(raw.nativeReceipt as {complete:boolean}).complete&&!raw.outputTruncated;
  return {item,raw,complete,observed:reportedNativeCommand('codex-app-server',raw,complete)};
}
const command='pure synthetic observation identity',cwd='/private/independent-synthetic-observation';
function fixture(cases=[{id:'case-1',status:'passed'},{id:'case-2',status:'passed'}],exit=0){
  const author={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID(),attemptId:randomUUID()};
  const executor={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID()};
  const runner={id:'reviewed-verifier',revisionDigest:sha('known revision'),executableDigest:sha('known executable'),
    configurationDigest:sha('known config'),caseDefinitionDigest:sha('known definition'),reporterDigest:sha('known independent reporter')};
  const snapshot={repositoryIdentityDigest:sha('private repo'),workspaceIdentityDigest:sha('private root'),commit:'a'.repeat(40),tree:'b'.repeat(40),contentsDigest:sha('sealed innocent bytes'),clean:true as const};
  const m=softwareTestManifestSchema.parse({schema:1,verificationId:'legitimate-frozen-validation',workRunId:randomUUID(),attemptId:randomUUID(),
    contractDigest:sha('current contract'),validationKey:'ordinary-defensive-case',kind:'actual-test',executor,
    target:{artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:sha('sealed version')},targetAuthor:author,
    independentOf:[author],snapshot,runner,expectedCommandDigest:sha(command),expectedCwdDigest:sha(cwd),caseIds:['case-1','case-2']});
  const md=botCanonicalDigest(m),report=JSON.stringify({format:'willyou-software-result-v1',manifestDigest:md,cases});
  const source={taskId:executor.taskId,runId:randomUUID(),turnId:randomUUID(),bindingId:randomUUID(),generation:2,driverId:'codex-app-server' as const,nativeTurnId:randomUUID()};
  const itemId=randomUUID(),p=project(command,cwd,report,exit);
  const raw=nativeCommandObservationSchema.parse({schema:1,originalOperationId:'m14-item:'+itemId,originalDigest:sha('actual original identity'),
    bodyDigest:sha('body'),source,item:{id:itemId,revision:2,nativeKeyDigest:sha('bound key'),
      firstObserved:{sequence:1,observedAt:100},terminalObserved:{sequence:2,observedAt:200},state:'completed',receiptStatus:'completed'},
    complete:p.complete,reported:p.observed,snapshotAuthority:'not-established',softwareVerdict:'not-established'});
  const h=softwareTestHostCaptureSchema.parse({schema:1,manifestDigest:md,workRunId:m.workRunId,attemptId:m.attemptId,contractDigest:m.contractDigest,
    executor,source,runner,commandDigest:sha(command),cwdDigest:sha(cwd),
    launch:{receiptId:'approved-capture-launch',observedAt:80,snapshot},terminal:{receiptId:'approved-capture-terminal',observedAt:199,snapshot,
      originalOperationId:raw.originalOperationId,originalDigest:raw.originalDigest,bodyDigest:raw.bodyDigest,outputDigest:sha(report),exitCode:exit,
      reporter:{receiptId:'verified-independent-reporter',receiptDigest:sha('known reporter receipt'),producerDigest:runner.reporterDigest,outputDigest:sha(report)}}});
  return {m,report,raw,h};
}

describe('DEV103 independent passive observation defensive contract',()=>{
  it('does not infer actual command identity from a non-string native command field',()=>{
    const p=project({display:'ordinary synthetic descriptor'},cwd,'benign text',0);
    expect(p.observed.commandDigest).toBeNull();
  });
  it('preserves only actual complete string output and exact UTF-8, not display conversion or ambiguous exit',()=>{
    const good=project(command,cwd,'中文\n🙂',0);
    expect(good.complete).toBe(true);
    expect(good.observed).toMatchObject({commandDigest:sha(command),cwdDigest:sha(cwd),exitCode:0,outputDigest:sha('中文\n🙂'),outputBytes:Buffer.byteLength('中文\n🙂')});
    const incomplete=project(command,cwd,{display:'ordinary synthetic descriptor'},0);
    expect(incomplete.complete).toBe(false);
    expect(incomplete.observed).toMatchObject({outputDigest:null,outputBytes:null});
    expect(project(command,{display:'private placeholder'},'benign text','0').observed).toMatchObject({cwdDigest:null,exitCode:null});
  });
  it('keeps raw success blocked with no independent trusted capture and no available original report',()=>{
    const f=fixture();
    expect(f.raw.softwareVerdict).toBe('not-established');
    expect(assessSoftwareTestObservation(f.m,f.raw,null,f.report)).toEqual({status:'blocked',reason:'trusted-launch-terminal-capture-missing'});
    expect(assessSoftwareTestObservation(f.m,f.raw,f.h,null)).toEqual({status:'unknown',reason:'complete-original-report-unavailable'});
    // A completely assumed trusted host fact vector is only a positive pure
    // normalization control: not a real authority or BotEvidenceProof.
    const positive=assessSoftwareTestObservation(f.m,f.raw,f.h,f.report);
    expect(positive).toMatchObject({status:'pass',counts:{passed:2,failed:0,skipped:0}});
    expect(positive).not.toHaveProperty('fullOutput');
  });
  it('does not inherit an old native source, different original body/capture or unrelated verification output',()=>{
    const f=fixture();
    const changedNative={...f.raw,source:{...f.raw.source,nativeTurnId:randomUUID()}};
    expect(assessSoftwareTestObservation(f.m,changedNative,f.h,f.report)).toMatchObject({status:'blocked'});
    expect(assessSoftwareTestObservation(f.m,f.raw,{...f.h,terminal:{...f.h.terminal,bodyDigest:sha('other retained body')}},f.report)).toMatchObject({status:'blocked'});
    expect(assessSoftwareTestObservation(f.m,f.raw,{...f.h,launch:{...f.h.launch,snapshot:{...f.h.launch.snapshot,contentsDigest:sha('old contents')}}},f.report)).toMatchObject({status:'blocked'});
    expect(assessSoftwareTestObservation(f.m,f.raw,f.h,f.report+'\n')).toEqual({status:'unknown',reason:'complete-original-report-unavailable'});
  });
  it('retains observed business negative separately from transport completion and nonzero alone',()=>{
    const f=fixture([{id:'case-1',status:'passed'},{id:'case-2',status:'failed'}],0);
    expect(assessSoftwareTestObservation(f.m,f.raw,f.h,f.report)).toMatchObject({status:'fail',reason:'actual-case-failed',exitCode:0});
    const nonzero=fixture(undefined,3);
    expect(assessSoftwareTestObservation(nonzero.m,nonzero.raw,nonzero.h,nonzero.report)).toMatchObject({status:'blocked',reason:'runner-did-not-complete-successfully'});
  });
});
