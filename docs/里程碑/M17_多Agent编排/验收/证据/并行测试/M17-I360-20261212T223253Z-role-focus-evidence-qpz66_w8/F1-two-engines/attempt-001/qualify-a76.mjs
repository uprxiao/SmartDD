import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';

export const root='/private/tmp/willyou-role-focus-evidence.qpz66_w8';
export const release='/private/tmp/willyou-ordered-base-build.4czt_dhr';
export const source=join(release,'source');
export const asar='31b96e6b2457191c028323446209a5774dc1a194d0c39fc40318ac633510be9d';
export const main='9285ab58e5dab2d42e5145efec3aa97cfa1eedbfd0e3c1d155ff1dd6d8549f53';
export const verifiedManifest='79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741';
export const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const shaRe=/^[a-f0-9]{64}$/;
export const sha=value=>createHash('sha256').update(value).digest('hex');
export const models=Object.freeze({codex:{driverId:'codex-app-server',model:'gpt-6.1-sol',effort:'high'},
  claude:{driverId:'claude-sdk',model:'claude-opus-5-5',effort:'high'}});
export const library='[data-testid="bot-library"]';
export const reader=library+' [data-testid="bot-native-profile-probe"]';
export const selectProfile={selector:'.wy-bot-fields select',label:'本机 Agent / Profile'};
export const readMethods=['botNativeProfile.status','botTeams.team','botWorks.list','botWorks.get','botWorks.planningStatus',
  'botWorks.launchHistory','botPlans.current','botPlans.history'];
const testOwner=join(root,'owned-a007');
export const userDataPath=join(testOwner,'userData');
export const recordRoot=join(root,'proof');
const manifestPath=join(release,'package-verification.json');

