from pathlib import Path
root=Path(__file__).resolve().parent
name='src/main/core/bots/plan-service.test.ts'
private=root/'source'/name
original=Path('/private/tmp/willyou-ordered-base-build.4czt_dhr/source')/name
older=Path('/private/tmp/willyou-actual-integrator-review.hxnzin36/source')/name
s=original.read_text()
t=older.read_text()
def change(x,y):
 global s
 assert s.count(x)==1,x[:120]
 s=s.replace(x,y,1)
def splice(a,b,new):
 global s
 x=s.index(a);y=s.index(b,x)
 s=s[:x]+new+s[y:]
for a,b in [
 ('function executionFixture(', '  if(ordinaryBugReview){'),
 ('  const target={node:{itemId:\'one\'},outputKey:\'out\'};\n  const check=', '  expect(checked.state,JSON.stringify(checked.diagnostics))'),
 ('  const authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true,supplement:', '    verifyNeverIssuedTerminal:')
]:
 ix=t.index(a); end=t.index(b,ix)
 splice(a,b,t[ix:end])
change("'reviewer','tester']).map(roleKey","'reviewer','tester',...(extraIntegrator?['integrator']:[])]).map(roleKey")
change("qaSources=false,recipeManifest}:{unconfirmed?", "qaSources=false,recipeManifest,extraIntegrator=false}:{unconfirmed?")
change("qaSources?:boolean;recipeManifest?:unknown}", "qaSources?:boolean;recipeManifest?:unknown;extraIntegrator?:boolean}")
change("const draft=works.createDraft({projectId:'project'", "const integrator=extraIntegrator?member('integrator'):reviewer;\n  const draft=works.createDraft({projectId:'project'")
change('return {methodStore,root,dir,db,', 'return {methodStore,root,dir,db,integrator,')
change("privateLead:privateLead||textCandidateFlow});", "privateLead:privateLead||textCandidateFlow,extraIntegrator:!!dedicatedIntegrationFixture});")
change("""  }else if(withReview)f.teams.updateMember""", """  }else if(withReview)f.teams.updateMember""")
change("  const documentValidation=(criteria:", """  if(dedicatedIntegrationFixture)
    f.teams.updateMember({projectId:f.scope.projectId,teamId:f.team.id,instanceId:f.integrator.id,
      expectedRevisionId:f.integrator.revision.id,config:f.integrator.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const documentValidation=(criteria:""")
change("const integrated=dedicatedIntegrationFixture?f.task('integrate',f.reviewer,", "const integrated=dedicatedIntegrationFixture?f.task('integrate',f.integrator,")
change("  if(integrated){\n    after.dependsOn=[{itemId:'integrate'}];","""  const integrationReview=integrated?f.task('integration-review',f.reviewer,{
    dependsOn:[{itemId:'integrate'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'integrate'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[output('report','review-report',{kind:'review',version:1},'review-evidence')],
    validation:[{key:'check',criterionIds:[],expected:'exact integration independent report'}],
  }):null;
  const integrationBinding={kind:'member-review' as const,authorInstanceId:f.integrator.id};
  if(integrated){
    after.dependsOn=[{itemId:'integrate'},{itemId:'integration-review'}];""")
change("...(integrated?[integrated]:[]),after,...downstream","...(integrated&&integrationReview?[integrated,integrationReview]:[]),after,...downstream")
change("checks:withReview?[check]:[]}));","checks:withReview?[check,...(integrated?[{binding:integrationBinding,target:{node:{itemId:'integrate'},outputKey:'out'},reviewer:{itemId:'integration-review'},dimensions:['技术','业务']}]:[])]:[]}));")
s=s.replace('function source(child:Child):BotPlanActor','function source(child:Child):BotPlanActor',1)
change("return {...f,runId,checked,content,repo,attempts,artifacts,evidence,additional","return {...f,runId,checked,integrationBinding,content,repo,attempts,artifacts,evidence,additional")
change("import { GitWorkspaces } from '../agent/git-workspaces';","import { GitWorkspaces,runWorkspaceCommand } from '../agent/git-workspaces';")
if "import { BotGitIntegrationService" not in s and "import {BotGitIntegrationService" not in s:
 change("import {M14GitInputAuthority} from './m14-git-input-authority';","""import {M14GitInputAuthority} from './m14-git-input-authority';
import {BotGitIntegrationService} from './git-integration-service';""")
s="import {spawnSync} from 'node:child_process';\nimport type { RunContext } from '../applications/run-registry';\n"+s
# Restrict imported helper additions to what this case uses on A76.
for from_,to in [
 ('../agent/registered-workspace-cleanup','observeRegisteredGitCheckout'),
 ('../agent/managed-context','describeManagedTransport')
]:
 line=next(line for line in t.splitlines() if from_ in line)
 if line not in s:
  where=next(existing for existing in s.splitlines() if from_ in existing and existing.startswith('import '))
  if to not in where: change(where,line)
begin=t.index("  it.each(['complete-current-lineage','incomplete-lineage']")
end=t.index('    const noWrite=()=>',begin)
body=t[begin:end]
body=body.replace("  it.each(['complete-current-lineage','incomplete-lineage'] as const)('A045 I314 real host integrates the independently reviewed V1 to V2 Git lineage (%s)',async mode=>{", """  it('I338 receives and prepares the exact dedicated integrated checkout via production host and M14',async ()=>{
    const mode='complete-current-lineage';""")
start=body.index("    if(mode==='incomplete-lineage'){")
end=body.index('    const startEffects=',start)
body=body[:start]+body[end:]
i=body.index("    const integration=f.reserve('integrate')")
body=body[:i]+'''    const confirmedIntegrator=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.team.id}).members.find(m=>m.id===f.integrator.id)!;
'''+body[i:].replace('f.reviewer','confirmedIntegrator')
body=body.replace("    const current=f.repo.exact(f.runId,publication.ref,true);","""    const current=f.repo.exact(f.runId,publication.ref,true);
    f.record(integration.id,integrator,[{kind:'author-self-test',key:'check',target:current.ref,status:'pass',changeFact:null,
      detail:'Retained actual Git integration fixture, both exact files read and independently checked.'}]);""")
body=body.replace("member:typeof child){\n      const reviewer", "member:typeof child,bindingRef=f.binding){\n      const reviewer").replace('binding:f.binding,report:report.ref','binding:bindingRef,report:report.ref')
body=body.replace('WILLYOU_I314_LOCAL_EVIDENCE','WILLYOU_I338_LOCAL_EVIDENCE')
body+= (root/'downstream.inc').read_text()+"\n  },55000);\n"
at=s.index("  it('A021/A038 real integrated Git input")
s=s[:at]+body+s[at:]
private.write_text(s)
