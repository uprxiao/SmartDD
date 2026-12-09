/** DEV117 canonical public Magpie separate read-only scope observation for the actual packaged App.
 * No requests, App launch, secret/cipher access, config mutation, SQL writes,
 * renderer RPC, raw response, argv/env or unrelated process enumeration.
 * Controller creates the isolated actual App and the two witnesses first.
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {sha,digest,same,model,effort} from './qualification-policy.mjs';
const SHARED='/private/tmp/willyou-dev117-native-contract.WftDEX';
const PACKAGE='/private/tmp/willyou-bot-development.g3HVpS/DEV116-release/mac-arm64/WillYou.app/Contents';
export const APP_SCOPE_PIN={
 executable:path.join(PACKAGE,'MacOS/WillYou'),
 executableSha256:'53bf19b9660afc51991b3452e20ec7f0d5c8d9701e9135be2349a4ddb5001619',
 appAsarSha256:'c90986ace4eead1f6f32f9c3d6228cc5cb4399966e20d077b603eb11d64c7186',
 helper:path.join(PACKAGE,'Resources/native/willyou-process-identity'),
 helperSha256:'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080',
 nativeExecutableSHA256:'99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d',
 hostContract:'f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1',
 sourceManifestSha256:'c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa',
};
const ID=/^[a-zA-Z0-9_.:-]{1,128}$/;
const HASH=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const BIRTH=/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/;
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=(v,required,optional=[])=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
function need(condition,label){if(!condition)throw Error('actual-app-scope:'+label);}
class PendingScope extends Error{}
const pending=label=>{throw new PendingScope('actual-app-scope-pending:'+label);};
function privateDirectory(p,wait=false,strictMode=true){
 if(!fs.existsSync(p)){if(wait)pending('physical-directory');need(false,'missing-physical-directory');}
 const s=fs.lstatSync(p);
 need(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&fs.realpathSync(p)===p&&!(s.mode&(strictMode?0o077:0o022)),'private-directory-identity');
 return s;
}
function fileStat(p,{strictMode=false,wait=false,max=Infinity}={}){
 if(!fs.existsSync(p)){if(wait)pending('physical-file');need(false,'missing-physical-file');}
 const s=fs.lstatSync(p,{bigint:true});
 need(s.isFile()&&!s.isSymbolicLink()&&s.uid===BigInt(process.getuid())&&fs.realpathSync(p)===p&&!(Number(s.mode)&(strictMode?0o077:0o022))&&s.size<=max,'private-file-identity');
 return s;
}
function readWitness(p){
 fileStat(p,{strictMode:true,max:64n*1024n});
 try{return JSON.parse(fs.readFileSync(p,'utf8'));}catch{throw Error('actual-app-scope:private-witness-json');}
}
const checkedFiles=new Map();
function exactFileHash(p,expected){
 const real=fs.realpathSync(p),s=fs.lstatSync(real,{bigint:true});
 need(s.isFile()&&!s.isSymbolicLink(),'pinned-file');
 const stamp=[real,s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].map(String).join(':');
 if(checkedFiles.get(real)?.stamp===stamp&&checkedFiles.get(real)?.sha===expected)return real;
 const fd=fs.openSync(real,'r');let out;
 try{
  const before=fs.fstatSync(fd,{bigint:true});need(before.dev===s.dev&&before.ino===s.ino&&before.size===s.size,'pinned-open-identity');
  const h=createHash('sha256'),buf=Buffer.alloc(1024*1024);
  for(let offset=0;offset<Number(before.size);){const n=fs.readSync(fd,buf,0,Math.min(buf.length,Number(before.size)-offset),offset);need(n>0,'pinned-short-read');h.update(buf.subarray(0,n));offset+=n;}
  out=h.digest('hex');const after=fs.fstatSync(fd,{bigint:true});need(after.dev===before.dev&&after.ino===before.ino&&after.size===before.size&&after.mtimeNs===before.mtimeNs&&after.ctimeNs===before.ctimeNs,'pinned-file-changed');
 }finally{fs.closeSync(fd);}
 need(out===expected,'pinned-file-sha');
 checkedFiles.set(real,{stamp,sha:out});return real;
}
export function validActualAppRoot(root,cfg){
 const match=typeof root==='string'?/^\/private\/tmp\/willyou-dev117-native-contract\.WftDEX\/(live|preflight)-magpie-app-qualification$/.exec(root):null;
 return !!match&&
  cfg?.transport==='packaged-app-magpie'&&cfg.mode===match[1]&&cfg.model===model&&cfg.effort===effort&&cfg.hostContract===APP_SCOPE_PIN.hostContract&&cfg.sourceManifestSha256===APP_SCOPE_PIN.sourceManifestSha256&&
  typeof cfg.identity==='string'&&cfg.identity.length>=8&&cfg.identity.length<=128&&typeof cfg.executable==='string'&&path.isAbsolute(cfg.executable)&&cfg.helper===APP_SCOPE_PIN.helper&&cfg.localToken==='magpie-claude'&&cfg.port===3425;
}
function observeOwnedImage(a){
 let actual;
 try{actual=JSON.parse(execFileSync(APP_SCOPE_PIN.helper,['--sqlite-files',String(a.pid),a.startedAt,a.executable],
  {timeout:2000,maxBuffer:1024*1024,encoding:'utf8',stdio:['ignore','pipe','ignore']}));}catch{need(false,'physical-owner-observation');}
 need(actual?.schema===3&&actual.state==='running'&&actual.pid===a.pid&&actual.startedAt===a.startedAt&&actual.executable===a.executable&&Array.isArray(actual.files),'physical-app-pid-birth-image');
}
export function parseExactLsofObservation(out,{pid,dbPath,device,inode}){
 if(typeof out!=='string'||out.length>65536)return false;
 const lines=out.trimEnd().split('\n');
 if(lines.shift()!=='p'+pid)return false;
 const records=[];let current;
 for(const line of lines){
  if(line.startsWith('f')){if(current)records.push(current);current={fd:line.slice(1)};continue;}
  if(!current||!['D','i','n'].includes(line[0])||Object.hasOwn(current,line[0]))return false;
  current[line[0]]=line.slice(1);
 }
 if(current)records.push(current);
 if(!records.length)return false;
 try{return records.every(r=>/^\d+$/.test(r.fd)&&/^0x[a-fA-F0-9]+$/.test(r.D)&&/^\d+$/.test(r.i)&&
  BigInt(r.D)===BigInt(device)&&BigInt(r.i)===BigInt(inode)&&r.n===dbPath);}
 catch{return false;}
}
function readAppContext(root,cfg){
 need(validActualAppRoot(root,cfg),'exact-independent-live-app-root');
 privateDirectory(SHARED);privateDirectory(root);
 const a=readWitness(path.join(root,'app-witness.json'));
 need(keys(a,['schema','identity','pid','startedAt','executable','executableSha256','hostContract','sourceManifestSha256','userData'],['appAsarSha256'])&&
  a.schema===1&&a.identity===cfg.identity&&Number.isSafeInteger(a.pid)&&a.pid>0&&a.pid<=2147483647&&BIRTH.test(a.startedAt)&&
  a.executable===APP_SCOPE_PIN.executable&&a.executableSha256===APP_SCOPE_PIN.executableSha256&&a.hostContract===APP_SCOPE_PIN.hostContract&&
  a.sourceManifestSha256===APP_SCOPE_PIN.sourceManifestSha256&&a.userData===path.join(root,'userData')&&
  (a.appAsarSha256===undefined||a.appAsarSha256===APP_SCOPE_PIN.appAsarSha256),'exact-actual-app-witness');
 need(exactFileHash(a.executable,APP_SCOPE_PIN.executableSha256)===a.executable&&exactFileHash(APP_SCOPE_PIN.helper,APP_SCOPE_PIN.helperSha256)===APP_SCOPE_PIN.helper,'actual-package-image-helper');
 need(exactFileHash(path.join(PACKAGE,'Resources/app.asar'),APP_SCOPE_PIN.appAsarSha256)===path.join(PACKAGE,'Resources/app.asar'),'exact-actual-package-asar');
 const userData=a.userData,dbPath=path.join(userData,'smartdd.db');
 privateDirectory(userData);
 const dbFile=fileStat(dbPath,{wait:true});
 // Actual packaged database is WAL. Existence of both sidecars prevents
 // a read-only connection from creating an absent shared-memory file.
 fileStat(dbPath+'-wal',{wait:true});fileStat(dbPath+'-shm',{wait:true});
 // The actual packaged helper's schema3 proves exact pid/birth/uid/image,
 // but its returned sqlite list intentionally contains ONLY the known Codex
 // sqlite names (not smartdd.db). Keep this true identity proof and observe
 // the exact app database through a separate bounded path+PID lsof query.
 // Do not read other processes, argv/env or log any file list.
 observeOwnedImage(a);
 let lsof;
 try{lsof=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(a.pid),'-F','pfiDn','--',dbPath],
  {timeout:2000,maxBuffer:65536,encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch{need(false,'exact-owned-open-database-observation');}
 need(parseExactLsofObservation(lsof,{pid:a.pid,dbPath,device:String(dbFile.dev),inode:String(dbFile.ino)}),'owned-actual-app-database-file');
 observeOwnedImage(a);
 return {a,userData,dbPath,dbDevice:String(dbFile.dev),dbInode:String(dbFile.ino)};
}
function readonlyDb(ctx,fn){
 let db;
 try{
  db=new DatabaseSync(ctx.dbPath,{readOnly:true,enableForeignKeyConstraints:false,allowExtension:false});
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000;');
  db.exec('BEGIN');
  const epoch=db.prepare('SELECT owner_pid,owner_started_at FROM business_host_epochs ORDER BY rowid DESC LIMIT 1').get();
  need(epoch?.owner_pid===ctx.a.pid&&epoch.owner_started_at===ctx.a.startedAt,'current-owned-app-host-epoch');
  const value=fn(db);
  db.exec('COMMIT');
  const st=fileStat(ctx.dbPath);
  need(String(st.dev)===ctx.dbDevice&&String(st.ino)===ctx.dbInode,'same-physical-database-after-read');
  return value;
 }catch(e){
  if(e instanceof PendingScope||typeof e?.message==='string'&&e.message.startsWith('actual-app-scope:'))throw e;
  // Do not surface raw SQL, private path, provider metadata or any error body.
  throw Error('actual-app-scope:readonly-database-observation');
 }finally{if(db)try{db.close();}catch{}}
}
const parse=(value,label)=>{try{return JSON.parse(value);}catch{need(false,label);}};
function localEndpoint(root){
 const ready=readWitness(path.join(root,'ready.json'));
 need(keys(ready,['port','identity'])&&ready.port===3425,'original-local-ready');
 return {endpoint:'http://127.0.0.1:3425/',identity:ready.identity};
}
/** Pure exact observeBotProfile projection for this single synthetic custom
 * local provider. Uses ONLY the selected safe config/offering/tool columns.
 * Production providerModelOptions for this exact Magpie offering uses its explicit claude
 * reasoningLevels; sortedJson/digest matches botCanonicalDigest.
 */
