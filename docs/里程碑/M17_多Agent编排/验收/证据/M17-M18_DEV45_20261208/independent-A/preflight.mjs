import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {existsSync,lstatSync,readFileSync,realpathSync} from 'node:fs';
import {root,pack,executable,asar,manifestPath,expected} from './target.mjs';
import {preflightPolicy,preflightIssuance,digest,same} from './transport-scope.mjs';
import {assertPriorReleased,assertRetained} from './retained-scope.mjs';
import {OLD_ACTUAL,DATA,HOME,PROFILE,PROVIDER,NEW_HOST as PRIOR_HOST,OLD_PORT,NATIVE,NATIVE_DIGEST,OLD_PROFILE_DIGEST as CONFIG_DIGEST,rows,profileState,snapshotOld} from '/private/tmp/willyou-dev40b-shelf-prep-WDEmc9/old-profile-audit.mjs';
export const privateRoot=dirname(fileURLToPath(import.meta.url)),out=join(privateRoot,'actual');
export const sha=v=>createHash('sha256').update(v).digest('hex');
const fileHash=p=>sha(readFileSync(p));
export function exactOut(path){return path===out&&dirname(path)===privateRoot&&realpathSync(privateRoot)===privateRoot&&(lstatSync(privateRoot).mode&0o077)===0&&!existsSync(path);}
export const q=v=>"'"+String(v).replaceAll("'","''")+"'";
export const probeRows=immut=>rows("SELECT request_id,state,stage,evidence_digest,profile_id,model,effort,profile_digest,host_contract,invalidated_at FROM bot_native_profile_probes WHERE profile_id="+q(PROFILE)+" AND host_contract="+q(expected.host)+" ORDER BY rowid",immut);
export const native=requireNative();
function requireNative(){assert.equal(realpathSync(NATIVE),NATIVE);assert.equal(fileHash(NATIVE),NATIVE_DIGEST);return {path:NATIVE,sha256:NATIVE_DIGEST};}
export function verifyFrozen(){
 assert.equal(realpathSync(pack),pack);assert.equal(realpathSync(asar),asar);assert.equal(realpathSync(executable),executable);
 const require=createRequire(join(pack,'package.json')),extract=require(join(pack,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
 const actual={manifest:fileHash(manifestPath),asar:fileHash(asar),executable:fileHash(executable),host:sha(extract.extractFile(asar,'out/main/index.js')),harness:fileHash(join(pack,'scripts/lib/electron-harness.mjs')),isolation:fileHash(join(pack,'scripts/lib/electron-isolation-paths.mjs'))};assert.deepEqual(actual,expected);assert.notEqual(actual.host,PRIOR_HOST);
 const frozen=JSON.parse(readFileSync(manifestPath));assert.equal(frozen.overlay.length,324);assert.equal(frozen.approvedAssets.length,19);for(const f of [...frozen.overlay,...frozen.approvedAssets])assert.equal(fileHash(join(pack,f.path)),f.sha256,'Frozen source mismatch '+f.path);
 const oldApi=readFileSync(join(pack,'src/main/core/bots/work-runtime.ts'),'utf8');assert(oldApi.includes("const key='bot-direct-document-completed:'+row.id")&&oldApi.includes("'notification',false,row.source_turn_id")&&oldApi.includes('此通知不含新授权'));
 return {actual,overlay:frozen.overlay.length,approvedAssets:frozen.approvedAssets.length,previousManifestSha256:frozen.previousManifestSha256,previousHost:PRIOR_HOST,newActualHostProofRequired:true,native};
}
export function preflight(){
 assert.equal(exactOut(out),true,'No reuse of a previously attempted actual output');
 const unauthorized=[root,pack,join(privateRoot,'other'),join(privateRoot,'../other'),DATA,HOME,OLD_ACTUAL];
 for(const path of unauthorized)assert.equal(exactOut(path),false);
 const retained=assertRetained(true),release=assertPriorReleased(),old=snapshotOld(true),profile=profileState(true);
 assert.equal(profile.configuredDigest,CONFIG_DIGEST);assert.equal(profile.provider.endpoint,'http://127.0.0.1:'+OLD_PORT);assert.equal(profile.provider.identity_revision,1);assert.equal(profile.currentHostQualification.length,1);assert.equal(profile.currentHostQualification[0].request_id,'4336bb16-f4e0-4e5b-ae21-bdaca060f49f');assert.equal(profile.currentHostQualification[0].state,'verified');assert.equal(profile.currentHostQualification[0].evidence_digest,'05c58a3533451f9133ed803e0da7d7489407ee5870f71540d5311e3e20a9fa0d');
 assert.equal(probeRows(true).length,0,'New host already has original qualification: stop, do not reissue');
 const frozen=verifyFrozen(),migration=rows('SELECT COUNT(*) count,max(created_at) watermark FROM __drizzle_migrations',true)[0],journal=JSON.parse(readFileSync(join(pack,'drizzle/meta/_journal.json')));assert.deepEqual(migration,{count:journal.entries.length,watermark:journal.entries.at(-1).when});
 let holders='';try{holders=execFileSync('/usr/sbin/lsof',['-nP',join(DATA,'smartdd.db')],{encoding:'utf8',timeout:10000});}catch(e){assert.equal(e.status,1);}
 assert.equal(holders.trim(),'','Previous exact private database currently held; do not start');
 return {retained,release,profile:{id:PROFILE,providerId:PROVIDER,configuredDigest:profile.configuredDigest,endpoint:profile.provider.endpoint,identityRevision:profile.provider.identity_revision,priorQualification:profile.currentHostQualification[0],newHostQualificationRows:0},physical:old.oldPhysical,dbHoldersAbsent:true,migration,frozen,policy:preflightPolicy(),issuance:preflightIssuance(),privateRoot,out,pathPositiveAndNegativeChecks:unauthorized.length+1,noCredentialRead:true,noModelRequest:true,noAppStarted:true};
}
