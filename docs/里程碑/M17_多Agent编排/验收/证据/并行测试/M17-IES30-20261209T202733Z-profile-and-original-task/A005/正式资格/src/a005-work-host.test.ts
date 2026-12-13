import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {channel} from 'node:diagnostics_channel';
import type {ClientRequest,IncomingMessage} from 'node:http';
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,relative} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {expect,it} from 'vitest';
import {openDbClient} from '../../db/client';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore,type SecretCipher} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {ProjectService} from '../projects/project-service';
import {CapabilityService} from '../capabilities/capability-service';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {ResourceStore} from '../applications/resource-store';
import {createAgentWorkspace} from './wiring';
import {observeBotProfile} from '../bots/native-qualification';
import {NativeProfileQualificationService} from '../bots/native-profile-qualification';
import type {NativeProbeResolver} from '../bots/native-profile-probe';
import {runA005SingleDocumentWork,a005Fixture,a005Requirement,a005ExpectedHostTools} from './dev116-a005-single-document-observed';
import {createDev116WorkWitnessWriter} from './dev116-work-witness-writer';

const sha=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const endpoint='https://authorized-relay.invalid';
const model='claude-opus-5-5',effort='high' as const;
function exact(value:unknown,message:string):asserts value {
  if(!value)throw Error('isolated A005 precondition: '+message);
}
function cipher(key:Buffer):SecretCipher {
  return {
    isAvailable:()=>true,
    encrypt(value){
      const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);
      const payload=Buffer.concat([enc.update(value,'utf8'),enc.final()]);
      return Buffer.concat([iv,enc.getAuthTag(),payload]);
    },
    decrypt(value){
      const dec=createDecipheriv('aes-256-gcm',key,value.subarray(0,12));
      dec.setAuthTag(value.subarray(12,28));
      return Buffer.concat([dec.update(value.subarray(28)),dec.final()]).toString('utf8');
    },
  };
}

