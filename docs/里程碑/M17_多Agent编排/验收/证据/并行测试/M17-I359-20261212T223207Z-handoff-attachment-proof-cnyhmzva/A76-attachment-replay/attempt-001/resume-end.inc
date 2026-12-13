const retained=verifyRetained();
if(phase==='--offline'){
  const checks=await import('./controls.mjs');
  await checks.offline({retained,source,expressions:[locate,...historyDomChecks,pieces.app,pieces.quit,pieces.active,pieces.options,pieces.text]});
  process.exit(0);
}
assert(process.platform==='darwin'&&process.arch==='arm64');
process.umask(0o077);
const acceptedEnvironment=new Set(['PATH','LANG','LC_ALL','LC_CTYPE','TERM','PWD','SHLVL','_','__CF_USER_TEXT_ENCODING']);
for(const key of Object.keys(process.env))assert(acceptedEnvironment.has(key),'Pass only the documented clean environment');
delete process.env.__CF_USER_TEXT_ENCODING;
assert(!Object.hasOwn(process.env,'__CF_USER_TEXT_ENCODING'));
const mark=join(root,'cold-start-attempt.json');
assert(!existsSync(mark),'One attempt only; query preserved receipts on any failure');
assert.equal(nativeIdentity(retained.previousOwner.pid).state,'stopped','old exact owner must be exited');
cli=cliString(approvedCli);
home=cli;
runtime=retainedRuntime;
userData=retainedUserData;
dbFile=retainedDatabase();
const evidenceRoot=mkdtempSync(join(root,'cold-run.'));
({tmp,cache,evidence}=Object.fromEntries(['tmp','cache','evidence'].map(name=>[name,join(evidenceRoot,name)])));
for(const path of [tmp,cache,evidence])mkdirSync(path,{mode:0o700});
const fixture=retainedFixture();
result={scope:'same IE354 original Work cold resume of A085 and A026',build,runtime,
  sourceClosedSHA:databaseSha,fixture,inputs:[],steps:[],screens:[],startedAt:new Date().toISOString(),status:'running'};
writeFileSync(mark,JSON.stringify({runtime,evidenceRoot,build,sourceClosedSHA:databaseSha})+'\n',{flag:'wx',mode:0o600});
keep();
({openElectron,pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')).href));
try{
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{timeout:60000});
  await launch();
  const bound=await continueConfirmed(retained);
  result.bound=bound;keep();
  result.outcomes=await watch(bound);
  result.status='observed';
}catch(error){
  result.status='stopped';result.error=String(error.message);process.exitCode=1;keep();
  if(app&&owner&&target)try{await shot('stopped-at-original-step');}catch{}
}finally{
  try{
    await closeOwner();
    if(result.cleanup?.exit?.code===0){
      const [integrity]=dbRead('PRAGMA quick_check',true);
      assert.equal(integrity.quick_check,'ok');
      const closed={build,runtime,userData,dbFile,databaseSha256:sha(dbFile),dataIdentity,cleanup:result.cleanup,
        fixtureUnchanged:retainedFixture(),bound:result.bound??null,activity:dbRead(queries.activity,true)[0]};
      assert.deepEqual(closed.fixtureUnchanged,fixture);
      save('actual-cold-normal-closure',closed,'wx');
      result.normalClosure=join(evidence,'actual-cold-normal-closure.json');
      result.normalClosureSha256=sha(result.normalClosure);
    }
  }catch(error){result.cleanupError=String(error.message);process.exitCode=1;}
  result.finishedAt=new Date().toISOString();keep();
}
