from pathlib import Path
root=Path(__file__).resolve().parent
fixture=(root/'receipt-regression.ts').read_text()
fixture=fixture.replace("native author provenance gate on a physical scoped Git candidate',()=>{","native author provenance gate on a physical scoped Git candidate',async()=>{",1)
start=fixture.index("    const base=git(f.dir,'rev-parse','HEAD'),tree")
end=fixture.index("    writeFileSync(join(tree,'local.txt'),'new bytes",start)
fixture=fixture[:start]+"""    const base=git(f.dir,'rev-parse','HEAD'),home=join(f.root,'isolated-home');
    mkdirSync(home);
    const workspaces=new GitWorkspaces({store:f.store,home});
    const created=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,
      projectName:'Private fixture',title:'author evidence',cwd:f.dir,baseCommit:base,expectedRoot:f.dir,expectedBranch:'main'});
    if(!created)throw Error('product did not create physical checkout');
    const tree=created.cwd,workspaceId=created.workspace.workspace_id;
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
    const registration=f.db.prepare("SELECT intent_id,state,result_json FROM agent_intents WHERE action='worktree_add' AND json_extract(result_json,'$.workspaceId')=?")
      .get(workspaceId) as {intent_id:string,state:string,result_json:string};
    expect(registration.state).toBe('done');
    expect(JSON.parse(registration.result_json)).toMatchObject({childTaskId:child.taskId,physicalCheckout:{
      checkout:{path:tree},repo:{path:f.dir}}});
"""+fixture[end:]
old='bindingId:actor.nativeBindingId,attemptId:row.id,workspaceId,base,head,'
assert fixture.count(old)==1
fixture=fixture.replace(old,'bindingId:actor.nativeBindingId,attemptId:row.id,workspaceId,base,head,checkoutIntentId:registration.intent_id,\n      checkoutPhysical:JSON.parse(registration.result_json).physicalCheckout,')
(root/'registered-regression.ts').write_text(fixture)
frozen=Path('/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f/build-source')
relative='src/main/core/bots/plan-service.test.ts'
text=(frozen/relative).read_text()
needle="  it.each(['interrupted','canceled'] as const)('A040: targeted rework"
assert text.count(needle)==1
(root/'source'/relative).write_text(text.replace(needle,fixture+'\n'+needle))
