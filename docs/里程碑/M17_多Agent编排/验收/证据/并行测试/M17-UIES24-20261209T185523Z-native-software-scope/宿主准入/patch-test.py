from pathlib import Path
import sys

source = Path(sys.argv[1])
codex = source / 'src/main/core/agent/drivers/codex-app-server.test.ts'
content = codex.read_text()
marker = "  it('closes automatic account app/connector discovery at managed process launch without changing ordinary read-only startup'"
comparison = """  it('A027-A103 exact managed Codex bridge accepts only the read-only launch contract',async()=>{
    const exact=await options();
    const optionsForWrite={...exact,readOnly:false};
    const denied=setup();
    try{
      await expect(denied.inst.open(optionsForWrite)).rejects.toThrow('受管专用工具目录合同未核');
      expect(denied.spawned()).toBeUndefined();
      expect(denied.server.calls('initialize')).toHaveLength(0);
      expect(denied.server.calls('thread/start')).toHaveLength(0);
      expect(denied.server.calls('turn/start')).toHaveLength(0);
    }finally{await denied.inst.close();}
    const permitted=setup((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'thr-1'},model:'fixture-exact',reasoningEffort:'high'});return true;}
      if(m.method==='mcpServerStatus/list'){s.reply(m.id,{data:[row()],nextCursor:null});return true;}
      return false;
    });
    try{
      await expect(permitted.inst.open(exact)).resolves.toMatchObject({nativeId:'thr-1'});
      expect(permitted.server.calls('thread/start')[0].params).toMatchObject({sandbox:'read-only',approvalPolicy:'never'});
      expect(permitted.events).toContainEqual(expect.objectContaining({type:'native',name:'host/managed-codex-mcp-catalog',
        payload:expect.objectContaining({phase:'open',qualification:'not-established'})}));
      expect(permitted.server.calls('turn/start')).toHaveLength(0);
    }finally{await permitted.inst.close();}
  });
"""
assert content.count(marker) == 1
codex.write_text(content.replace(marker, comparison + marker))

profile = source / 'src/main/core/bots/native-profile-qualification.test.ts'
content = profile.read_text()
marker = "    expect(verifyIssue(target,spec,reopened.runId)).toBe(true);\n"
additional = """    run.readOnly=false;
    expect(f.service.currentHostOnlyRun(target,spec,run.taskId,reopened.runId)).toBeNull();
    expect(verifyIssue(target,spec,reopened.runId)).toBe(false);
    run.readOnly=true;
    expect(verifyIssue(target,spec,reopened.runId)).toBe(true);
"""
assert content.count(marker) == 1
profile.write_text(content.replace(marker, marker + additional))
