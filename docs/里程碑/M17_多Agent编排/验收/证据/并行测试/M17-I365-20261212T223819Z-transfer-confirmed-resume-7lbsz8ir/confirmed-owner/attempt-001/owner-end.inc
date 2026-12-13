
assertProjectUnchanged(retained.git.clarified,projectIdentity(projectDir));
assertProjectUnchanged(retained.git.O2,projectIdentity(p2));
if(phase==='--offline'){
  const {testControls}=await import('./offline-controls.mjs');
  const verified=await testControls({root,retained,source,build,sourceProof,
    expressions:[expression(locate,{selector:messages+' button',text:'回复当前工作'}),expression(visiblePlanningSummary,planPane),
      expression(pieces.app,'example-target'),expression(pieces.quit,{pid:1,exe:'/control/bin',userData:'/control/data',target:'offline',url:'file:///control'}),
      expression(pieces.active,'textarea'),expression(pieces.options,'select','计划'),expression(pieces.text,planPane)],
    gates:{wrongPackageInputsRejected:packageNegatives(),cliProfilePathControl:rejectUnapprovedCli()}});
  console.log(JSON.stringify(verified,null,2));process.exit(0);
}
assert(process.platform==='darwin'&&process.arch==='arm64');
process.umask(0o077);
const allowedEnv=new Set(['PATH','LANG','LC_ALL','LC_CTYPE','TZ','TERM','PWD','SHLVL','_','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))assert(allowedEnv.has(key),'launch with exactly the documented clean environment');
delete process.env.__CF_USER_TEXT_ENCODING;
assert(!Object.hasOwn(process.env,'__CF_USER_TEXT_ENCODING'));
assert.equal(nativeIdentity(retained.oldOwner.pid).state,'stopped');
for(const n of retained.closure.stoppedNative)assert.equal(nativeIdentity(n.pid).state,'stopped');
const once=join(root,'cold-resume-attempt.json');
assert(!existsSync(once),'original unlock attempt must not be replayed; inspect actual retained evidence');
const run=mkdtempSync(join(root,'cold-run.'));
assert.equal(realpathSync(run),run);
for(const name of ['evidence','tmp','cache'])mkdirSync(join(run,name),{mode:0o700});
({evidence,tmp,cache}=Object.fromEntries(['evidence','tmp','cache'].map(n=>[n,join(run,n)])));
cli=approvedCliPath();home=cli;
result={caseId:'M17-A004/M18-B025',scope:retained.scope,expectedOriginalDbSha:retained.databaseSha256,build,runtime,run,
  formalComplete:false,stage:'starting',inputs:[],screens:[],steps:[],startedAt:new Date().toISOString()};
writeFileSync(once,JSON.stringify({run,dbFile,sha:retained.databaseSha256,scope:retained.scope})+'\n',{flag:'wx',mode:0o600});
keep();
({openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href));
try{
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{stdio:'pipe',timeout:30000});
  await launch();
  await currentQualifications();
  const roles=await retainedRoles(),original=retained.ordinary.O1,o2=retained.ordinary.O2;
  const config={...retained.team.p1,path:projectDir,team:roles.team,author:retained.team.members.A,reviewer:retained.team.members.B};
  const control={...retained.team.p2,path:p2,directoryId:o2.directoryId,team:roles.other};
  const work=await openOriginAndSupplement(config);
  const final=await complete(config,original,work,work.preparation);
  await click({selector:navHome});
  await click({selector:taskRow(o2.taskId)});
  await visibleOrdinaryHistory(o2);
  const unchanged=await captureUntouchedO2(control,o2,true);
  compareOrdinaryBaseline(retained.o2Before,unchanged);
  const after=projectIdentity(p2);
  assertProjectUnchanged(retained.git.O2,after);
  assert.deepEqual(await inspect('botTeams.team',retained.team.p2),roles.other);
  await retainedRoles();
  const evidenceSummary={originalO2:o2.taskId,before:retained.o2Before,after:unchanged,git:after,originalFileReceipts:retained.originalFiles,
    workId:final.scope.workId,runId:final.runId};
  save('08-distinct-C1-control-task-team-files-remain-on-same-identity',evidenceSummary,'wx');
  await shot('08-original-other-ordinary-task-still-editable');
  result.outcome='Task-origin formally accepted, original author and both entries observed, C1 original O2 retained';keep();
  result.review=await separatelyObserveReview(final);keep();
}catch(error){
  result.error={message:error.message,stack:error.stack};
  result.outcome??='The original preserved work stopped at a concrete criterion';
  process.exitCode=1;keep();
  if(app&&owner&&target)try{await shot('exact-stopped-cold-view');}catch{}
}finally{
  try{
    await closeOwner([]);
    if(result.cleanup?.exit?.code===0){
      assert(!['-wal','-shm','-journal'].some(s=>existsSync(dbFile+s)));
      assert.deepEqual(identity(dbFile),retained.databaseIdentity);
      const quick=JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','file:'+dbFile+'?mode=ro&immutable=1','PRAGMA quick_check'],
        {encoding:'utf8',timeout:4000}));
      assert.deepEqual(quick,[{quick_check:'ok'}]);
      save('normal-exit-same-original-database',{build,dbFile,sha256:sha(dbFile),identity:dataIdentity,quick,cleanup:result.cleanup},'wx');
    }
  }catch(error){result.cleanupError=String(error);process.exitCode=1;keep();}
  result.finishedAt=new Date().toISOString();keep();
}
