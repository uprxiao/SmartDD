import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {afterEach,describe,expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotMemoryService,type VerifiedMemoryAuthority} from './memory-service';
import {botCanonicalDigest} from './content-store';
import type {ActualBotActor} from './actor-service';
import type {BotMemoryDraft} from '@shared/bot-memory';
import type {BotConfigInput} from '@shared/bot-config';
const roots:string[]=[],dbs:Database.Database[]=[];
afterEach(()=>{for(const d of dbs.splice(0))if(d.open)d.close();for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true});});
const draft:BotMemoryDraft={title:'Reusable work fact',category:'experience',markdown:'# 已核经验\n仅当前已验证规则。'};
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'wy-memory-'));roots.push(root);const db=new Database(join(root,'data.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p','P',1,2),('q','Q',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Fixture','codex',1,2);");
  const bots=new BotConfigurationService(db,join(root,'roles')),teams=new BotTeamService(bots);
  const config:BotConfigInput={name:'Bot fixture',description:'Synthetic test',avatar:{kind:'initials',color:'#ffffff'},workTypeIds:[],roleKeys:['role'],
    model:{kind:'profile',profileId:'profile',model:'fixture',effort:null},skills:[],soul:'identity',scope:'scope',sop:'steps'};
  const t=bots.createTemplate({config}),slots=[1,2].map(()=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const p=teams.createTeam({projectId:'p',name:'P',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const q=teams.createTeam({projectId:'q',name:'Q',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const first=p.members.find(m=>m.id===p.leadInstanceId)!,second=p.members.find(m=>m.id!==first.id)!;
  const scope=(id:string)=>({projectId:'p',teamId:p.id,owner:{kind:'private' as const,instanceId:id}}),shared={projectId:'p',teamId:p.id,owner:{kind:'team' as const}};
  const storage=join(root,'memory'),memory=new BotMemoryService(db,storage);
  const security={read:true,source:true,publication:true};
  const authority:VerifiedMemoryAuthority={verifyExperience:()=>security.source,stillAuthorized:()=>security.read,verifyLeadPublication:()=>security.publication};
  const withProof=new BotMemoryService(db,storage,authority);
  const actor=(m:typeof first):ActualBotActor=>({bindingId:randomUUID() as ActualBotActor['bindingId'],workId:randomUUID() as ActualBotActor['workId'],projectId:p.projectId,teamId:p.id,
    memberId:m.id,memberRevisionId:m.revision.id,phase:'accepted',workRunId:randomUUID() as ActualBotActor['workRunId'],nodeKey:null,
    taskId:'synthetic-task',runId:'synthetic-run',turnId:'synthetic-turn',nativeBindingId:'synthetic-binding',generation:1,nativeSessionId:'synthetic-session',nativeTurnId:'synthetic-native-turn',profileId:'profile',driverId:'codex-app-server'});
  const verified={kind:'verified-work',workRunId:randomUUID(),artifact:{artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'a'.repeat(64)},sourceMemberId:second.id,proofId:'fixture-proof',proofDigest:'b'.repeat(64)};
  return {root,db,bots,teams,p,q,first,second,scope,shared,memory,withProof,security,actor,verified,storage};
}
describe('DEV-05B private and shared memory (actual SQLite/content ownership, explicit synthetic runtime authority)',()=>{
  it('B052: recover only exact aborted temporary memory bytes; committed, unresolved and mismatched owner bytes remain',()=>{
    const f=fixture(),scope=f.scope(f.first.id),owner={kind:'memory-private' as const,id:f.first.id,projectId:scope.projectId},store=f.memory.content;
    const saved=f.memory.create({...scope,clientRequestId:'saved',memory:draft});
    const prepare=(text:string)=>store.prepare(owner,[{kind:'memory',bytes:Buffer.from(text)}]);
    const final=(o:ReturnType<typeof prepare>)=>join(f.storage,'objects',botCanonicalDigest(owner),o.objects[0].ref.id);
    const unknown=prepare('uncertain prepared original'),aborted=prepare('exact aborted original'),corrupt=prepare('original exact contents');
    // Simulate the durable abort receipt written before filesystem cleanup.
    for(const p of [aborted,corrupt])f.db.prepare("UPDATE bot_content_operations SET state='aborted',settled_at=? WHERE id=?").run(Date.now(),p.operationId);
    writeFileSync(final(corrupt),'different bytes preserve for audit');
    expect([unknown,aborted,corrupt].every(o=>existsSync(final(o)))).toBe(true);
    const recovered=new BotMemoryService(f.db,f.storage).content.recoverAborted(['memory-private']);
    expect(recovered.find(o=>o.id===aborted.operationId)).toMatchObject({removed:1,retained:[]});
    expect(recovered.find(o=>o.id===corrupt.operationId)?.retained.length).toBeGreaterThan(0);
    expect(existsSync(final(aborted))).toBe(false);expect(existsSync(final(unknown))).toBe(true);expect(existsSync(final(corrupt))).toBe(true);
    expect(store.unsettled().map(p=>p.id)).toEqual([unknown.operationId]);expect(f.memory.list(scope)).toEqual([saved]);
    expect(()=>store.read(owner,'memory',aborted.objects[0].ref)).toThrow('未处于有效提交状态');
    expect(new BotMemoryService(f.db,f.storage).content.recoverAborted(['memory-private']).find(o=>o.id===aborted.operationId)?.removed).toBe(0);
  });
  it('isolates owners and projects; role and Work roots cannot use memory objects',()=>{
    const f=fixture(),a=f.memory.create({...f.scope(f.first.id),clientRequestId:'a',memory:draft}),b=f.memory.create({...f.scope(f.second.id),clientRequestId:'b',memory:draft});
    const team=f.memory.create({...f.shared,clientRequestId:'team',memory:draft});
    expect([a.id,b.id,team.id]).toHaveLength(3);expect(new Set([a.id,b.id,team.id]).size).toBe(3);
    expect(f.memory.list(f.scope(f.first.id)).map(x=>x.id)).toEqual([a.id]);
    expect(()=>f.memory.history({...f.scope(f.second.id),memoryId:a.id})).toThrow('不属于');
    expect(()=>f.memory.list({projectId:'q',teamId:f.p.id,owner:{kind:'private',instanceId:f.first.id}})).toThrow();
    expect(()=>f.memory.list({...f.scope(f.q.members[0].id)})).toThrow();
    expect(existsSync(join(f.storage,'objects'))).toBe(true);
    const metadata=JSON.parse(String(f.db.prepare('SELECT metadata_json FROM bot_memory_revisions WHERE id=?').pluck().get(a.revision.id)));
    expect(()=>f.bots.content.read({kind:'instance',id:f.first.id,projectId:'p'},'memory',metadata.content)).toThrow();
    expect(f.memory.agentCatalog(f.actor(f.first))).toEqual([]); // production without actual native authorization
    expect(f.withProof.agentCatalog(f.actor(f.first)).map(x=>x.id).sort()).toEqual([a.id,team.id].sort());
    expect(()=>f.withProof.readForActor(f.actor(f.first),b.id,b.revision.id,b.revision.digest)).toThrow('没有');
  });
  it('retains exact immutable versions, explicit stop and CAS; a stale active read cannot return historical content',()=>{
    const f=fixture(),s=f.scope(f.first.id),a=f.memory.create({...s,clientRequestId:'original',memory:draft});
    expect(f.memory.create({...s,clientRequestId:'original',memory:draft})).toEqual(a);
    expect(()=>f.memory.create({...s,clientRequestId:'original',memory:{...draft,markdown:'changed'}})).toThrow('原记忆请求');
    expect(()=>f.memory.create({...s,clientRequestId:'different',memory:draft})).toThrow('同名');
    const b=f.memory.revise({...s,memoryId:a.id,expectedRevisionId:a.revision.id,memory:{...draft,markdown:'第二版'}});
    expect(b.revision.number).toBe(2);expect(f.memory.history({...s,memoryId:a.id}).map(v=>v.memory.markdown)).toEqual(['第二版',draft.markdown]);
    expect(()=>f.memory.revise({...s,memoryId:a.id,expectedRevisionId:a.revision.id,memory:draft})).toThrow('已变化');
    expect(()=>f.withProof.readForActor(f.actor(f.first),a.id,a.revision.id,a.revision.digest)).toThrow();
    expect(f.withProof.readForActor(f.actor(f.first),a.id,b.revision.id,b.revision.digest).memory.markdown).toBe('第二版');
    const stopped=f.memory.setState({...s,memoryId:a.id,expectedRevisionId:b.revision.id,expectedState:'active',state:'stopped'});
    expect(stopped.state).toBe('stopped');expect(f.memory.list(s)).toHaveLength(0);
    expect(f.memory.list({...s,includeStopped:true})).toHaveLength(1);expect(f.withProof.agentCatalog(f.actor(f.first))).toHaveLength(0);
    expect(f.memory.history({...s,memoryId:a.id})).toHaveLength(2);
  });
  it('private proposals do not become team memory before explicit approval; stale proposal, original rejection and idempotent publication',()=>{
    const f=fixture(),s=f.scope(f.second.id),a=f.memory.create({...s,clientRequestId:'source',memory:draft});
    const proposalInput={projectId:'p',teamId:f.p.id,sourceInstanceId:f.second.id,memoryId:a.id,revisionId:a.revision.id,clientRequestId:'share-1'};
    const proposal=f.memory.propose(proposalInput);expect(f.memory.propose(proposalInput)).toEqual(proposal);
    expect(f.withProof.agentCatalog(f.actor(f.first))).toHaveLength(0);
    expect(f.memory.list(f.shared)).toHaveLength(0);
    const b=f.memory.revise({...s,memoryId:a.id,expectedRevisionId:a.revision.id,memory:{...draft,markdown:'new fact'}});
    expect(()=>f.memory.decide({projectId:'p',teamId:f.p.id,proposalId:proposal.id,decision:'publish',target:null})).toThrow('修订');
    expect(f.memory.decide({projectId:'p',teamId:f.p.id,proposalId:proposal.id,decision:'reject',target:null}).state).toBe('rejected');
    const fresh=f.memory.propose({...proposalInput,revisionId:b.revision.id,clientRequestId:'share-2'});
    const request={projectId:'p',teamId:f.p.id,proposalId:fresh.id,decision:'publish',target:null};
    const published=f.memory.decide(request);expect(published.state).toBe('published');expect(f.memory.decide(request)).toEqual(published);
    const team=f.memory.list(f.shared)[0];expect(team.revision.memory.markdown).toBe('new fact');expect(team.revision.source).toMatchObject({kind:'shared-proposal',proposalId:fresh.id,revisionId:b.revision.id});
  });
  it('trusted verified experience and non-policy lead sharing are distinct from ordinary user source; revocation and credential rejection',()=>{
    const f=fixture(),s=f.scope(f.second.id);
    expect(()=>f.memory.captureVerified(s,draft,f.verified)).toThrow('没有实际');
    expect(()=>f.withProof.captureVerified(f.scope(f.first.id),draft,f.verified)).toThrow('没有实际');
    const a=f.withProof.captureVerified(s,draft,f.verified);expect(a.revision.source).toMatchObject({kind:'verified-work',proofId:'fixture-proof'});
    const proposal=f.withProof.propose({projectId:'p',teamId:f.p.id,sourceInstanceId:f.second.id,memoryId:a.id,revisionId:a.revision.id,clientRequestId:'agent-share'});
    const req={projectId:'p',teamId:f.p.id,proposalId:proposal.id,decision:'publish',target:null};
    expect(()=>f.withProof.decide(req,f.actor(f.second))).toThrow('本人明确');
    f.security.publication=false;expect(()=>f.withProof.decide(req,f.actor(f.first))).toThrow('本人明确');
    f.security.publication=true;expect(f.withProof.decide(req,f.actor(f.first)).state).toBe('published');
    f.security.read=false;expect(f.withProof.agentCatalog(f.actor(f.second))).toHaveLength(0);
    expect(()=>f.memory.create({...s,clientRequestId:'secret',memory:{...draft,title:'secret',markdown:'Bearer abcdef1234567890abcdef1234567890'}})).toThrow('凭据');
  });
  it('actual 0050 SQL rejects contradictory scope states, replay preserves memory bytes and prior configuration',()=>{
    const f=fixture(),a=f.memory.create({...f.scope(f.first.id),clientRequestId:'original',memory:draft});
    expect(()=>f.db.prepare("UPDATE bot_memories SET owner_kind='team' WHERE id=?").run(a.id)).toThrow();
    const before=f.db.prepare('SELECT * FROM bot_instances ORDER BY id').all();
    f.db.exec('DELETE FROM __drizzle_migrations WHERE id>=51');
    expect(runBundledMigrations(f.db)).toEqual(['0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order','0054_bot_native_profile_probes','0055_business_host_epochs']);
    expect(f.db.prepare('SELECT * FROM bot_instances ORDER BY id').all()).toEqual(before);
    expect(f.memory.list(f.scope(f.first.id))[0]).toEqual(a);
    expect(f.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});
