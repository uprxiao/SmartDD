'use strict';
const fs=require('node:fs'), path=require('node:path'), {createHash}=require('node:crypto'), {createRequire}=require('node:module'), assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||''), repo=path.resolve(process.argv[3]||''), attempt=path.dirname(__filename);
assert.ok(/^\/private\/tmp\/m17-(t07-r5\.|r5-config-replay\.)/.test(root));assert.equal(path.dirname(attempt),root);
const input=path.resolve(root,'..','input'), freeze=path.join(root,'freeze'), req=createRequire(path.join(repo,'package.json'));
const Database=req('better-sqlite3'), ts=req('typescript');
const sha=x=>createHash('sha256').update(x).digest('hex'), json=JSON.stringify, copy=x=>JSON.parse(json(x)), digest=x=>sha(json(x)), quote=n=>'"'+n.replaceAll('"','""')+'"';
const t=1796173200000, handles=[], checks=[], runtime=fs.mkdtempSync(path.join(root,'runtime-'));const dbpath=path.join(runtime,'fixture.sqlite');
const result={scope:'M17 E09/E10 first-party candidate contract, actual frozen migration runner and SQLite DB transactions, synthetic local profile/access/skill fixtures. No production implementation, account, model, UI, actual skills execution or acceptance claim.',
process:{node:process.version,electron:process.versions.electron,typescript:ts.version,arch:process.arch},checks,limits:[
 'Data model DDL and host domain operations are experimental only; no SmartDD production source edits or migration tags reserved.',
 'Uses real existing production base SQL and migrator, and actual profile/provider/tool and skill registry/project tables populated with synthetic metadata only. No actual authentication or execution attestation; access/model proof fixture rows deliberately synthetic, strict physical identity unproved.',
 'Real local SQLite writes/read/reopen, compare-and-swap, atomic receipts and negative cases; no live Agent run, production UI or cross-machine template migration.',
 'Template structural whitelist excludes Profile/account/credential/path fields. Arbitrary human free text cannot be automatically guaranteed secret-free; final product boundary still needs validation.',
 'Candidate preflight reads actual fixture Skill files from allowlisted private runtime and freezes bytes. It does not prove atomic file-version publication against concurrent external writers, actual node Skill load or exclusion. Final production must use immutable materialized content and revalidate at dispatch.',
 'Current schema uses conservative RESTRICT references to protect history. Product deletion vs archive semantics must be confirmed before real migration. Actual host-exclusive maintenance gate validated separately; not integrated here.',
 'Historical run snapshot contains only nonsecret selected identifiers and synthetic Skill bytes; does not resolve subsequent actual model/session receipts.'
]};
const open=()=>{const d=new Database(dbpath);d.pragma('foreign_keys=ON');handles.push(d);return d;};
const all=(d,q,...a)=>d.prepare(q).all(...a), get=(d,q,...a)=>d.prepare(q).get(...a), run=(d,q,...a)=>d.prepare(q).run(...a), row=(d,t,v)=>{const k=Object.keys(v);return run(d,'INSERT INTO '+quote(t)+'('+k.map(quote).join(',')+') VALUES('+k.map(()=>'?').join(',')+')',...k.map(x=>v[x]));};
function check(id,desc,fn){try{const evidence=fn();checks.push({id,status:'passed',desc,evidence});console.log(id,'PASS',desc);}catch(e){checks.push({id,status:'failed',desc,error:String(e),stack:e.stack});console.error(id,'FAIL',e.stack);throw e;}}
function fail(fn,re){let e;try{fn()}catch(x){e=x};assert.ok(e,'expected denial / '+re);assert.match(String(e.message),re);return {message:e.message,code:e.code||null};}
function guard(x,msg){if(!x)throw Error(msg);}
function ledger(d){return all(d,'SELECT hash,created_at FROM __drizzle_migrations ORDER BY id');}
function snapshot(d){const schema=all(d,'SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name'),data={};for(const x of schema)if(x.type==='table')data[x.name]=all(d,'SELECT * FROM '+quote(x.name)).map(json).sort();return {schema,data};}
const verify=d=>{assert.deepEqual(all(d,'PRAGMA integrity_check'),[{integrity_check:'ok'}]);assert.deepEqual(all(d,'PRAGMA foreign_key_check'),[]);return {integrity:'ok',foreignKeyViolations:0};}
function verifyHashes(base,file){return fs.readFileSync(file,'utf8').trim().split('\n').map(l=>{const [h,...rest]=l.trim().split(/\s+/);const name=rest.join(' ').replace(/^\*/,'');assert.equal(sha(fs.readFileSync(path.join(base,name))),h,name);return{name,sha:h};});}
function prepareMigrator(){
 result.frozenProduction=verifyHashes(freeze,path.join(attempt,'production-source-sha256.txt'));result.frozenInputs=verifyHashes(input,path.join(input,'SHA256.txt'));
 const orig=fs.readFileSync(path.join(freeze,'src/main/db/migrations.ts'),'utf8'), journal=JSON.parse(fs.readFileSync(path.join(freeze,'drizzle/meta/_journal.json'),'utf8'));
 const files=Object.fromEntries(journal.entries.map(e=>['@root/drizzle/'+e.tag+'.sql',fs.readFileSync(path.join(freeze,'drizzle',e.tag+'.sql'),'utf8')]));
 const imp="import journal from '@root/drizzle/meta/_journal.json';", glob="const sqlFiles = import.meta.glob('@root/drizzle/*.sql', {\n  query: '?raw',\n  import: 'default',\n  eager: true,\n}) as Record<string, string>;";
 assert.equal(orig.split(imp).length,2);assert.equal(orig.split(glob).length,2);
 const adapted=orig.replace(imp,'const journal='+json(journal)+';').replace(glob,'const sqlFiles='+json(files)+';'), suffix=orig.slice(orig.indexOf('export interface MigrationRecord'));
 assert.equal(adapted.slice(adapted.indexOf('export interface MigrationRecord')),suffix);
 const compiled=ts.transpileModule(adapted,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
 assert.ok(!compiled.diagnostics.some(x=>x.category===ts.DiagnosticCategory.Error));
 const fp=path.join(runtime,'production-runner.cjs');fs.writeFileSync(fp,compiled.outputText);
 result.runnerSource={originalSha:sha(orig),unchangedBodySha:sha(suffix),compiledSha:sha(compiled.outputText),adapter:'literal Vite raw-glob and journal imports only'};return require(fp);
}
const modelFor={p1:'alpha',p2:'beta',p3:'gamma',p4:'alpha',p5:'delta'};
const skillFiles={};
function addSkill(d,id,name,runner='claude'){
 const source=path.join(runtime,id+'.md'),content='# '+name+'\nfixture '+id+' v1\n';fs.writeFileSync(source,content);skillFiles[id]=source;
 row(d,'capability_registry',{id,kind:'skill',name,runner,source_path:source,source_scope:'user',source_label:'synthetic local fixture',version:'v1',validity:'valid',issues:'[]',managed:1,enabled:1,present:1,discovered_at:t,scanned_at:t});
 row(d,'skill_versions',{id:id+'-v1',skill_id:id,name,version:'v1',hash:sha(content),installed_at:t,active:1});
}
function seedBase(d){
 d.transaction(()=>{
 row(d,'projects',{id:'proj',name:'isolated fixture project',created_at:t,updated_at:t});
 row(d,'project_dirs',{id:'dir',project_id:'proj',path:runtime,label:'fixture',created_at:t,updated_at:t});
 for(const [id,model] of Object.entries(modelFor)){
 row(d,'ai_profiles',{id,name:'fixture-'+id,runner:'claude',check_status:'ok',created_at:t,updated_at:t});
 row(d,'ai_tools',{id:'tool-'+id,kind:'claude',executable:'/fixture/not-executed',version:'v1',installed:1,login:'api',created_at:t,updated_at:t});
 row(d,'ai_providers',{id:'prov-'+id,name:'fixture-'+id,endpoints:'{}',identity_revision:1,created_at:t,updated_at:t});
 row(d,'ai_run_configs',{profile_id:id,tool_id:'tool-'+id,source:'provider',provider_id:'prov-'+id,models:json([model]),default_model:model,sort_order:Number(id.slice(-1))});
 }
 for(const [i,n,r] of [['s-role','shared role'],['s-member','member specialist'],['s-node','node specialist'],['s-mandatory','project standard'],['s-review','review'],['s-conflict','project standard'],['s-incompatible','wrong runner','codex']])addSkill(d,i,n,r);
 row(d,'project_capabilities',{id:'pc',project_id:'proj',capability_id:'s-mandatory',enabled:1});
 // Representative old row stays byte-equivalent through candidate migration, no run services invoked.
 row(d,'tasks',{id:'older-task',project_id:'proj',dir_id:'dir',cwd:runtime,ai_profile_id:'p1',ai_profile_name:'fixture-p1',runner:'claude',title:'legacy fixture',created_at:t,updated_at:t});
 })();
}
function skillRefs(d,type,rev,ids){
 const k={'role-revision':'role_rev_id','member-revision':'member_rev_id','definition-revision':'definition_rev_id'}[type];
 for(const id of new Set(ids))row(d,'r5_skill_refs',{owner_type:type,[k]:rev,skill_id:id});
}
function role(d,id,name,skillIds){row(d,'r5_roles',{id,name});saveRole(d,id,'1',name+' duties',skillIds);}
function saveRole(d,id,seq,duties,skillIds){return d.transaction(()=>{const rev=id+'@'+seq,c={duties,skillIds};row(d,'r5_role_revisions',{id:rev,role_id:id,seq:Number(seq),content:json(c),content_hash:digest(c)});skillRefs(d,'role-revision',rev,skillIds);return rev;})();}
function team(d,id,name){row(d,'r5_teams',{id,name});}
function editTeam(d,id,expected,fn){return d.transaction(()=>{const t=get(d,'SELECT * FROM r5_teams WHERE id=?',id);guard(t&&t.revision===expected,'stale-team-revision');fn();assert.equal(run(d,'UPDATE r5_teams SET revision=revision+1 WHERE id=? AND revision=?',id,expected).changes,1);return expected+1;}).immediate();}
function member(d,team,id,profile,skills=[]){row(d,'r5_members',{id,team_id:team,name:id});saveMember(d,id,1,profile,modelFor[profile],'medium',skills);}
function saveMember(d,id,seq,profile,model,effort,skillIds){return d.transaction(()=>{const rev=id+'@'+seq,c={skillIds,accessPreference:'ask'};row(d,'r5_member_revisions',{id:rev,member_id:id,seq,profile_id:profile,model,effort,content:json(c),content_hash:digest(c)});skillRefs(d,'member-revision',rev,skillIds);return rev;})();}
function assignment(d,team,role,member,def){row(d,'r5_role_assignments',{team_id:team,role_id:role,member_id:member,is_default:def?1:0});}
function defaultTo(d,team,role,member,expected){return editTeam(d,team,expected,()=>{guard(get(d,'SELECT 1 v FROM r5_role_assignments WHERE team_id=? AND role_id=? AND member_id=?',team,role,member),'not-a-candidate');run(d,'UPDATE r5_role_assignments SET is_default=0 WHERE team_id=? AND role_id=?',team,role);run(d,'UPDATE r5_role_assignments SET is_default=1 WHERE team_id=? AND role_id=? AND member_id=?',team,role,member);});}
const graph=()=>({starts:['research','requirements'],completes:['delivery'],nodes:[
 {id:'research',type:'work',roleId:'dev',dependencies:[],instruction:'research',skillIds:['s-node'],strictRead:false},
 {id:'requirements',type:'work',roleId:'dev',dependencies:[],instruction:'requirements',skillIds:[],strictRead:false},
 {id:'implementation',type:'group',roleId:'dev',dependencies:['research','requirements'],instruction:'implement',skillIds:[],strictRead:false},
 {id:'review',type:'review',slots:[{id:'r1',roleId:'reviewer'},{id:'r2',roleId:'reviewer'}],independence:'session',distinctMembers:true,dependencies:['implementation'],instruction:'review',skillIds:['s-node'],strictRead:true},
 {id:'gate',type:'gate',dependencies:['review'],instruction:'host validates evidence',skillIds:[],strictRead:false},
 {id:'delivery',type:'delivery',dependencies:['gate'],instruction:'deliver',skillIds:[],strictRead:false}
]});
function keys(x,list){guard(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>list.includes(k)),'unknown-template-field');}
function validGraph(d,g){
 keys(g,['starts','completes','nodes']);for(const k of ['starts','completes','nodes'])guard(Array.isArray(g[k])&&g[k].length,'empty-'+k);
 const by=new Map();for(const n of g.nodes){keys(n,['id','type','roleId','slots','independence','distinctMembers','dependencies','instruction','skillIds','strictRead']);guard(typeof n.id==='string'&&n.id&&!by.has(n.id),'duplicate-node');
 guard(['work','group','review','decision','gate','delivery'].includes(n.type),'bad-node-type');guard(Array.isArray(n.dependencies)&&new Set(n.dependencies).size===n.dependencies.length,'bad-dependencies');
 guard(Array.isArray(n.skillIds)&&n.skillIds.every(x=>typeof x==='string')&&typeof n.instruction==='string'&&typeof n.strictRead==='boolean','bad-node-content');
 for(const s of n.skillIds)guard(get(d,'SELECT 1 v FROM capability_registry WHERE id=?',s),'unknown-skill-reference');
 if(['work','group'].includes(n.type))guard(typeof n.roleId==='string'&&get(d,'SELECT 1 v FROM r5_roles WHERE id=?',n.roleId),'unknown-role');
 else guard(!('roleId' in n),'unexpected-role');
 if(n.type==='review'){guard(!('roleId' in n)&&Array.isArray(n.slots)&&n.slots.length&&['session','strict-model'].includes(n.independence)&&typeof n.distinctMembers==='boolean','bad-review-policy');const slots=new Set();for(const sl of n.slots){keys(sl,['id','roleId']);guard(typeof sl.id==='string'&&sl.id&&!slots.has(sl.id),'duplicate-slot');guard(get(d,'SELECT 1 v FROM r5_roles WHERE id=?',sl.roleId),'unknown-role');slots.add(sl.id);}}
 else guard(!('slots'in n)&&!('independence'in n)&&!('distinctMembers'in n),'unexpected-review-policy');
 by.set(n.id,n);}
 for(const list of [g.starts,g.completes])guard(new Set(list).size===list.length&&list.every(i=>by.has(i)),'unknown-boundary');
 const edges=new Map([...by].map(([id,n])=>[id,[]]));for(const n of g.nodes)for(const p of n.dependencies){guard(by.has(p),'dangling-dependency');guard(p!==n.id,'self-dependency');edges.get(p).push(n.id);}
 const indegree=new Map([...by].map(([id,n])=>[id,n.dependencies.length]));const roots=[...by.values()].filter(n=>n.dependencies.length===0).map(n=>n.id).sort();guard(json(roots)===json([...g.starts].sort()),'explicit-start-boundary');
 const ready=[...roots];let count=0;while(ready.length){const id=ready.shift();count++;for(const to of edges.get(id)){const k=indegree.get(to)-1;indegree.set(to,k);if(k===0)ready.push(to);}}guard(count===by.size,'cycle-or-unreachable');
 const sinks=[...edges].filter(([,es])=>!es.length).map(([id])=>id).sort();guard(json(sinks)===json([...g.completes].sort()),'explicit-completion-boundary');
 // Every required node lies on a start→declared completion path by root/sink match and DAG.
 return digest(g);
}
function saveDef(d,id,rev,seq,g){return d.transaction(()=>{validGraph(d,g);row(d,'r5_definition_revisions',{id:rev,definition_id:id,seq,graph:json(g),graph_hash:digest(g)});skillRefs(d,'definition-revision',rev,g.nodes.flatMap(n=>n.skillIds));return rev;})();}
function newDef(d,id,name,source,sourceRev,g){return d.transaction(()=>{row(d,'r5_definitions',{id,name,source,copied_from_revision:sourceRev});saveDef(d,id,id+'@1',1,g);return id+'@1';})();}
function copyOfficial(d,id,name,rev){const old=get(d,'SELECT r.*,x.source FROM r5_definition_revisions r JOIN r5_definitions x on x.id=r.definition_id WHERE r.id=?',rev);guard(old&&old.source==='official','not-official');return newDef(d,id,name,'custom',rev,JSON.parse(old.graph));}
function profile(d,m){
 const p=get(d,'SELECT p.id AS profileId,p.runner,p.updated_at,p.command_pending,p.check_status,p.executable,p.args,p.env,c.source,c.provider_id,c.tool_id,c.models,c.default_model,c.logged_out,t.installed,t.version AS toolVersion,t.kind,t.login,t.executable AS toolExecutable,t.custom_path,q.identity_revision,q.endpoints,q.auth_type FROM ai_profiles p JOIN ai_run_configs c ON c.profile_id=p.id JOIN ai_tools t ON t.id=c.tool_id LEFT JOIN ai_providers q ON q.id=c.provider_id WHERE p.id=?',m.profile_id);
 guard(p&&!p.command_pending&&!p.logged_out&&p.installed&&p.check_status==='ok','profile-invalid');
 guard(JSON.parse(p.models).includes(m.model),'model-unavailable');const proof=get(d,'SELECT * FROM r5_profile_proof WHERE profile_id=? AND model=?',m.profile_id,m.model);guard(proof&&proof.available,'model-proof-missing');
 return {profileId:p.profileId,runner:p.runner,toolId:p.tool_id,providerId:p.provider_id,providerRevision:p.identity_revision,model:m.model,effort:m.effort,revision:digest({p,proof}),fixtureProof:proof};
}
function skills(d,project,role,member,node,runner){
 const roleContent=JSON.parse(role.content),memberContent=JSON.parse(member.content);
 const mandatory=all(d,'SELECT s.skill_id,p.enabled FROM r5_project_skill_policy s LEFT JOIN project_capabilities p ON p.project_id=s.project_id AND p.capability_id=s.skill_id WHERE s.project_id=?',project);
 guard(mandatory.every(x=>x.enabled===1),'mandatory-project-disabled');const sources=new Map();
 for(const [scope,ids] of [['role',roleContent.skillIds],['member',memberContent.skillIds],['node',node.skillIds],['mandatory',mandatory.map(x=>x.skill_id)]])
   for(const id of ids){const scopes=sources.get(id)||[];scopes.push(scope);sources.set(id,scopes);}
 const names=new Map(),out=[];
 for(const [id,scopes] of sources){const k=get(d,'SELECT * FROM capability_registry WHERE id=?',id);guard(k&&k.enabled&&k.present&&k.validity==='valid'&&k.kind==='skill','skill-missing-disabled-invalid:'+id);guard(k.runner===runner,'skill-incompatible:'+id);guard(!names.has(k.name)||names.get(k.name)===id,'same-name-skill-conflict:'+k.name);names.set(k.name,id);
   const vs=all(d,'SELECT * FROM skill_versions WHERE skill_id=? AND active=1',id);guard(vs.length===1,'skill-version-ambiguous:'+id);const v=vs[0];guard(k.version===v.version,'skill-version-mismatch:'+id);const fp=path.resolve(k.source_path);guard(fp.startsWith(runtime+path.sep)&&fs.existsSync(fp),'skill-file-missing:'+id);const content=fs.readFileSync(fp,'utf8');guard(sha(content)===v.hash,'skill-hash-mismatch:'+id);
   out.push({id,name:k.name,version:v.version,versionId:v.id,hash:v.hash,scopes,content});}
 return out;
}
function preflight(d,request){
 const def=get(d,'SELECT r.*,x.enabled AS definitionEnabled FROM r5_definition_revisions r JOIN r5_definitions x ON x.id=r.definition_id WHERE r.id=?',request.definitionRevision);guard(def&&def.definitionEnabled,'definition-missing-disabled');const g=JSON.parse(def.graph);guard(validGraph(d,g)===def.graph_hash,'graph-hash');
 const team=get(d,'SELECT * FROM r5_teams WHERE id=?',request.teamId);guard(team&&team.enabled,'team-missing-disabled');
 guard(get(d,'SELECT 1 v FROM projects WHERE id=?',request.projectId),'project-missing');
 const bind=[],validSlot=new Set(),validRole=new Set();
 for(const node of g.nodes){
   const slots=node.type==='review'?node.slots.map(x=>({key:node.id+':'+x.id,roleId:x.roleId})):node.roleId?[{key:node.id,roleId:node.roleId}]:[];
   for(const sl of slots){
    validSlot.add(sl.key);validRole.add(sl.roleId);
    const role=get(d,'SELECT r.*,a.enabled AS roleEnabled FROM r5_role_revisions r JOIN r5_roles a ON a.id=r.role_id WHERE r.role_id=? ORDER BY seq DESC LIMIT 1',sl.roleId);guard(role&&role.roleEnabled,'role-disabled');
    let memberId,chosenBy;
    if(Object.hasOwn(request.nodeChoices,sl.key)){memberId=request.nodeChoices[sl.key];chosenBy='node';}
    else if(Object.hasOwn(request.roleChoices,sl.roleId)){memberId=request.roleChoices[sl.roleId];chosenBy='role';}
    else {const def=get(d,'SELECT member_id FROM r5_role_assignments WHERE team_id=? AND role_id=? AND is_default=1',team.id,sl.roleId);guard(def,'no-role-default:'+sl.roleId);memberId=def.member_id;chosenBy='team-default';}
    guard(get(d,'SELECT 1 v FROM r5_role_assignments WHERE team_id=? AND role_id=? AND member_id=?',team.id,sl.roleId,memberId),'not-a-candidate:'+sl.key);
    const m=get(d,'SELECT r.*,a.enabled AS memberEnabled,a.team_id FROM r5_member_revisions r JOIN r5_members a ON a.id=r.member_id WHERE r.member_id=? ORDER BY seq DESC LIMIT 1',memberId);guard(m&&m.memberEnabled&&m.team_id===team.id,'member-disabled:'+sl.key);
    const p=profile(d,m);guard(!node.strictRead||p.fixtureProof.read_only_proven,'strict-read-unproved:'+sl.key);
    const ss=skills(d,request.projectId,role,m,node,p.runner);
    bind.push({nodeSlot:sl.key,nodeId:node.id,roleId:sl.roleId,roleRevision:role.id,roleContent:JSON.parse(role.content),memberId,memberRevision:m.id,memberContent:JSON.parse(m.content),chosenBy,profile:p,skills:ss});
   }
   if(node.type==='review'){const review=bind.filter(x=>x.nodeId===node.id);if(node.distinctMembers)guard(new Set(review.map(x=>x.memberId)).size===review.length,'review-member-not-distinct');
    if(node.independence==='strict-model')guard(review.every(x=>x.profile.fixtureProof.physical_identity)&&new Set(review.map(x=>x.profile.fixtureProof.physical_identity)).size===review.length,'strict-model-identity-unproved');}
 }
 guard(Object.keys(request.nodeChoices).every(x=>validSlot.has(x))&&Object.keys(request.roleChoices).every(x=>validRole.has(x)),'unknown-explicit-choice');
 const snapshot={definitionId:def.definition_id,definitionRevision:def.id,graph:g,graphHash:def.graph_hash,teamId:team.id,teamRevision:team.revision,projectId:request.projectId,bindings:bind,independence:'actual runtime receipts still required'};
 return {snapshot,signature:digest(snapshot)};
}
function start(d,request,sig,op,inject=false){
 const requestHash=digest({request,sig});return d.transaction(()=>{
 const old=get(d,'SELECT * FROM r5_run_receipts WHERE operation_key=?',op);if(old){guard(old.request_hash===requestHash,'operation-key-conflict');return JSON.parse(old.receipt_json);}
 const current=preflight(d,request);guard(current.signature===sig,'preflight-stale');const s=current.snapshot,id='run-'+op;
 row(d,'r5_runs',{id,definition_id:s.definitionId,definition_revision:s.definitionRevision,team_id:s.teamId,project_id:s.projectId,team_revision:s.teamRevision,snapshot:json(s),snapshot_hash:sig,state:'accepted'});
 for(const b of s.bindings)row(d,'r5_run_bindings',{run_id:id,node_slot:b.nodeSlot,role_id:b.roleId,role_revision:b.roleRevision,member_id:b.memberId,member_revision:b.memberRevision,binding_json:json(b),binding_hash:digest(b)});
 if(inject)throw Error('injected-before-receipt');const r={runId:id,receipt:op,snapshotHash:sig};row(d,'r5_run_receipts',{operation_key:op,request_hash:requestHash,run_id:id,receipt_json:json(r)});return r;
 }).immediate();
}
const request=(team='a',rev='custom@1')=>({teamId:team,definitionRevision:rev,projectId:'proj',roleChoices:{},nodeChoices:team==='a'?{'review:r2':'a-alt'}:{'review:r2':'b-alt'}});
function counts(d){return {runs:get(d,'SELECT count(*) n FROM r5_runs').n,bindings:get(d,'SELECT count(*) n FROM r5_run_bindings').n,receipts:get(d,'SELECT count(*) n FROM r5_run_receipts').n};}
function bindSummary(s){return s.bindings.map(b=>({slot:b.nodeSlot,by:b.chosenBy,member:b.memberId,revision:b.memberRevision,model:b.profile.model,roleRevision:b.roleRevision,profile:b.profile.revision,skills:b.skills.map(s=>({id:s.id,version:s.version,scopes:s.scopes,hash:s.hash}))}));}
function temporary(d,change,fn){let value;const stop=Error('fixture rollback');try{d.transaction(()=>{change();value=fn();throw stop;})()}catch(e){if(e!==stop)throw e;}return value;}
function main(){
 let d;
 const m=prepareMigrator(),records=m.bundledMigrations(), sql=fs.readFileSync(path.join(attempt,'candidate-config.sql'),'utf8'), candidate={idx:records.length,tag:'R5_RESEARCH_CONFIG_NOT_RELEASE',when:records.at(-1).when+1000,sql,hash:sha(sql)};
 d=open();result.sqliteVersion=get(d,'SELECT sqlite_version() v').v;let old;
 check('C01','actual frozen base schema, migration ledger and representative M13 rows',()=>{
  assert.equal(records.length,43);assert.deepEqual(m.runBundledMigrations(d),records.map(x=>x.tag));assert.equal(ledger(d).length,43);seedBase(d);old=snapshot(d);
  assert.equal(old.data.ai_profiles.length,5);assert.equal(old.data.capability_registry.length,7);assert.equal(old.data.tasks.length,1);return{baseMigrations:records.length,oldSchemaObjects:old.schema.length,oldProfileCount:old.data.ai_profiles.length,oldCapabilities:old.data.capability_registry.length,oldSnapshotHash:digest(old),...verify(d)};
 });
 check('C02','actual migration late SQL fail + late receipt fail rollback; success preserves old schema and data',()=>{
  const h=digest(old),bad=sql+'\n--> statement-breakpoint\nINSERT INTO absent_fixture_table VALUES(42);';
  const first=fail(()=>m.runMigrations(d,[...records,{...candidate,sql:bad,hash:sha(bad)}]),/no such table/);assert.equal(digest(snapshot(d)),h);
  const second=fail(()=>m.runMigrations(d,[...records,candidate],{recordCommit(tags){assert.equal(tags[0],candidate.tag);assert.equal(ledger(d).length,44);throw Error('fixture late receipt');}}),/fixture late receipt/);assert.equal(digest(snapshot(d)),h);
  assert.deepEqual(m.runMigrations(d,[...records,candidate]),[candidate.tag]);assert.deepEqual(m.runMigrations(d,[...records,candidate]),[]);
  const now=snapshot(d);assert.deepEqual(now.schema.filter(x=>!x.name.startsWith('r5_')&&!x.tbl_name.startsWith('r5_')),old.schema);for(const [k,v] of Object.entries(old.data))if(k!=='__drizzle_migrations'&&k!=='sqlite_sequence')assert.deepEqual(now.data[k],v,k);assert.deepEqual(now.data.sqlite_sequence.map(JSON.parse),old.data.sqlite_sequence.map(JSON.parse).map(x=>x.name==='__drizzle_migrations'?{...x,seq:x.seq+1}:x));assert.deepEqual(ledger(d).slice(0,43),records.map(x=>({hash:x.hash,created_at:x.when})));
  return {badSql:first,badReceipt:second,oldHash:h,afterFailedBoth:h,watermark:ledger(d).length,oldRowsPreserved:true,newObjects:now.schema.length-old.schema.length,...verify(d)};
 });
 check('C03','persist multiple teams/members, multi-role assignment and one default per team-role via constraints',()=>{
  role(d,'dev','研发',['s-role']);role(d,'reviewer','评审',['s-review']);team(d,'a','团队甲');team(d,'b','团队乙');
  for(const [id,model] of Object.entries(modelFor))row(d,'r5_profile_proof',{profile_id:id,model,proof_revision:1,available:1,read_only_proven:1,physical_identity:null});
  member(d,'a','a-dev','p1',['s-member','s-role']);member(d,'a','a-alt','p2',['s-member']);member(d,'a','a-review','p3',['s-member']);member(d,'a','a-third','p4',['s-member']);
  member(d,'b','b-dev','p4',['s-member']);member(d,'b','b-review','p3',[]);member(d,'b','b-alt','p5',['s-member']);
  assignment(d,'a','dev','a-dev',true);assignment(d,'a','dev','a-alt',false);assignment(d,'a','dev','a-third',false);assignment(d,'a','reviewer','a-review',true);assignment(d,'a','reviewer','a-alt',false);
  assignment(d,'b','dev','b-dev',true);assignment(d,'b','reviewer','b-review',true);assignment(d,'b','reviewer','b-alt',false);
  row(d,'r5_project_skill_policy',{project_id:'proj',skill_id:'s-mandatory'});
  const duplicate=fail(()=>run(d,'UPDATE r5_role_assignments SET is_default=1 WHERE team_id=? AND role_id=? AND member_id=?','a','dev','a-alt'),/UNIQUE/);
  const cross=fail(()=>assignment(d,'b','dev','a-dev',false),/FOREIGN KEY/), unknown=fail(()=>assignment(d,'a','missing','a-dev',false),/FOREIGN KEY/);
  assert.equal(get(d,"SELECT count(*) n FROM r5_role_assignments WHERE member_id='a-alt'").n,2);
  return{teams:all(d,'SELECT * FROM r5_teams ORDER BY id'),members:all(d,'SELECT * FROM r5_members ORDER BY id'),assignments:all(d,'SELECT * FROM r5_role_assignments ORDER BY team_id,role_id,member_id'),duplicateDefault:duplicate,crossTeamRejected:cross,unknownRoleRejected:unknown};
 });
 check('C04','default switch is atomic, compare-and-swap and failed change preserves default',()=>{
  const h=digest(snapshot(d));const invalid=fail(()=>defaultTo(d,'a','dev','a-review',1),/not-a-candidate/);assert.equal(digest(snapshot(d)),h);
  assert.equal(defaultTo(d,'a','dev','a-alt',1),2);
  const stale=fail(()=>defaultTo(d,'a','dev','a-dev',1),/stale-team-revision/);
  assert.equal(get(d,"SELECT member_id FROM r5_role_assignments WHERE team_id='a' AND role_id='dev' AND is_default=1").member_id,'a-alt');
  assert.equal(defaultTo(d,'a','dev','a-dev',2),3);
  return{invalid,stale,teamRevision:get(d,"SELECT revision FROM r5_teams WHERE id='a'").revision,finalDefault:'a-dev'};
 });
 check('C05','official immutable definition + copy with semantic refs only; reject direct edit and source changes',()=>{
  const g=graph();newDef(d,'official','官方需求研发','official',null,g);const original=get(d,"SELECT * FROM r5_definition_revisions WHERE id='official@1'");
  const update=fail(()=>run(d,"UPDATE r5_definition_revisions SET graph='{}' WHERE id='official@1'"),/immutable/);
  const rename=fail(()=>run(d,"UPDATE r5_definitions SET name='修改' WHERE id='official'"),/immutable/);
  const append=fail(()=>saveDef(d,'official','official@2',2,g),/immutable/);
  const del=fail(()=>run(d,"DELETE FROM r5_definition_revisions WHERE id='official@1'"),/immutable/);
  copyOfficial(d,'custom','研发副本','official@1');const custom=get(d,"SELECT * FROM r5_definition_revisions WHERE id='custom@1'");
  assert.equal(original.graph_hash,custom.graph_hash);assert.equal(custom.graph,original.graph);assert.equal(get(d,"SELECT copied_from_revision FROM r5_definitions WHERE id='custom'").copied_from_revision,'official@1');
  const bad=copy(g);bad.nodes[0].profileId='p1';const secretFields=fail(()=>newDef(d,'bad','拒绝','custom',null,bad),/unknown-template-field/);
  assert.equal(get(d,"SELECT count(*) n FROM r5_definitions WHERE id='bad'").n,0);
  assert.ok(!/profileId|a-dev|credential|\/private\/|secretRef/.test(custom.graph));
  return{originalHash:original.graph_hash,copyHash:custom.graph_hash,sourceRevision:'official@1',update,rename,append,delete:del,structuralProfileFieldRejected:secretFields};
 });
 check('C06','DAG validation rejects malformed/reconnected-without-explicit-boundary; explicit reconnection saves',()=>{
  const base=graph(), cases={};
  for(const [label,change,re] of [
    ['duplicate',g=>g.nodes.push(copy(g.nodes[0])),/duplicate-node/],
    ['self',g=>g.nodes[2].dependencies.push('implementation'),/self-dependency/],
    ['dangling',g=>g.nodes[2].dependencies.push('absent'),/dangling-dependency/],
    ['cycle',g=>g.nodes[2].dependencies.push('review'),/cycle-or-unreachable/],
    ['start',g=>g.starts=['research'],/explicit-start-boundary/],
    ['empty-start',g=>g.starts=[],/empty-starts/],
    ['empty-complete',g=>g.completes=[],/empty-completes/],
    ['stranded',g=>g.nodes.push({id:'stranded',type:'work',roleId:'dev',dependencies:['research'],instruction:'x',skillIds:[],strictRead:false}),/explicit-completion-boundary/],
    ['delete-ref',g=>g.nodes=g.nodes.filter(n=>n.id!=='implementation'),/dangling-dependency/],
    ['silent-root',g=>{g.nodes=g.nodes.filter(n=>n.id!=='implementation');g.nodes.find(n=>n.id==='review').dependencies=[];},/explicit-start-boundary/],
    ['missing-role',g=>g.nodes[0].roleId='unknown',/unknown-role/],
    ['slot-duplicate',g=>g.nodes.find(n=>n.id==='review').slots.push({id:'r1',roleId:'reviewer'}),/duplicate-slot/],
  ]){const g=copy(base);change(g);const count=get(d,"SELECT count(*) n FROM r5_definition_revisions WHERE definition_id='custom'").n;cases[label]=fail(()=>saveDef(d,'custom','custom@illegal',2,g),re);assert.equal(get(d,"SELECT count(*) n FROM r5_definition_revisions WHERE definition_id='custom'").n,count);}
  const g=copy(base);g.nodes=g.nodes.filter(n=>n.id!=='implementation');g.nodes.find(n=>n.id==='review').dependencies=['research','requirements'];newDef(d,'reconnected','显式重接','custom',null,g);
  return {negativeCases:cases,explicitReconnectedRevision:'reconnected@1',starts:g.starts,completes:g.completes,reviewDependencies:g.nodes.find(n=>n.id==='review').dependencies};
 });
 const reqA=request(),reqB=request('b');
 check('C07','team-dependent explicit node > role > unique default resolution and isolated review slots',()=>{
  const first=preflight(d,reqA), second=preflight(d,{...reqA,roleChoices:{dev:'a-third'},nodeChoices:{...reqA.nodeChoices,research:'a-alt'}}), third=preflight(d,reqB);
  const getB=(s,k)=>s.snapshot.bindings.find(b=>b.nodeSlot===k);
  assert.equal(getB(first,'research').chosenBy,'team-default');assert.equal(getB(first,'research').memberId,'a-dev');assert.equal(getB(second,'research').memberId,'a-alt');assert.equal(getB(second,'research').chosenBy,'node');
  assert.equal(getB(second,'requirements').memberId,'a-third');assert.equal(getB(second,'requirements').chosenBy,'role');assert.equal(getB(third,'research').memberId,'b-dev');
  assert.equal(getB(first,'review:r1').memberId,'a-review');assert.equal(getB(first,'review:r2').memberId,'a-alt');
  const noDistinct=fail(()=>preflight(d,{...reqA,nodeChoices:{}}),/review-member-not-distinct/);
  return{teamA:bindSummary(first.snapshot),overridden:bindSummary(second.snapshot),teamB:bindSummary(third.snapshot),defaultDuplicationRejected:noDistinct,sameGraph:first.snapshot.graphHash===third.snapshot.graphHash,configDiff:first.signature!==third.signature};
 });
 check('C08','invalid or stale members/profile/model/strict review are blocked without automatic fallback',()=>{
  const tests={};
  tests.unknown=fail(()=>preflight(d,{...reqA,nodeChoices:{...reqA.nodeChoices,research:'missing'}}),/not-a-candidate/);
  tests.crossTeam=fail(()=>preflight(d,{...reqA,nodeChoices:{...reqA.nodeChoices,research:'b-dev'}}),/not-a-candidate/);
  tests.unusedChoice=fail(()=>preflight(d,{...reqA,nodeChoices:{...reqA.nodeChoices,ghost:'a-dev'}}),/unknown-explicit-choice/);
  for(const [label,sql,re] of [
    ['member-disabled',"UPDATE r5_members SET enabled=0 WHERE id='a-dev'",/member-disabled/],
    ['logged-out',"UPDATE ai_run_configs SET logged_out=1 WHERE profile_id='p1'",/profile-invalid/],
    ['command-pending',"UPDATE ai_profiles SET command_pending=1 WHERE id='p1'",/profile-invalid/],
    ['tool-missing',"UPDATE ai_tools SET installed=0 WHERE id='tool-p1'",/profile-invalid/],
    ['model-gone',"UPDATE ai_run_configs SET models='[]' WHERE profile_id='p1'",/model-unavailable/],
    ['proof-missing',"UPDATE r5_profile_proof SET available=0 WHERE profile_id='p1'",/model-proof-missing/],
    ['strict-read-unproved',"UPDATE r5_profile_proof SET read_only_proven=0 WHERE profile_id='p3'",/strict-read-unproved/],
    ['role-disabled',"UPDATE r5_roles SET enabled=0 WHERE id='dev'",/role-disabled/],
    ['missing-default',"UPDATE r5_role_assignments SET is_default=0 WHERE team_id='a' AND role_id='dev'",/no-role-default/],
  ])tests[label]=temporary(d,()=>d.exec(sql),()=>fail(()=>preflight(d,reqA),re));
  const strict=graph();strict.nodes.find(n=>n.id==='review').independence='strict-model';newDef(d,'strict','严格模型评审','custom',null,strict);
  tests.strictUnknown=fail(()=>preflight(d,request('a','strict@1')),/strict-model-identity-unproved/);
  assert.equal(preflight(d,reqA).snapshot.bindings.find(x=>x.nodeSlot==='research').memberId,'a-dev');
  return{blocked:tests,defaultUnchanged:true,fixtureOnly:true};
 });
 check('C09','combine four Skill scopes by stable ID; block conflict/missing/changed/mandatory/incompatible',()=>{
  const b=preflight(d,reqA).snapshot.bindings.find(x=>x.nodeSlot==='research');
  assert.deepEqual(b.skills.map(x=>x.id).sort(),['s-mandatory','s-member','s-node','s-role']);assert.deepEqual(b.skills.find(x=>x.id==='s-role').scopes,['role','member']);
  const tests={};for(const [label,sql,re] of [
    ['mandatory-disabled',"UPDATE project_capabilities SET enabled=0 WHERE id='pc'",/mandatory-project-disabled/],
    ['skill-disabled',"UPDATE capability_registry SET enabled=0 WHERE id='s-role'",/skill-missing-disabled-invalid/],
    ['missing',"UPDATE capability_registry SET present=0 WHERE id='s-node'",/skill-missing-disabled-invalid/],
    ['invalid',"UPDATE capability_registry SET validity='invalid' WHERE id='s-member'",/skill-missing-disabled-invalid/],
    ['version-mismatch',"UPDATE capability_registry SET version='v2' WHERE id='s-role'",/skill-version-mismatch/],
  ])tests[label]=temporary(d,()=>d.exec(sql),()=>fail(()=>preflight(d,reqA),re));
  for(const [id,skill,re] of [['collision','s-conflict',/same-name-skill-conflict/],['wrong-runner','s-incompatible',/skill-incompatible/]]){
   const g=graph();g.nodes[0].skillIds=[skill];newDef(d,id,'fixture-'+id,'custom',null,g);tests[id]=fail(()=>preflight(d,request('a',id+'@1')),re);
  }
  const f=skillFiles['s-node'],bytes=fs.readFileSync(f);fs.writeFileSync(f,'unpublished fixture change');try{tests.hashMismatch=fail(()=>preflight(d,reqA),/skill-hash-mismatch/)}finally{fs.writeFileSync(f,bytes);}
  return {merged:b.skills.map(s=>({id:s.id,scopes:s.scopes,version:s.version,hash:s.hash})),blocked:tests};
 });
 let beforeRun,receipt,originalRun,originalBindings,originalSkill;
 check('C10','start freezes current configuration atomically; stale signatures and mid-write fail leave no records',()=>{
  beforeRun=preflight(d,reqA);const empty=counts(d);
  const injected=fail(()=>start(d,reqA,beforeRun.signature,'rollback',true),/injected-before-receipt/);assert.deepEqual(counts(d),empty);
  const stale=temporary(d,()=>d.exec("UPDATE ai_providers SET identity_revision=identity_revision+1 WHERE id='prov-p1'"),()=>fail(()=>start(d,reqA,beforeRun.signature,'stale'),/preflight-stale/));assert.deepEqual(counts(d),empty);
  receipt=start(d,reqA,beforeRun.signature,'first');const count=counts(d);assert.deepEqual(start(d,reqA,beforeRun.signature,'first'),receipt);assert.deepEqual(counts(d),count);
  const conflict=fail(()=>start(d,reqB,beforeRun.signature,'first'),/operation-key-conflict/);
  originalRun=get(d,'SELECT * FROM r5_runs WHERE id=?',receipt.runId);originalBindings=all(d,'SELECT * FROM r5_run_bindings WHERE run_id=? ORDER BY node_slot',receipt.runId);originalSkill=beforeRun.snapshot.bindings.find(b=>b.nodeSlot==='research').skills.find(s=>s.id==='s-role').content;
  assert.equal(sha(originalRun.snapshot),receipt.snapshotHash);assert.equal(originalBindings.length,beforeRun.snapshot.bindings.length);
  return {injected,stale,conflict,atomicRows:count,receipt,runSnapshotHash:originalRun.snapshot_hash,bindingHashes:originalBindings.map(x=>x.binding_hash)};
 });
 check('C14','actual local Skill version and nonsecret profile-config change after preflight reject start without new acceptance',()=>{
  const before=counts(d), plan=preflight(d,reqA), saved=fs.readFileSync(skillFiles['s-node']), nextContent='# node specialist\nnew content not frozen by earlier plan\n';
  fs.writeFileSync(skillFiles['s-node'],nextContent);let skillChange;
  try{skillChange=temporary(d,()=>{run(d,"UPDATE skill_versions SET active=0 WHERE skill_id='s-node'");row(d,'skill_versions',{id:'s-node-v99',skill_id:'s-node',name:'node specialist',version:'v99',hash:sha(nextContent),installed_at:t+1,active:1});run(d,"UPDATE capability_registry SET version='v99' WHERE id='s-node'");},()=>{assert.notEqual(preflight(d,reqA).signature,plan.signature);return fail(()=>start(d,reqA,plan.signature,'stale-skill'),/preflight-stale/);});}
  finally{fs.writeFileSync(skillFiles['s-node'],saved);}
  const changedArgs=temporary(d,()=>run(d,"UPDATE ai_profiles SET args=? WHERE id='p1'",json(['--synthetic-new-flag'])),()=>{assert.notEqual(preflight(d,reqA).signature,plan.signature);return fail(()=>start(d,reqA,plan.signature,'stale-profile'),/preflight-stale/);});
  assert.deepEqual(counts(d),before);assert.deepEqual(get(d,'SELECT * FROM r5_runs WHERE id=?',receipt.runId),originalRun);
  return {skillChange,changedArgs,rowsUnchanged:before,recomputedSignatureRestored:preflight(d,reqA).signature===plan.signature};
 });
 check('C15','session policy allows same model label with distinct selected members but exact strict policy never downgraded',()=>{
  const outcome=temporary(d,()=>{assignment(d,'a','reviewer','a-dev',false);assignment(d,'a','reviewer','a-third',false);},()=>{
    const choices={'review:r1':'a-dev','review:r2':'a-third'};const p=preflight(d,{...reqA,nodeChoices:choices});
    const reviewers=p.snapshot.bindings.filter(x=>x.nodeId==='review');assert.deepEqual(reviewers.map(x=>x.profile.model),['alpha','alpha']);assert.deepEqual(reviewers.map(x=>x.memberId),['a-dev','a-third']);
    const strict=fail(()=>preflight(d,{...request('a','strict@1'),nodeChoices:choices,independence:'session'}),/strict-model-identity-unproved/);
    return {candidateSessionPlanAllowed:true,reviewers:reviewers.map(x=>({slot:x.nodeSlot,member:x.memberId,model:x.profile.model})),strictDefinitionWithDowngradeRequestRejected:strict,actualRuntimeIndependentSessionsProven:false};
  });return outcome;
 });
 check('C11','save/modify team, role, member, profile and Skill versions while prior Run frozen; new Run uses exact new revisions',()=>{
  const edited=graph();edited.nodes[0].instruction='research revision two';saveDef(d,'custom','custom@2',2,edited);
  saveRole(d,'dev',2,'new duties',['s-role']);editTeam(d,'a',3,()=>{saveMember(d,'a-dev',2,'p1','alpha','high',['s-member']);});
  run(d,"UPDATE ai_providers SET identity_revision=2 WHERE id='prov-p1'");
  const f=skillFiles['s-role'],content='# shared role\nfixture s-role v2\n';fs.writeFileSync(f,content);
  d.transaction(()=>{run(d,"UPDATE skill_versions SET active=0 WHERE skill_id='s-role'");row(d,'skill_versions',{id:'s-role-v2',skill_id:'s-role',name:'shared role',version:'v2',hash:sha(content),installed_at:t+1,active:1});run(d,"UPDATE capability_registry SET version='v2' WHERE id='s-role'");})();
  const old=JSON.parse(get(d,'SELECT snapshot FROM r5_runs WHERE id=?',receipt.runId).snapshot);
  const oldBinding=old.bindings.find(x=>x.nodeSlot==='research');assert.equal(oldBinding.memberRevision,'a-dev@1');assert.equal(oldBinding.roleRevision,'dev@1');assert.equal(oldBinding.profile.providerRevision,1);assert.equal(oldBinding.skills.find(x=>x.id==='s-role').content,originalSkill);
  const newReq=request('a','custom@2'), newPlan=preflight(d,newReq), next=start(d,newReq,newPlan.signature,'second');
  const newB=newPlan.snapshot.bindings.find(x=>x.nodeSlot==='research');
  assert.equal(newB.memberRevision,'a-dev@2');assert.equal(newB.roleRevision,'dev@2');assert.equal(newB.profile.providerRevision,2);assert.equal(newB.profile.effort,'high');assert.equal(newB.skills.find(x=>x.id==='s-role').version,'v2');assert.notEqual(newPlan.signature,beforeRun.signature);
  assert.deepEqual(get(d,'SELECT * FROM r5_runs WHERE id=?',receipt.runId),originalRun);assert.deepEqual(all(d,'SELECT * FROM r5_run_bindings WHERE run_id=? ORDER BY node_slot',receipt.runId),originalBindings);
  return {old:bindSummary(old),new:bindSummary(newPlan.snapshot),first:receipt,second:next,oldSameBytes:true,oldSkillContentHash:sha(originalSkill),newSkillContentHash:sha(content),officialUnchanged:get(d,"SELECT graph_hash FROM r5_definition_revisions WHERE id='official@1'").graph_hash===beforeRun.snapshot.graphHash};
 });
 check('C12','referenced history and immutable run/revisions resist update/delete; disable stops new start',()=>{
  const before=counts(d), denied={};
  for(const [label,sql,re] of [
    ['revision-edit',"UPDATE r5_definition_revisions SET graph='{}' WHERE id='custom@1'",/immutable/],
    ['old-revision-delete',"DELETE FROM r5_definition_revisions WHERE id='custom@1'",/FOREIGN KEY/],
    ['member-revision-delete',"DELETE FROM r5_member_revisions WHERE id='a-dev@1'",/FOREIGN KEY/],
    ['role-revision-delete',"DELETE FROM r5_role_revisions WHERE id='dev@1'",/FOREIGN KEY/],
    ['team-delete',"DELETE FROM r5_teams WHERE id='a'",/FOREIGN KEY/],
    ['profile-delete',"DELETE FROM ai_profiles WHERE id='p1'",/FOREIGN KEY/],
    ['skill-delete',"DELETE FROM capability_registry WHERE id='s-role'",/FOREIGN KEY/],
    ['skill-ref-unlink',"DELETE FROM r5_skill_refs WHERE role_rev_id='dev@1'",/immutable/],
    ['snapshot-edit',"UPDATE r5_runs SET snapshot='{}' WHERE id='run-first'",/immutable/],
    ['binding-edit',"UPDATE r5_run_bindings SET binding_json='{}' WHERE run_id='run-first'",/immutable/],
    ['receipt-edit',"UPDATE r5_run_receipts SET receipt_json='{}' WHERE operation_key='first'",/immutable/],
    ['binding-delete',"DELETE FROM r5_run_bindings WHERE run_id='run-first'",/immutable/],
    ['receipt-delete',"DELETE FROM r5_run_receipts WHERE operation_key='first'",/immutable/],
    ['run-delete',"DELETE FROM r5_runs WHERE id='run-first'",/immutable/]
  ])denied[label]=fail(()=>d.exec(sql),re);
  run(d,"UPDATE r5_definitions SET enabled=0 WHERE id='custom'");denied.disabledDefinition=fail(()=>preflight(d,request('a','custom@2')),/definition-missing-disabled/);run(d,"UPDATE r5_teams SET enabled=0 WHERE id='a'");
  denied.disabledTeam=fail(()=>preflight(d,{...reqA,definitionRevision:'reconnected@1'}),/team-missing-disabled/);
  assert.deepEqual(get(d,'SELECT * FROM r5_runs WHERE id=?',receipt.runId),originalRun);assert.deepEqual(counts(d),before);
  return {blocked:denied,counts:before,oldSnapshotUnchanged:true};
 });
 check('C13','two actual SQLite connections enforce team revision CAS and reopen preserves exact historical Run/receipt',()=>{
  const peer=open(),rev=get(peer,"SELECT revision FROM r5_teams WHERE id='b'").revision;
  assert.equal(defaultTo(d,'b','reviewer','b-alt',rev),rev+1);const stale=fail(()=>defaultTo(peer,'b','reviewer','b-review',rev),/stale-team-revision/);
  assert.equal(get(peer,"SELECT member_id FROM r5_role_assignments WHERE team_id='b' AND role_id='reviewer' AND is_default=1").member_id,'b-alt');peer.close();
  const before=digest(snapshot(d));d.close();d=open();
  assert.equal(digest(snapshot(d)),before);assert.deepEqual(get(d,'SELECT * FROM r5_runs WHERE id=?',receipt.runId),originalRun);assert.deepEqual(all(d,'SELECT * FROM r5_run_bindings WHERE run_id=? ORDER BY node_slot',receipt.runId),originalBindings);
  assert.deepEqual(start(d,reqA,beforeRun.signature,'first'),receipt);
  assert.equal(m.planMigrations(d,[...records,candidate]).pending.length,0);const oldRunner=fail(()=>m.planMigrations(d,records),/当前版本只包含/);
  return{stalePeer:stale,oldRunnerRejected:oldRunner,persistedDbHash:before,reopenedDbHash:digest(snapshot(d)),counts:counts(d),replayedReceipt:receipt,...verify(d)};
 });
 result.final={counts:counts(d),catalog:{teams:all(d,'SELECT * FROM r5_teams ORDER BY id'),roleRevisions:all(d,'SELECT id,role_id,seq,content_hash FROM r5_role_revisions ORDER BY id'),memberRevisions:all(d,'SELECT id,member_id,seq,profile_id,model,effort,content_hash FROM r5_member_revisions ORDER BY id'),definitionRevisions:all(d,'SELECT id,definition_id,seq,graph_hash FROM r5_definition_revisions ORDER BY id'),runs:all(d,'SELECT id,definition_id,definition_revision,team_id,team_revision,snapshot_hash FROM r5_runs ORDER BY id'),receipts:all(d,'SELECT * FROM r5_run_receipts ORDER BY operation_key')},...verify(d)};
 d.close();
}
try{main();}catch(e){result.error=String(e);result.stack=e.stack;process.exitCode=1;}finally{
 for(const d of handles)if(d.open)d.close();
 result.finishedAt=new Date().toISOString();result.passed=checks.filter(x=>x.status==='passed').length;result.formalAcceptancePassed=0;
 fs.writeFileSync(path.join(attempt,'result.json'),JSON.stringify(result,null,2)+'\n');
 fs.rmSync(runtime,{recursive:true,force:true});
 fs.writeFileSync(path.join(attempt,'cleanup.json'),JSON.stringify({ownedDBHandles:handles.length,allClosed:handles.every(d=>!d.open),runtimeRemoved:!fs.existsSync(runtime),scope:'private fixture only; no OS child model/CLI or GUI processes'},null,2)+'\n');
}
