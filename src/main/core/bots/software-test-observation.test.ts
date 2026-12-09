import {createHash,randomUUID} from 'node:crypto';
import {describe,expect,it} from 'vitest';
import {botCanonicalDigest} from './content-store';
import {nativeCommandObservationSchema,reportedNativeCommand} from './native-command-observation';
import {assessSoftwareTestObservation,softwareTestManifestSchema,softwareTestHostCaptureSchema} from './software-test-observation';

// These are controlled host-fact/parser tests only: no real command, model,
// native writer, project ACL, software-test grant or production gate.
const sha=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const copy=<T>(v:T):T=>structuredClone(v);
const nativeCommandFields={schema:1,commandExact:true,cwdExact:true,exitCodeExact:true};
function fixture(options:{kind?:'author-self-test'|'actual-test',exit?:number,results?:{id:string;status:string}[],reportOverride?:string}={}){
  const kind=options.kind??'actual-test',targetAuthor={memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID(),attemptId:randomUUID()};
  const executor=kind==='author-self-test'?{memberId:targetAuthor.memberId,memberRevisionId:targetAuthor.memberRevisionId,taskId:targetAuthor.taskId}:
    {memberId:randomUUID(),memberRevisionId:randomUUID(),taskId:randomUUID()};
  const runner={id:'fixed-fixture-verifier',revisionDigest:sha('runner revision'),executableDigest:sha('runner executable'),configurationDigest:sha('runner config'),caseDefinitionDigest:sha('approved cases'),reporterDigest:sha('separately trusted reporter')};
  const snapshot={repositoryIdentityDigest:sha('repo'),workspaceIdentityDigest:sha('workspace'),commit:'1'.repeat(40),tree:'2'.repeat(40),contentsDigest:sha('immutable current source'),clean:true as const};
  const command='benign synthetic test identity',cwd='/private/controlled-software-report-fixture';
  const m=softwareTestManifestSchema.parse({schema:1,verificationId:'frozen-test',workRunId:randomUUID(),attemptId:kind==='author-self-test'?targetAuthor.attemptId:randomUUID(),contractDigest:sha('frozen current node'),
    validationKey:'qa-suite',kind,executor,target:{artifactId:randomUUID(),versionId:randomUUID(),ordinal:2,digest:sha('current artifact')},targetAuthor,
    independentOf:kind==='actual-test'?[targetAuthor]:[],snapshot,runner,expectedCommandDigest:sha(command),expectedCwdDigest:sha(cwd),caseIds:['AC-01','AC-02']});
  const md=botCanonicalDigest(m),results=options.results??[{id:'AC-02',status:'passed'},{id:'AC-01',status:'passed'}];
  const report=options.reportOverride??JSON.stringify({format:'willyou-software-result-v1',manifestDigest:md,cases:results});
  const source={taskId:executor.taskId,runId:randomUUID(),turnId:randomUUID(),bindingId:randomUUID(),generation:1,driverId:'codex-app-server' as const,nativeTurnId:randomUUID()},itemId=randomUUID();
  const native=nativeCommandObservationSchema.parse({schema:1,originalOperationId:'m14-item:'+itemId,originalDigest:sha('original M14 identity'),bodyDigest:sha('full raw item'),source,
    item:{id:itemId,revision:2,nativeKeyDigest:sha('native item'),firstObserved:{sequence:45,observedAt:12},terminalObserved:{sequence:57,observedAt:20},state:'completed',receiptStatus:'completed'},complete:true,
    reported:reportedNativeCommand('codex-app-server',{command,cwd,exitCode:options.exit??0,output:report,nativeCommandFields},true),snapshotAuthority:'not-established',softwareVerdict:'not-established'});
  const h=softwareTestHostCaptureSchema.parse({schema:1,manifestDigest:md,workRunId:m.workRunId,attemptId:m.attemptId,contractDigest:m.contractDigest,executor,source,runner,
    commandDigest:sha(command),cwdDigest:sha(cwd),launch:{receiptId:'approved-actual-launch',observedAt:10,snapshot},
    terminal:{receiptId:'approved-actual-terminal',observedAt:19,snapshot,originalOperationId:native.originalOperationId,originalDigest:native.originalDigest,bodyDigest:native.bodyDigest,outputDigest:sha(report),exitCode:options.exit??0,
      reporter:{receiptId:'independent-actual-reporter-receipt',receiptDigest:sha('actual reporter attestation'),producerDigest:runner.reporterDigest,outputDigest:sha(report)}}});
  return {m,native,h,report,assess:(manifest:unknown=m,raw:unknown=native,capture:unknown|null=h,text:string|null=report)=>assessSoftwareTestObservation(manifest,raw,capture,text)};
}

