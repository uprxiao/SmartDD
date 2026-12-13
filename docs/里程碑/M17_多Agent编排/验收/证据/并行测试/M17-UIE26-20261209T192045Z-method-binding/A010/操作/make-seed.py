from pathlib import Path

root = Path(__file__).resolve().parent
source = (root/'input.original.ts').read_text()
source = source.replace('/private/tmp/willyou-a054-e.oEiSaBgn', str(root))
source = source.replace('WILLYOU_A054_E_ROOT', 'WILLYOU_A010_ROOT').replace('WILLYOU_A054_I_EVIDENCE','WILLYOU_A010_EVIDENCE')
source = source.replace("VALUES('project','A',1,2),('other','B',1,2)","VALUES('project','A010 Iso Project A',1,2),('other','A010 Iso Project B',1,2)")
source = source.replace("name:'Team'", "name:'A010 Team A'").replace("name:'Other team'", "name:'A010 Team B'")
source = source.replace("title:'Structured acceptance'", "title:'A010 W1 accepted original work'")
source = source.replace("const two=sibling('sibling-two'),three=sibling('sibling-three');", "const two=sibling('A010 W2 distinct accepted work'),three=sibling('A010 closed control, not a scenario Work');")
source = source.replace("it('A054 observes physical drain, same-A FIFO across three accepted Work, and independent failure before same-task rework'", "it('A010 controlled production record graph, genuinely local physical carriers, independent work scope for App preparation'")
source = source.replace("  const actor=live(leader);", '''  const note=(w:typeof work,key:string)=>{
    const noIssue=()=>{throw Error('Seed note cannot initiate executor');};
    const prep=new BotPreparationService({store,works,teams,actors,tasks:{kick:noIssue} as unknown as AgentTaskService});
    const groups=new BotGroupService(works,teams,store,prep);
    const t=w.projectId===team.projectId?team:other,group={projectId:t.projectId,teamId:t.id,groupId:t.groupId};
    const text='A010 retained group note in '+key+' only.';
    const message=groups.send({...group,kind:'reply',workId:w.id,requestId:randomUUID(),text});
    expect(message).toMatchObject({workId:w.id,kind:'reply',state:'blocked',text});
    expect(groups.list({...group,workId:w.id}).items).toEqual([message]);
    return message;
  };
  const initialNote=note(work,'W1');
  const actor=live(leader);''')
source = source.replace("return {methodStore,root,dir,db,works,teams,team,other,leader,", "return {methodStore,root,dir,db,works,teams,team,other,initialNote,note,leader,")
source = source.replace("type ExistingWork={w:typeof f.work;runId:string;lead:{taskId:string;runId:string;turnId:string}};", "type ExistingWork={w:typeof f.work;runId:string;lead:{taskId:string;runId:string;turnId:string};note:ReturnType<typeof f.note>};")
source = source.replace("const one:ExistingWork={w:f.work,runId:f.runId,lead:", "const one:ExistingWork={w:f.work,runId:f.runId,note:f.initialNote,lead:")
source = source.replace("    const lead=f.live(f.leader);", "    const note=f.note(w,title.includes(' W2 ')?'W2':'closed control');\n    const lead=f.live(f.leader);")
source = source.replace("    return {w,runId,lead:source};", "    return {w,runId,lead:source,note};")
source = source.replace("const userData=realpathSync(join(exportRoot,'userData')),fixtureDb=join(userData,'smartdd.db');", """const userData=realpathSync(join(exportRoot,'userData')),fixtureDb=join(userData,'smartdd.db');
    const sideProject=join(f.root,'side-project');mkdirSync(sideProject,{mode:0o700});
    writeFileSync(join(sideProject,'marker.txt'),'A010 project B only\\n',{mode:0o600});
    writeFileSync(join(f.dir,'marker.txt'),'A010 project A only\\n',{mode:0o600});
    f.db.prepare("UPDATE project_dirs SET is_default=1 WHERE id='dir'").run();
    f.db.prepare('INSERT INTO project_dirs(id,project_id,path,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('b-dir','other',sideProject,1,1,2);
    const createFor=(team:typeof f.team,directoryId:string,title:string)=>f.works.createDraft({
      projectId:team.projectId,teamId:team.id,directoryId,clientRequestId:randomUUID(),origin:{kind:'group',groupId:team.groupId},
      requirement:{title,markdown:'Only '+title+'. Original private fixture scope.',workTypeId:null,
        acceptanceCriteria:[{id:'AC1',description:'Scope is confined to '+title}],attachments:[]}});
    const draft=createFor(f.team,'dir','A010 W3 original unconfirmed draft');
    const side=createFor(f.other,'b-dir','A010 WB independent project work');
    const rec=(w:typeof f.work,message:ReturnType<typeof f.note>)=>{
      const team=w.projectId===f.team.projectId?f.team:f.other,group={projectId:team.projectId,teamId:team.id,groupId:team.groupId};
      const text=message.text;
      expect(message).toMatchObject({workId:w.id,kind:'reply',state:'blocked'});
      return {...group,id:w.id,directoryId:w.directoryId,title:w.requirement.title,runId:w.run?.id??null,
        requirementId:w.requirement.id,requirementDigest:w.requirement.digest,state:w.state,runState:w.run?.state??null,message,text};
    };
    const scenario={W1:rec(f.works.getWork({...one.w,workId:one.w.id,origin:one.w.origin}),one.note),
      W2:rec(f.works.getWork({...two.w,workId:two.w.id,origin:two.w.origin}),two.note),W3:rec(draft,f.note(draft,'W3')),WB:rec(side,f.note(side,'WB'))};
    expect(new Set(Object.values(scenario).map(w=>w.message.id)).size).toBe(4);""")
source = source.replace("f.works.getWork({...one.w,workId:one.w.id,origin:one.w.origin})", "f.works.getWork({projectId:one.w.projectId,teamId:one.w.teamId,workId:one.w.id,origin:one.w.origin})")
source = source.replace("f.works.getWork({...two.w,workId:two.w.id,origin:two.w.origin})", "f.works.getWork({projectId:two.w.projectId,teamId:two.w.teamId,workId:two.w.id,origin:two.w.origin})")
source = source.replace("caseId:'M17-A054',db:fixtureDb", "caseId:'M17-A010',scenario,groupSide:f.other,projectSideRoot:sideProject,db:fixtureDb")
assert "const scenario=" in source and "caseId:'M17-A010',scenario" in source
(root/'source/src/main/core/bots/a010-focus-fixture.private.test.ts').write_text(source)