export function actualProfileObservation({row,profileId,providerId,expectedEndpoint,nativeExecutableSHA256,configuredNativeRealpath}){
 need(UUID.test(profileId)&&UUID.test(providerId)&&object(row)&&row.profile_id===profileId&&row.provider_id===providerId&&row.source==='provider'&&
  row.tool_kind==='claude'&&row.installed===1&&row.logged_out===0&&ID.test(row.tool_id)&&
  ['2.1.334','2.1.334 (Claude Code)'].includes(row.tool_version)&&Number.isSafeInteger(row.identity_revision)&&row.identity_revision>=1&&
  row.preset==='magpie'&&row.auth_type==='api-key'&&row.no_secret_ref===1,'exact-actual-profile-target');
 const ms=parse(row.selected_models,'profile-selected-models'),off=parse(row.provider_models,'provider-offerings'),ep=parse(row.endpoints,'provider-endpoint');
 need(same(ms,[model])&&row.default_model===model&&Array.isArray(off)&&off.length===1&&off[0]?.id===model&&off[0].offline===false&&off[0].availability?.claude==='available'&&
   Array.isArray(off[0].claude?.reasoningLevels)&&off[0].claude.reasoningLevels.includes(effort)&&off[0].claude.reasoningLevels.every(v=>['low','medium','high','xhigh','max'].includes(v))&&
   keys(ep,['anthropic'])&&expectedEndpoint==='http://127.0.0.1:3425/'&&ep.anthropic===expectedEndpoint,'exact-current-offering-local-route');
 const toolPath=row.custom_path??row.tool_executable;
 need(typeof toolPath==='string'&&path.isAbsolute(toolPath)&&configuredNativeRealpath&&nativeExecutableSHA256===APP_SCOPE_PIN.nativeExecutableSHA256,'explicit-current-native-executable');
 const observation={target:{kind:'profile',profileId,model,effort},profileId,toolId:row.tool_id,toolVersion:row.tool_version,toolPath,
  providerId,providerRevision:row.identity_revision,offering:model,efforts:off[0].claude.reasoningLevels};
 return {...observation,observationDigest:digest(observation)};
}
function currentProfile(db,root,cfg,profileId,providerId){
 need(UUID.test(profileId)&&UUID.test(providerId),'explicit-original-profile-provider');
 const r=db.prepare(`SELECT c.profile_id,c.provider_id,c.source,c.tool_id,c.models AS selected_models,c.default_model,c.logged_out,
  t.kind AS tool_kind,t.executable AS tool_executable,t.custom_path,t.version AS tool_version,t.installed,
  p.identity_revision,p.preset,p.auth_type,p.models AS provider_models,p.endpoints,p.secret_ref IS NULL AS no_secret_ref
 FROM ai_run_configs c JOIN ai_tools t ON t.id=c.tool_id JOIN ai_providers p ON p.id=c.provider_id
 JOIN ai_profiles a ON a.id=c.profile_id WHERE c.profile_id=? AND p.id=?`).get(profileId,providerId);
 need(r&&db.prepare('SELECT COUNT(*) AS n FROM app_secrets').get().n===0,'same-real-public-profile-no-secret');
 // Only exact public path of bound actual executable. Symlink is expected
 // (e.g. ~/.local/bin/claude); verify the physical target, not another account.
 const toolPath=r.custom_path??r.tool_executable;
 need(typeof toolPath==='string'&&path.isAbsolute(toolPath),'absolute-bound-native-tool');
 const real=exactFileHash(toolPath,APP_SCOPE_PIN.nativeExecutableSHA256);
 need(real===exactFileHash(cfg.executable,APP_SCOPE_PIN.nativeExecutableSHA256),'actual-bound-native-image');
 const ready=localEndpoint(root);need(ready.identity===cfg.identity,'original-local-connection-identity');
 const o=actualProfileObservation({row:r,profileId,providerId,expectedEndpoint:ready.endpoint,nativeExecutableSHA256:APP_SCOPE_PIN.nativeExecutableSHA256,configuredNativeRealpath:real});
 return {schema:1,identity:cfg.identity,mode:cfg.mode,transport:'packaged-app-magpie',profileId,providerId,revision:o.providerRevision,providerRevision:o.providerRevision,
  observationDigest:o.observationDigest,model,effort,toolId:o.toolId,toolVersion:o.toolVersion,toolPath:o.toolPath};
}
/** Root only: after actual UI provider/Profile save and before clicking
 * original qualification. Returns the exact safe witness; caller persists
 * it 0600. Never creates or alters private DB/profile/witness.
 */
