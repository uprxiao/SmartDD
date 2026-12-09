import type Database from 'better-sqlite3';

export const projectTextCandidateKinds={intent:'project-text-candidate-intent',physical:'project-text-candidate-physical',done:'project-text-candidate-completed'} as const;
export const projectTextCandidateDependencies={state:'not-required',reason:'host-only bounded text candidate; no dependency or project command'} as const;

export function hasProjectTextCandidateClaim(facts:{linkedIntent:number;linkedReceipt:number;depsResult:string|null}){
  if(facts.linkedIntent!==0||facts.linkedReceipt!==0)return true;
  try{return facts.depsResult!=null&&JSON.parse(facts.depsResult)?.reason===projectTextCandidateDependencies.reason;}catch{return false;}
}

/** A retained host candidate is never an ordinary execution workspace.
 * A claim is a deny/routing signal only. The Bot proof authority separately
 * verifies the original accepted grant and completed physical receipt. */
export function isProjectTextCandidateRegistration(db:Database.Database,workspaceId:string){
  if(db.prepare("SELECT 1 FROM agent_intents WHERE intent_id=? AND action='child_result_commit'").get(workspaceId)||
    db.prepare('SELECT 1 FROM bot_work_events WHERE causation_id=? AND kind IN (?,?) LIMIT 1').get(workspaceId,projectTextCandidateKinds.physical,projectTextCandidateKinds.done))return true;
  const workspace=db.prepare('SELECT deps_result FROM agent_workspaces WHERE workspace_id=?').get(workspaceId) as {deps_result:string|null}|undefined;
  return hasProjectTextCandidateClaim({linkedIntent:0,linkedReceipt:0,depsResult:workspace?.deps_result??null});
}
