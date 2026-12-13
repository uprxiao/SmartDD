from pathlib import Path

here=Path(__file__).resolve().parent
old=Path('/private/tmp/willyou-a73-shared-path.l6ymtr50')
src=(old/'owner-a73.mjs').read_text()

def cut(start, end):
    return src[src.index(start):src.index(end,src.index(start))]

out=cut('import assert','assert.equal(dirname')
for name in ('geometry.mjs','scenario.mjs','observe-a021.mjs','scope.mjs','physical-fixture.mjs','cli-scope.mjs'):
    out=out.replace("'./"+name+"'",repr(str(old/name)))
out=out.replace('import {root,packageRound','import {root as originalRoot,packageRound')
out += """import {root,oldRoot,runtime,userData,database as dbFile,own,checkRetained,samePreparedWork,qualificationSql,probeExpected,publicProbe,sqlId,planRowsSql,noChildrenSql,noChildren} from './retained.mjs';
import {stages,noteFor,noteHash,actualControl,maxWorkMs,activitySql,waitForActivity,collectSettled} from './continuation.mjs';

assert.equal(dirname(realpathSync(fileURLToPath(import.meta.url))),root);
const [, , phase]=process.argv;
assert(process.argv.length===3&&['--offline','--resume'].includes(phase));
"""
out += cut('const packageRound=defaultPackage;','const fixtureTree=physicalBase();').replace("const evidence=ownPath(join(root,'evidence'));","const evidence=own(join(root,'evidence'));").replace("const projectPath=ownPath(join(root,'formal-project'));","const projectPath=ownPath(join(originalRoot,'formal-project'));")
out += """const fixtureTree=physicalBase();
assert.equal(fixtureGit('for-each-ref','--format=%(refname)'),'refs/heads/main');
assert.equal(fixtureGit('remote'),'');
const draftFixture=bindFixture();
const retained=checkRetained();
const fixed={workId:retained.work.id,projectId:retained.work.project_id,teamId:retained.work.team_id,groupId:retained.work.origin_id};
const buttons={surface:group+' header',work:group+' .wy-bot-work-list button strong',reply:messages+' button'};
if(phase==='--offline'){
 const dynamic=[expression(locate,{selector:buttons.work,text:'M17-A021 两位作者依赖同一路径'}),
   expression(locate,{selector:buttons.reply,text:'回复当前工作'}),expression(locate,{selector:messages+' textarea[aria-label="给团队发消息"]'}),
   expression(pieces.app,'target'),expression(pieces.active,'input'),expression(pieces.options,'select','工作类型'),
   expression(pieces.text,planPane),expression(pieces.quit,{pid:1,exe:'/offline/app',userData:'/offline/data',target:'offline',url:'file:///offline'})];
 for(const code of dynamic)new Function('return '+code);
 for(const path of [oldRoot,projectPath,runtime,dbFile,packageRound,root+'/../'+oldRoot.split('/').at(-1)])assert.throws(()=>own(path));
 assert.doesNotThrow(()=>own(join(root,'evidence')));
 const report={build,originalDatabaseHash:retained.dbSha256,originalActor:retained.actor.id,sourceTask:retained.actor.task_id,
  sourceTurn:retained.originalTurn.turn_id,originalPlan:retained.priorPlan.id,scope:fixed,compiledDynamicExpressions:dynamic.length,
  qualifiedReceiptSourceOnly:true,cliPathGuard:rejectUnapprovedCli(),AppStarted:false,networkOpened:false,mutated:false};
 console.log(JSON.stringify(report,null,2));process.exit(0);
}
const home=approvedCliPath(),cli=home;
for(const path of [home,join(home,'codex-state')]){
 assert.equal(realpathSync(path),path);
 const stat=lstatSync(path);
 assert(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0);
}
const tmp=own(join(root,'tmp')),cache=own(join(root,'cache'));
const model=retained.qualification.model;
assert(!existsSync(join(evidence,'owned-app-result.json')),'This continuation was already started; preserve the original input receipts');
"""
out += cut('const permittedEnvironment=new Set','async function qualifyInCurrentApp()')
out = out.replace("const result={caseId:'M17-A021',scope:'Original A021 created and rejected plans plus same-path actual authors; A037 dirty worktree only',formalComplete:false,", """const result={caseId:'M17-A021',linkedCase:'M17-A037',scope:'IES291 original Work and same preparation Task',formalComplete:false,originalClosedWitness:retained,""")
out += cut('async function launch(){','const projectName=')
out=out.replace("  owner=nativeIdentity(app.processId);","""  owner=nativeIdentity(app.processId);
  assert.notEqual(owner.pid,retained.previousPid);""")
out=out.replace("  dataIdentity=identity(dbFile);","""  dataIdentity=identity(dbFile);
  assert.deepEqual(dataIdentity,retained.oldDataIdentity);""")
out=out.replace("'i290-current-pack-owner'","'i293-current-pack-owner'").replace("'i290-quit-only-bound-instance'","'i293-quit-only-bound-instance'")
out=out.replace("  const asked=await app.mainEvaluate(expression(pieces.quit,expected),\n    {label:'i293-quit-only-bound-instance',synchronous:true,timeoutMs:2100});\n  assert.equal(asked,true);","""  let quitAcknowledged=false;
  milestone('exact-original-normal-quit-requested',{pid:owner.pid,target});
  try {
    assert.equal(await app.mainEvaluate(expression(pieces.quit,expected),{label:'i293-quit-only-bound-instance',synchronous:true,timeoutMs:2100}),true);
    quitAcknowledged=true;
  }catch(error){result.normalQuitRpcClosed=String(error);keep();}""")
out=out.replace('stoppedNative,quitAcknowledged:true,','stoppedNative,quitAcknowledged,')
out+=(here/'owner-tail.mjs').read_text().replace('/* ORIGINAL VALID-PLAN-THROUGH-DELIVERY */',
   cut(' const observed={workId,confirmedRevision','\n}\nresult.samples=[]').replace('fixtureAttachments.recipeDigest','draftFixture.recipeDigest'))
(here/'owner-a73-resume.mjs').write_text(out)
