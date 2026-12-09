// Private local seed/config migration and old Work snapshot, no actual app or model.
import {it,expect,afterEach} from 'vitest';
import {fixture,cleanupFormal,record,sha} from './formal-b-fixture';
import {installOfficialBotSeeds} from './official-seeds';
afterEach(cleanupFormal);
it('B068 official recommendation to complete registered-method seed upgrade keeps old project instances, edited role, copy, user template, private memory and frozen Work; later upgrade only explicit fields',()=>{
 const f=fixture(),seed=installOfficialBotSeeds(f.bots,f.teams),oldTemplates=f.bots.listTemplates(),tt=f.teams.getTeamTemplate({templateId:seed.teamTemplateId}),oldManager=f.bots.getTemplate({templateId:seed.templateIds[0]});
 const copy=f.bots.copyTemplate({templateId:oldManager.id,revisionId:oldManager.revision.id,config:{...oldManager.revision.config,name:'My retained copied role'}});
 const custom=f.makeTemplate({name:'User original local role'}),a=f.select('p-a',tt),b=f.select('p-b',tt),oldLead=f.teamMember(a,'lead');
 const edited=f.teams.updateMember({projectId:a.projectId,teamId:a.id,instanceId:oldLead.id,expectedRevisionId:oldLead.revision.id,config:{...oldLead.revision.config,soul:'My explicit local approved role note'},review:oldLead.revision.review});
 const scope=f.memoryScope(a,edited),m=f.memory.create({...scope,clientRequestId:'old-retained-memory',memory:{title:'Verified-by-local-user note',category:'experience',markdown:'Ordinary private local note'}});
 const md=f.prepare(f.teams.getTeam({projectId:a.projectId,teamId:a.id}));expect(md.p.state).toBe('prepared');const accepted=f.accept(md);expect(accepted.state).toBe('accepted');const run=accepted.run!.id,oldSnapshot=f.snapshot(run),aBefore=f.teams.getTeam({projectId:a.projectId,teamId:a.id}),bBefore=f.teams.getTeam({projectId:b.projectId,teamId:b.id});
 expect(oldSnapshot.data.team.allMemberBindings.find(x=>x.id===oldLead.id)?.config.soul.digest).toBe(sha('My explicit local approved role note'));
 // Actual current package installation, then native SQLite failure inside official metadata batch. Private DB only.
 f.methods.install();
 const fail=oldTemplates[1].id;f.db.exec("CREATE TRIGGER fixture_second_official_role_fail BEFORE INSERT ON bot_template_revisions WHEN NEW.template_id='"+fail+"' AND NEW.revision_no=2 BEGIN SELECT RAISE(ABORT,'private later official revision fault'); END");
 expect(()=>installOfficialBotSeeds(f.bots,f.teams,key=>f.methods.officialId(key))).toThrow('private later official revision fault');
 for(const t of oldTemplates)expect(f.bots.getTemplate({templateId:t.id}).revision.id).toBe(t.revision.id);
 expect(f.teams.getTeamTemplate({templateId:tt.id}).revision.id).toBe(tt.revision.id);expect(f.snapshot(run)).toEqual(oldSnapshot);expect(f.memory.list(scope)).toEqual([m]);
 f.db.exec('DROP TRIGGER fixture_second_official_role_fail');
 const upgraded=installOfficialBotSeeds(f.bots,f.teams,key=>f.methods.officialId(key));expect(upgraded.templateIds).toEqual(seed.templateIds);expect(upgraded.teamTemplateId).toBe(seed.teamTemplateId);
 const now=f.bots.listTemplates();for(const t of oldTemplates){const newVersion=now.find(x=>x.id===t.id)!;expect(newVersion.revision.number).toBe(2);expect(f.bots.getTemplateRevision({templateId:t.id,revisionId:t.revision.id}).revision.digest).toBe(t.revision.digest);}
 expect(f.bots.getTemplate({templateId:copy.id})).toEqual(copy);expect(f.bots.getTemplate({templateId:custom.id})).toEqual(custom);
 const currentA=f.teams.getTeam({projectId:a.projectId,teamId:a.id}),currentB=f.teams.getTeam({projectId:b.projectId,teamId:b.id});
 expect(currentA.members.map(x=>[x.id,x.revision.id])).toEqual(aBefore.members.map(x=>[x.id,x.revision.id]));expect(currentA.ruleRevision).toEqual(aBefore.ruleRevision);
 expect(currentB.members.map(x=>[x.id,x.revision.id])).toEqual(bBefore.members.map(x=>[x.id,x.revision.id]));expect(currentB.ruleRevision).toEqual(bBefore.ruleRevision);
 expect(f.snapshot(run)).toEqual(oldSnapshot);expect(f.memory.list(scope)).toEqual([m]);expect(f.teams.listTeamTemplates()).toHaveLength(1);
 const preview=f.teams.previewUpgrade(f.memberScope(a,edited));expect(preview.available).toBe(true);const chosen=f.teams.upgradeMember({...f.memberScope(a,edited),expectedRevisionId:preview.expectedRevisionId,targetTemplateRevisionId:preview.targetTemplateRevisionId,selectedFields:['skills']});
 expect(chosen.id).toBe(edited.id);expect(chosen.revision.config.soul).toBe(edited.revision.config.soul);expect(chosen.revision.config.skills.every(s=>s.kind==='catalog')).toBe(true);
 expect(chosen.revision.review).toEqual(edited.revision.review);expect(f.snapshot(run)).toEqual(oldSnapshot);expect(f.memory.list(scope)).toEqual([m]);
 const repeat=f.reopen(),beforeReplay=repeat.bots.listTemplates().map(t=>[t.id,t.revision.id]);const same=installOfficialBotSeeds(repeat.bots,repeat.teams,key=>repeat.methods.officialId(key));expect(same).toEqual(upgraded);
 expect(repeat.bots.listTemplates().map(t=>[t.id,t.revision.id])).toEqual(beforeReplay);expect(repeat.memory.list(scope)).toEqual([m]);
 expect(f.count('agent_tasks')).toBe(0);expect(f.count('capability_runs')).toBe(0);
 record('B068-upgrade-physical-role-copy-old-work-memory',{seed,upgraded,templateOld:oldTemplates.map(t=>[t.id,t.revision.id,t.revision.digest]),oldTeam:tt.revision.id,oldFrozen:{run,snapshotDigest:oldSnapshot.digest},retained:{copy:copy.id,custom:custom.id,teamA:a.id,teamB:b.id,memory:m.id},explicitUpgrade:chosen.revision,failedAtomicBatchRetained:true,reopenedIdempotent:true,boundary:'single actual local runtime with two real official metadata revisions recommendation→installed package, not two packaged app builds; package install precedes batch fault so no assertion of cross-process distribution or system upgrade'});
},18000);
