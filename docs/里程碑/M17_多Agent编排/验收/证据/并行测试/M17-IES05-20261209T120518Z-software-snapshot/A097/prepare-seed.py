from pathlib import Path
s=Path("evidence/original-a097-i.test.ts").read_text()
s=s.replace("import { chmodSync,","import { cpSync,chmodSync,")
s=s.replace("  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);","""  const isolated=realpathSync(process.env.WILLYOU_A097_E_ROOT!);
  expect(isolated).toBe('/private/tmp/willyou-a097-plan-e.BAsTCthI');
  const root=join(isolated,'fixture-data');
  expect(existsSync(root)).toBe(false);
  mkdirSync(root,{mode:0o700});""",1)
s=s.replace("it('A097 independent I: rejected revision and original refusal remain while another Work seals, then repaired graph respects the exact ruled input',()=>{","""it('A097 private App seed: rejected plan and original refusal, then isolated repaired and independent graphs',async()=>{""")
anchor="  expect(rejectionReceipt).toBeTruthy();"
insert=Path("export-snapshot.ts").read_text()
assert s.count(anchor)==1
s=s.replace(anchor,anchor+"\n"+insert)
anchor="  const author=f.reserve('one'),authorChild=f.childFor(author.id,f.author);"
assert s.count(anchor)==1
s=s.replace(anchor,"""  await exportSnapshot('repaired',{current:f.checked,runId:f.runId,side:{projectId:sideScope.projectId,title:sideWork.requirement.title,
    teamName:sideTeam.name,teamId:sideTeam.id,workId:sideWork.id,runId:sideRunId,plan:side,
    node:{name:'one',goal:sideTask.goal},launch:sideAccepted},rules:revision.ruleRevision.id,
    fixedNodes:f.checked.document!.entries.map(n=>({id:n.id,goal:n.goal,dependencies:n.dependsOn.map(x=>x.itemId)}))});

"""+anchor)
Path("source/src/main/core/bots/a097-app-plan-seed.private.test.ts").write_text(s)
