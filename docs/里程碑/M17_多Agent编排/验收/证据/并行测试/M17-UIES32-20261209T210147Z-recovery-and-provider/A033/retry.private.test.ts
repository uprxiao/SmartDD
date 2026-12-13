import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { expect, it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from '../agent/agent-store';
import { DirectoryQueue } from '../agent/directory-queue';
import type { TreeRef } from '../agent/turn-diff-worker';
import { BotActorService } from './actor-service';
import { BotArtifactRepository } from './artifact-repository';
import { BotAttemptService } from './attempt-service';
import { BotConfigurationService } from './configuration-service';
import { BotContentStore, botCanonicalDigest } from './content-store';
import { BotContextRuntime } from './context-runtime';
import { BotEvidenceService } from './evidence-service';
import { M14AttemptLifecycleAuthority } from './m14-attempt-lifecycle-authority';
import { NativeDocumentWorkRuntime } from './native-document-work';
import { BotNativeQualification } from './native-qualification';
import { BotPlanService } from './plan-service';
import { BotQualityService } from './quality-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';
import { assertBundledSoftwareNode } from './software-node-runtime';
import { readSoftwareTestGitTree } from './software-test-git-tree';
import { runApprovedNodeVerification, SoftwareVerificationBlocked, trustedNodeRecipeSchema } from './software-test-runner';

const root='/private/tmp/willyou-a033-retry.Jh5d0rlv';
const nativeRoot='/private/tmp/willyou-a095-qualification.RLiipfQc/package/mac-arm64/WillYou.app/Contents/Resources/native';
const history=JSON.parse(readFileSync(join(root,'evidence','original.json'),'utf8'));
const scenario=process.env.WY_A033_RETRY_STAGE;
if(scenario!=='default'&&scenario!=='approved')throw new Error('Exact scope and execution stage are required');
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',[
  '--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',cwd,...args,
],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:join(root,'home'),GIT_CONFIG_NOSYSTEM:'1',
GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'},timeout:5000}).trim();

const record=(name:string,value:unknown)=>writeFileSync(join(root,'evidence',name+'-'+scenario+'.json'),
  JSON.stringify(value,null,2)+'\n',{mode:0o600});
const unused=<T extends object>(context:string)=>new Proxy({},{
  get(_object,key){throw new Error('Unexpected dependency for read-only '+context+': '+String(key));},
}) as T;
function scopedAuthorizer(){
  const db=new Database(':memory:');
  runBundledMigrations(db);
  db.pragma('foreign_keys=OFF');
  try {
    // Exact rows exported from the shelled pre-E immutable checkpoint. The
    // in-memory read-only quality branch consumes no owner or dispatch data.
    const load=(table:string,row:Record<string,string|number|null>)=>{
      const columns=Object.keys(row);
      if(!columns.every(name=>/^[a-z_]+$/.test(name)))throw new Error('Unsafe source column');
      db.prepare('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')').run(...Object.values(row));
    };
    load('bot_artifacts',history.artifact);
    load('bot_review_receipts',history.review);
    load('bot_execution_attempts',history.attempt);
    db.pragma('query_only=ON');
    const store=new AgentStore(db),works=new BotWorkService(db,join(root,'unused-work-files'));
    const teams=new BotTeamService(new BotConfigurationService(db,join(root,'unused-config-files')));
    const actors=new BotActorService(works,teams),plans=new BotPlanService(works,teams,actors);
    const content=new BotContentStore(db,join(root,'unused-artifact-files')),artifacts=new BotArtifactRepository(db,content,plans);
    const attempts=new BotAttemptService(works,actors,plans,content,artifacts);
    const quality=new BotQualityService(attempts,artifacts,new BotEvidenceService(attempts,artifacts),actors,plans);
    const previous=attempts.row(history.attempt.id);
    const lifecycle=new M14AttemptLifecycleAuthority(store,new DirectoryQueue(store),unused('admission state'));
    const document=new NativeDocumentWorkRuntime({...unused<ConstructorParameters<typeof NativeDocumentWorkRuntime>[0]>('native document options'),store} as ConstructorParameters<typeof NativeDocumentWorkRuntime>[0]);
    const native=new BotNativeQualification(unused('native qualification options'),document);
    const runtime=new BotContextRuntime({store,works,teams,actors,plans,attempts,artifacts,lifecycle,quality,
      admissions:unused('admission state'),runs:unused('native activity')},native.context);
    const reason='verification-retry';
    // Exercise the existing production function that is attached as the
    // quality half of reserveReattempt, with the exact retained public rows.
    const eligible=Reflect.get(quality,'reattemptAllowed').call(quality,previous,reason);
    const result={reason,attemptId:previous.id,verdict:history.review.verdict,version:history.review.target_version_id,
      qualityEligible:eligible,documentAllows:document.context.reattempt?.(previous,reason),
      qualificationAllows:native.context.reattempt?.(previous,reason),hostAllows:runtime.authorizeReattempt(previous,reason),
      failureCycle:quality.failureCycle(history.artifact.id,history.review.binding_key)};
    expect(result).toMatchObject({qualityEligible:true,documentAllows:false,qualificationAllows:false,hostAllows:false,failureCycle:{count:0}});
    return result;
  }finally{db.close();}
}

