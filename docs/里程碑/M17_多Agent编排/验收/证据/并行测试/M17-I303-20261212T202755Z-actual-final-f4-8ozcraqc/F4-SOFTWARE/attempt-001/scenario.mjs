import {createHash} from 'node:crypto';
export const criteria=[
  {id:'AC1',description:'空计数读取为0；两次增长后独立重读持久文件为2。'},
  {id:'AC2',description:'非法已有内容被明确拒绝且字节保持；本次 scratch 清场。'},
];
export const roles={L:'lead',A:'writer',B:'reviewer',I:'integrator',C:'test-designer',P:'product-coverage',Q:'independent-qa'};
const selector=(n)=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const hash=(text)=>createHash('sha256').update(text).digest('hex');
export const fixtureIds={...Object.fromEntries(Object.keys(roles).map((k,i)=>[k,selector(i+1)])),
 project:selector(10),team:selector(11),work:selector(12),confirmation:selector(13),requirement:selector(14),plan:selector(15),
 coverageRule:selector(16),finalRule:selector(17),configRev:selector(18),reqDigest:hash('I303 shape-only requirement fixture')};
const ref=(n)=>({itemId:n});
export const out=(n,k)=>({node:ref(n),outputKey:k});
const intake=(n,k,artifactType)=>({kind:'output',source:out(n,k),artifactType,versionPolicy:'current'});
const prod=(key,artifactType,kind,purpose)=>({key,artifactType,template:{kind,version:1},purpose});
export const qaDimensions=['final-first','final-repeat'];
const names=['AC1','AC2'];
export const finalCases=names.map(id=>({id,stdin:'',args:[id],expectedStdout:id+'-verified-and-clean\n',expectedStderr:'',expectedExitCode:0}));
export const caseBlock='```willyou-software-cases\n'+JSON.stringify({schema:'willyou-software-cases/v1',cases:finalCases},null,2)+'\n```';
export function model(ids=fixtureIds) {
  const coverageBinding={kind:'team-rule',ruleId:ids.coverageRule,checkKey:'coverage'};
  const finalBinding={kind:'team-rule',ruleId:ids.finalRule,checkKey:'final-test'};
  const condition=(value)=>[{kind:'artifact-type',value}];
  const rule=(id,name,artifact,checks)=>({id,name,enabled:true,when:condition(artifact),checks});
  const teamRules={ordinaryBugReview:{kind:'default-skip'},rules:[
    rule(ids.coverageRule,'独立业务用例覆盖','a045-cases',[{kind:'coverage',key:'coverage',memberId:ids.P,
      dimensions:['full-contract'],independentOf:['author','tester'],predecessorKeys:[]}]),
    rule(ids.finalRule,'专属集成的两次实际终验','a045-integrated',[{kind:'test',key:'final-test',memberId:ids.Q,
      dimensions:qaDimensions,waitForKinds:['coverage'],independentOf:['author','reviewer'],predecessorKeys:[]}]),
  ]};
  const docAccess={mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]};
  const writeAccess={mode:'write',workspace:'isolated-worktree',policyRef:'fixture-author-write',
    paths:[{path:'counter.mjs',operation:'write'},{path:'author-check.mjs',operation:'read'}]};
  const req={kind:'requirement',revisionId:ids.requirement,digest:ids.reqDigest};
  const checkDoc=(key,section,text)=>({kind:'section-text',outputKey:key,section,match:'contains',text});
  const validation=(key,documentCheck)=>({key,criterionIds:names,expected:'验证冻结确切当前资料和 AC',
    ...(documentCheck?{documentCheck}:{})});
  const task=(id,role,deps,inputs,outputs,access,validation)=>({kind:'task',id,stageId:'stage',ownerInstanceId:ids[role],roleKey:roles[role],
    goal:id,dependsOn:deps.map(ref),acceptanceCriteriaIds:names,inputs:[req,...inputs],outputs,access:structuredClone(access),methods:[],
    validation:[validation],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}});
  const author=task('author','A',[],[],[prod('candidate','a045-candidate','implementation','support')],writeAccess,validation('self'));
  const review=task('review-code','B',['author'],[intake('author','candidate','a045-candidate')],
    [prod('report','a045-review','review','review-evidence')],docAccess,validation('review-structure',checkDoc('report','scope','当前代码范围')));
  const integrator={...task('integrate','I',['author','review-code'],[intake('author','candidate','a045-candidate'),intake('review-code','report','a045-review')],
    [prod('release','a045-integrated','implementation','deliverable')],writeAccess,validation('self')),integration:{outputKey:'release',sources:[out('author','candidate')]}};
  const cases=task('cases','C',[],[],[prod('cases','a045-cases','test-cases','support')],docAccess,
    validation('case-shape',checkDoc('cases','cases','willyou-software-cases')));
  const coverage=task('product-coverage','P',['cases'],[intake('cases','cases','a045-cases')],
    [prod('report','a045-coverage','review','review-evidence')],docAccess,validation('coverage-structure',checkDoc('report','scope','当前完整用例')));
  const qa=task('qa-final','Q',['integrate','cases','product-coverage'],[intake('integrate','release','a045-integrated'),intake('cases','cases','a045-cases')],
    [prod('report','a045-test-report','test-report','test-evidence')],docAccess,validation('qa-report-structure',checkDoc('report','results','已分别核对两次')));
  return {teamRules,plan:{requirement:{revisionId:ids.requirement,digest:ids.reqDigest},purpose:'F4 clean two-pass QA on one exact dedicated integration',
    stages:[{id:'stage',title:'F4 当前 Git 集成及独立终验'}],entries:[author,review,integrator,cases,coverage,qa],checks:[
      {binding:{kind:'member-review',authorInstanceId:ids.A},target:out('author','candidate'),reviewer:ref('review-code'),dimensions:['technical','business']},
      {binding:coverageBinding,target:out('cases','cases'),reviewer:ref('product-coverage'),dimensions:['full-contract'],
        documentChecks:[{dimension:'full-contract',check:checkDoc('cases','cases','"id": "AC2"')}]},
      {binding:finalBinding,target:out('integrate','release'),reviewer:ref('qa-final'),dimensions:qaDimensions},
    ],delivery:[out('integrate','release')],baseRevisionId:null,revisionReason:null},
    verification:{schema:1,recipes:[
      ...[['author','writer','candidate'],['integrate','integrator','release']].map(([id,role,key])=>({node:ref(id),roleKey:role,target:out(id,key),check:{kind:'author-self-test',key:'self'},criterionIds:names,
        recipe:{runtime:'bundled-node',entry:'author-check.mjs',requiredFiles:['counter.mjs'],workingDirectory:'private-scratch',cases:[
          {id:'local',stdin:'',args:[],expectedStdout:'author-local-pass\n',expectedStderr:'',expectedExitCode:0}]} })),
      ...qaDimensions.map(dimension=>({node:ref('qa-final'),roleKey:'independent-qa',target:out('integrate','release'),check:{kind:'actual-test',binding:finalBinding,dimension},
        criterionIds:names,recipe:{runtime:'bundled-node',entry:'qa-final.mjs',requiredFiles:['counter.mjs'],workingDirectory:'private-scratch',cases:finalCases}})),
    ]},
  };
}