describe('read-only native command observation, not a launch or software verdict',()=>{
  it('retains exact reported Codex digests without raw command/path/output and never guesses a textual exit',()=>{
    const command='fixed harmless fixture',cwd='/own/private/fixture',output='汉字 🙂\nexit code 8';
    expect(reportedNativeCommand('codex-app-server',{command,cwd,output,exitCode:0,nativeCommandFields},true)).toEqual({fieldProvenance:'codex-native-fields-v1',commandDigest:sha(command),cwdDigest:sha(cwd),exitCode:0,outputDigest:sha(output),outputBytes:Buffer.byteLength(output)});
    expect(reportedNativeCommand('codex-app-server',{command,cwd,output,exitCode:'8',nativeCommandFields},false)).toEqual({fieldProvenance:'codex-native-fields-v1',commandDigest:sha(command),cwdDigest:sha(cwd),exitCode:null,outputDigest:null,outputBytes:null});
    expect(reportedNativeCommand('codex-app-server',{command,cwd,output,exitCode:0},true)).toEqual({fieldProvenance:'legacy-projection',commandDigest:null,cwdDigest:null,exitCode:null,outputDigest:sha(output),outputBytes:Buffer.byteLength(output)});
    expect(reportedNativeCommand('codex-app-server',{command:'{"display":"coerced object"}',cwd,output,exitCode:0,nativeCommandFields:{...nativeCommandFields,commandExact:false}},true).commandDigest).toBeNull();
    for(const driver of ['claude-sdk','antigravity-acp'] as const)expect(reportedNativeCommand(driver,{command,cwd,output,exitCode:0,nativeCommandFields},true)).toEqual({fieldProvenance:'unsupported-driver',commandDigest:null,cwdDigest:null,exitCode:null,outputDigest:null,outputBytes:null});
  });
});

