import hashlib,json
from pathlib import Path

root=Path(__file__).resolve().parent
pkg=Path('/private/tmp/willyou-a038-live-source-y0pNs3ym')
old=root/'previous'
rec=pkg/'package-verification.json'
info=json.loads(rec.read_text())
expected='3b7d95395214d4c39a176d51c901ac42bd0e4c3e776d5948f7cb1dd45ad95145'
app=Path(info['appPath']).resolve()
assert app==pkg/'package/mac-arm64/WillYou.app'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
assert info['asarSha256']==expected==sha(app/'Contents/Resources/app.asar')
assert info['changedCompiled']==['out/main/index.js']
assert all(info['smoke'][x]=='passed' for x in ('sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'))
base=(old/'identity-and-exit.mjs').read_text()
base=base[:base.index("const workRoot=")]
start=base.index("const exact=seed.attempts") if "const exact=seed.attempts" in base else base.index("const scope=seed.scenario")
end=base.index("const database=",start)
base=base[:start]+"""assert.equal(seed.root,root);
assert.equal(seed.version,'2.1.316');assert.equal(seed.endpoint,'http://127.0.0.1:1');
const project=join(root,'project');
assert.equal(realpathSync(project),project);
const projectMarker=sha(join(project,'marker.txt'));
"""+base[end:]
begin=base.index("const inspect=()=>")
end=base.index("let app, owner",begin)
base=base[:begin]+"""const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(seed.dbSha256,sha(database));
assert.deepEqual(preflight.productionCounts,{bot_work_runs:0,agent_tasks:0,agent_turns:0,capability_runs:0,agent_delegations:0,
 bot_execution_attempts:0,bot_launch_preparations:0,bot_plan_revisions:0,bot_native_profile_probes:0});
assert.equal(preflight.projectCount,0);assert.equal(preflight.templateIds.length,0);
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,projectMarker,seed,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),profileId:seed.profileId,model:seed.model,startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One actual execution per fresh test copy');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);
"""+base[end:]
begin=base.index("const readOnlyNames=")
end=base.index("async function start(",begin)
base=base[:begin]+"""const readOnlyNames=new Set(['agentTasks.list','botConfig.workTypes','botConfig.templates','botTeams.list','botTeams.team',
 'botWorks.get','botWorks.list','botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botNativeProfile.status','projects.list','projects.get']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
"""+base[end:]
base=base.replace('willyou-a010-actions.BxgoFyzH',root.name).replace('willyou-a010-actions','willyou-a005-ui-solo').replace('WY_A010_RUN','WY_A005_RUN')
base=base.replace('/private/tmp/willyou-a027-git-source.7wgseCP4',str(pkg))
base=base.replace('57e8f6fb734a4cd03e28fc6e477df6426600c99d833118d1d42e232ef0578ef1',expected)
base=base.replace('740a03fd8fef0c74cba417b3e5a20fde18d567802dc9e6b5a652850427a8258b',sha(app/'Contents/MacOS/WillYou'))
base=base.replace("case:'M17-A010',step:3","case:'M17-A005',stepsScope:'real App standalone single-role document configuration and confirmed work admission boundary'")
base=base.replace('a010-','a005-')
(root/'driver.mjs').write_text(base+(root/'driver-tail.mjs').read_text())
base=(Path('/private/tmp/willyou-a103-preflight.NABvYYMQ')/'launch.sh').read_text().replace('/private/tmp/willyou-a027-git-source.7wgseCP4',str(pkg))
(root/'launch.sh').write_text(base)
(root/'launch.sh').chmod(0o700)
(root/'evidence'/'package-verification.json').write_bytes(rec.read_bytes())
