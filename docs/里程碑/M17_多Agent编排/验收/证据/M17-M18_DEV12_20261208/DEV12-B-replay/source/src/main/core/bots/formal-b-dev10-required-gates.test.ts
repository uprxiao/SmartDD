// Private additional actual candidate validation. No native dispatch.
import {it,expect} from 'vitest';
import {officialPlanFixture,softwarePlan} from './formal-b-dev09-official-fixture';
import {record} from './formal-b-fixture';
it('B058/B073 actual covered current QA input must explicitly wait independent product coverage and cannot be created by implementation author',()=>{
 const early=officialPlanFixture(),one=early.submit(softwarePlan(early,{design:false,waitCoverage:false}));
 expect(one.state).toBe('rejected');expect(one.diagnostics.some(d=>d.code==='required-coverage-order')).toBe(true);expect(early.count('bot_work_runs')).toBe(0);expect(early.count('bot_plan_nodes')).toBe(0);
 const author=officialPlanFixture(),plan=softwarePlan(author,{design:false}),two=author.submit({...plan,entries:plan.entries.map((x:any)=>x.id==='cases'?{...x,ownerInstanceId:author.author.id,roleKey:'developer'}:x)});
 expect(two.state).toBe('rejected');expect(two.diagnostics.some(d=>d.code==='independent-case-author')).toBe(true);expect(author.count('bot_work_runs')).toBe(0);
 record('B058-B073-additional-coverage-order-independent-author-dev10',{early:one.diagnostics,sameImplementationAuthor:two.diagnostics,boundary:'actual candidate structure under synthetic actor identity; no model or native'});
},20000);