export function observeActualAppProfile({root,cfg,profileId,providerId}){
 const ctx=readAppContext(root,cfg);
 return readonlyDb(ctx,db=>{
  const count=db.prepare('SELECT count(*) AS n FROM bot_native_profile_probes').get();
  need(count?.n===0,'fresh-no-prior-qualification-request');
  return currentProfile(db,root,cfg,profileId,providerId);
 });
}
function physicalProbe(userData,profileId){
 const probeRoot=path.join(userData,'bot-native-probes');privateDirectory(probeRoot,true);
 const children=fs.readdirSync(probeRoot);if(children.length===0)pending('original-probe-cwd');
 need(children.length===1&&/^probe-[A-Za-z0-9]{6}$/.test(children[0]),'exactly-one-physical-original-probe');
 const dir=path.join(probeRoot,children[0]),cwd=path.join(dir,'work');privateDirectory(dir,true);privateDirectory(cwd,true);
 const stateRoot=path.join(userData,'agents','claude',sha(profileId+'#managed-work-v1').slice(0,32));privateDirectory(stateRoot,true);
 const memoryPath=path.join(stateRoot,'projects',cwd.replace(/[^A-Za-z0-9_-]/g,'-'),'memory');
 privateDirectory(memoryPath,true,false);need(fs.readdirSync(memoryPath).length===0,'exact-own-generated-empty-memory');
 const meta=path.join(stateRoot,'.claude.json');fileStat(meta,{wait:true,max:2n*1024n*1024n});
 // Read only the generated metadata in this new scoped Claude root, and
 // project only its device id in memory (never log or return other fields).
 let deviceId;try{deviceId=JSON.parse(fs.readFileSync(meta,'utf8')).userID;}catch{pending('generated-device-metadata');}
 need(typeof deviceId==='string'&&HASH.test(deviceId),'actual-generated-private-device');
 return {cwd,stateRoot,deviceId,nativeMemoryEmpty:true};
}
function originalRunning(db,ctx,root,cfg,witness){
 const rows=db.prepare(`SELECT request_id,profile_id,model,effort,profile_digest,host_contract,state,created_at,updated_at,
  evidence_json IS NULL AS no_evidence,evidence_digest IS NULL AS no_proof,invalidated_at IS NULL AS current
  FROM bot_native_profile_probes ORDER BY created_at,rowid`).all();
 if(rows.length===0)pending('original-running-qualification-row');
 need(rows.length===1,'only-one-original-qualification-row');
 const row=rows[0],p=currentProfile(db,root,cfg,witness.profileId,witness.providerId);
 need(same(p,witness),'same-actual-profile-witness');
 const birth=ctx.a.startedAt.split(':'),birthMs=Number(birth[1])*1000+Math.floor(Number(birth[2])/1000);
 need(UUID.test(row.request_id)&&row.profile_id===p.profileId&&row.model===p.model&&row.effort===p.effort&&row.profile_digest===p.observationDigest&&
  row.host_contract===cfg.hostContract&&row.state==='running'&&row.no_evidence===1&&row.no_proof===1&&row.current===1&&
  Number.isSafeInteger(row.created_at)&&row.created_at>=birthMs-1000&&row.created_at<=Date.now()+1000&&row.updated_at>=row.created_at,'exact-real-original-running-qualification');
 return row;
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
/** Relay callback for each actual qualification request. No new controller
 * actions, no direct provider or process launch. Retention of immutable original
 * owner/scope prevents a later request from borrowing another native run.
 *
 * Return {ownedScope,scope}; call original body and header guards unchanged.
 * Only scope.deviceId is raw generated device metadata for in-memory check.
 */
export async function actualAppScopeWitness({root,cfg,previousOwnedScope=null,waitMs=3000}){
 need(validActualAppRoot(root,cfg)&&Number.isSafeInteger(waitMs)&&waitMs>=100&&waitMs<=5000,'bounded-actual-app-observation');
 const deadline=Date.now()+waitMs;
 while(true){
  try{
   const ctx=readAppContext(root,cfg);
   const witness=readWitness(path.join(root,'profile-witness.json'));
   need(keys(witness,['schema','identity','mode','transport','profileId','providerId','revision','providerRevision','observationDigest','model','effort','toolId','toolVersion','toolPath'])&&
    witness.schema===1&&witness.identity===cfg.identity&&witness.mode===cfg.mode&&witness.transport==='packaged-app-magpie'&&HASH.test(witness.observationDigest),'exact-actual-profile-witness');
   const row=readonlyDb(ctx,db=>originalRunning(db,ctx,root,cfg,witness)),scope=physicalProbe(ctx.userData,witness.profileId);
   const ownedScope={profileId:witness.profileId,providerId:witness.providerId,providerRevision:witness.providerRevision,cwd:scope.cwd,privateStateRoot:scope.stateRoot,
    deviceGenerated:true,nativeMemoryDirExistsAndEmpty:true,deviceDigest:sha(scope.deviceId),profileDigest:witness.observationDigest,
    originalQualificationRequestId:row.request_id,appPid:ctx.a.pid,appStartedAt:ctx.a.startedAt,dbDevice:ctx.dbDevice,dbInode:ctx.dbInode,
    appExecutableSHA256:APP_SCOPE_PIN.executableSha256,hostContract:cfg.hostContract,transport:'packaged-app-magpie',mode:cfg.mode,actualOwnedSqliteFd:true};
   if(previousOwnedScope!==null)need(same(previousOwnedScope,ownedScope),'original-app-profile-probe-scope-unchanged');
   return {ownedScope,scope};
  }catch(e){
   if(!(e instanceof PendingScope))throw e;
   if(Date.now()>=deadline)throw Error('actual-app-scope:bounded-original-physical-observation-timeout');
   await sleep(Math.min(40,Math.max(1,deadline-Date.now())));
  }
 }
}
