/** Read-only exact identity check for the already owned actual test App. */
import assert from 'node:assert/strict';
import {lstatSync,statSync,realpathSync,existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {root,rootMode,source,appPath,exe,systemHome,fileHash,fixedPath,model,validateCatalog} from './contract.mjs';
export const helper=join(appPath,'Contents/Resources/native/willyou-process-identity');
assert.equal(fileHash(helper),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
export function readOwnedBirth(pid){
 assert(Number.isSafeInteger(pid)&&pid>1);
 const result=JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:2000,maxBuffer:4096,stdio:['ignore','pipe','ignore']}));
 assert(result.schema===1&&result.state==='running'&&result.pid===pid&&/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(result.startedAt));
 return result.startedAt;
}
export function sameOwnedDraftApp(a){
 assert(rootMode==='local'&&a&&Number.isSafeInteger(a.pid)&&a.pid>1&&a.exe===exe&&
  a.data===join(root,'userData')&&a.home===systemHome&&a.cliHome===join(root,'cli-home')&&a.cwd===join(root,'working')&&a.userProfile===systemHome&&a.path===fixedPath&&a.packaged===true&&a.credentialNames===0&&
  /^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(a.nativeBirth));
 for(const p of [a.data,a.cliHome,a.cwd]){
  const s=lstatSync(p);assert(s.isDirectory()&&!s.isSymbolicLink()&&!(s.mode&0o077)&&realpathSync(p)===p&&s.uid===process.getuid());
 }
 const st=statSync(a.data,{bigint:true});assert.deepEqual(a.dataIdentity,{dev:String(st.dev),ino:String(st.ino)});
 const got=execFileSync('/bin/ps',['-p',String(a.pid),'-o','pid=,lstart=,comm='],{encoding:'utf8',timeout:4000,maxBuffer:8192,stdio:['ignore','pipe','ignore']}).trim();assert.equal(got,a.owner);
 // Existing actual native helper schema3 verifies birth/image/uid. Its FD
 // list intentionally only covers known Codex file names; do not use list
 // content as smartdd.db or account proof; do not log/read any file paths.
 const n=JSON.parse(execFileSync(helper,['--sqlite-files',String(a.pid),a.nativeBirth,exe],{encoding:'utf8',timeout:2000,maxBuffer:1024*1024,stdio:['ignore','pipe','ignore']}));
 assert(n.schema===3&&n.state==='running'&&n.pid===a.pid&&n.startedAt===a.nativeBirth&&n.executable===exe);
}

export function parseDraftLsof(out,{pid,dbPath,device,inode}){
 if(typeof out!=='string'||out.length>65536)return false;
 const lines=out.trimEnd().split('\n');if(lines.shift()!=='p'+pid)return false;
 const records=[];let current;for(const line of lines){if(line.startsWith('f')){if(current)records.push(current);current={fd:line.slice(1)};continue;}if(!current||!['D','i','n'].includes(line[0])||Object.hasOwn(current,line[0]))return false;current[line[0]]=line.slice(1);}
 if(current)records.push(current);if(!records.length)return false;
 try{return records.every(r=>/^\d+$/.test(r.fd)&&/^0x[a-fA-F0-9]+$/.test(r.D)&&/^\d+$/.test(r.i)&&BigInt(r.D)===BigInt(device)&&BigInt(r.i)===BigInt(inode)&&r.n===dbPath);}catch{return false;}
}
export function sameCurrentPublicProvider(a,scope,index,catalog){
 sameOwnedDraftApp(a);assert(scope&&scope.preset==='magpie'&&scope.endpoint==='http://127.0.0.1:3425/'&&scope.authType==='api-key'&&scope.publicOnly===true&&scope.noSecretRef===true&&scope.appSecrets===0&&typeof scope.providerId==='string'&&/^[a-f0-9-]{36}$/.test(scope.providerId)&&Number.isSafeInteger(scope.providerRevision));
 const dbPath=join(root,'userData/smartdd.db');const st=lstatSync(dbPath,{bigint:true});assert(st.isFile()&&!st.isSymbolicLink()&&realpathSync(dbPath)===dbPath&&existsSync(dbPath+'-shm')&&existsSync(dbPath+'-wal'));
 const out=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(a.pid),'-F','pfiDn','--',dbPath],{encoding:'utf8',timeout:2000,maxBuffer:65536,stdio:['ignore','pipe','ignore']});
 assert(parseDraftLsof(out,{pid:a.pid,dbPath,device:st.dev,inode:st.ino}));
 const db=new DatabaseSync(dbPath,{readOnly:true,allowExtension:false});try{
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000; BEGIN;');
  const epoch=db.prepare('SELECT owner_pid,owner_started_at FROM business_host_epochs ORDER BY rowid DESC LIMIT 1').get();assert(epoch?.owner_pid===a.pid&&epoch.owner_started_at===a.nativeBirth);
  assert(db.prepare('SELECT count(*) n FROM app_secrets').get().n===0);
  const ps=db.prepare('SELECT id,preset,auth_type,endpoints,identity_revision,secret_ref IS NULL AS no_secret_ref,models FROM ai_providers').all();
  assert(ps.length===1);const p=ps[0];assert(p.id===scope.providerId&&p.preset==='magpie'&&p.auth_type==='api-key'&&p.no_secret_ref===1&&p.identity_revision===scope.providerRevision);
  assert.deepEqual(JSON.parse(p.endpoints),{anthropic:'http://127.0.0.1:3425/'});
  const mm=JSON.parse(p.models);assert(mm.length===1&&mm[0].id===model&&!mm[0].offline&&mm[0].claude?.reasoningLevels?.includes('high'));
  if(index===0){assert(scope.profileId===null&&mm[0].availability.claude==='untested'&&db.prepare('SELECT count(*) n FROM ai_run_configs').get().n===0);}
  else{
   assert(mm[0].availability.claude==='available'&&typeof scope.profileId==='string'&&/^[a-f0-9-]{36}$/.test(scope.profileId));
   const profiles=db.prepare('SELECT c.profile_id,c.provider_id,c.source,c.default_model,c.models,c.logged_out,t.kind,t.installed FROM ai_run_configs c JOIN ai_tools t ON t.id=c.tool_id').all();
   assert(profiles.length===1);const f=profiles[0];assert(f.profile_id===scope.profileId&&f.provider_id===p.id&&f.source==='provider'&&f.default_model===model&&f.logged_out===0&&f.kind==='claude'&&f.installed===1&&JSON.stringify(JSON.parse(f.models))===JSON.stringify([model]));
  }
  if(catalog){const rows=db.prepare("SELECT t.id,t.current_revision_id revisionId,json_extract(t.origin_json,'$.kind') origin,r.revision_no version,json_extract(r.config_json,'$.name') name,json_extract(r.config_json,'$.description') description,json_extract(r.config_json,'$.roleKeys') roleKeys FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE t.state='active' ORDER BY t.created_at,t.id").all();
   assert(rows.length===6&&rows.every(r=>r.origin==='official'&&r.version===1));assert.deepEqual(validateCatalog(rows.map(r=>({id:r.id,revisionId:r.revisionId,name:r.name,description:r.description,roleKeys:JSON.parse(r.roleKeys)}))),catalog);}
  for(const t of ['bot_native_profile_probes','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','capability_runs'])assert(db.prepare('SELECT count(*) n FROM '+t).get().n===0);
  db.exec('COMMIT');
 }finally{db.close();}
 const after=lstatSync(dbPath,{bigint:true});assert(after.dev===st.dev&&after.ino===st.ino);sameOwnedDraftApp(a);
}
