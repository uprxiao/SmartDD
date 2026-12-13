from hashlib import sha256
from pathlib import Path

root=Path(__file__).resolve().parent
old=Path('/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96')
raw=(old/'owner-a76-c1.mjs').read_bytes()
assert sha256(raw).hexdigest()=='611619c1b6c83eea183e4ba109db73058cf7a8f1042473afd3ae641709a77279'
s=raw.decode()

def segment(start,end):
 i=s.index(start); j=s.index(end,i+1)
 return s[i:j]
imports=segment("import assert","const root=dirname")
imports=imports.replace("import {observeProjectFiles,offlineFileExpressions} from './c1-files.mjs';\n",'')
imports=imports.replace("verifyC1Teams,compareOrdinaryBaseline,c1OfflineControls","verifyC1Teams,compareOrdinaryBaseline")
imports=imports.replace("assertActualSoftwarePlan,offlineControls,assertPrivatePath","assertActualSoftwarePlan")
imports=imports.replace("assertFinalStablePoint,expression,locate,stableHoverPoint","assertFinalStablePoint,expression,locate,stableHoverPoint")
imports+="import {planningBranch,supplement,visiblePlanningSummary} from './resume-prepare.mjs';\n"
defs=segment("const group=","const scenario=")+segment("const readMethods=","const sameSet=")
defs=defs.replace("['agentSupport.status'","['botPlans.history','agentSupport.status'")
common=segment("let app","async function qualifyInCurrentApp")
common=common[:common.index("async function qualifyInCurrentApp")] if "async function qualifyInCurrentApp" in common else common
boot=segment("async function launch(){","const projectName=")
boot=boot.replace("dataIdentity=identity(dbFile);","""dataIdentity=identity(dbFile);
  assert.deepEqual(dataIdentity,retained.databaseIdentity);
  assert.notEqual(owner.pid,retained.oldOwner.pid);
  assert.notEqual(owner.startedAt,retained.oldOwner.startedAt);""")
history=segment("const taskRow=","async function transfer(")
history=history[:history.index("async function ordinaryTask(")]+history[history.index("async function captureUntouchedO2("):]
history=history.replace("const originalInput=", "const unusedOriginalInput=")
i=history.index("const unusedOriginalInput="); j=history.index("const attemptRows=",i); history=history[:i]+history[j:]
complete=segment("async function complete(config,original,work){","\ntry{\n  await launch();")
complete=complete.replace("async function complete(config,original,work){","async function complete(config,original,work,preparation){")
i=complete.index("  reserve('confirm'"); j=complete.index("  const planning=()=>",i)
complete=complete[:i]+"""  const confirmed=await get();
  assert.deepEqual([confirmed.state,confirmed.confirmation.id,confirmed.confirmation.revisionId,confirmed.confirmation.requirementDigest,confirmed.run],
    ['confirmed',retained.work.confirmation_id,draft.requirement.id,draft.requirement.digest,null]);
"""+complete[j:]
i=complete.index("    assert(rows.length<=6);"); j=complete.index("    const [ready]",i)
complete=complete[:i]+"""    assert.equal(status.taskId,original.taskId);
    assert(rows.every((row,index)=>row.ordinal===index+1&&row.source_task_id===original.taskId&&row.source_turn_id===preparation.turnId));
    assert.equal(current.source_turn_id,preparation.turnId);
"""+complete[j:]
complete=complete.replace("['completed','system',config.team.leadInstanceId]","['completed','user',config.team.leadInstanceId]")
complete=complete.replace("  assert(proposal.ready.nativeTurn);","  assert.equal(proposal.ready.nativeTurn,preparation.nativeTurnId);")
complete=complete.replace("nativeTurnId:proposal.ready.nativeTurn,sourceKind:'system'","nativeTurnId:proposal.ready.nativeTurn,sourceKind:'user'")
complete=complete.replace("config.author.id","retained.team.members.A.id").replace("config.reviewer.id","retained.team.members.B.id")
complete=complete.replace("  const [storedPrepare]=prepareRows;","  const [storedPrepare]=prepareRows;")
complete=complete.replace("  milestone('same-task-origin-formal-accepted'", """  const acceptedActor=dbRead(`SELECT id,task_id,instance_id,phase FROM bot_work_actor_bindings
    WHERE work_run_id='${runId}' AND node_key IS NULL AND state='active'`);
  assert.deepEqual(acceptedActor,[{id:retained.actor.id,task_id:original.taskId,instance_id:retained.actor.instance_id,phase:'accepted'}]);
  save('same-original-lead-adopted',acceptedActor,'wx');
  milestone('same-task-origin-formal-accepted'""")
complete=complete.replace("actual independent author software attempt receipt',450000","actual independent author software attempt receipt',650000")
complete=complete.replace("  return {scope,runId};","  return {scope,runId,author,artifact:{ref:artifact.ref,git:artifact.gitProof},verifiedReport};")

header=(root/'owner-header.inc').read_text()
body=(root/'owner-resume.inc').read_text()
end=(root/'owner-end.inc').read_text()
out=imports+header+defs+common+boot+history+complete+body+end
out=out.replace("i356-","i365-")
(root/'owner-cold-a76.mjs').write_text(out)
