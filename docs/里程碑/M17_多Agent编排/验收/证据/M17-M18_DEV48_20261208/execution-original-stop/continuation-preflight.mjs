import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,realpathSync,lstatSync,existsSync} from 'node:fs';
import {DATA,HOME,PROFILE,OLD_PORT,rows,NATIVE,NATIVE_DIGEST} from '/private/tmp/willyou-dev40b-shelf-prep-WDEmc9/old-profile-audit.mjs';
import {sha,q,digest,originalPreflight,original,oldHost,originalRoot,prep} from './original-scope.mjs';
import {preflightPolicyForContinuation,preflightOriginalAuthority} from './continuation-transport.mjs';
import {preflightDrain} from './drain-proof-oracle.mjs';
import {currentProof,currentHost,currentRequest,currentDigest,qualifiedRoot} from './current-specialized-proof.mjs';
export const root='/private/tmp/willyou-bot-development.g3HVpS',privateRoot=dirname(fileURLToPath(import.meta.url)),out=join(privateRoot,'actual'),bound=JSON.parse(readFileSync(join(privateRoot,'target-binding.json'),'utf8'));
const hash=p=>sha(readFileSync(p)),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function exactOutput(p){return p===out&&dirname(p)===privateRoot&&realpathSync(privateRoot)===privateRoot&&(lstatSync(privateRoot).mode&0o077)===0&&!existsSync(p);}
export const pack=bound.build?join(root,bound.build+'-source'):null,asar=bound.build?join(root,bound.build+'-release/mac-arm64/WillYou.app/Contents/Resources/app.asar'):null,executable=bound.build?join(root,bound.build+'-release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'):null;
export function currentNewProbeRows(immutable){
 assert(hex(bound.host)&&bound.host!==oldHost);
 return rows("SELECT request_id,state,stage,evidence_digest,profile_id,model,effort,profile_digest,host_contract,invalidated_at FROM bot_native_profile_probes WHERE profile_id="+q(PROFILE)+" AND host_contract="+q(bound.host)+" ORDER BY rowid",immutable);
}
export function verifyTarget(){
 assert.equal(bound.state,'coordinator-frozen-exact-next-package');assert(/^(DEV[0-9]+[a-z]?)$/.test(bound.build));
 assert([bound.manifest,bound.asar,bound.executable,bound.host,bound.processNative,bound.filesHelper].every(hex));assert.notEqual(bound.host,oldHost);
 for(const p of [pack,asar,executable])assert.equal(realpathSync(p),p);
 const manifest=join(root,bound.build+'-source-manifest.json'),m=JSON.parse(readFileSync(manifest)),require=createRequire(join(pack,'package.json')),extract=require(join(pack,'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
 const actual={manifest:hash(manifest),asar:hash(asar),executable:hash(executable),host:sha(extract.extractFile(asar,'out/main/index.js')),harness:hash(join(pack,'scripts/lib/electron-harness.mjs')),isolation:hash(join(pack,'scripts/lib/electron-isolation-paths.mjs'))};
 actual.processNative=hash(join(dirname(asar),'native/willyou-process-identity'));actual.filesHelper=hash(join(dirname(asar),'native/willyou-files'));for(const field of ['manifest','asar','executable','host','processNative','filesHelper'])assert.equal(actual[field],bound[field]);
 assert.equal(actual.harness,'4038a1063125c5c906b3da66780cb7d60494d3d5122c968c9e942caba7b3df69');assert.equal(actual.isolation,'0487fd353ea1d4176e80f3bd709b42f26b13f31aca4fc046fcfe3028bdda45e2');
 assert.equal(m.overlay.length,324);assert.equal(m.approvedAssets.length,19);for(const x of [...m.overlay,...m.approvedAssets])assert.equal(hash(join(pack,x.path)),x.sha256,x.path);const oldMan=JSON.parse(readFileSync(join(root,'DEV44-source-manifest.json'))),before=new Map([...oldMan.overlay,...oldMan.approvedAssets].map(x=>[x.path,x.sha256])),after=new Map([...m.overlay,...m.approvedAssets].map(x=>[x.path,x.sha256]));const delta=[...new Set([...before.keys(),...after.keys()])].filter(x=>before.get(x)!==after.get(x)).sort();assert.deepEqual(delta,['src/main/core/bots/plan-service.test.ts','src/main/core/bots/work-runtime.ts']);
 const old=join(root,'DEV44-source'),paths=['src/main/core/bots/host-tools.ts','src/main/core/bots/group-conversation.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/native-profile-qualification.ts','src/main/core/bots/plan-service.ts','src/main/core/bots/team-service.ts','src/main/core/bots/actor-service.ts','src/main/core/bots/launch-service.ts','src/main/core/agent/agent-run-service.ts','src/main/core/agent/profile-launch.ts','src/renderer/features/bots/work-group.tsx','drizzle/meta/_journal.json'];
 for(const path of paths)assert.equal(hash(join(pack,path)),hash(join(old,path)),'Previously audited original candidate/protocol path changed; stop and require review: '+path);
 const runtime=readFileSync(join(pack,'src/main/core/bots/work-runtime.ts'),'utf8');assert(runtime.includes("task.outputs.some(o=>o.template.kind==='implementation')")&&!runtime.includes("o.artifactType!=='document'")&&runtime.includes("const key='bot-direct-document-completed:'+row.id"));
 assert.equal(bound.host,currentHost);const proof=currentProof(true);assert.equal(proof.requestId,currentRequest);
 return {actual,overlay:m.overlay.length,approvedAssets:m.approvedAssets.length,unchangedCriticalPaths:paths,scopeGateSourceHash:hash(join(pack,'src/main/core/bots/work-runtime.ts')),exactNewManifestDelta:delta,currentProofAlreadyActuallyVerified:true,qualificationNewRequests:0};
}
export function preflight({allowPending=false}={}){
 assert(exactOutput(out));for(const bad of [root,originalRoot,join(originalRoot,'actual'),DATA,HOME,join(privateRoot,'other'),join(privateRoot,'../other')])assert(!exactOutput(bad));
 const baseline=originalPreflight(),p=preflightPolicyForContinuation(),d=preflightDrain(),qualified=currentProof(true);
 assert.equal(baseline.baseline.digest,'2dfacbebbb088e20e515d3d4739f9ab0fa58436fce724d4ba9b25802112e7597');
 assert.equal(baseline.baseline.immutableDigest,'e47eaf46d4c47c59a752364fe74e32222b625e438397408f7e639031dda77628');
 let target;
 if(bound.state==='awaiting-coordinator-exact-new-frozen-package'){assert(allowPending,'Exact target package and host hash not bound; no live or bound-mode run');assert.equal(bound.host,null);target={pending:true,notRunnable:true,awaiting:'coordinator exact new build/manifest/asar/executable/out-main-host SHA'};}
 else target=verifyTarget();
 return {original:baseline.original,profile:baseline.profile,baseline:baseline.baseline,release:baseline.priorRelease,target,qualified,policy:p,actualOwnerAuthority:preflightOriginalAuthority(),drain:d,pathGuard:'only exact new private output absent, old/other roots rejected',noApp:true,noProvider:true,noCredentialRead:true};
}
