from pathlib import Path
p=Path("evidence/original-a054-i.test.ts")
s=p.read_text()
s=s.replace("import { chmodSync,","import { cpSync,chmodSync,")
old="  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);"
assert old in s
s=s.replace(old,"""  const testExport=realpathSync(process.env.WILLYOU_A054_E_ROOT!);
  expect(testExport).toBe('/private/tmp/willyou-a054-e.oEiSaBgn');
  const root=join(testExport,'fixture-data');
  expect(existsSync(root)).toBe(false);
  mkdirSync(root,{mode:0o700});""")
i=s.index("    writeFileSync(join(evidenceDir,'result.json'),JSON.stringify({\n")
s=s[:i]+"""    const exportRoot=realpathSync(process.env.WILLYOU_A054_E_ROOT!);
    expect(exportRoot).toBe('/private/tmp/willyou-a054-e.oEiSaBgn');
    expect(realpathSync(evidenceDir)).toBe(join(exportRoot,'evidence'));
    const userData=realpathSync(join(exportRoot,'userData')),fixtureDb=join(userData,'smartdd.db');
    expect(readdirSync(userData)).toEqual([]);
    // Close this controlled fixture's bookkeeping-only lead turns before exposing
    // the already completed worker observations to an actual App. These rows do
    // not certify native operation, provider execution or real result delivery.
    const leadSources=[one.lead,two.lead,three.lead];
    for(const lead of leadSources){f.store.endTurn(lead.turnId,'completed');f.store.finishRun(lead.runId,lead.taskId,'stopped',null);}
    const closedDelegations=f.db.prepare(`UPDATE agent_delegations SET delivery_state='delivered'
      WHERE parent_task_id IN (?,?,?) AND delivery_state IN ('queued','running','queued_for_parent')
      AND delegation_id IN (SELECT delegation_id FROM bot_execution_attempts WHERE work_run_id IN (?,?,?)
      GROUP BY delegation_id HAVING count(*)=sum(state='completed'))`).run(...leadSources.map(x=>x.taskId),one.runId,two.runId,three.runId);
    expect(closedDelegations.changes).toBe(4);
    expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM ai_providers").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM app_secrets").pluck().get()).toBe(0);
    cpSync(join(f.root,'work-content'),join(userData,'bot-work-content'),{recursive:true,errorOnExist:true,force:false});
    cpSync(join(f.root,'config-content'),join(userData,'bot-content'),{recursive:true,errorOnExist:true,force:false});
    await f.db.backup(fixtureDb);
    const backup=new Database(fixtureDb,{readonly:true,fileMustExist:true});
    try{
      expect(backup.pragma('integrity_check',{simple:true})).toBe('ok');
      expect(backup.pragma('foreign_key_check')).toEqual([]);
      expect(backup.prepare('SELECT count(*) FROM bot_execution_attempts').pluck().get()).toBe(5);
    }finally{backup.close();}
    const names=['original-author','sibling-two-author','independent-reviewer','sibling-three-author','rework-author'];
    const attempts=Object.fromEntries(all.map((x,i)=>{
      const row=f.attempts.row(x.attemptId);
      return [names[i],{workId:x.workId,workRunId:x.workRunId,nodeKey:row.node_key,memberId:x.memberId,label:x.ordinal,
        attemptId:x.attemptId,requestKey:row.request_key,taskId:x.taskId,runId:x.runId,turnId:x.turnId,bindingId:x.bindingId,
        delegationId:x.delegationId,agentAttemptId:x.agentAttemptId,admissionId:x.admissionId,queueId:x.queueId}];
    }));
    const sum=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
    writeFileSync(join(evidenceDir,'seed.json'),JSON.stringify({caseId:'M17-A054',db:fixtureDb,dbSha256:sum(fixtureDb),
      projectId:f.work.projectId,projectRoot:f.dir,teamId:f.team.id,teamName:f.team.name,authorId:f.author.id,
      works:[one,two,three].map(x=>({id:x.w.id,title:x.w.requirement.title,runId:x.runId})),attempts,priorVersion:aV1.ref,currentVersion:aV2.ref,
      originalSequence,review:{receiptId:decision.id,reviewerId:f.reviewer.id},fixtureOnlyClosure:{leadTurns:3,delegations:closedDelegations.changes},
      allPhysicalCarriersClosed:carriers.every(x=>x.close!==null&&x.close.code===0&&x.close.signal===null)
    },null,2)+'\\n',{mode:0o600});
""" + s[i:]
target=Path("source/src/main/core/bots/a054-real-app-seed.test.ts")
assert target.parent.is_dir()
assert not target.exists()
target.write_text(s)