export function withinRoot(parent,path) {
  assert.equal(parent,realpathSync(parent));
  assert.equal(path,realpathSync(path));
  const child=relative(parent,path);
  assert(child&&child!=='..'&&!child.startsWith('../')&&!isAbsolute(child),'path exceeds exact private root');
  return path;
}
export function checkRelease() {
  assert.equal(realpathSync(root),root);
  assert.equal(lstatSync(root).mode&0o777,0o700);
  assert.equal(realpathSync(release),release);
  assert.equal(sha(readFileSync(manifestPath)),verifiedManifest);
  const manifest=JSON.parse(readFileSync(manifestPath));
  assert.equal(manifest.asarSha256,asar);
  assert.equal(manifest.mainSha256,main);
  assert.equal(manifest.codeSignatureVerified,true);
  for(const k of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher']) assert.equal(manifest.checks[k],'passed');
  assert.equal(manifest.sourceRoot,source);
  assert.match(manifest.appExecutableSha256,shaRe);
  return manifest;
}
export async function checkOwner(driver) {
  const manifest=checkRelease();
  const owner=await driver.guard();
  assert(Number.isSafeInteger(owner.pid)&&owner.pid>1&&owner.startedAt&&owner.targetId);
  assert.equal(owner.userData,userDataPath);
  assert.equal(lstatSync(withinRoot(root,userDataPath)).mode&0o777,0o700);
  assert.equal(owner.asarSha256,asar);
  assert.equal(owner.mainSha256,main);
  assert.equal(owner.verificationSha256,verifiedManifest);
  assert.equal(owner.appExecutableSha256,manifest.appExecutableSha256);
  assert.equal(owner.appExecutable,join(release,'package/mac-arm64/WillYou.app/Contents/MacOS/WillYou'));
  assert.equal(owner.exactRendererTarget,true);
  assert.equal(owner.codeSignatureVerified,true);
  return {pid:owner.pid,startedAt:owner.startedAt,targetId:owner.targetId};
}
export const mark=(name,publicValue)=>{
  assert.match(name,/^[a-z0-9-]+$/);
  assert.equal(lstatSync(withinRoot(root,recordRoot)).mode&0o777,0o700);
  const file=join(recordRoot,name+'.json');
  writeFileSync(file,JSON.stringify(publicValue,null,2)+'\n',{mode:0o600,flag:'wx'});
  return sha(readFileSync(file));
};
export const exists=(name)=>existsSync(join(recordRoot,name+'.json'));
export const quote=id=>{assert.match(id,uuid);return "'"+id+"'";};
export const qualificationQuery=id=>`SELECT request_id AS requestId,profile_id AS profileId,model,effort,host_contract AS hostContract,state,evidence_digest AS proofDigest,json_extract(evidence_json,'$.driverId') AS driverId FROM bot_native_profile_probes WHERE request_id=${quote(id)} AND invalidated_at IS NULL`;
export function approvedTarget(which,target) {
  assert(which==='codex'||which==='claude');
  assert.deepEqual(Object.keys(target).sort(),['kind','profileId','model','effort'].sort());
  assert.equal(target.kind,'profile');
  assert.match(target.profileId,uuid);
  for(const key of ['model','effort']) assert.equal(target[key],models[which][key]);
  return target;
}
export async function proveCurrent(driver,which,target) {
  approvedTarget(which,target);
  await driver.guard();
  const status=await driver.inspect('botNativeProfile.status',target);
  assert.equal(status.state,'verified','current real profile must hold verified reader role');
  assert.match(status.requestId,uuid);
  assert.match(status.proofDigest,shaRe);
  const receipts=driver.dbRead(qualificationQuery(status.requestId));
  assert.deepEqual(receipts,[{requestId:status.requestId,profileId:target.profileId,model:target.model,effort:target.effort,
    hostContract:main,state:'verified',proofDigest:status.proofDigest,driverId:models[which].driverId}]);
  return {target,requestId:status.requestId,proofDigest:status.proofDigest,driverId:models[which].driverId,hostContract:main};
}

export async function qualifyPair(driver, targets, opts={}) {
  const owner=await checkOwner(driver);
  for(const kind of ['codex','claude']) approvedTarget(kind,targets[kind]);
  assert.notEqual(targets.codex.profileId,targets.claude.profileId);
  await driver.guard();
  for(const table of ['bot_works','bot_work_runs','bot_execution_attempts'])
    assert.deepEqual(driver.dbRead('SELECT count(*) AS count FROM '+table),[{count:0}], 'first qualification requires empty business data');
  const result={};
  for(const kind of ['codex','claude']) {
    const target=targets[kind];
    const status=()=>driver.inspect('botNativeProfile.status',target);
    const original=await status();
    if(original.state!=='verified') {
      assert.equal(original.state,'unverified', 'resolve running, failed, or unknown original in product first');
      assert.equal(opts.confirmOnce?.[kind],true,'owner may confirm the already-authorized bounded qualification once');
      assert(!exists('qualification-intent-'+kind),'original request must not be reissued');
      // Use the actual product control to select the exact enrolled profile and fixed offering.
      await driver.openQualificationEditor({target,kind,selectProfile,reader});
      await driver.button('验证原生能力',reader+' button');
      mark('qualification-intent-'+kind,{owner,target,caseId:'M17-A007',contract:main});
      await driver.button('确认实际调用并验证',reader+' button');
      const resolved=await driver.until(status,s=>s.state==='verified'||['unavailable','failed','unknown','blocked'].includes(s.state),
        'original same-instance qualification reached a known terminal status',420000);
      if(resolved.state!=='verified') {
        mark('qualification-stop-'+kind,{owner,target,state:resolved.state,
          ...(uuid.test(resolved.requestId??'')?{requestId:resolved.requestId}:{})});
        throw Error('Same instance qualification not verified: '+resolved.state);
      }
    }
    result[kind]=await proveCurrent(driver,kind,target);
    await driver.shot('A007-qualification-'+kind);
  }
  assert.notEqual(result.codex.requestId,result.claude.requestId);
  assert.notEqual(result.codex.proofDigest,result.claude.proofDigest);
  mark('same-a76-dual-qualification',{owner,caseId:'M17-A007',asar,qualifications:result});
  return result;
}