it('A005 host qualifies its own fresh Claude profile and executes the original single-document gate',async()=>{
  exact(process.platform==='darwin'&&process.env.ELECTRON_RUN_AS_NODE==='1','actual native Node-mode fixture');
  const root=realpathSync(process.env.WY_A005_QUAL_ROOT??'');
  exact(/^\/private\/tmp\/willyou-a005-native-[A-Za-z0-9]+$/.test(root)&&root===process.env.WY_A005_QUAL_ROOT&&(lstatSync(root).mode&0o077)===0,'private canonical root');
  const diagnostic=process.env.WY_A005_QUAL_DIAGNOSTIC==='1';
  const key=process.env.WY_A005_QUAL_EPHEMERAL;
  delete process.env.WY_A005_QUAL_EPHEMERAL;
  exact(typeof key==='string'&&/^sk-[A-Za-z0-9_-]{20,160}$/.test(key),'isolated provided credential');
  const home=join(root,'home'),tmp=join(root,'tmp'),userData=join(root,'userData'),groupRoot=join(userData,'bot-group-conversations');
  exact(process.env.HOME===home&&process.env.TMPDIR===tmp,'independent HOME and TMPDIR');
  exact(!Object.keys(process.env).some(k=>/^(OPENAI_|ANTHROPIC_|CLAUDE_CONFIG_DIR|CODEX_HOME|SMARTDD_CLI_HOME|AGY_|GEMINI_|GIT_CONFIG|SSH_)/.test(k)),'clean environment');
  const bundle=realpathSync('/private/tmp/willyou-a095-qualification.RLiipfQc/package/mac-arm64/WillYou.app');
  const nativeHelper=realpathSync(join(bundle,'Contents/Resources/native/willyou-process-identity'));
  const expected=JSON.parse(readFileSync('/private/tmp/willyou-a095-qualification.RLiipfQc/package-verification.json','utf8'));
  const originalFs=createRequire(import.meta.url)('original-fs') as typeof import('node:fs');
  exact(sha(originalFs.readFileSync(join(bundle,'Contents/Resources/app.asar')))===expected.asarSha256,'package hash');
  exact(sha(readFileSync(nativeHelper))===expected.native['native/willyou-process-identity'],'process helper hash');
  const cliRoot=realpathSync(readFileSync('/private/tmp/willyou-m17-full-cd4lle9o/a005-claude-tool-root','utf8').trim());
  exact(/^\/private\/tmp\/willyou-claude-2\.1\.334-[A-Za-z0-9]+$/.test(cliRoot),'approved private executable root');
  const toolReceipt=JSON.parse(readFileSync(join(cliRoot,'install-result.json'),'utf8'));
  const executable=realpathSync(join(cliRoot,'claude'));
  exact(executable===toolReceipt.installationPath&&sha(readFileSync(executable))===toolReceipt.executableSha256,'pinned verified binary');
  const isolatedEnv=()=>({
    PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',SHELL:'/bin/zsh',LANG:'en_US.UTF-8',
    HOME:home,USERPROFILE:home,TMPDIR:tmp,TMP:tmp,TEMP:tmp,
    XDG_DATA_HOME:join(home,'.local','share'),XDG_CONFIG_HOME:join(home,'.config'),XDG_CACHE_HOME:join(home,'.cache'),
    HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',
    NO_PROXY:'authorized-relay.invalid,127.0.0.1,localhost',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_TELEMETRY:'1',
  });
  const version=execFileSync(executable,['--version'],{cwd:home,env:isolatedEnv(),encoding:'utf8',timeout:12000,stdio:['ignore','pipe','ignore']}).trim().split(' ')[0];
  exact(version==='2.1.334'&&version===toolReceipt.version,'known native Claude version');
  const state={sourceCommit:expected.commit,sourceInventorySha256:JSON.parse(readFileSync('/private/tmp/willyou-a095-qualification.RLiipfQc/build-source-verification.json','utf8')).inventorySha256,asarSha256:expected.asarSha256,hostContract:expected.mainSha256,version,
    nativeExecutableSha256:sha(readFileSync(executable)),hostPid:process.pid,startedAt:new Date().toISOString(),providersConnected:0,qualificationStarts:0};
  const safe=(name:string,data:unknown)=>writeFileSync(join(root,name),JSON.stringify(data,null,2)+'\n',{mode:0o600});
  safe('progress.json',{...state,stage:'open isolated database'});
  const dbPath=join(userData,'will-qualification.sqlite');
  const client=openDbClient(dbPath);
  const memoryKey=randomBytes(32);
  let workspace:ReturnType<typeof createAgentWorkspace>|undefined,qualification:NativeProfileQualificationService|undefined;
  let report:Record<string,unknown>={...state,stage:'database'};
  const afterClose: Array<() => Promise<void>> = [];
  const relayChannel=channel('http.client.request.start');
  const observations:Array<Record<string,unknown>>=[];
  const observeRelay=(message:unknown)=>{
    const req=(message as {request?:ClientRequest}).request;
    if(!req||req.method!=='POST'||req.host!==new URL(endpoint).hostname||req.path?.split('?')[0]!=='/v1/messages')return;
    // Observe only safe transport facts. Do not change requests, transport, or
    // response delivery. Provider messages are inspected in memory and discarded.
    const rawBeta=String(req.getHeader('anthropic-beta')??'');
    const knownBeta=['claude-code','context-management','interleaved-thinking','fine-grained-tool-streaming','prompt-caching','effort'];
    const flags=rawBeta.split(',').map(x=>x.trim()).filter(tag=>knownBeta.some(p=>new RegExp('^'+p+'-\\d{4}-\\d{2}-\\d{2}$').test(tag)));
    const fact:Record<string,unknown>={sequence:observations.length+1,stage:stageName,length:Number(req.getHeader('content-length'))||null,
      detectedBetaFlags:flags,otherBetaFlagCount:rawBeta?rawBeta.split(',').length-flags.length:0,startedAt:new Date().toISOString()};
    observations.push(fact);safe('relay-observations.json',observations);
    req.on('response',(res:IncomingMessage)=>{
      fact.httpStatus=res.statusCode??null;
      safe('relay-observations.json',observations);
      if(!res.statusCode||res.statusCode<400)return;
      const chunks:Buffer[]=[];let bytes=0;
      res.on('data',(chunk:Buffer|string)=>{const buf=Buffer.from(chunk);bytes+=buf.length;if(bytes<=32768)chunks.push(buf);});
      res.once('end',()=>{
        let type='',message='';
        try {const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'))?.error;type=String(parsed?.type??'');message=String(parsed?.message??'');}catch{/* no provider text retained */}
        const allowed=new Set(['invalid_request_error','authentication_error','permission_error','not_found_error','rate_limit_error','api_error','overloaded_error','billing_error']);
        const categories={
          providerCapacity:/overloaded|rate limit|quota|capacity/i,
          providerAuthorization:/authenticat|api key|unrecognized account|permission denied/i,
          modelAvailability:/model.{0,60}(unsupported|not found|unavailable)|(unsupported|not found|unavailable).{0,60}model/i,
          unsupportedParameter:/unsupported parameter|unknown parameter|extra inputs|not permitted|not supported/i,
          beta:/beta header|anthropic-beta|beta feature/i,
          thinking:/thinking.{0,40}(unsupported|disabled|invalid|tokens)|output_config|reasoning/i,
          tools:/tool_use|tool_result|tool.{0,30}schema|tools\[/i,
          context:/context window|prompt is too long|context length|maximum context/i,
          upstreamRouting:/channel|provider.{0,20}routing|upstream/i,
        };
        fact.responseType=allowed.has(type)?type:'other-or-unavailable';
        fact.categories=Object.entries(categories).filter(([,pattern])=>pattern.test(message)).map(([k])=>k);
        fact.responseBytes=bytes;
        safe('relay-observations.json',observations);
      });
    });
    req.once('error',(error:NodeJS.ErrnoException)=>{fact.connectionFailed=true;fact.connectionClass=['ECONNRESET','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH'].includes(error.code??'')?error.code:null;safe('relay-observations.json',observations);});
  };

  let stageName = 'setup';
  relayChannel.subscribe(observeRelay);
  try{
    runBundledMigrations(client.sqlite); mkdirSync(groupRoot,{mode:0o700});
    const secrets=new SecretsStore(client.db,cipher(memoryKey)),agents=new AgentService(client.db,secrets),projects=new ProjectService(client.db,secrets);
    const capabilities=new CapabilityService({db:client.db,projects,secrets,userData});
    const processes=new MacProcessIdentityReader(nativeHelper),identity=processes.read(process.pid);
    exact(identity?.pid===process.pid&&processes.state(identity)==='running','current process identity');
    const resources=new ResourceStore(client.sqlite,userData,undefined,{processes});
    const host={instanceId:randomUUID(),pid:identity.pid,startedAt:identity.startedAt};
    let connectRequests=0;
    const transport:typeof fetch=async (input,init)=>{
      const url=new URL(input instanceof URL?input.href:typeof input==='string'?input:input.url);
      exact(url.origin===endpoint&&url.pathname==='/v1/messages'&&!url.search&&init?.method==='POST','isolated exact connectivity route');
      exact(++connectRequests===1,'one fresh connectivity operation');
      return fetch(input,{...init,redirect:'error'});
    };
    const providerService=new ProviderService(client.db,secrets,agents,{fetch:transport,timeoutMs:32000});
    workspace=createAgentWorkspace({sqlite:client.sqlite,agents,providers:providerService,capabilities,userData,baseEnv:isolatedEnv,processes,host,emitEvent(){},emitLive(){}});
    report={...state,stage:'actual provider connectivity'};
    safe('progress.json',report);
    const providerInput={name:'A005 isolated current Claude relay',preset:null,endpoints:{anthropic:endpoint},authType:'api-key' as const,key,
      models:[{id:model,name:model,offline:false,contextWindow:400000,availability:{claude:'untested' as const,codex:'untested' as const},claude:{reasoningLevels:[effort],defaultReasoning:effort}}],recommended:{claude:model}};
    const provider=diagnostic?agents.saveProvider({...providerInput,models:providerInput.models.map(m=>({...m,availability:{...m.availability,claude:'available'}}))}):await providerService.connect(providerInput);
    exact((diagnostic?connectRequests===0:connectRequests===1)&&provider.models.some(m=>m.id===model&&m.availability.claude==='available'),'actual provider connectivity');
    agents.recordTool({id:'a005-real-claude',kind:'claude',version,executable,installed:true,login:'none'});
    const profile=agents.saveConfig({name:'A005 dedicated provider profile',toolId:'a005-real-claude',source:'provider',providerId:provider.id,models:[model],defaultModel:model,isDefault:true,homeVisible:true});
    const target={kind:'profile' as const,profileId:profile.id,model,effort};
    const observation=observeBotProfile(agents,target,workspace.currentSubscriptionBinding);
    exact(observation.ready,'actual configured offering');
    const actualWorkspace=workspace;
    const resolve:NativeProbeResolver=async request=>{
      exact(request.profileId===profile.id&&request.model===model&&request.effort===effort,'exact target');
      exact(/^bot-native-probes\/probe-[A-Za-z0-9]+\/work$/.test(relative(userData,request.cwd)),'independent synthetic CWD');
      const launched=await actualWorkspace.resolveQualificationLaunch(request);
      safe('resolver-witness.json',{
        actualKind:launched.driverId,pathMatches:launched.executable.path===executable,
        actualVersion:launched.executable.version,modelMatches:launched.model===model,
        baseOriginMatches:!!launched.env.ANTHROPIC_BASE_URL&&new URL(launched.env.ANTHROPIC_BASE_URL).href===endpoint+'/',
        apiModeMatches:launched.env.ANTHROPIC_API_KEY===key,governed:launched.compatibility.governedWorkIsolation===1,
        extensions:launched.compatibility.extensions,settingsCount:launched.settingSources?.length,argsCount:launched.extraArgs.length,
        homeMatches:launched.env.HOME===join(launched.stateRoot,'home'),
      });
      exact(launched.driverId==='claude-sdk'&&launched.model===model&&launched.executable.path===executable&&launched.executable.version===version,'actual launch target');
      exact(launched.compatibility.source==='provider'&&launched.compatibility.governedWorkIsolation===1&&launched.compatibility.extensions===false,'governed actual use');
      exact(launched.env.ANTHROPIC_BASE_URL&&new URL(launched.env.ANTHROPIC_BASE_URL).href===endpoint+'/'&&launched.env.ANTHROPIC_API_KEY===key,'exact API credential and intended origin');
      exact(launched.settingSources?.length===0&&launched.extraArgs.length===0,'no user settings or extra CLI extensions');
      exact(launched.env.HOME===join(launched.stateRoot,'home'),'independent native home');
      launched.assertCurrent?.();
      return launched;
    };
    if(diagnostic){
      report={...state,stage:'offline physical resolver diagnostic',connectRequests:0,qualificationStarts:0};
      const cwd=join(userData,'bot-native-probes','probe-offlinex','work');
      mkdirSync(cwd,{mode:0o700,recursive:true});
      try{
        await resolve({profileId:profile.id,cwd,runId:randomUUID(),model,effort});
        report.resolved=true;
      }catch(error){
        report.resolved=false;
        report.reason=error instanceof Error?error.message.replaceAll(key,'[fixture]'):String(error);
      }
      return;
    }
    qualification=new NativeProfileQualificationService({store:workspace.store,runs:workspace.runs,agents,resolve,probeRoot:join(userData,'bot-native-probes'),groupRoot,
      resources,hostContract:expected.mainSha256,subscriptionBinding:workspace.currentSubscriptionBinding});
    stageName='native qualification';
    const requestId=randomUUID();
    report={...state,providersConnected:1,connectRequests,qualificationStarts:1,stage:'actual qualification',profileId:profile.id,requestId,initial:qualification.status(target)};
    const start=qualification.start({target,requestId});
    exact(start.state==='running','original receipt started');
    let current=start;
    while(current.state==='running'){
      safe('progress.json',{...report,current});
      await delay(1500);
      const observed=qualification.receipt({target,requestId});
      exact(observed?.requestId===requestId,'same persisted original receipt');
      current=observed;
    }
    const proof=qualification.profileProof(target);
    report={...report,current,proof:proof?{id:proof.id,digest:proof.digest,driverId:proof.driverId,tier:proof.tier,version:proof.version}:null,
      noNewTasks:client.sqlite.prepare('SELECT COUNT(*) FROM agent_tasks').pluck().get()===0,
      noWorkRuns:client.sqlite.prepare('SELECT COUNT(*) FROM bot_work_runs').pluck().get()===0};
    exact(current.state==='verified'&&proof,'current real qualification completed before formal Work');
    exact(report.noNewTasks&&report.noWorkRuns,'qualification created no actual business records');
    await delay(200);
    const owner=identity,qualificationProof=proof;
    const dbIdentity=lstatSync(dbPath),rootIdentity=lstatSync(root);
    const physicalNames=new Set(['home','tmp','userData']);
    const orderedStages=['preparation','launch-preflight','work-execution','closed-observation'];
    let nextStage=0;
    let currentRealScope:Readonly<Record<string,unknown>>|undefined;
    let outboundWorkArmed=false;
    function assertWorkScope() {
      exact(processes.state(owner)==='running'&&process.pid===owner.pid,'exact isolated owner birth');
      const present=lstatSync(root),database=lstatSync(dbPath);
      exact(realpathSync(root)===root&&present.dev===rootIdentity.dev&&present.ino===rootIdentity.ino&&(present.mode&0o077)===0,'exact private workspace');
      exact(realpathSync(dbPath)===dbPath&&database.dev===dbIdentity.dev&&database.ino===dbIdentity.ino&&database.isFile(),'same isolated producer database');
      exact(process.env.HOME===home&&process.env.TMPDIR===tmp,'same scoped parent process');
      for(const name of physicalNames){
        const path=join(root,name);
        exact(realpathSync(path)===path&&(lstatSync(path).mode&0o077)===0,'private contained resources');
      }
      const actual=qualification?.profileProof(target);
      exact(actual?.id===qualificationProof.id&&actual.digest===qualificationProof.digest&&actual.tier==='ask','same verified scope only');
      exact(observeBotProfile(agents,target,workspace?.currentSubscriptionBinding).ready,'selected model remains stable');
    }
    const observer=createDev116WorkWitnessWriter(root,{
      assertScope:assertWorkScope,
      async authorizeStage(stage,facts) {
        assertWorkScope();
        exact(stage===orderedStages[nextStage]&&facts.fixture===a005Fixture.identity&&facts.runRoot===root&&facts.userData===userData,'original private document phase sequence');
        exact(facts.syntheticRequirementDigest===sha(a005Requirement),'only approved synthetic document input');
        exact(JSON.stringify(facts.target)===JSON.stringify(target)&&JSON.stringify(facts.hostTools)===JSON.stringify(a005ExpectedHostTools),'fixed managed model and runtime tools');
        const database=facts.database as {path:string,device:number,inode:number};
        exact(database.path===dbPath&&database.device===dbIdentity.dev&&database.inode===dbIdentity.ino,'same actual Work store');
        const claim=facts.originalProof as {id:string,digest:string};
        exact(claim.id===proof.id&&claim.digest===proof.digest,'actual current proof never imported');
        const count=(table:string)=>Number(client.sqlite.prepare('SELECT COUNT(*) FROM '+table).pluck().get());
        exact(count('projects')===1&&count('bot_works')===1,'one synthetic project and one formal Work');
        const present=client.sqlite.prepare('SELECT id FROM bot_works WHERE id=?').pluck().get(facts.workId);
        exact(present===facts.workId,'original committed Work identity');
        if(stage==='preparation'){
          exact(!outboundWorkArmed&&count('agent_tasks')===0&&count('bot_work_runs')===0&&count('agent_delegations')===0,'no previous live work or unknown request replay');
          outboundWorkArmed=true;
        } else {
          exact(outboundWorkArmed&&currentRealScope?.workId===facts.workId&&currentRealScope?.requirementDigest===facts.requirementDigest,'no Work or requirement drift');
          if(stage==='launch-preflight'||stage==='work-execution') {
            exact(count('bot_work_runs')===0&&typeof facts.planDigest==='string'&&facts.planDigest.length===64,'current validated candidate and zero original run');
          } else {
            exact(count('bot_work_runs')===1&&count('agent_delegations')===0,'one actual run without extra delegate');
          }
        }
        currentRealScope=facts;
        nextStage++;
        stageName=stage;
        report={...report,stage:'actual managed private document',workStage:stage,workId:facts.workId,planId:facts.planId??null};
        safe('progress.json',report);
      }
    });
    stageName='assemble private production runtime';
    report={...report,stage:'assemble private production runtime'};
    safe('progress.json',report);
    const resourceRoot=join(bundle,'Contents','Resources');
    const mailWorkerPath=join(resourceRoot,'app.asar','out','main','m10-mail-reader.js');
    const capabilityBundlesPath=realpathSync(join(resourceRoot,'capability-bundles'));
    exact(existsSync(mailWorkerPath)&&capabilityBundlesPath.startsWith(resourceRoot+'/'),'exact packaged independent resources');
    const work=await runA005SingleDocumentWork({
      runRoot:root,userData,sqlite:client.sqlite,db:client.db,secrets,projects,capabilities,
      workspace,agents,providerService,resources,profileService:qualification,target,qualificationReceipt:proof,
      hostIdentity:host,processes,helperPath:nativeHelper,capabilityBundlesPath,
      deferAfterWorkspaceClose(fn){afterClose.push(fn);}
    },{...observer,mailWorkerPath,waitPreparationMs:350000,waitExecutionMs:600000});
    exact(nextStage===orderedStages.length,'every original work phase reconciled');
    report={...report,stage:'finished formal host document',workStage:'closed-observation',work};
  }catch(error){
    const message=error instanceof Error?error.message.replaceAll(key,'[credential]').replace(/\bsk-[A-Za-z0-9_-]{16,}/g,'[credential]').slice(0,350):'nonerror-failure';
    report={...report,setupFailure:{stage:stageName,detail:message}};
    safe('progress.json',report);
  }finally{
    try{
      await qualification?.close();
      await workspace?.closeAll();
      for(const callback of afterClose) await callback();
      report={...report,sqliteQuickCheck:client.sqlite.pragma('quick_check',{simple:true}),foreignKeyViolations:client.sqlite.pragma('foreign_key_check'),closedNormally:true};
    }finally{
      client.close();
      relayChannel.unsubscribe(observeRelay);
      memoryKey.fill(0);
      safe('result.json',{...report,finishedAt:new Date().toISOString()});
    }
  }
  expect((report.setupFailure??null)).toBeNull();
  expect(report.closedNormally).toBe(true);
},1350000);
