from pathlib import Path
import sys
root=Path(sys.argv[1]); p=root/'source/src/main/core/bots'; s=(p/'plan-service.test.ts').read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
replace("  function live(member:Member,profileId='profile',parentTaskId?:string){", "  function live(member:Member,profileId='profile',parentTaskId?:string,pendingTurn=false){")
replace("selection:{driverId:'codex-app-server',profileId,tier:'ask'}});", "selection:{driverId:'codex-app-server',profileId,tier:'ask',...(pendingTurn?{model:'sample',effort:'high'}:{})}});")
replace("    store.dispatchTurn(accepted.turn.turn_id,runId);store.startTurn(accepted.turn.turn_id,'fixture-native-turn');", "    if(!pendingTurn){store.dispatchTurn(accepted.turn.turn_id,runId);store.startTurn(accepted.turn.turn_id,'fixture-native-turn');}")
replace("  function childFor(attemptId:string,member:Member,previous?:Child):Child{", "  function childFor(attemptId:string,member:Member,previous?:Child,pendingTurn=false):Child{")
replace("      const live=f.live(member,'profile',f.actor.taskId);", "      const live=f.live(member,'profile',f.actor.taskId,pendingTurn);")
replace("const child=f.childFor(downstream.id,f.tester),originalEvent=JSON.parse(String(f.db.prepare(\"SELECT payload_json FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?\").pluck().get(downstream.id)));", "const child=f.childFor(downstream.id,f.tester,undefined,true),originalEvent=JSON.parse(String(f.db.prepare(\"SELECT payload_json FROM bot_work_events WHERE kind='native-dispatch-intent' AND causation_id=?\").pluck().get(downstream.id)));")
replace("    const resource=new M14BotResourceAuthority(f.store,new DirectoryQueue(f.store),{\n      inspect:()=>({ready:true,proof:{kind:'isolated-worktree',id:'fixture-verified-scope'", "    const queue=new DirectoryQueue(f.store);\n    const resource=new M14BotResourceAuthority(f.store,queue,{\n      inspect:()=>({ready:true,proof:{kind:'isolated-worktree',id:'fixture-verified-scope'")
replace("    expect(git(f.dir,'rev-parse','HEAD')).toBe(verifiedSha);expect(git(candidate.root,'rev-parse','HEAD')).toBe(verifiedSha);", """    expect(git(f.dir,'rev-parse','HEAD')).toBe(verifiedSha);expect(git(candidate.root,'rev-parse','HEAD')).toBe(verifiedSha);
    const budget=new BotBudgetService(f.works);
    const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-only',resource);
    const claim=admissions.tryClaim(child.taskId,child.turnId);
    expect(claim.granted,JSON.stringify(claim.admission)).toBe(true);
    const countIssues=()=>f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized' AND json_extract(payload_json,'$.actualTurnId')=?").pluck().get(child.turnId);
    const persisted=()=>f.db.prepare('SELECT a.run_id AS runId,b.state AS budget FROM bot_admissions a JOIN bot_budget_operations b ON b.id=a.budget_operation_id WHERE a.turn_id=?').get(child.turnId);
    git(f.dir,'update-ref','refs/heads/main',originalBase,verifiedSha);
    expect(()=>admissions.beforeNativeIssue(child.taskId,child.turnId,child.runId,{model:'sample',effort:'high',tier:'ask'})).toThrow('原生动作前已变化');
    expect([persisted(),countIssues()]).toEqual([{runId:null,budget:'reserved'},0]);
    git(f.dir,'update-ref','refs/heads/main',verifiedSha,originalBase);
    expect(admissions.beforeNativeIssue(child.taskId,child.turnId,child.runId,{model:'sample',effort:'high',tier:'ask'})).toBe(true);
    expect([persisted(),countIssues()]).toEqual([{runId:child.runId,budget:'issued'},1]);
    git(f.dir,'update-ref','refs/heads/main',originalBase,verifiedSha);
    expect(admissions.currentEffect(child.taskId,child.turnId,child.runId)).toBe(true);
    expect([persisted(),countIssues()]).toEqual([{runId:child.runId,budget:'issued'},1]);
    git(f.dir,'update-ref','refs/heads/main',verifiedSha,originalBase);""")
(p/'a038-admission-issued.private.test.ts').write_text(s)
