from pathlib import Path
r=Path(__file__).resolve().parent
s=(r/'reference/a004-driver.mjs').read_text().split('const group=')[0]
assert 'const group=' not in s
s=s.replace('willyou-a004-transfer.K1Pw6Ky6',r.name).replace('willyou-a004-transfer','willyou-a033-review').replace('a004-','a033-').replace('A004','A033')
s=s.replace("const home=join(root,'home'), cli=join(root,'cli'), userData=join(root,'userData'), tmp=join(root,'tmp');","""const kind=process.argv[3];
assert(['BLOCKED','FAIL'].includes(kind));
const privateRoot=join(root,kind);
const home=join(root,'home'),cli=join(root,'cli'),userData=join(privateRoot,'userData'),tmp=join(root,'tmp');""")
s=s.replace("join(evidence,'seed.json')","join(evidence,'seed-'+kind+'.json')")
s=s.replace("assert.equal(seed.root,root);assert.equal(seed.data,userData);assert.equal(realpathSync(seed.project),join(root,'project'));\nassert.equal(seed.endpoint,'http://127.0.0.1:1');assert.notEqual(seed.source.taskId,seed.control.taskId);","assert.equal(seed.root,privateRoot);assert.equal(seed.data,userData);assert.equal(realpathSync(seed.project),join(privateRoot,'project'));")
s=s.replace("const resume=['--resume-preflight','--resume'].includes(result.mode);\nconst save=()=>saveJSON(resume?'resume-result':'result',result);","const save=()=>saveJSON('result-'+kind,result);")
a=s.index('const inspect=');b=s.index('let app, owner',a)
s=s[:a]+"""const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py'),kind],{encoding:'utf8',timeout:12000}));
const preflight=inspect(), baselinePath=join(evidence,'preflight-'+kind+'.json');
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.quickCheck,'ok');assert.deepEqual(preflight.foreignKeyProblems,[]);
assert.equal(preflight.credentials+preflight.providers+preflight.activeRuns,0);
assert.equal(preflight.authors.length,1);
assert.equal(preflight.authors[0].id,seed.candidate.ref.versionId);
assert.equal(preflight.authors[0].current_version_id,seed.candidate.ref.versionId);
assert.equal(preflight.review.length,1);assert.equal(preflight.review[0].verdict,kind);
assert.equal(preflight.failureCycle.length,1);assert.equal(preflight.failureCycle[0].count,kind==='BLOCKED'?0:1);
assert.equal(preflight.candidate.commit,seed.candidate.commit);
assert.equal(preflight.candidate.tallySha256,seed.candidate.tallySha256);
assert.equal(preflight.candidate.candidateWorkingChanges,'');
assert.equal(preflight.candidate.baselineWorkingChanges,'');
if(result.mode==='--preflight'){
 saveJSON('preflight-'+kind,{root,kind,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,kind,build:result.build,databaseSha256:sha(database),commit:seed.candidate.commit,startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result-'+kind+'.json')),'One real run per owned preflight');
assert.deepEqual(preflight,JSON.parse(readFileSync(baselinePath)).baseline);
"""+s[b:]
a=s.index('const readOnlyNames=');b=s.index('async function start(',a)
s=s[:a]+"""const readOnlyNames=new Set(['agentTasks.list','botExecution.artifactQuality','botExecution.artifactHistory',
 'botExecution.executionFaults','botExecution.attemptOutcomes']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
"""+s[b:]
s=s.replace("const file=join(evidence,name+'.png')","const file=join(evidence,kind+'-'+name+'.png')")
s=s.replace("coverage:'original ordinary task transfer, unique draft, scope confirmation and guarded no-issue preflight'","coverage:'real UI observation, source-pinned independent BLOCKED versus FAIL, steps 1–3 in part'")
(r/'driver.mjs').write_text(s+(r/'driver-tail.mjs').read_text())
