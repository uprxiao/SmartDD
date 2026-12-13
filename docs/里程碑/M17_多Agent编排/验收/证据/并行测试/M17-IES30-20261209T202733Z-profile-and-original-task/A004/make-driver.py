import hashlib
import json
from pathlib import Path
root=Path(__file__).resolve().parent
pkg=Path('/private/tmp/willyou-a095-qualification.RLiipfQc')
verification=pkg/'package-verification.json'
wanted='0144c8ba770d0e365e2471b972d8d302ba49b75eff1f7a6e978afeb99e74436f'
report=json.loads(verification.read_text())
app=Path(report['appPath']).resolve()
assert app==pkg/'package/mac-arm64/WillYou.app'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert report['asarSha256']==wanted==sha(app/'Contents/Resources/app.asar')
assert all(report['smoke'][k]=='passed' for k in ('sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'))
base=(root/'reference'/'identity.mjs').read_text()
base=base[:base.index('const workRoot=')]
pre=base.index('const scope=seed.scenario')
end=base.index('const database=',pre)
base=base[:pre]+"""const {projectId,teamId,groupId}=seed;
assert.equal(seed.root,root);assert.equal(seed.data,userData);assert.equal(realpathSync(seed.project),join(root,'project'));
assert.equal(seed.endpoint,'http://127.0.0.1:1');assert.notEqual(seed.source.taskId,seed.control.taskId);
"""+base[end:]
pre=base.index('const inspect=()=>')
end=base.index('let app, owner',pre)
base=base[:pre]+"""const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(seed.dbSha256,sha(database));assert.equal(preflight.works.length,0);
assert.equal(preflight.originalTasks.length,2);assert.equal(preflight.turns.length,2);assert.equal(preflight.items.length,2);
assert(preflight.noCredentials);assert(Object.values(preflight.productionCounts).every(n=>n===0));
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),source:seed.source.taskId,control:seed.control.taskId,startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One run per fresh source');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);
"""+base[end:]
pre=base.index('const readOnlyNames=')
end=base.index('async function start(',pre)
base=base[:pre]+"""const readOnlyNames=new Set(['agentTasks.list','agentTasks.snapshot','botTeams.team','botWorks.list','botWorks.get',
 'botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botNativeProfile.status']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
"""+base[end:]
base=base.replace('willyou-a010-actions.BxgoFyzH',root.name).replace('willyou-a010-actions','willyou-a004-transfer').replace('WY_A010_RUN','WY_A004_RUN')
base=base.replace('/private/tmp/willyou-a027-git-source.7wgseCP4',str(pkg))
base=base.replace('57e8f6fb734a4cd03e28fc6e477df6426600c99d833118d1d42e232ef0578ef1',wanted)
base=base.replace('740a03fd8fef0c74cba417b3e5a20fde18d567802dc9e6b5a652850427a8258b',sha(app/'Contents/MacOS/WillYou'))
base=base.replace("case:'M17-A010',step:3","case:'M17-A004',coverage:'original ordinary task transfer, unique draft, scope confirmation and guarded no-issue preflight'")
base=base.replace('a010-','a004-')
(root/'driver.mjs').write_text(base+(root/'driver-tail.mjs').read_text())
launch=(Path('/private/tmp/willyou-a010-actions.BxgoFyzH')/'launch.sh').read_text().replace('/private/tmp/willyou-a027-git-source.7wgseCP4',str(pkg))
(root/'launch.sh').write_text(launch)
(root/'launch.sh').chmod(0o700)
(root/'evidence'/'package-verification.json').write_bytes(verification.read_bytes())