describe('G5 frozen actual software-test assessment contract (controlled host facts)',()=>{
  it.each(['actual-test','author-self-test'] as const)('binds complete trusted original %s and every frozen test case',kind=>{
    const f=fixture({kind}),r=f.assess();expect(r).toMatchObject({status:'pass',kind,key:f.m.validationKey,target:f.m.target,manifestDigest:botCanonicalDigest(f.m),originalOperationId:f.native.originalOperationId,originalDigest:f.native.originalDigest,
      exitCode:0,cases:[{id:'AC-01',status:'passed'},{id:'AC-02',status:'passed'}],counts:{passed:2,failed:0,skipped:0}});
    expect(f.assess()).toEqual(r); // pure/idempotent; registration is a separate exact host ledger operation
    expect(f.native.softwareVerdict).toBe('not-established');
  });
  it('requires a separate trusted launch, terminal and reporter capture even for a complete successful raw command',()=>{
    const f=fixture();expect(f.assess(f.m,f.native,null)).toEqual({status:'blocked',reason:'trusted-launch-terminal-capture-missing'});
    const untrusted=copy(f.h) as any;delete untrusted.terminal.reporter;expect(f.assess(f.m,f.native,untrusted)).toMatchObject({status:'blocked'});
    expect(f.assess({...f.m,command:'arbitrary text'},f.native,f.h)).toMatchObject({status:'blocked'});
  });
  it('keeps actual failures, skipped, incomplete and nonzero-without-business-failure separated',()=>{
    for(const exit of [0,17]){
      const f=fixture({exit,results:[{id:'AC-01',status:'failed'},{id:'AC-02',status:'passed'}]});
      expect(f.assess()).toMatchObject({status:'fail',exitCode:exit,counts:{passed:1,failed:1,skipped:0}});
    }
    expect(fixture({exit:2}).assess()).toMatchObject({status:'blocked',reason:'runner-did-not-complete-successfully'});
    expect(fixture({results:[{id:'AC-01',status:'passed'},{id:'AC-02',status:'skipped'}]}).assess()).toMatchObject({status:'blocked',reason:'actual-case-skipped'});
    const f=fixture(),truncated={...f.native,complete:false,reported:{...f.native.reported,outputDigest:null,outputBytes:null}};
    expect(f.assess(f.m,truncated)).toMatchObject({status:'unknown',reason:'native-command-incomplete'});
    expect(f.assess(f.m,{...f.native,reported:{...f.native.reported,exitCode:null}})).toMatchObject({status:'unknown'});
    expect(f.assess(f.m,{...f.native,reported:{...f.native.reported,fieldProvenance:'legacy-projection',commandDigest:null,cwdDigest:null,exitCode:null}})).toMatchObject({status:'unknown'});
    expect(f.assess(f.m,f.native,f.h,f.report+' changed')).toMatchObject({status:'unknown',reason:'complete-original-report-unavailable'});
  });
  it('does not inherit the author identity, a different native turn, an older target, or a changed command/runner',()=>{
    const f=fixture(),sameMember={...f.m,executor:{...f.m.executor,memberId:f.m.targetAuthor.memberId}};
    expect(f.assess(sameMember)).toMatchObject({status:'blocked',reason:'frozen-manifest-invalid'});
    expect(f.assess({...f.m,executor:{...f.m.executor,taskId:f.m.targetAuthor.taskId}})).toMatchObject({status:'blocked',reason:'frozen-manifest-invalid'});
    const self=fixture({kind:'author-self-test'});expect(self.assess({...self.m,attemptId:randomUUID()})).toMatchObject({status:'blocked',reason:'frozen-manifest-invalid'});
    for(const change of [
      {...f.h,workRunId:randomUUID()}, {...f.h,attemptId:randomUUID()}, {...f.h,contractDigest:sha('other')},
      {...f.h,source:{...f.h.source,turnId:randomUUID()}}, {...f.h,source:{...f.h.source,bindingId:randomUUID()}},
      {...f.h,source:{...f.h.source,generation:2}}, {...f.h,runner:{...f.h.runner,caseDefinitionDigest:sha('other cases')}},
      {...f.h,executor:{...f.h.executor,memberRevisionId:randomUUID()}},
    ])expect(f.assess(f.m,f.native,change)).toMatchObject({status:'blocked',reason:'frozen-runner-or-owner-mismatch'});
    for(const change of [
      {...f.h,commandDigest:sha('other command')}, {...f.h,cwdDigest:sha('other cwd')},
      {...f.h,terminal:{...f.h.terminal,originalDigest:sha('other original')}}, {...f.h,terminal:{...f.h.terminal,exitCode:1}},
    ])expect(f.assess(f.m,f.native,change)).toMatchObject({status:'blocked',reason:'original-command-identity-mismatch'});
    expect(f.assess({...f.m,target:{...f.m.target,versionId:randomUUID(),digest:sha('new target')}})).toMatchObject({status:'blocked',reason:'frozen-runner-or-owner-mismatch'});
  });
  it('requires both physical snapshot observations and the exact independent reporter identity',()=>{
    const f=fixture();for(const change of [
      {...f.h,launch:{...f.h.launch,snapshot:{...f.h.launch.snapshot,commit:'3'.repeat(40)}}},
      {...f.h,terminal:{...f.h.terminal,snapshot:{...f.h.terminal.snapshot,tree:'4'.repeat(40)}}},
      {...f.h,terminal:{...f.h.terminal,snapshot:{...f.h.terminal.snapshot,workspaceIdentityDigest:sha('different physical root')}}},
    ])expect(f.assess(f.m,f.native,change)).toEqual({status:'blocked',reason:'actual-snapshot-not-frozen-target'});
    expect(f.assess(f.m,f.native,{...f.h,terminal:{...f.h.terminal,reporter:{...f.h.terminal.reporter,producerDigest:sha('arbitrary stdout producer')}}})).toEqual({status:'blocked',reason:'trusted-reporter-identity-mismatch'});
  });
  it('never accepts missing, duplicate, extra, malformed or unrelated frozen case results',()=>{
    for(const results of [[{id:'AC-01',status:'passed'}],[{id:'AC-01',status:'passed'},{id:'AC-01',status:'passed'}],[{id:'AC-01',status:'passed'},{id:'OTHER',status:'passed'}]])
      expect(fixture({results}).assess()).toEqual({status:'blocked',reason:'actual-case-set-not-exact'});
    for(const reportOverride of ['not a JSON report','',JSON.stringify({format:'willyou-software-result-v1',manifestDigest:sha('other manifest'),cases:[{id:'AC-01',status:'passed'},{id:'AC-02',status:'passed'}]})])
      expect(fixture({reportOverride}).assess()).toMatchObject({status:'blocked'});
    const f=fixture(),ambiguous=f.report.replace('"format":','"format":"wrong","format":');
    const command={...f.native,reported:{...f.native.reported,outputDigest:sha(ambiguous),outputBytes:Buffer.byteLength(ambiguous)}};
    const capture={...f.h,terminal:{...f.h.terminal,outputDigest:sha(ambiguous),reporter:{...f.h.terminal.reporter,outputDigest:sha(ambiguous)}}};
    expect(f.assess(f.m,command,capture,ambiguous)).toEqual({status:'blocked',reason:'report-format-or-manifest-invalid'});
  });
});
