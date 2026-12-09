  it('A042/A105/B080: raw nonzero and zero exits stay separate from all business gates, retained completeness and original scope',()=>{
    const f=executionFixture({withReview:false}),a=f.reserve('one'),child=f.childFor(a.id,f.author);
    const artifact=f.publish(a.id,child),actor=f.actors.resolve(f.source(child)),actualStore=new AgentStore(f.db,{artifactDir:join(f.root,'native-receipts')});
    const projector=new TimelineProjector('codex-app-server',Date.now,true,true),authority=new M14EvidenceAuthority(actualStore),
      evidence=new BotEvidenceService(f.attempts,f.repo,composeM14Evidence(authority,{resolve:()=>{throw Error('semantic source unavailable');}}));
    const operation=(name:string,exitCode:number,output:string,more:Record<string,unknown>={},retainedFlags:Record<string,unknown>={})=>{
      const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:name,
        payload:{id:name,type:'commandExecution',command:'ordinary fixture test',cwd:f.dir,status:'completed',exitCode,aggregatedOutput:output,...more}});
      return 'm14-item:'+actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:{...item.payload,...retainedFlags},terminalState:item.terminal});
    };
    const large=operation('native-red',17,'x'.repeat(1100000)+'EXACT FINAL BYTE MARKER'),good=operation('native-green',0,'actual exit 0'),incomplete=operation('native-truncated',0,'partial',{outputTruncated:true}),streamPartial=operation('native-stream-partial',0,'partial stream',{}, {streamPartial:true});
    // streamPartial is a persisted host stream marker, not a field in the
    // Codex item.completed protocol. Keep the contradictory original native
    // success marker, and verify that retained incompleteness wins.
    expect(JSON.parse(actualStore.readItemBody(child.taskId,streamPartial.slice('m14-item:'.length))!.text)).toMatchObject({streamPartial:true,nativeReceipt:{complete:true}});
    const catalogue=evidence.originalOperations(actor);
    expect(catalogue.entries.map(r=>r.operationRef)).toEqual([streamPartial,incomplete,good,large]);
    const negative=evidence.register(f.source(child),{attemptId:a.id,operationRef:large});
    const positive=evidence.register(f.source(child),{attemptId:a.id,operationRef:good});
    const partial=evidence.register(f.source(child),{attemptId:a.id,operationRef:incomplete});
    const stream=evidence.register(f.source(child),{attemptId:a.id,operationRef:streamPartial});
    expect(negative.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'fail',target:null}]});
    expect(positive.proof).toMatchObject({fullOutput:{complete:true},observations:[{kind:'other',status:'pass',target:null}]});
    expect(partial.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
    expect(stream.proof).toMatchObject({fullOutput:{complete:false},observations:[{kind:'other',status:'unknown',target:null}]});
    expect(evidence.currentEvidence(f.runId,positive.id)).toEqual(positive);
    expect(evidence.register(f.source(child),{attemptId:a.id,operationRef:good}).id).toBe(positive.id);
    expect(()=>authority.resolve({...actor,turnId:randomUUID()},f.attempts.row(a.id),good)).toThrow();
    expect(()=>authority.resolve({...actor,memberId:f.reviewer.id},f.attempts.row(a.id),good)).toThrow('成员');
    const missing=join(f.root,'native-receipts',child.taskId,large.slice('m14-item:'.length)+'.r1.json');
    expect(JSON.parse(actualStore.readItemBody(child.taskId,large.slice('m14-item:'.length))!.text).output).toContain('EXACT FINAL BYTE MARKER');
    const bytes=actualStore.readItemBody(child.taskId,large.slice('m14-item:'.length))!.text;
    writeFileSync(missing,bytes.replace('EXACT FINAL BYTE MARKER','DIFFERENT ORIGINAL BODY'));
    expect(()=>evidence.currentEvidence(f.runId,negative.id)).toThrow('原件');
    writeFileSync(missing,bytes);
    expect(evidence.currentEvidence(f.runId,negative.id)).toEqual(negative);
    // A final prose/successful transport cannot supply the validation key
    // required by the contract, or any professional dimension/target.
    actualStore.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,nativeKey:child.bindingId+':1:plain',type:'assistant_message',payload:{text:'everything passed'},terminalState:'completed'});
    f.store.endTurn(child.turnId,'completed');f.attempts.settleTerminal(a.id);
    expect(f.quality.nodeGate(f.runId,'one').status).not.toBe('PASS');
    expect(artifact.ref).toBeDefined();
  });