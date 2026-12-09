import {it,expect} from 'vitest';
import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {runBundledMigrations} from '../../../db/migrations';
// Supplemental SQLite-only migration proof. All historical mail rows are
// explicitly synthetic inert fixture data. No Mail service, native host, socket,
// account, actual authorization or SMTP is invoked; not the original blocked cases.
const expected20=['0020_application_activity_subjects','0021_capability_run_evidence','0022_legacy_task_migration_preparations','0023_capability_run_restrictions','0024_native_history_observation', '0025_legacy_h_bindings','0026_registered_application_hosts','0027_capability_skill_observations','0028_capability_broker_denials','0029_mail_sender_identity','0030_browser_operations','0031_external_plugins','0032_ai_agent_entities','0033_ai_provider_key_hint','0034_capability_registry','0035_builtin_plugin_preferences','0036_connection_history_retention','0037_agent_workspace','0038_agent_resource_cleanup','0039_agent_task_pin','0040_agent_reply_like','0041_rare_skrulls','0042_silent_lord_tyger','0043_skill_collection_targets','0044_bot_templates','0045_bot_teams','0046_bot_work_launch','0047_bot_dynamic_plan','0048_bot_work_execution','0049_bot_admission_budget','0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order'],expected19=['0019_mail_user_action_sources','0020_application_activity_subjects','0021_capability_run_evidence','0022_legacy_task_migration_preparations','0023_capability_run_restrictions','0024_native_history_observation', '0025_legacy_h_bindings','0026_registered_application_hosts','0027_capability_skill_observations','0028_capability_broker_denials','0029_mail_sender_identity','0030_browser_operations','0031_external_plugins','0032_ai_agent_entities','0033_ai_provider_key_hint','0034_capability_registry','0035_builtin_plugin_preferences','0036_connection_history_retention','0037_agent_workspace','0038_agent_resource_cleanup','0039_agent_task_pin','0040_agent_reply_like','0041_rare_skrulls','0042_silent_lord_tyger','0043_skill_collection_targets','0044_bot_templates','0045_bot_teams','0046_bot_work_launch','0047_bot_dynamic_plan','0048_bot_work_execution','0049_bot_admission_budget','0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order'];
const at='2026-12-08T00:00:00.000Z',hash=(x:string)=>createHash('sha256').update(x).digest('hex');
function fixture(state:'awaiting-authorization'|'authorized'){
 const root=mkdtempSync(join(tmpdir(),'wy-inert-mail-db-')),file=join(root,'state.sqlite'),db=new Database(file);
 db.pragma('foreign_keys=ON');runBundledMigrations(db);db.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p1','Inert synthetic migration project',1,1)").run();
 const put=(name:string,v:Record<string,string|number|null>)=>db.prepare('INSERT INTO '+name+' ('+Object.keys(v).join(',')+') VALUES ('+Object.keys(v).map(()=>'?').join(',')+')').run(...Object.values(v));
 const frozen=JSON.stringify({text:'inert synthetic frozen history',subject:'fixture only',to:['fixture@example.invalid']});
 put('application_connections',{id:'fixture-no-secret',app_id:'mail',provider_id:'smtp',name:'synthetic disabled',config_schema_version:1,config_json:'{}',revision:1,config_revision:1,identity_revision:1,verified_identity_json:'{}',identity_hash:hash('inert original identity'),secret_ref:null,secret_revision:0,policy_revision:0,enabled:0,auth_state:'disconnected',health:'unverified',created_at:at,updated_at:at});
 put('mail_drafts',{id:'draft-original',project_id:'p1',subject:'frozen fixture',attachment_count:0,current_revision:1,state:'draft',created_at:at,updated_at:at});
 put('mail_draft_revisions',{draft_id:'draft-original',revision:1,content_json:frozen,content_hash:hash(frozen),created_at:at});
 for(const [op,action] of [['prepare-original','mail.send_prepare'],['unrelated-read','mail.send_view'],['unrelated-exec','mail.send_execute']]){
   put('application_data_operations',{operation_id:op,caller_kind:'ui',scope_kind:'project',project_id:'p1',app_id:'mail',package_hash:hash('synthetic package'),data_api:1,action,semantics:op==='unrelated-read'?'read':'write',scope_hash:hash('synthetic scope '+op),targets_json:'[]',state:'succeeded',started_at:at,ended_at:at});
 }
 put('mail_send_intents',{id:'intent-original',project_id:'p1',operation_id:'prepare-original',request_hash:hash('inert synthetic request'),draft_id:'draft-original',draft_revision:1,draft_content_hash:hash(frozen),connection_id:'fixture-no-secret',identity_revision:1,config_revision:1,policy_revision:0,binding_revision:1,identity_json:'{}',smtp_config_json:'{}',raw_write_id:'inert-raw-id',raw_hash:hash(frozen),frozen_hash:hash(frozen),envelope_json:'{}',message_id:'<fixture@example.invalid>',review_json:frozen,review_hash:hash(frozen),state,owner_instance_id:'fixture-no-live-owner',owner_pid:0,owner_started_at:at,created_at:at,updated_at:at});
 if(state==='authorized')put('mail_user_action_sources',{evidence_id:'synthetic-historical-evidence',intent_id:'intent-original',source_kind:'renderer-confirmation',source_hash:hash('synthetic source metadata'),provenance_json:JSON.stringify({inertHistoricalFixture:true}),created_at:at});
 const row=()=>db.prepare('SELECT * FROM mail_send_intents WHERE id=?').get('intent-original');
 const close=()=>{db.close();rmSync(root,{recursive:true,force:true});};
 return {db,row,close,file,put};
}
it('DEV14b supplemental inert SQLite exact 0020->0053 tail restores only original preparation activity and retains frozen rows',()=>{
 const f=fixture('awaiting-authorization');
 try{
  const before=f.row();f.db.exec('DROP TABLE application_activity_subjects; DELETE FROM __drizzle_migrations WHERE id>20');
  expect(runBundledMigrations(f.db)).toEqual(expected20);
  const linked=f.db.prepare('SELECT operation_id,kind,subject_id FROM application_activity_subjects').all();
  expect(linked).toEqual([{operation_id:'prepare-original',kind:'mail-send',subject_id:'intent-original'}]);expect(f.row()).toEqual(before);
  f.db.exec('DELETE FROM __drizzle_migrations WHERE id>20');expect(runBundledMigrations(f.db)).toEqual(expected20);
  expect(f.db.prepare('SELECT operation_id,kind,subject_id FROM application_activity_subjects').all()).toEqual(linked);expect(f.row()).toEqual(before);
  expect(f.db.prepare('SELECT count(*) FROM mail_send_executions').pluck().get()).toBe(0);expect(f.db.pragma('foreign_key_check')).toEqual([]);
  console.info('DEV14b-inert-mail-migration-data',JSON.stringify({tagStart:expected20[0],tagEnd:expected20.at(-1),exactCount:expected20.length,linked,retained:true,replayed:true,realSmtp:false,syntheticHistory:true}));
 }finally{f.close();}
});
it('DEV14b supplemental inert SQLite exact 0019->0053 tail retains metadata-only sources on replay, never fabricates missing provenance',()=>{
 const f=fixture('authorized');
 try{
  const before=f.row(),source=f.db.prepare('SELECT * FROM mail_user_action_sources').get() as Record<string,string>;
  f.db.exec('DROP TABLE mail_user_action_sources; DELETE FROM __drizzle_migrations WHERE id>=20');
  expect(runBundledMigrations(f.db)).toEqual(expected19);expect(f.row()).toEqual(before);expect(f.db.prepare('SELECT * FROM mail_user_action_sources').all()).toEqual([]);
  f.put('mail_user_action_sources',source);f.db.exec('DELETE FROM __drizzle_migrations WHERE id>=20');expect(runBundledMigrations(f.db)).toEqual(expected19);
  expect(f.db.prepare('SELECT * FROM mail_user_action_sources').get()).toEqual(source);expect(f.row()).toEqual(before);
  expect(()=>f.db.prepare('INSERT INTO mail_user_action_sources VALUES(?,?,?,?,?,?)').run('another-inert-fixture','missing','renderer-confirmation','hash','metadata','now')).toThrow(/FOREIGN KEY/);
  expect(()=>f.db.exec("UPDATE mail_user_action_sources SET source_kind='model-approved'")).toThrow(/CHECK/);
  expect(f.db.pragma('foreign_key_check')).toEqual([]);expect(f.db.prepare('SELECT count(*) FROM mail_send_executions').pluck().get()).toBe(0);
  console.info('DEV14b-inert-mail-migration-data',JSON.stringify({tagStart:expected19[0],tagEnd:expected19.at(-1),exactCount:expected19.length,source,retained:true,missingSourceNotFabricated:true,replayed:true,realSmtp:false,syntheticHistory:true}));
 }finally{f.close();}
});