it('separates the original missing committed input from temporary environment failure and exercises the current production same-version reattempt authorizers',async()=>{
  const packagePath=join(dirname(nativeRoot),'app.asar');
  expect(execFileSync('/usr/bin/shasum',['-a','256',packagePath],{encoding:'utf8',timeout:7000}).split(' ')[0]).toBe('0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f');
  const committed=history.softwareIntent.commit;
  const cwd=dirname(history.physicalCandidate.path);
  expect(realpathSync(cwd)).toBe(cwd);
  expect(cwd.startsWith(history.root+'/.willyou/worktrees/')).toBe(true);
  const stat=lstatSync(cwd,{bigint:true}),gitDir=realpathSync(git(cwd,'rev-parse','--absolute-git-dir'));
  const tree:TreeRef={cwd,dev:String(stat.dev),ino:String(stat.ino),gitDir,workTree:cwd,
    ref:committed,commit:committed,tree:history.softwareIntent.tree,private:false};
  const candidateHash=()=>sha(readFileSync(history.physicalCandidate.path));
  const state=()=>({head:git(cwd,'rev-parse','HEAD'),status:git(cwd,'status','--porcelain=v1'),authorBytes:candidateHash(),
    projectHead:git(history.project,'rev-parse','HEAD')});
  const begin=state();
  expect(begin).toMatchObject({head:committed,authorBytes:history.physicalCandidate.tallySha256,status:''});
  const old=trustedNodeRecipeSchema.parse(history.approved.approval.recipe);
  assertBundledSoftwareNode(nativeRoot,old);
  const signal=new AbortController().signal;
  const contents=await readSoftwareTestGitTree(tree,signal);
  const sealedPaths=contents.files.map(v=>v.path),needed=old.requiredFiles.filter(path=>!sealedPaths.includes(path));
  expect(needed).toEqual(['necessary-fixture.txt']);
  const privateRunner=join(root,'runner-private');
  const run=async(recipe:typeof old)=>{
    try{return {report:await runApprovedNodeVerification(privateRunner,tree,recipe,signal),blocked:null};}
    catch(error){if(error instanceof SoftwareVerificationBlocked)return {report:null,blocked:error.reason};throw error;}
  };
  const originalOutcome=await run(old);
  expect(originalOutcome).toEqual({report:null,blocked:'candidate-files-missing'});
  // This is a separate test recipe, not a replacement approval for the Work.
  // The case program, all real input bytes and all frozen expected outputs
  // are unchanged. Only the controlled missing-input prerequisite is absent.
  const complete={...old,requiredFiles:old.requiredFiles.filter(path=>sealedPaths.includes(path))};
  const materialRecovery=await run(complete);
  const runtimeDecision=scopedAuthorizer();
  const after=state();
  expect(after).toEqual(begin);expect(readdirSync(privateRunner)).toEqual([]);
  const comparison={scenario,exactTree:tree,originalReceipt:history.review.id,originalOutcome,
    completeIndependentRecipe:{digest:botCanonicalDigest(complete),requiredFiles:complete.requiredFiles,caseIds:complete.cases.map(v=>v.id)},
    materialRecovery,runtimeDecision,sealedPaths,gitBefore:begin,gitAfter:after,runnerScratchClean:true};
  record('outcome',comparison);
  if(scenario==='default')expect(materialRecovery).toEqual({report:null,blocked:'sandbox-unavailable'});
  else{
    const actual=materialRecovery.report;
    expect(materialRecovery.blocked).toBeNull();
    expect(actual).toMatchObject({snapshot:{commit:committed,tree:tree.tree},complete:true,
      isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}});
    expect(actual!.cases.map(c=>[c.id,c.exitCode,c.status])).toEqual(complete.cases.map(c=>[c.id,c.expectedExitCode,'pass']));
  }
},20000);
