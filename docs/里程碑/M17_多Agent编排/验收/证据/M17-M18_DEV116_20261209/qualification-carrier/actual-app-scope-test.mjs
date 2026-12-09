/** Pure boundary/projection tests plus own temporary SQLite fd observation.
 * NOT a packaged App, actual Profile, native qualifier, Keychain or HTTP test.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {APP_SCOPE_PIN,validActualAppRoot,actualProfileObservation,parseExactLsofObservation} from './actual-app-scope.mjs';
import {digest,sha,model,effort} from './qualification-policy.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const shared='/private/tmp/willyou-dev116-native-batch.iBtfBR';
const cfg={transport:'packaged-app',mode:'live',model,effort,identity:'offline-app-synthetic',helper:APP_SCOPE_PIN.helper,executable:'/private/tmp/synthetic-native',
 hostContract:APP_SCOPE_PIN.hostContract,sourceManifestSha256:APP_SCOPE_PIN.sourceManifestSha256};
const cases=[];
function rootCase(name,p,c,want){assert.equal(validActualAppRoot(p,c),want,name);cases.push({name,accepted:want});}
rootCase('exact new root',shared+'/live-app-offline',cfg,true);
rootCase('old root not borrowed','/private/tmp/willyou-dev115-native-qualification.R0TzxS/live-app',cfg,false);
rootCase('nested carrier root denied',root+'/live-app',cfg,false);
rootCase('wrong transport',shared+'/live-app',{...cfg,transport:'fixture'},false);
rootCase('not a preflight receipt',shared+'/live-app',{...cfg,mode:'preflight'},false);
rootCase('exact packaged local-only preflight root',shared+'/preflight-app-qualification',{...cfg,mode:'preflight'},true);
rootCase('preflight-app never accepted as live',shared+'/preflight-app-qualification',cfg,false);
rootCase('wrong actual package identity',shared+'/live-app',{...cfg,hostContract:'0'.repeat(64)},false);
rootCase('unbound helper',shared+'/live-app',{...cfg,helper:'/private/tmp/other'},false);
const profileId='11111111-1111-1111-1111-111111111111',providerId='22222222-2222-2222-2222-222222222222',endpoint='http://127.0.0.1:42021';
const offering={id:model,offline:false,availability:{claude:'available',codex:'untested'},claude:{reasoningLevels:['low','high'],defaultReasoning:'high'}};
const row={profile_id:profileId,provider_id:providerId,source:'provider',tool_kind:'claude',installed:1,logged_out:0,tool_id:'tool-claude',
 tool_version:'2.1.334 (Claude Code)',identity_revision:7,preset:null,auth_type:'bearer',selected_models:JSON.stringify([model]),default_model:model,
 provider_models:JSON.stringify([offering]),endpoints:JSON.stringify({anthropic:endpoint}),custom_path:'/private/tmp/synthetic-approved-native-link',tool_executable:'/private/tmp/synthetic-approved-native'};
const input={row,profileId,providerId,expectedEndpoint:endpoint,nativeExecutableSHA256:APP_SCOPE_PIN.nativeExecutableSHA256,configuredNativeRealpath:'/private/tmp/synthetic-approved-native'};
const result=actualProfileObservation(input);
const expected={target:{kind:'profile',profileId,model,effort},profileId,toolId:row.tool_id,toolVersion:row.tool_version,toolPath:row.custom_path,
 providerId,providerRevision:7,offering:model,efforts:offering.claude.reasoningLevels};
assert.equal(result.observationDigest,digest(expected));cases.push({name:'exact canonical source observation includes configured path/revision/tier',accepted:true});
for(const [key,value] of [['source','login'],['logged_out',1],['installed',0],['tool_version','2.1.335'],['identity_revision',0],['preset','other'],
 ['default_model','alternate'],['custom_path','relative'],['selected_models',JSON.stringify([model,'extra'])],
 ['endpoints',JSON.stringify({anthropic:'https://fixture.invalid'})],['endpoints',JSON.stringify({anthropic:endpoint,openai:endpoint})],
 ['provider_models',JSON.stringify([{...offering,availability:{...offering.availability,claude:'untested'}}])],
 ['provider_models',JSON.stringify([{...offering,claude:{reasoningLevels:['low']}}])]]){
 assert.throws(()=>actualProfileObservation({...input,row:{...row,[key]:value}}));cases.push({name:'actual safe projection rejects invalid '+key,accepted:false});
}
assert.throws(()=>actualProfileObservation({...input,nativeExecutableSHA256:'0'.repeat(64)}));cases.push({name:'pinned native image mismatch',accepted:false});
assert.notEqual(actualProfileObservation({...input,row:{...row,identity_revision:8}}).observationDigest,result.observationDigest);
cases.push({name:'new provider revision changes exact profile digest',accepted:true});

// Physical read-only SQLite observation of THIS test PID only. Neutral,
// independent single-table fixture; no actual App database or witness.
const fixture=path.join(root,'offline-app-sqlite-v2');fs.mkdirSync(fixture,{mode:0o700});
const sqlitePath=path.join(fixture,'neutral.sqlite');
let writer,reader,technical={};
try{
 writer=new DatabaseSync(sqlitePath);
 writer.exec("PRAGMA journal_mode=WAL; CREATE TABLE item(id INTEGER PRIMARY KEY, value TEXT); INSERT INTO item(value) VALUES('synthetic');");
 assert(fs.existsSync(sqlitePath+'-wal')&&fs.existsSync(sqlitePath+'-shm'));
 technical.existingSidecars=true;
 const helper=APP_SCOPE_PIN.helper;
 assert.equal(sha(fs.readFileSync(helper)),APP_SCOPE_PIN.helperSha256);
 const birth=JSON.parse(execFileSync(helper,[String(process.pid)],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:2000}));
 assert.equal(birth.state,'running');assert.equal(birth.pid,process.pid);
 const exe=fs.realpathSync(process.execPath),metadata=JSON.parse(execFileSync(helper,['--sqlite-files',String(process.pid),birth.startedAt,exe],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:2000,maxBuffer:1024*1024}));
 assert.equal(metadata.schema,3);assert.equal(metadata.pid,process.pid);assert.equal(metadata.startedAt,birth.startedAt);assert.equal(metadata.executable,exe);
 // Original helper deliberately knows only specific Codex SQLite basenames.
 // Its actual schema3 image identity is valid, but do not use an absent neutral
 // file record as application's opened-db proof.
 assert.equal(metadata.files.filter(f=>f.path===sqlitePath).length,0);
 technical.nativeImageBirthExact=true;technical.nativeHelperNeutralFileNotEnumerated=true;
 const st=fs.lstatSync(sqlitePath,{bigint:true});
 const lsof=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(process.pid),'-F','pfiDn','--',sqlitePath],{encoding:'utf8',timeout:2000,maxBuffer:65536,stdio:['ignore','pipe','ignore']});
 const lquery={pid:process.pid,dbPath:sqlitePath,device:String(st.dev),inode:String(st.ino)};
 assert.equal(parseExactLsofObservation(lsof,lquery),true);
 assert.equal(parseExactLsofObservation(lsof,{...lquery,inode:'1'}),false);
 assert.equal(parseExactLsofObservation(lsof,{...lquery,pid:process.pid+1}),false);
 assert.equal(parseExactLsofObservation(lsof,{...lquery,dbPath:sqlitePath+'-wal'}),false);
 const again=JSON.parse(execFileSync(helper,['--sqlite-files',String(process.pid),birth.startedAt,exe],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:2000,maxBuffer:1024*1024}));
 assert.equal(again.startedAt,birth.startedAt);assert.equal(again.pid,process.pid);assert.equal(again.executable,exe);
 technical.ownExactLsofFdIdentity=true;technical.identityStableBeforeAfter=true;technical.lsofMismatchNegatives=3;
 reader=new DatabaseSync(sqlitePath,{readOnly:true,enableForeignKeyConstraints:false,allowExtension:false});
 reader.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000; BEGIN');
 assert.equal(reader.prepare('SELECT count(*) AS n FROM item').get().n,1);
 reader.exec('COMMIT');
 assert.throws(()=>reader.exec("INSERT INTO item(value) VALUES('must-not-write')"));
 assert.equal(writer.prepare('SELECT count(*) AS n FROM item').get().n,1);
 technical.readOnlyCommittedWal=true;technical.independentWriteDenied=true;technical.rowCountUnchanged=1;
}finally{reader?.close();writer?.close();}
technical.closedSidecarsAbsent=!fs.existsSync(sqlitePath+'-wal')&&!fs.existsSync(sqlitePath+'-shm');assert.equal(technical.closedSidecarsAbsent,true);
const report={schema:1,scope:'pure app-scope predicate + physical self PID/neutral SQLite RO read only; no packaged App or supplier/qualification',cases,technical,realExternalRequests:0,allPassed:true};
fs.writeFileSync(path.join(root,'archive','actual-app-scope-test.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(cases.length,'scope/profile predicates; actual own native image/lsof SQLite fd and RO WAL succeeded; no packaged App/provider');
