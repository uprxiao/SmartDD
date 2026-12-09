
it('A087 three remaining actual private child interruption/restart cuts using the original sealed artifact submission key',async()=>{
  const D=realpathSync(process.env.WY_A087_REMAINING!);
  const evidence=join(D,'evidence'),require=(await import('node:module')).createRequire(import.meta.url),{spawn}=await import('node:child_process'),{setTimeout:delay}=await import('node:timers/promises');
  const f=executionFixture({withReview:false});f.db.pragma('journal_mode=WAL');f.db.pragma('busy_timeout=5000');
  const a=f.reserve('one'),child=f.childFor(a.id,f.author),owner=f.repo.owner(f.work.id),scope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
  const input={attemptId:a.id,clientRequestId:'exact-original-A087-cut-artifact',outputKey:'out',sections:f.sections('generic'),gitCandidate:null};
  const originalPath=(ref:{id:string})=>join(f.root,'work-content','objects',botCanonicalDigest(owner),ref.id);
  const bundle=join(evidence,'a087-worker.cjs'),esbuild=(await import('node:module')).createRequire(require.resolve('vite/package.json'))('esbuild');
  esbuild.buildSync({entryPoints:[join(D,'a087-worker.ts')],bundle:true,platform:'node',format:'cjs',outfile:bundle,alias:{'@shared':join(D,'source','src','shared'),'@main':join(D,'source','src','main')},external:['electron','better-sqlite3']});
  const runtime=require('electron'),commands:unknown[]=[],observations:Record<string,unknown>={},owned:ReturnType<typeof spawn>[]=[];
  const sha=(x:Buffer)=>require('node:crypto').createHash('sha256').update(x).digest('hex');
  const count=()=>['bot_work_runs','bot_artifact_versions','bot_execution_attempts','agent_tasks','capability_runs'].map(t=>Number(f.db.prepare('SELECT count(*) FROM '+t).pluck().get()));
  const base=count(),requirementBytes=f.content.read(owner,'requirement',f.work.requirement.content);
  const context={root:f.root,db:join(f.root,'state.sqlite'),databaseModule:require.resolve('better-sqlite3'),owner,scope,runId:f.runId,source:f.source(child),input,requirement:f.work.requirement};
  async function run(mode:string,tag:string,extra:Record<string,unknown>={},interruption=false){
    const marker=join(evidence,tag+'-marker.json'),argument=join(evidence,tag+'-input.json');writeFileSync(argument,JSON.stringify({...context,...extra,marker},null,2));
    const p=spawn(runtime,[bundle,mode,argument],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});owned.push(p);
    let stdout='',stderr='';p.stdout!.on('data',b=>stdout+=b);p.stderr!.on('data',b=>stderr+=b);
    const ended=new Promise<{code:number|null;signal:string|null;error?:string}>(done=>{p.once('error',e=>done({code:null,signal:null,error:String(e)}));p.once('close',(code,signal)=>done({code,signal}));}).then(v=>{commands.push({mode,tag,pid:p.pid,args:[runtime,bundle,mode,argument],...v,stdout,stderr});writeFileSync(join(evidence,'child-commands.json'),JSON.stringify(commands,null,2));return v;});
    try{
      const deadline=Date.now()+9000;while(!existsSync(marker)&&p.exitCode===null&&p.signalCode===null&&Date.now()<deadline)await delay(25);
      expect(existsSync(marker)).toBe(true);const result=JSON.parse(readFileSync(marker,'utf8'));
      expect(result.pid).toBe(p.pid);
      if(interruption){
        if(mode==='materialized-unregistered'){
          const v=result.prepared;expect(f.db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(v.operationId)).toBe('prepared');
          expect(f.db.prepare('SELECT count(*) FROM bot_content_objects WHERE operation_id=?').pluck().get(v.operationId)).toBe(0);
          expect(sha(readFileSync(result.name))).toBe(v.objects[0].ref.digest);expect(count()).toEqual(base);
          expect(()=>f.content.read(owner,'artifact',v.objects[0].ref)).toThrow('提交');
        }else{
          expect(f.repo.exact(f.runId,result.ref).ref).toEqual(result.ref);expect(sha(readFileSync(result.name))).toBe(result.ref.digest);
          expect(count()).toEqual([base[0],1,...base.slice(2)]);
        }
        expect(p.kill('SIGKILL')).toBe(true);
        expect(await ended).toEqual({code:null,signal:'SIGKILL'});
      }else expect(await ended).toEqual({code:0,signal:null});
      observations[tag]=result;return result;
    }catch(error){if(p.exitCode===null&&p.signalCode===null)p.kill('SIGKILL');await ended;throw error;}
  }
  try{
    observations.baseline={work:f.work.id,run:f.runId,initialCount:base,originalRequirementSha:sha(requirementBytes)};
    const materialized=await run('materialized-unregistered','01-cut-final-bytes',{},true);
    await run('inspect-unregistered','02-new-process-unknown',{prepared:materialized.prepared});
    expect(existsSync(materialized.name)).toBe(true);expect(f.content.unsettled().some(v=>v.id===materialized.prepared.operationId)).toBe(true);
    f.content.abort(materialized.prepared.operationId);
    expect(existsSync(materialized.name)).toBe(false);expect(f.db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(materialized.prepared.operationId)).toBe('aborted');
    expect(f.content.recoverAborted(['work']).every(v=>v.removed===0)).toBe(true);expect(count()).toEqual(base);
    const lost=await run('committed-reply-lost','03-cut-committed-response',{},true);
    await run('replay','04-new-process-exact-key',{exactRef:lost.ref});
    const original=originalPath(lost.content),moved=original+'.fixture-removed';expect(original).toBe(lost.name);
    renameSync(original,moved);
    try{await run('missing-registered','05-new-process-missing-original',{exactRef:lost.ref,originalPath:original});}
    finally{renameSync(moved,original);}
    const replay=await run('replay','06-new-process-restored-original',{exactRef:lost.ref});
    expect(replay.ref).toEqual(lost.ref);expect(count()).toEqual([base[0],1,...base.slice(2)]);
    expect(f.content.read(owner,'requirement',f.work.requirement.content)).toEqual(requirementBytes);
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
    observations.final={sameArtifact:lost.ref,finalCount:count(),originalRequirementSha:sha(requirementBytes),twoActualOwnedSIGKILL:true,fourNormalRestarts:true,untouchedOtherData:true};
  }finally{
    for(const p of owned)if(p.exitCode===null&&p.signalCode===null)p.kill('SIGKILL');
    writeFileSync(join(evidence,'observations.json'),JSON.stringify(observations,null,2));
  }
},45000);
