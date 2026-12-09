import {randomUUID} from 'node:crypto';
import {afterEach,expect,it} from 'vitest';
import {fixture,cleanupFormal,record} from './formal-b-fixture';
afterEach(cleanupFormal);
it('B009 two concurrent requested valid team creations from original separate SQLite service connections produce exactly one active group',async()=>{
 const f=fixture(),templates=[f.makeTemplate({name:'负责人',roleKeys:['lead']}),f.makeTemplate({name:'资料专员'}),f.makeTemplate({name:'核对员'})],reopen=f.reopen();
 const input=()=>{const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));return {projectId:'p-a',name:'三人成员',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}};};
 const first=input(),second=input();const outcomes=await Promise.allSettled([Promise.resolve().then(()=>f.teams.createTeam(first)),Promise.resolve().then(()=>reopen.teams.createTeam(second))]);const one=outcomes.filter(r=>r.status==='fulfilled'),failed=outcomes.filter(r=>r.status==='rejected');expect(one).toHaveLength(1);expect(failed).toHaveLength(1);expect((failed[0] as PromiseRejectedResult).reason.message).toContain('已有有效团队');expect(f.count('bot_teams')).toBe(1);expect(f.count('bot_instances')).toBe(3);expect(f.count('tasks')).toBe(0);const team=f.reopen().teams.listTeams({projectId:'p-a'});expect(team).toHaveLength(1);expect(team[0]).toEqual((one[0] as PromiseFulfilledResult<unknown>).value);
 record('B009-duplicate-requests',{firstRequest:first,secondRequest:second,teamId:team[0].id,groupId:team[0].groupId,memberIds:team[0].members.map(m=>m.id),outcomes:outcomes.map(o=>o.status==='fulfilled'?o.status:{status:o.status,message:o.reason.message}),boundary:'concurrent request promises through serialized synchronous host event loop and two DB handles; not independent OS-process races'});
});
