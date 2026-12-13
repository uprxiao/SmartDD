import {createHash} from 'node:crypto';
import {copyFileSync,cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {describe,expect,it,vi} from 'vitest';
import {botPlanDocumentSchema,botPlanOutputKey} from '@shared/bot-plan';
import {botTeamRulesSchema} from '@shared/bot-config';
import {BotWorkService} from './work-service';
import {BotContentStore,botCanonicalDigest} from './content-store';
import {SoftwareVerificationManifest,verificationManifestPlanKeys} from './software-verification-manifest';
import type {BotPreflightContext} from './launch-service';
import {validateBotPlan,type PlanValidationContext} from './plan-validation';

const root=process.env.WY_F2_PRODUCTION_BIND_ROOT!;
const uies92='/private/tmp/willyou-verification-materials.5qOyUXSq/app';
const material='/private/tmp/willyou-f2-approved-bindings.2XBMx04R';
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const entries=[
  ['valid-original-f2.json',null],
  ['invalid-qa-missing-AC28.json','独立配方的实际用例与已确认验收编号不符'],
  ['invalid-qa-missing-approval-criterion.json','最终验收配方的完整判据或复验次数与原计划不符'],
  ['invalid-qa-runs-once.json','最终验收配方的完整判据或复验次数与原计划不符'],
  ['invalid-qa-raw-ref.json','验证配方 JSON 结构、相对路径或固定运行器不符'],
  ['invalid-qa-role.json','验证配方与当前计划的角色、实现产物或验收编号不符'],
  ['invalid-qa-target.json','验证配方与当前计划的角色、实现产物或验收编号不符'],
] as const;

describe('actual UIES92 Work re-confirmed with one exact F2 manifest',()=>{
  it.each(entries)('%s', (file,expectedError)=>{
    const caseRoot=join(root,'cases',file.replace('.json',''));
    mkdirSync(caseRoot,{mode:0o700});
    const dbFile=join(caseRoot,'state.sqlite'),contentPath=join(caseRoot,'bot-work-content');
    copyFileSync(join(uies92,'closed-copy.sqlite'),dbFile);
    cpSync(join(uies92,'userData','bot-work-content'),contentPath,{recursive:true});
    const db=new Database(dbFile,{fileMustExist:true});
    try{
      db.pragma('foreign_keys=ON');
      const seed=read(join(uies92,'seed.json')),receipt=read(join(uies92,'receipt-proof.json'));
      const originalFixture=read(join(material,'evidence','validated-fixture-plan.json'));
      const inputFile=join(material,'input','recipe-manifests',file),bytes=readFileSync(inputFile);
      const scope={projectId:seed.projectId,teamId:seed.teamId,workId:seed.workId,origin:seed.origin};
      const oldMonotonic=(db.prepare('SELECT last_uptime FROM bot_launch_clock WHERE id=1').pluck().get() as number|undefined)??0;
      const started=performance.now();
      const workSource=new BotWorkService(db,contentPath,{monotonic:()=>oldMonotonic+Math.floor(performance.now()-started)});
      const original=workSource.confirmedForLaunch(scope);
      expect(original.confirmation).toEqual(receipt.confirmation);
      expect(original.requirement.attachments).toEqual(seed.attachments);
      const nodeRuntime=vi.fn(()=>{throw Error('no runtime lookup while binding this Python fixture');});
      const compiler=new SoftwareVerificationManifest(workSource,nodeRuntime);
      const oldDoc=botPlanDocumentSchema.parse(originalFixture.document);
      expect(compiler.bind({input:scope} as BotPreflightContext,oldDoc)).toBeNull();
      const before=original.requirement;
      const draft=workSource.reviseRequirement({...scope,expectedRevisionId:before.id,requirement:{
        title:before.title,markdown:before.markdown,workTypeId:before.workTypeId,acceptanceCriteria:before.acceptanceCriteria,
        attachments:[...before.attachments.map(attachment=>({kind:'retained' as const,attachment})),
          {kind:'upload',name:'F2-verification.json',mime:'application/json',access:'verification-recipe',base64:bytes.toString('base64')}],
      }});
      expect(draft.id).toBe(scope.workId);
      expect(draft.state).toBe('draft');
      expect(compiler.bind({input:scope} as BotPreflightContext,oldDoc)).toBeNull();
      const confirmed=workSource.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
      const work=workSource.confirmedForLaunch(scope),current=work.requirement;
      const record=workSource.readConfirmedVerificationManifest(scope)!;
      expect(confirmed.id).toBe(scope.workId);
      expect(work.confirmation.id).not.toBe(original.confirmation.id);
      expect(record).toMatchObject({confirmationId:work.confirmation.id,requirementDigest:current.digest,bytes});
      expect(record.content.digest).toBe(hash(bytes));
      expect(current.attachments.filter(a=>a.access!=='verification-recipe')).toEqual(before.attachments);
      expect(current.acceptanceCriteria).toEqual(before.acceptanceCriteria);
      expect(current.markdown).toBe(before.markdown);
      expect(current.content.digest).toBe(before.content.digest);
      expect(workSource.getRequirement({...scope,revisionId:before.id})).toEqual(before);
      expect(()=>workSource.readAttachment(scope,current.id,record.content.id)).toThrow();
      expect(db.prepare('SELECT count(*) FROM bot_work_runs WHERE work_id=?').pluck().get(scope.workId)).toBe(0);

      const reqInput={kind:'requirement' as const,revisionId:current.id,digest:current.digest};
      const adapt=(input:typeof oldDoc.entries[number])=>{
        if(input.kind!=='task')throw Error('original F2 fixture should not contain group nodes');
        return {...input,inputs:input.inputs.map(part=>part.kind==='requirement'?reqInput:part)};
      };
      const newDoc=botPlanDocumentSchema.parse({...oldDoc,
        requirement:{revisionId:current.id,digest:current.digest},entries:oldDoc.entries.map(adapt),
      });
      expect(botCanonicalDigest(newDoc)).not.toBe(botCanonicalDigest(oldDoc));
      const reverted={...newDoc,requirement:oldDoc.requirement,entries:newDoc.entries.map(entry=>{
        if(entry.kind!=='task')throw Error('original F2 plan contains unexpected group node');
        return {...entry,inputs:entry.inputs.map(part=>part.kind==='requirement'?{kind:'requirement',...oldDoc.requirement}:part)};
      })};
      expect(reverted).toEqual(oldDoc);
      const roles=Object.entries(originalFixture.roles) as [string,{id:string;revisionId:string;roleKey:string}][];
      const members=roles.map(([role,member])=>({
        ...member,state:'active' as const,revision:{config:{roleKeys:[member.roleKey],skills:[]},
          review:role==='dev-1'||role==='dev-2'?{kind:'required' as const,reviewerInstanceId:originalFixture.roles.reviewer.id}:{kind:'none' as const}},
      }));
      const rules=botTeamRulesSchema.parse({ordinaryBugReview:{kind:'default-skip'},rules:[]});
      expect(validateBotPlan(newDoc,{requirement:current,team:{members,ruleRevision:{rules}} as PlanValidationContext['team']}).diagnostics).toEqual([]);
      const snapshot=read(join(material,'evidence','positive-preflight-input.fixture.json'));
      const context={input:{...scope,confirmationId:work.confirmation.id,requirementDigest:current.digest,requirementRevisionId:current.id,
        plan:{id:snapshot.plan.id,digest:botCanonicalDigest(newDoc)}},work,configuration:{bindings:members,team:{ruleRevision:{rules}}}} as unknown as BotPreflightContext;
      expect(()=>compiler.bind({...context,input:{...context.input,confirmationId:original.confirmation.id,requirementDigest:before.digest}},newDoc))
        .toThrow('验证配方与当前 Work 的原确认稿不符');
      const commonResult={
        file,scope,originalConfirmation:original.confirmation,newConfirmation:work.confirmation,
        manifest:record.content,plan:context.input.plan,manifestUtf8Sha256:hash(bytes),
        originalRefsPreserved:current.attachments.filter(a=>a.access==='verification-only').length,
        originalCriteria:current.acceptanceCriteria.map(c=>c.id),planDiagnosticCount:0,originalWorkScopeUnchanged:true,
      };
      let result:object;
      if(expectedError){
        expect(()=>compiler.bind(context,newDoc)).toThrow(expectedError);
        result={...commonResult,outcome:'rejected',message:expectedError};
      }else{
        const bound=compiler.bind(context,newDoc)!;
        expect(bound.source).toEqual({id:'software-manifest:'+record.content.id,digest:record.content.digest});
        expect(bound.approvals).toHaveLength(6);
        const selectors=verificationManifestPlanKeys(workSource,scope)!;
        expect(selectors).toHaveLength(6);
        expect(selectors.some(s=>Object.hasOwn(s,'recipe'))).toBe(false);
        const authors=bound.approvals.filter(a=>a.check.kind==='author-self-test');
        expect(authors.map(a=>[a.nodeKey,botPlanOutputKey(a.target)])).toEqual([
          ['domain_sla','domain_sla:domain_impl'],['storage','storage:storage_impl'],['service_reports','service_reports:service_reports_impl'],
          ['http_delivery','http_delivery:http_impl'],['integrate','integrate:integrated_impl'],
        ]);
        expect(authors.every(a=>'runtime' in a.recipe&&a.recipe.runtime==='python-container')).toBe(true);
        const final=bound.approvals.find(a=>a.check.kind==='final-integration-test')!;
        expect(final).toMatchObject({nodeKey:'qa',check:{kind:'final-integration-test',key:'f2_qa_all_28'},target:{node:{itemId:'integrate'},outputKey:'integrated_impl'}});
        if(!('oracle' in final.recipe))throw Error('final observer recipe missing');
        expect(final.recipe.runs).toBe(2);
        expect(final.recipe.cases.map(c=>c.id)).toEqual(receipt.criteria);
        expect(botCanonicalDigest(final.recipe)).toBe(receipt.recipeDigest);
        const exactSources=final.recipe.launcher.files.concat(final.recipe.oracle.files);
        expect(exactSources).toEqual(receipt.sources);
        const store=new BotContentStore(db,contentPath);
        for(const source of exactSources){
          const data=store.read({kind:'work',id:scope.workId,projectId:scope.projectId},'attachment',source.content);
          expect(hash(data)).toBe(source.content.digest);
          expect(data.length).toBe(source.content.bytes);
          expect(()=>workSource.readAttachment(scope,current.id,source.content.id)).toThrow();
        }
        result={...commonResult,outcome:'bound',approvals:bound.approvals.map(a=>({
          nodeKey:a.nodeKey,target:a.target,check:a.check,
          runtime:'runtime' in a.recipe?a.recipe.runtime:'bundled-node',
        })),recipeDigest:receipt.recipeDigest,matchingSources:exactSources,
        qaRuns:final.recipe.runs,qaCases:final.recipe.cases.map(c=>c.id)};
      }
      expect(nodeRuntime).not.toHaveBeenCalled();
      writeFileSync(join(root,'evidence',file),JSON.stringify({...result,nodeRuntimeNotCalled:true},null,2)+'\n',{flag:'wx',mode:0o600});
    }finally{db.close();}
  });
});
