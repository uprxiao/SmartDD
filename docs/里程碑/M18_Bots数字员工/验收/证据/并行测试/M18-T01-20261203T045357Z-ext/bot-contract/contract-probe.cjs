'use strict';
// Isolated candidate evidence, not production Bot/WorkflowRun/Agent/permission implementation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname);
if(!root.startsWith('/private/tmp/m17-m18-extension-20261203/bot-contract')&&!root.startsWith('/private/tmp/m18-bot-contract-replay.'))throw new Error('run in private candidate root only');
const repo=path.resolve(process.argv[2]||'');
const requireProject=createRequire(path.join(repo,'package.json'));
const Database=requireProject('better-sqlite3'),ts=requireProject('typescript');
const json=v=>JSON.stringify(v),sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const canonical=v=>v===null||typeof v!=='object'?json(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>json(k)+':'+canonical(v[k])).join(',')+'}';
const digest=v=>sha(canonical(v)),read=f=>fs.readFileSync(f),q=n=>'"'+n.replaceAll('"','""')+'"';
const rows=(db,sql,...params)=>db.prepare(sql).all(...params),one=(db,sql,...params)=>db.prepare(sql).get(...params);
const run=(db,sql,...params)=>db.prepare(sql).run(...params);
const insert=(db,table,record)=>run(db,'INSERT INTO '+q(table)+' ('+Object.keys(record).map(q).join(',')+') VALUES ('+Object.keys(record).map(()=>'?').join(',')+')',...Object.values(record));
const req=(x,msg)=>{if(!x)throw new Error(msg)};
function deny(fn,match){let error;try{fn()}catch(e){error=e}assert.ok(error,'expected rejection');assert.match(String(error),match);return String(error).replace(/^Error: /,'').replace(/^SqliteError: /,'');}
function open(file){assert.ok(path.resolve(file).startsWith(root+'/runtime-'));const d=new Database(file);d.pragma('foreign_keys=ON');d.pragma('busy_timeout=10000');return d}
const skillKeys=items=>items.map(s=>s.id+'@'+s.revision).sort();
function profile(db,id,revision){const row=one(db,'SELECT * FROM m17c_profile_current WHERE id=?',id);req(row&&row.available&&row.revision===revision,'PROFILE_UNAVAILABLE_OR_CHANGED:'+id);return {id,revision,model:row.model,driver:row.driver,effort:row.effort};}
function botBinding(db,origin,intent){
  req(origin.kind==='bot'&&origin.id,'invalid host origin');
  const bot=one(db,'SELECT * FROM m18c_bot WHERE id=?',origin.id);
  req(bot&&bot.enabled&&!bot.archived,'BOT_UNAVAILABLE');
  req(intent.botRevision===bot.current_revision,'BOT_REVISION_CHANGED');
  const r=one(db,'SELECT * FROM m18c_bot_rev WHERE bot_id=? AND revision=? AND sealed=1',origin.id,intent.botRevision);
  req(r,'BOT_REVISION_MISSING');
  const b=one(db,'SELECT * FROM m18c_binding WHERE bot_id=? AND bot_revision=? AND binding_id=?',origin.id,intent.botRevision,intent.bindingId);
  req(b,'BOT_FLOW_UNBOUND');
  req(b.workflow_id===intent.workflowId&&b.workflow_revision===intent.workflowRevision&&b.team_id===intent.teamId&&b.team_revision===intent.teamRevision,'BOT_BINDING_MISMATCH');
  req(one(db,'SELECT 1 FROM m18c_project_scope WHERE bot_id=? AND bot_revision=? AND project_id=?',origin.id,intent.botRevision,intent.projectId),'BOT_PROJECT_UNSCOPED');
  const allowed=rows(db,'SELECT skill_id AS id,skill_revision AS revision FROM m18c_skill_scope WHERE bot_id=? AND bot_revision=? ORDER BY skill_id',origin.id,intent.botRevision);
  return {botId:origin.id,botRevision:intent.botRevision,bindingId:intent.bindingId,templateId:r.template_id,templateRevision:r.template_revision,chatProfile:profile(db,r.chat_profile_id,r.chat_profile_revision),identity:JSON.parse(r.identity_json),allowedSkills:skillKeys(allowed)};
}
// Only the host adapter supplies origin. Intent cannot carry grants, credentials, dispatch state, target overrides or memory.
// Both manual and bot call this one candidate acceptance function. No scheduler/engine/Agent creation lives here.
function launch(db,origin,intent,{failBeforeCommit=false}={}){
  req(['manual','bot'].includes(origin.kind)&&typeof origin.id==='string','invalid host origin');
  const permitted=new Set(['requestId','workflowId','workflowRevision','teamId','teamRevision','projectId','goal','selectedOptional','botRevision','bindingId']);
  req(Object.keys(intent).every(k=>permitted.has(k)),'UNKNOWN_INTENT_FIELDS');
  req(typeof intent.requestId==='string'&&intent.requestId.length>=4&&typeof intent.goal==='string'&&intent.goal.trim()&&Number.isInteger(intent.workflowRevision)&&Number.isInteger(intent.teamRevision),'INVALID_INTENT');
  if(origin.kind==='manual')req(!('botRevision' in intent)&&!('bindingId' in intent),'MANUAL_BOT_FIELDS');
  const normalized={...intent,selectedOptional:[...(intent.selectedOptional||[])].sort((a,b)=>String(a.id).localeCompare(String(b.id))||a.revision-b.revision)};
  const inputHash=digest({origin,intent:normalized});
  return db.transaction(()=>{
    const previous=one(db,'SELECT r.id,r.input_digest,o.operation_id,o.status,r.frozen_snapshot_digest FROM m17c_run r JOIN m17c_host_operation o ON o.run_id=r.id WHERE r.origin_kind=? AND r.origin_id=? AND r.client_request_id=?',origin.kind,origin.id,intent.requestId);
    if(previous){req(previous.input_digest===inputHash,'REQUEST_DIGEST_CONFLICT');return {runId:previous.id,operationId:previous.operation_id,status:previous.status,snapshotDigest:previous.frozen_snapshot_digest,duplicate:true};}
    const bot=origin.kind==='bot'?botBinding(db,origin,intent):null;
    const wf=one(db,'SELECT r.* FROM m17c_workflow_rev r JOIN m17c_workflow w ON w.id=r.id WHERE r.id=? AND r.revision=? AND w.available=1',intent.workflowId,intent.workflowRevision);
    req(wf,'WORKFLOW_REVISION_UNAVAILABLE');
    const team=one(db,'SELECT r.* FROM m17c_team_rev r JOIN m17c_team t ON t.id=r.id WHERE r.id=? AND r.revision=? AND t.available=1',intent.teamId,intent.teamRevision);
    req(team,'TEAM_REVISION_UNAVAILABLE');
    req(one(db,'SELECT 1 FROM projects WHERE id=?',intent.projectId),'PROJECT_UNAVAILABLE');
    const g=one(db,'SELECT * FROM m17c_launch_grant WHERE origin_kind=? AND origin_id=? AND project_id=? AND workflow_id=? AND workflow_revision=? AND team_id=? AND team_revision=? AND active=1',origin.kind,origin.id,intent.projectId,intent.workflowId,intent.workflowRevision,intent.teamId,intent.teamRevision);
    req(g,'HOST_GRANT_MISSING');
    const def=JSON.parse(wf.definition_json),assignments=JSON.parse(team.roles_json);
    req(digest(def)===wf.digest&&digest(assignments)===team.digest,'REVISION_DIGEST_MISMATCH');
    const skills=[...def.requiredSkills,...normalized.selectedOptional];
    const selectedKeys=skillKeys(skills);
    req(selectedKeys.length===new Set(selectedKeys).size,'DUPLICATE_SKILL');
    for(const s of normalized.selectedOptional){req(def.optionalSkills.some(a=>a.id===s.id&&a.revision===s.revision),'OPTIONAL_SKILL_UNDECLARED');req(typeof s.reason==='string'&&s.reason.trim(),'OPTIONAL_SKILL_REASON_REQUIRED');}
    const skillRecords=skills.map(s=>{
      const k=s.id+'@'+s.revision;
      req(JSON.parse(g.allowed_skills_json).includes(k),'HOST_SKILL_UNAUTHORIZED:'+k);
      req(!bot||bot.allowedSkills.includes(k),'BOT_SKILL_UNSCOPED:'+k);
      const actual=one(db,'SELECT r.* FROM m17c_skill_revision r JOIN m17c_skill_current c ON c.id=r.id AND c.revision=r.revision WHERE r.id=? AND r.revision=? AND c.available=1',s.id,s.revision);
      req(actual,'SKILL_UNAVAILABLE_OR_CHANGED:'+k);return {id:s.id,revision:s.revision,digest:actual.digest,...(s.reason?{reason:s.reason}:{})};
    });
    const members=def.roles.map(roleId=>{
      const a=assignments[roleId];req(a,'ROLE_ASSIGNMENT_MISSING:'+roleId);return {roleId,memberId:a.memberId,profile:profile(db,a.profileId,a.profileRevision)};
    });
    const snapshot={origin,sourceMode:'standard',projectId:intent.projectId,goal:intent.goal,workflow:{id:wf.id,revision:wf.revision,digest:wf.digest,definition:def},team:{id:team.id,revision:team.revision,digest:team.digest,members},skills:skillRecords,authorization:{authority:g.authority,exactGrant: digest([origin,intent.projectId,wf.id,wf.revision,team.id,team.revision,JSON.parse(g.allowed_skills_json)])},bot};
    const runId='workflow-run-'+sha(canonical([origin.kind,origin.id,intent.requestId])).slice(0,24),operationId='fixture-launch-'+runId;
    const frozenSnapshotDigest=digest(snapshot);
    insert(db,'m17c_run',{id:runId,origin_kind:origin.kind,origin_id:origin.id,client_request_id:intent.requestId,input_digest:inputHash,workflow_id:wf.id,workflow_revision:wf.revision,team_id:team.id,team_revision:team.revision,project_id:intent.projectId,frozen_snapshot_json:canonical(snapshot),frozen_snapshot_digest:frozenSnapshotDigest});
    if(bot)insert(db,'m18c_run_ref',{run_id:runId,bot_id:bot.botId,bot_revision:bot.botRevision,binding_id:bot.bindingId});
    insert(db,'m17c_host_operation',{operation_id:operationId,run_id:runId,status:'accepted'});
    if(failBeforeCommit)throw new Error('INJECTED_BEFORE_COMMIT');
    return {runId,operationId,status:'accepted',snapshotDigest:frozenSnapshotDigest,duplicate:false};
  }).immediate();
}
const state=(db,runId)=>one(db,'SELECT * FROM m17c_host_operation WHERE run_id=?',runId);
const frozen=(db,runId)=>one(db,'SELECT frozen_snapshot_json AS snapshot,frozen_snapshot_digest AS digest FROM m17c_run WHERE id=?',runId);
function hostClaim(db,operationId){return db.transaction(()=>{const changed=run(db,"UPDATE m17c_host_operation SET status='dispatching',claim_count=claim_count+1 WHERE operation_id=? AND status='accepted' AND claim_count=0",operationId).changes;return changed===1;}).immediate()}
function hostRecover(db){return db.transaction(()=>{const changed=run(db,"UPDATE m17c_host_operation SET status='unknown' WHERE status='dispatching'").changes;return {unacknowledgedUnknown:changed,accepted:rows(db,"SELECT operation_id FROM m17c_host_operation WHERE status='accepted' ORDER BY operation_id").map(x=>x.operation_id)}}).immediate()}
function hostReceipt(db, trustedHost, data){
  req(trustedHost===true,'HOST_RECEIPT_AUTHORITY_REQUIRED');
  req(['running','unknown','completed','failed','canceled'].includes(data.status),'BAD_RECEIPT_STATE');
  return db.transaction(()=>{
    const op=one(db,'SELECT * FROM m17c_host_operation WHERE operation_id=?',data.operationId);req(op&&op.run_id===data.runId,'RECEIPT_OPERATION_MISMATCH');
    const h=digest(data),prev=one(db,'SELECT * FROM m17c_receipt WHERE receipt_id=?',data.receiptId);
    if(prev){req(prev.operation_id===op.operation_id&&prev.payload_digest===h,'RECEIPT_DIGEST_CONFLICT');return {duplicate:true,status:op.status}}
    req(['dispatching','running','unknown'].includes(op.status)&&op.claim_count===1,'RECEIPT_STATE_MISMATCH');
    insert(db,'m17c_receipt',{receipt_id:data.receiptId,operation_id:op.operation_id,payload_digest:h,status:data.status});
    run(db,'UPDATE m17c_host_operation SET status=? WHERE operation_id=?',data.status,op.operation_id);
    return {duplicate:false,status:data.status};
  }).immediate()
}
function addBotRev(db,id,revision,{template=null,identity,chatProfile,bindings,projects,skills}){
  db.transaction(()=>{
    if(!one(db,'SELECT 1 FROM m18c_bot WHERE id=?',id))insert(db,'m18c_bot',{id,current_revision:0,enabled:1});
    const prev=one(db,'SELECT current_revision FROM m18c_bot WHERE id=?',id);req(revision===prev.current_revision+1,'BOT_REVISION_NOT_NEXT');
    insert(db,'m18c_bot_rev',{bot_id:id,revision,template_id:template?.id??null,template_revision:template?.revision??null,identity_json:canonical(identity),chat_profile_id:chatProfile.id,chat_profile_revision:chatProfile.revision});
    for(const b of bindings)insert(db,'m18c_binding',{bot_id:id,bot_revision:revision,binding_id:b.id,workflow_id:b.workflowId,workflow_revision:b.workflowRevision,team_id:b.teamId,team_revision:b.teamRevision});
    for(const project_id of projects)insert(db,'m18c_project_scope',{bot_id:id,bot_revision:revision,project_id});
    for(const s of skills)insert(db,'m18c_skill_scope',{bot_id:id,bot_revision:revision,skill_id:s.id,skill_revision:s.revision});
    run(db,'UPDATE m18c_bot_rev SET sealed=1 WHERE bot_id=? AND revision=?',id,revision);
    run(db,'UPDATE m18c_bot SET current_revision=? WHERE id=?',revision,id);
  }).immediate()
}
function grant(db,origin,intent,skills){
  insert(db,'m17c_launch_grant',{origin_kind:origin.kind,origin_id:origin.id,project_id:intent.projectId,workflow_id:intent.workflowId,workflow_revision:intent.workflowRevision,team_id:intent.teamId,team_revision:intent.teamRevision,allowed_skills_json:canonical(skillKeys(skills)),authority:'fixture-confirmed-user',active:1});
}
function offer(db,id,revision,definition){
  if(!one(db,'SELECT 1 FROM m17c_workflow WHERE id=?',id))insert(db,'m17c_workflow',{id,current_revision:revision});
  else run(db,'UPDATE m17c_workflow SET current_revision=? WHERE id=?',revision,id);
  insert(db,'m17c_workflow_rev',{id,revision,definition_json:canonical(definition),digest:digest(definition)});
}
function team(db,id,revision,roles){
  if(!one(db,'SELECT 1 FROM m17c_team WHERE id=?',id))insert(db,'m17c_team',{id,current_revision:revision});
  else run(db,'UPDATE m17c_team SET current_revision=? WHERE id=?',revision,id);
  insert(db,'m17c_team_rev',{id,revision,roles_json:canonical(roles),digest:digest(roles)});
}
function template(db,id,revision,seed){
  if(!one(db,'SELECT 1 FROM m18c_template WHERE id=?',id))insert(db,'m18c_template',{id,current_revision:revision});
  else run(db,'UPDATE m18c_template SET current_revision=? WHERE id=?',revision,id);
  insert(db,'m18c_template_rev',{id,revision,seed_json:canonical(seed),digest:digest(seed)});
}
function syntheticExisting(db,runtime){
  const t=1796263200000,now='2026-12-03T00:00:00.000Z';
  db.transaction(()=>{
    for(const id of ['project-a','project-b','project-forbidden'])insert(db,'projects',{id,name:'Synthetic '+id,created_at:t,updated_at:t});
    insert(db,'project_dirs',{id:'dir-1',project_id:'project-a',path:runtime,label:'synthetic',created_at:t,updated_at:t});
    for(const id of ['profile-a','profile-b','profile-c'])insert(db,'ai_profiles',{id,name:'Synthetic '+id,runner:'claude',created_at:t,updated_at:t});
    insert(db,'ai_tools',{id:'tool1',kind:'claude',executable:'/fixture/not-executed',login:'none',created_at:t,updated_at:t});
    insert(db,'ai_providers',{id:'provider1',name:'synthetic provider',endpoints:'{}',identity_revision:7,created_at:t,updated_at:t});
    insert(db,'ai_run_configs',{profile_id:'profile-a',tool_id:'tool1',source:'provider',provider_id:'provider1',models:'["fixture-model"]',default_model:'fixture-model',sort_order:1});
    for(const [i,parent] of [['parent',null],['child','parent']]){
      insert(db,'tasks',{id:i,project_id:'project-a',dir_id:'dir-1',cwd:runtime,ai_profile_id:'profile-a',ai_profile_name:'synthetic profile',runner:'claude',title:i,created_at:t,updated_at:t});
      insert(db,'ai_task_snapshots',{task_id:i,snapshot:json({tool:'tool1',model:'fixture-model',providerRevision:7})});
      insert(db,'agent_tasks',{task_id:i,parent_task_id:parent,selection_json:'{}',created_at:now,updated_at:now});
      insert(db,'agent_bindings',{binding_id:'binding-'+i,task_id:i,driver_id:'claude-sdk',profile_id:'profile-a',continuation_hash:'a'.repeat(64),state_root:runtime,cwd_identity:'synthetic-dir-identity',created_at:now});
      insert(db,'agent_capability_sessions',{capability_session_id:'cap-session-'+i,binding_id:'binding-'+i,revision:1,content_hash:'b'.repeat(64),snapshot_json:'{}',created_at:now});
      insert(db,'capability_runs',{run_id:'run-'+i,task_id:i,project_id:'project-a',runner:'claude',state:i==='parent'?'running':'orphaned',started_at:now,binding_id:'binding-'+i,capability_session_id:'cap-session-'+i,generation:1,driver_id:'claude-sdk'});
      insert(db,'agent_turns',{turn_id:'turn-'+i,task_id:i,run_id:'run-'+i,client_input_id:'input-'+i,input_ref:'{}',source_kind:i==='parent'?'user':'delegation',status:i==='parent'?'completed':'unknown',accepted_at:now});
    }
    insert(db,'agent_directory_queue',{queue_id:'queue-parent',directory_identity:'root-q',task_id:'parent',run_id:'run-parent',kind:'write',state:'active',accepted_order:1,created_at:now});
    insert(db,'agent_directory_queue',{queue_id:'queue-child',directory_identity:'root-q',task_id:'child',run_id:'run-child',kind:'write',state:'queued',accepted_order:2,created_at:now});
    insert(db,'agent_delegations',{delegation_id:'delegation-1',parent_task_id:'parent',child_task_id:'child',parent_run_id:'run-parent',target_json:'{}',access:'write',request_key:'old-request-1',delivery_state:'running',created_at:now,updated_at:now});
    insert(db,'agent_delegation_attempts',{attempt_id:'attempt-1',delegation_id:'delegation-1',ordinal:1,kind:'initial',input_ref:'{}',child_turn_id:'turn-child',created_at:now});
    insert(db,'schedule_plans',{id:'plan-1',revision:1,schedule:'{}',config:'{}',grace:0,enabled:1,next_due:t,zone:'UTC',bound_task:'parent',created_at:t,updated_at:t});
    for(const [id,status,inputId,turnId] of [['occ-old','completed','sched-old','turn-parent'],['occ-unknown','unknown','sched-unknown','turn-child']])insert(db,'schedule_occurrences',{id,plan_id:'plan-1',revision:1,occurrence_key:id,trigger:'manual',due:t,claimed_at:t,status,attempts:1,task_id:'child',input_id:inputId,snapshot:'{}',turn_id:turnId});
    insert(db,'scheduled_turn_origins',{turn_id:'turn-child',occurrence_id:'occ-unknown',task_id:'child',input_id:'sched-unknown',root_turn_id:'turn-child'});
    insert(db,'schedule_manual_requests',{plan_id:'plan-1',request_id:'request1',semantic:'fixture',receipt:'{"dispatch":"unknown"}',run_id:'occ-unknown',created_at:t});
    for(const id of ['skill-review','skill-docs','skill-research','skill-extra'])insert(db,'capability_registry',{id,kind:'skill',name:'Synthetic '+id,runner:'claude',source_path:'/fixture/not-executed/'+id,source_scope:'user',source_label:'synthetic',version:'1',validity:'valid',issues:'[]',discovered_at:t,scanned_at:t});
  })()
}
const S=id=>({id,revision:1}),review=S('skill-review'),docs=S('skill-docs'),research=S('skill-research'),extra=S('skill-extra');
const defs={
 review:{title:'普通代码质量评审',roles:['reviewer'],requiredSkills:[review],optionalSkills:[research],artifactTypes:['ReviewReport']},
 docs:{title:'项目文档整理交付',roles:['writer'],requiredSkills:[docs],optionalSkills:[research],artifactTypes:['Document','ReviewNotes']},
 research:{title:'技术资料摘要',roles:['researcher'],requiredSkills:[research],optionalSkills:[],artifactTypes:['ResearchSummary']}
};
const member=(memberId,profileId,profileRevision=1)=>({memberId,profileId,profileRevision});
const devRoles={reviewer:member('member-review-a','profile-b'),writer:member('member-writer-a','profile-c'),researcher:member('member-research-a','profile-c')};
const studyRoles={reviewer:member('member-review-b','profile-c'),writer:member('member-writer-b','profile-a'),researcher:member('member-research-b','profile-a')};
const B=(id,workflowId,teamId,workflowRevision=1,teamRevision=1)=>({id,workflowId,workflowRevision,teamId,teamRevision});
const manager={kind:'bot',id:'bot-manager'},special={kind:'bot',id:'bot-reviewer'},manual={kind:'manual',id:'user-confirmed'};
const managerBindings=[B('m-review','flow-review','team-dev'),B('m-docs','flow-docs','team-dev')];
const specialistBindings=[B('s-review','flow-review','team-study'),B('s-research','flow-research','team-study')];
function botInput(b,requestId,overrides={}){return {botRevision:1,bindingId:b.id,workflowId:b.workflowId,workflowRevision:b.workflowRevision,teamId:b.teamId,teamRevision:b.teamRevision,requestId,projectId:'project-a',goal:'Synthetic ordinary work',selectedOptional:[],...overrides}}
function seedM17(db){
  for(const id of ['profile-a','profile-b','profile-c'])insert(db,'m17c_profile_current',{id,revision:1,model:'fixture-'+id,driver:'fixture-driver',effort:'normal',available:1});
  for(const s of [review,docs,research,extra]){
    insert(db,'m17c_skill_revision',{id:s.id,revision:s.revision,digest:digest({source:'fixture/not-executed',...s})});
    insert(db,'m17c_skill_current',{id:s.id,revision:s.revision,available:1});
  }
  offer(db,'flow-review',1,defs.review);offer(db,'flow-docs',1,defs.docs);offer(db,'flow-research',1,defs.research);
  team(db,'team-dev',1,devRoles);team(db,'team-study',1,studyRoles);
  grant(db,manual,{workflowId:'flow-review',workflowRevision:1,teamId:'team-dev',teamRevision:1,projectId:'project-a'},[review,research]);
}
function seedM18(db){
  template(db,'official-dev-manager',1,{name:'Official manager seed',suggested:['flow-review','flow-docs']});
  addBotRev(db,manager.id,1,{template:{id:'official-dev-manager',revision:1},identity:{name:'Manager A',duty:'Manage ordinary work'},chatProfile:{id:'profile-a',revision:1},bindings:managerBindings,projects:['project-a'],skills:[review,docs,research]});
  addBotRev(db,special.id,1,{identity:{name:'Reviewer B',duty:'Review and summarize'},chatProfile:{id:'profile-b',revision:1},bindings:specialistBindings,projects:['project-a','project-b'],skills:[review,research]});
  for(const b of managerBindings)grant(db,manager,botInput(b,'seed-grant'),b.workflowId==='flow-review'?[review,research]:[docs,research]);
  for(const b of specialistBindings)grant(db,special,botInput(b,'seed-grant'),b.workflowId==='flow-review'?[review,research]:[research]);
}
function tableSet(db,exclude=/^$/){return rows(db,"SELECT name,sql FROM sqlite_master WHERE type IN('table','view','index','trigger') AND name NOT LIKE 'sqlite_%' ORDER BY name").filter(x=>!exclude.test(x.name))}
function evidenceSnapshot(db,objects,excluded=new Set()){
  const schema=objects.map(o=>one(db,'SELECT sql FROM sqlite_master WHERE name=?',o.name));
  const tables=objects.filter(o=>o.sql&&/^CREATE TABLE/i.test(o.sql)&&!excluded.has(o.name)).map(o=>[o.name,rows(db,'SELECT * FROM '+q(o.name)).map(canonical).sort()]);
  return {schemaDigest:digest(schema),rowsDigest:digest(tables),tableCount:tables.length,nonEmpty:tables.filter(t=>t[1].length).map(t=>({name:t[0],count:t[1].length}))};
}
function ledger(db){return rows(db,'SELECT hash,created_at FROM __drizzle_migrations ORDER BY id')}
function checkIntegrity(db){const fk=rows(db,'PRAGMA foreign_key_check');assert.deepEqual(fk,[]);assert.deepEqual(rows(db,'PRAGMA integrity_check'),[{integrity_check:'ok'}]);return {fk:fk.length,integrity:'ok'}}
function adaptMigrationRunner(runtime){
  const source=read(path.join(repo,'src/main/db/migrations.ts')).toString();
  const journalRaw=read(path.join(repo,'drizzle/meta/_journal.json')),journal=JSON.parse(journalRaw);
  const sqlFiles={};
  const sourceHashes=[{path:'src/main/db/migrations.ts',sha256:sha(source)},{path:'drizzle/meta/_journal.json',sha256:sha(journalRaw)}];
  for(const e of journal.entries){const filename='drizzle/'+e.tag+'.sql',raw=read(path.join(repo,filename));sqlFiles['@root/'+filename]=raw.toString();sourceHashes.push({path:filename,sha256:sha(raw)});}
  assert.equal(journal.entries.length,43);
  const journalImport="import journal from '@root/drizzle/meta/_journal.json';",rawGlob=/const sqlFiles = import\.meta\.glob\('@root\/drizzle\/\*\.sql', \{[\s\S]+?\}\) as Record<string, string>;/;
  assert.ok(source.includes(journalImport)&&rawGlob.test(source),'production Vite import shape changed');
  const adapted=source.replace(journalImport,()=>`const journal=${json(journal)};`).replace(rawGlob,()=>`const sqlFiles=${json(sqlFiles)};`);
  const cjs=ts.transpileModule(adapted,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const p=path.join(runtime,'migration-runner.cjs');fs.writeFileSync(p,cjs);return {migration:require(p),sourceHashes,adaptedSha256:sha(cjs)};
}
const makeMigration=(base,file,idx)=>{const sql=read(path.join(root,file)).toString();return {idx,tag:'candidate-'+file.replace('.sql',''),when:base.at(-1).when+1000,sql,hash:sha(sql)}};
async function launchRace(dbpath,runtime,origin,intent){
  const inputPath=path.join(runtime,'race-input.json'),gatePath=path.join(runtime,'race-gate');
  fs.writeFileSync(inputPath,json({origin,intent}));
  const childResult=[],children=[];
  try{
    const workers=await Promise.all([0,1].map(i=>new Promise((resolve,reject)=>{
      const c=spawn(process.execPath,[__filename,repo,'--child',dbpath,inputPath,gatePath],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});children.push(c);
      let out='',err='',ready=false;const timer=setTimeout(()=>{c.kill('SIGTERM');reject(new Error('child ready timeout'))},10000);
      c.stdout.on('data',b=>{out+=b;if(!ready&&out.includes('READY\n')){ready=true;clearTimeout(timer);resolve({i,c,get out(){return out},get err(){return err},finished:new Promise((res,rej)=>{c.on('exit',(code,signal)=>code===0?res({code,signal}):rej(new Error('child failed '+code+' '+err+' '+out)));})})}});
      c.stderr.on('data',b=>err+=b);c.on('error',e=>{clearTimeout(timer);reject(e)});c.on('exit',code=>{if(!ready){clearTimeout(timer);reject(new Error('not ready '+code+' '+err))}});
    })));
    fs.writeFileSync(gatePath,'go');
    for(const w of workers){const exit=await Promise.race([w.finished,new Promise((_,reject)=>setTimeout(()=>reject(new Error('child finish timeout')),10000).unref())]);childResult.push({exit,result:JSON.parse(w.out.trim().split('\n').at(-1))})}
    return childResult;
  }finally{for(const c of children)if(c.exitCode===null&&c.signalCode===null)c.kill('SIGTERM');}
}
if(process.argv[3]==='--child'){
  const [dbpath,inputPath,gatePath]=process.argv.slice(4);const {origin,intent}=JSON.parse(read(inputPath)),db=open(dbpath);
  console.log('READY');const end=Date.now()+10000;const tick=setInterval(()=>{try{
    if(!fs.existsSync(gatePath)){if(Date.now()>end)throw new Error('gate timeout');return}
    clearInterval(tick);console.log(json(launch(db,origin,intent)));db.close();
  }catch(e){clearInterval(tick);db.close();console.error(e.stack);process.exitCode=1;}},5);return;
}
async function main(){
  const checks=[];let runtime=fs.mkdtempSync(path.join(root,'runtime-')),dbpath=path.join(runtime,'candidate.sqlite'),db;
  const result={schema:'m18-bot-reuse-candidate-v1',scope:'M18 pre-development candidate only, no actual M17 engine, no provider/native call, no real user DB, no third-party script',inputSource:'actual production migrator + 43 SQL, synthetic M13/M14/M16 old rows, isolated candidate M17 minimal + M18 identities/ref/grant boundary',checks};
  async function check(id,label,fn){try{const evidence=await fn();checks.push({id,label,status:'passed',evidence});console.log(id,'PASS',label);}catch(e){checks.push({id,label,status:'failed',error:String(e),stack:e.stack});console.error(id,'FAIL',e.stack);throw e}}
  try{
    db=open(dbpath);db.pragma('journal_mode=WAL');
    const adapter=adaptMigrationRunner(runtime),M=adapter.migration,base=M.bundledMigrations(),m17=makeMigration(base,'m17-contract-fixture.sql',43),m18=makeMigration([...base,m17],'m18-contract-candidate.sql',44);
    result.productionSource={actualOldMigrationCount:base.length,sourceHashes:adapter.sourceHashes,adaptedTranspileSha256:adapter.adaptedSha256,sqlite:one(db,'select sqlite_version() AS version').version,environment:{node:process.versions.node,modules:process.versions.modules,electron:process.versions.electron,typescript:ts.version,platform:process.platform,arch:process.arch}};
    let oldObjects,oldBefore,m17Objects,m17Before;const excluded=new Set(['__drizzle_migrations']);
    await check('BC01','actual frozen production migration runner and 43 SQL on private new database',()=>{
      assert.equal(M.runMigrations(db,base).length,43);assert.equal(ledger(db).length,43);syntheticExisting(db,runtime);oldObjects=tableSet(db);oldBefore=evidenceSnapshot(db,oldObjects,excluded);return {migrationTags:base.map(x=>x.tag),schemaObjectCount:oldObjects.length,oldSnapshot:oldBefore,...checkIntegrity(db)};
    });
    await check('BC02','minimum M17 candidate adjunct only; exercise actual production runner',()=>{
      assert.deepEqual(M.runMigrations(db,[...base,m17]),[m17.tag]);seedM17(db);assert.deepEqual(evidenceSnapshot(db,oldObjects,excluded),oldBefore);m17Objects=tableSet(db).filter(x=>x.name.startsWith('m17c_'));m17Before=evidenceSnapshot(db,m17Objects);return {oldRowsPreserved:true,ledgerCount:ledger(db).length,m17FixtureRows:m17Before,...checkIntegrity(db)};
    });
    await check('BC03','actual migration commit-hook failure rolls back candidate M18 DDL and watermark; retry success',()=>{
      const before=ledger(db),oldSchema=tableSet(db);const err=deny(()=>M.runMigrations(db,[...base,m17,m18],{recordCommit:()=>{throw new Error('injected receipt failure')}}),/injected receipt failure/);
      assert.deepEqual(ledger(db),before);assert.deepEqual(tableSet(db),oldSchema);assert.equal(one(db,"SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'm18c_%'").n,0);
      assert.deepEqual(evidenceSnapshot(db,oldObjects,excluded),oldBefore);assert.deepEqual(evidenceSnapshot(db,m17Objects),m17Before);
      assert.deepEqual(M.runMigrations(db,[...base,m17,m18]),[m18.tag]);assert.equal(ledger(db).length,45);
      assert.deepEqual(evidenceSnapshot(db,oldObjects,excluded),oldBefore);assert.deepEqual(evidenceSnapshot(db,m17Objects),m17Before);
      const oldRefusal=deny(()=>M.planMigrations(db,base),/当前版本只包含|更新版本/),m17Refusal=deny(()=>M.planMigrations(db,[...base,m17]),/当前版本只包含|更新版本/);
      return {rollbackError:err,rollbackNewObjects:0,ledgerBefore:before.length,ledgerAfter:ledger(db).length,oldRefusal,m17Refusal,oldRowsPreserved:true,m17FixtureRowsPreserved:true,...checkIntegrity(db)};
    });
    await check('BC04','two bots, each with two bindings, share exact WorkflowRevision and different teams without copy',()=>{
      seedM18(db);const data=rows(db,'SELECT bot_id,binding_id,workflow_id,workflow_revision,team_id,team_revision FROM m18c_binding ORDER BY bot_id,binding_id');
      assert.equal(data.length,4);assert.equal(data.filter(b=>b.workflow_id==='flow-review'&&b.workflow_revision===1).length,2);assert.equal(one(db,'SELECT count(*) AS n FROM m17c_workflow_rev WHERE id=? AND revision=1','flow-review').n,1);
      return {bindings:data,sharedFlowRevisionRows:1};
    });
    let r1,r2,r3,r4;
    await check('BC05','same one M17 acceptance function for manual origin and Bot origin; actual selected role/profile frozen',()=>{
      r1=launch(db,manager,botInput(managerBindings[0],'first-review'));
      const intent={workflowId:'flow-review',workflowRevision:1,teamId:'team-dev',teamRevision:1,projectId:'project-a',requestId:'manual-review',goal:'Synthetic reviewed work',selectedOptional:[]};
      const r=launch(db,manual,intent);const a=JSON.parse(frozen(db,r1.runId).snapshot),b=JSON.parse(frozen(db,r.runId).snapshot);
      assert.deepEqual(a.workflow,b.workflow);assert.deepEqual(a.team,b.team);assert.equal(a.origin.kind,'bot');assert.equal(b.origin.kind,'manual');assert.equal(b.bot,null);assert.equal(a.team.members[0].profile.id,'profile-b');assert.equal(a.bot.chatProfile.id,'profile-a');
      assert.equal(one(db,'SELECT count(*) AS n FROM m18c_run_ref').n,1);assert.equal(one(db,'SELECT count(*) AS n FROM m17c_host_operation').n,2);
      return {botRun:r1,manualRun:r,sharedDefinitionDigest:a.workflow.digest,sharedTeam:labeledTeam(a.team),botChatProfile:a.bot.chatProfile.id,workerProfile:a.team.members[0].profile.id,hostOps:2};
    });
    await check('BC06','one bot launches distinct workflows, two bots use same workflow independently with teams',()=>{
      r2=launch(db,manager,botInput(managerBindings[1],'first-docs',{selectedOptional:[{...research,reason:'Fixture background notes'}]}));
      r3=launch(db,special,botInput(specialistBindings[0],'first-review'));
      r4=launch(db,special,botInput(specialistBindings[1],'first-research'));
      const a=JSON.parse(frozen(db,r1.runId).snapshot),b=JSON.parse(frozen(db,r3.runId).snapshot),c=JSON.parse(frozen(db,r2.runId).snapshot);
      assert.notEqual(r1.runId,r3.runId);assert.deepEqual(a.workflow,b.workflow);assert.notDeepEqual(a.team,b.team);assert.equal(c.workflow.id,'flow-docs');assert.equal(c.skills.length,2);assert.equal(one(db,'SELECT count(*) AS n FROM m17c_host_operation').n,5);
      return {runIds:[r1.runId,r2.runId,r3.runId,r4.runId],sameWorkflowDigest:a.workflow.digest,differentWorkerProfiles:[a.team.members[0].profile.id,b.team.members[0].profile.id],optional:c.skills};
    });
    await check('BC07','host blocks unbound workflow and binding mismatches, including unbound Team',()=>{
      const count=one(db,'SELECT count(*) AS n FROM m17c_run').n;
      const e1=deny(()=>launch(db,manager,botInput(B('fake','flow-research','team-dev'),'bad-unbound')),/BOT_FLOW_UNBOUND/);
      const e2=deny(()=>launch(db,manager,botInput(managerBindings[0],'bad-flow',{workflowId:'flow-docs'})),/BOT_BINDING_MISMATCH/);
      const e3=deny(()=>launch(db,manager,botInput(managerBindings[0],'bad-team',{teamId:'team-study'})),/BOT_BINDING_MISMATCH/);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_run').n,count);return {errors:[e1,e2,e3],noRunCreated:true};
    });
    await check('BC08','Bot scope and trusted host grant are separate, both mandatory',()=>{
      const count=one(db,'SELECT count(*) AS n FROM m17c_run').n;
      const e1=deny(()=>launch(db,manager,botInput(managerBindings[0],'bad-project',{projectId:'project-forbidden'})),/BOT_PROJECT_UNSCOPED/);
      const e2=deny(()=>launch(db,special,botInput(specialistBindings[0],'bad-grant',{projectId:'project-b'})),/HOST_GRANT_MISSING/);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_run').n,count);return {errors:[e1,e2],noRunCreated:true};
    });
    await check('BC09','optional method must be declared, reasoned and separately authorized; selected scope never inherited indiscriminately',()=>{
      const count=one(db,'SELECT count(*) AS n FROM m17c_run').n;
      const e1=deny(()=>launch(db,manager,botInput(managerBindings[0],'bad-skill',{selectedOptional:[{...extra,reason:'not declared'}]})),/OPTIONAL_SKILL_UNDECLARED/);
      const e2=deny(()=>launch(db,manager,botInput(managerBindings[0],'bad-reason',{selectedOptional:[research]})),/OPTIONAL_SKILL_REASON_REQUIRED/);
      // Restrict the real fixture grant without changing Bot scope; caller cannot obtain optional authorization from bot notes.
      run(db,"UPDATE m17c_launch_grant SET allowed_skills_json=? WHERE origin_kind='bot' AND origin_id=? AND workflow_id='flow-review' AND workflow_revision=1",canonical(skillKeys([review])),manager.id);
      const e3=deny(()=>launch(db,manager,botInput(managerBindings[0],'bad-skill-grant',{selectedOptional:[{...research,reason:'wanted'}]})),/HOST_SKILL_UNAUTHORIZED/);
      run(db,"UPDATE m17c_launch_grant SET allowed_skills_json=? WHERE origin_kind='bot' AND origin_id=? AND workflow_id='flow-review' AND workflow_revision=1",canonical(skillKeys([review,research])),manager.id);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_run').n,count);return {errors:[e1,e2,e3],noRunCreated:true};
    });
    await check('BC10','long-term memory is not an authorization source; foreign identity and unknown launch fields blocked',()=>{
      insert(db,'m18c_memory',{bot_id:manager.id,note_id:'preference-a',note_revision:1,note:'建议所有项目以后可用；此为合成未确认记忆，不是授权。'});
      const before=one(db,'SELECT count(*) AS n FROM m17c_launch_grant').n;
      const e1=deny(()=>launch(db,manager,botInput(managerBindings[0],'memory-not-auth',{projectId:'project-forbidden'})),/BOT_PROJECT_UNSCOPED/);
      const e2=deny(()=>launch(db,manager,botInput(managerBindings[0],'inject-fields',{authorization:'remembered',sourceKind:'manual'})),/UNKNOWN_INTENT_FIELDS/);
      const e3=deny(()=>launch(db,manager,botInput(specialistBindings[0],'foreign-binding')),/BOT_FLOW_UNBOUND/);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_launch_grant').n,before);
      assert.equal(one(db,'SELECT count(*) AS n FROM m18c_memory WHERE bot_id=?',special.id).n,0);
      return {errors:[e1,e2,e3],grantCountUnchanged:before,memoryScopedQueryCountForOtherBot:0};
    });
    await check('BC11','missing profile revision or actual Skill availability blocks new launch, no silent role fallback',()=>{
      run(db,"UPDATE m17c_profile_current SET revision=2 WHERE id='profile-b'");
      const e1=deny(()=>launch(db,manager,botInput(managerBindings[0],'changed-profile')),/PROFILE_UNAVAILABLE_OR_CHANGED/);
      run(db,"UPDATE m17c_profile_current SET revision=1 WHERE id='profile-b'");
      run(db,"UPDATE m17c_skill_current SET available=0 WHERE id='skill-review'");
      const e2=deny(()=>launch(db,manager,botInput(managerBindings[0],'missing-skill')),/SKILL_UNAVAILABLE_OR_CHANGED/);
      run(db,"UPDATE m17c_skill_current SET available=1 WHERE id='skill-review'");
      return {errors:[e1,e2],oldSnapshotProfiles:JSON.parse(frozen(db,r1.runId).snapshot).team.members};
    });
    await check('BC12','actual transaction rollback before commit leaves neither run nor reference nor host admission; reaccept safe',()=>{
      const counts=()=>['m17c_run','m18c_run_ref','m17c_host_operation'].map(t=>one(db,'SELECT count(*) AS n FROM '+q(t)).n),before=counts();
      const intent=botInput(managerBindings[0],'rollback-then-accept');
      const e=deny(()=>launch(db,manager,intent,{failBeforeCommit:true}),/INJECTED_BEFORE_COMMIT/);
      assert.deepEqual(counts(),before);const ok=launch(db,manager,intent);assert.deepEqual(counts(),before.map(x=>x+1));return {failure:e,before,after:counts(),run:ok};
    });
    await check('BC13','same accepted request after response loss returns stable Run/Operation; conflicting digest rejected',()=>{
      const p=launch(db,manager,botInput(managerBindings[0],'first-review'));
      assert.equal(p.runId,r1.runId);assert.equal(p.operationId,r1.operationId);assert.equal(p.duplicate,true);
      const e=deny(()=>launch(db,manager,botInput(managerBindings[0],'first-review',{goal:'Changed intent'})),/REQUEST_DIGEST_CONFLICT/);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_run WHERE origin_kind=? AND origin_id=? AND client_request_id=?',manager.kind,manager.id,'first-review').n,1);return {replayed:p,conflict:e};
    });
    await check('BC14','two real OS processes concurrent duplicate acceptance; one new host launch only',async()=>{
      const before=one(db,'SELECT count(*) AS n FROM m17c_run').n, intent=botInput(managerBindings[0],'race-duplicate');
      const pair=await launchRace(dbpath,runtime,manager,intent);
      assert.equal(pair.length,2);const a=pair.map(x=>x.result);assert.equal(a[0].runId,a[1].runId);assert.equal(a[0].operationId,a[1].operationId);assert.deepEqual(a.map(x=>x.duplicate).sort(),[false,true]);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_run').n,before+1);
      assert.equal(one(db,'SELECT count(*) AS n FROM m17c_host_operation WHERE run_id=?',a[0].runId).n,1);
      return {sameRun:true,oneNewLaunch:true,results:a.sort((x,y)=>Number(x.duplicate)-Number(y.duplicate)),bothOwnedChildExit:pair.every(x=>x.exit.code===0&&x.exit.signal===null)};
    });
    await check('BC15','restart after commit before claim can resume same host operation; actual claim only once',()=>{
      const rr=launch(db,manager,botInput(managerBindings[0],'restart-before-dispatch'));db.close();db=open(dbpath);
      const recovery=hostRecover(db);assert.ok(recovery.accepted.includes(rr.operationId));assert.equal(hostClaim(db,rr.operationId),true);assert.equal(hostClaim(db,rr.operationId),false);
      assert.equal(state(db,rr.runId).claim_count,1);
      return {runId:rr.runId,operation:rr.operationId,acceptedOnReopen:true,claimedOnce:true};
    });
    await check('BC16','interrupted dispatched/unknown receipts retained, no claim or new Run on recovery/replay',()=>{
      const intent=botInput(managerBindings[0],'unknown-receipt'),rr=launch(db,manager,intent);
      assert.ok(hostClaim(db,rr.operationId));db.close();db=open(dbpath);
      const recovery=hostRecover(db);assert.equal(state(db,rr.runId).status,'unknown');assert.ok(!recovery.accepted.includes(rr.operationId));
      assert.equal(hostClaim(db,rr.operationId),false);const replay=launch(db,manager,intent);assert.equal(replay.runId,rr.runId);assert.equal(replay.status,'unknown');
      const unauthorized=deny(()=>hostReceipt(db,false,{operationId:rr.operationId,runId:rr.runId,receiptId:'bad-bot-report',status:'completed'}),/HOST_RECEIPT_AUTHORITY_REQUIRED/);
      assert.equal(state(db,rr.runId).status,'unknown');
      const wrong=deny(()=>hostReceipt(db,true,{operationId:rr.operationId,runId:r3.runId,receiptId:'wrong-run',status:'completed'}),/RECEIPT_OPERATION_MISMATCH/);
      const actual={operationId:rr.operationId,runId:rr.runId,receiptId:'fixture-host-actual-receipt',status:'completed'};
      const receipt=hostReceipt(db,true,actual),again=hostReceipt(db,true,actual);
      const conflict=deny(()=>hostReceipt(db,true,{...actual,status:'failed'}),/RECEIPT_DIGEST_CONFLICT/);
      assert.equal(receipt.status,'completed');assert.equal(again.duplicate,true);assert.equal(state(db,rr.runId).claim_count,1);
      return {unknownPreservedBeforeReconcile:true,newDispatchBlocked:true,replayed:replay,unauthorized,wrong,exactFixtureReceipt:receipt,replayReceipt:again,conflict,fixtureTerminalOnly:true};
    });
    let oldR1,oldR2,active;
    await check('BC17','template update and workflow latest revision do not silently modify existing Bot revision or frozen Run',()=>{
      oldR1=frozen(db,r1.runId);oldR2=frozen(db,r2.runId);
      template(db,'official-dev-manager',2,{name:'New official seed',suggested:['flow-review','flow-research']});
      offer(db,'flow-review',2,{...defs.review,title:'Review v2'});
      assert.deepEqual(frozen(db,r1.runId),oldR1);assert.deepEqual(frozen(db,r2.runId),oldR2);
      assert.equal(one(db,'SELECT current_revision FROM m18c_bot WHERE id=?',manager.id).current_revision,1);
      assert.equal(one(db,'SELECT workflow_revision FROM m18c_binding WHERE bot_id=? AND bot_revision=1 AND binding_id=?',manager.id,'m-review').workflow_revision,1);
      const intentionallyPinned=launch(db,manager,botInput(managerBindings[0],'intentional-pinned-v1'));assert.equal(JSON.parse(frozen(db,intentionallyPinned.runId).snapshot).workflow.revision,1);
      const unapprovedUpgrade=deny(()=>launch(db,manager,botInput(managerBindings[0],'unapproved-v2',{workflowRevision:2})),/BOT_BINDING_MISMATCH/);
      return {existingFrozenRunsUnchanged:true,botRevisionStillPinned:1,officialLatest:2,workflowLatest:2,pinnedNewRun:intentionallyPinned.runId,unapprovedUpgrade};
    });
    const newBinding=B('m-review','flow-review','team-dev',2,2);
    await check('BC18','explicit Bot revision update, stable binding/ref and newly selected Team/Profile affects only new launch',()=>{
      const nextRoles={...devRoles,reviewer:member('member-review-a-new','profile-c')};team(db,'team-dev',2,nextRoles);
      addBotRev(db,manager.id,2,{template:{id:'official-dev-manager',revision:2},identity:{name:'Manager A2',duty:'Reviewed updated configuration'},chatProfile:{id:'profile-a',revision:1},bindings:[newBinding,managerBindings[1]],projects:['project-a'],skills:[review,docs]});
      grant(db,manager,botInput(newBinding,'new-grant',{botRevision:2}),[review,research]);
      const stale=deny(()=>launch(db,manager,botInput(managerBindings[0],'stale-bot-rev')),/BOT_REVISION_CHANGED/);
      // This time host grant has optional research but the new Bot scope intentionally excludes it.
      const absentSkill=deny(()=>launch(db,manager,botInput(newBinding,'bot-skill-scope',{botRevision:2,selectedOptional:[{...research,reason:'not in Bot scope'}]})),/BOT_SKILL_UNSCOPED/);
      active=launch(db,manager,botInput(newBinding,'explicit-new-rev',{botRevision:2}));
      const s=JSON.parse(frozen(db,active.runId).snapshot);assert.equal(s.bot.botRevision,2);assert.equal(s.bot.templateRevision,2);assert.equal(s.team.revision,2);assert.equal(s.workflow.revision,2);assert.equal(s.team.members[0].profile.id,'profile-c');
      assert.deepEqual(frozen(db,r1.runId),oldR1);assert.deepEqual(frozen(db,r2.runId),oldR2);
      assert.equal(one(db,'SELECT bot_revision FROM m18c_run_ref WHERE run_id=?',r1.runId).bot_revision,1);
      const mut=deny(()=>run(db,'UPDATE m18c_binding SET workflow_revision=2 WHERE bot_id=? AND bot_revision=1 AND binding_id=?',manager.id,'m-review'),/immutable binding/);
      const append=deny(()=>insert(db,'m18c_binding',{bot_id:manager.id,bot_revision:1,binding_id:'late-new-binding',workflow_id:'flow-research',workflow_revision:1,team_id:'team-dev',team_revision:1}),/sealed bot binding/);
      return {newRun:active,oldRunsUnchanged:true,newSnapshot:{bot:s.bot.botRevision,template:s.bot.templateRevision,workflow:s.workflow.revision,team:s.team.revision,member:s.team.members[0]},errors:[stale,absentSkill,mut,append]};
    });
    await check('BC19','disable/archive do not cancel accepted or actual-host-running references, do not affect another Bot; old exact replay returns same reference',()=>{
      assert.ok(hostClaim(db,active.operationId));assert.equal(hostReceipt(db,true,{operationId:active.operationId,runId:active.runId,receiptId:'fixture-host-active',status:'running'}).status,'running');
      const before=state(db,active.runId),other=state(db,r3.runId),count=one(db,'SELECT count(*) AS n FROM m17c_run').n;
      run(db,'UPDATE m18c_bot SET enabled=0 WHERE id=?',manager.id);
      const disabled=deny(()=>launch(db,manager,botInput(newBinding,'after-disable',{botRevision:2})),/BOT_UNAVAILABLE/);
      assert.deepEqual(state(db,active.runId),before);
      run(db,'UPDATE m18c_bot SET archived=1 WHERE id=?',manager.id);
      const archived=deny(()=>launch(db,manager,botInput(newBinding,'after-archive',{botRevision:2})),/BOT_UNAVAILABLE/);
      const prior=launch(db,manager,botInput(newBinding,'explicit-new-rev',{botRevision:2}));
      assert.equal(prior.runId,active.runId);assert.equal(prior.duplicate,true);assert.deepEqual(state(db,active.runId),before);assert.deepEqual(state(db,r3.runId),other);assert.equal(one(db,'SELECT count(*) AS n FROM m17c_run').n,count);
      const next=launch(db,special,botInput(specialistBindings[1],'other-after-archive'));assert.equal(next.duplicate,false);
      return {errors:[disabled,archived],activeRunState:before.status,otherRunUnchanged:true,previousReplay:prior,otherCanLaunch:true,existingRefCount:one(db,'SELECT count(*) AS n FROM m18c_run_ref WHERE bot_id=?',manager.id).n};
    });
    await check('BC20','close/reopen preserves source attribution, revision/digest, old M13/M14/M16 synthetic rows unchanged',()=>{
      db.close();db=open(dbpath);assert.deepEqual(frozen(db,r1.runId),oldR1);assert.deepEqual(frozen(db,r2.runId),oldR2);assert.equal(state(db,active.runId).status,'running');
      assert.deepEqual(evidenceSnapshot(db,oldObjects,excluded),oldBefore);const oldUnknown=one(db,'SELECT status FROM agent_turns WHERE turn_id=?','turn-child').status;assert.equal(oldUnknown,'unknown');
      const oldOccurrence=one(db,'SELECT status FROM schedule_occurrences WHERE id=?','occ-unknown').status;assert.equal(oldOccurrence,'unknown');
      const rs=rows(db,'SELECT origin_kind,origin_id,count(*) AS n FROM m17c_run GROUP BY origin_kind,origin_id ORDER BY origin_kind,origin_id');
      return {oldSnapshotPreserved:true,oldUnknown,oldOccurrence,runOrigins:rs,allRunCount:one(db,'SELECT count(*) AS n FROM m17c_run').n,hostOperationCount:one(db,'SELECT count(*) AS n FROM m17c_host_operation').n,...checkIntegrity(db)};
    });
    result.status='passed';result.summary={passed:checks.length,failed:0,productionChanged:false,actualProductAcceptance:false};
  }catch(e){result.status='failed';result.summary={passed:checks.filter(c=>c.status==='passed').length,failed:checks.filter(c=>c.status==='failed').length,productionChanged:false,actualProductAcceptance:false};result.error=String(e);process.exitCode=1}
  finally{if(db?.open)db.close();fs.rmSync(runtime,{recursive:true,force:true});result.cleanup={privateRuntimeRemoved:!fs.existsSync(runtime),ownedDbClosed:true};const output=path.resolve(process.argv[3]||path.join(root,'result.json'));req(output.startsWith(root+'/'),'result path outside private root');fs.writeFileSync(output,json(result,null,2)+'\n');}
}
function labeledTeam(t){return {id:t.id,revision:t.revision,digest:t.digest}}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
