import {createHash} from 'node:crypto'
import {existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import Database from 'better-sqlite3'
import {it,expect} from 'vitest'
import release from '@root/resources/software-verification/node-release.json'
import {assertBundledSoftwareNode} from './software-node-runtime'
import {trustedNodeRecipeSchema} from './software-test-runner'
import {SoftwareVerificationApprovals} from './software-verification-approvals'
import {BotConfigurationService} from './configuration-service'
import {BotTeamService} from './team-service'
import {BotActorService} from './actor-service'
import {BotPlanService} from './plan-service'
import {BotWorkService} from './work-service'
import {runBundledMigrations} from '../../db/migrations'

const sha=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex')
const report=(file:string)=>JSON.parse(readFileSync(file,'utf8'))

it('A043 exact historical oracle requires a different interpreter than the actually shipped approved host runtime',()=>{
  const privateRoot=realpathSync(process.env.WILLYOU_A043_CURRENT_ROOT!)
  expect(privateRoot).toBe('/private/tmp/willyou-a043-current-runtime.V4R8Jf6q')
  expect(process.platform).toBe('darwin')
  expect(process.arch).toBe('arm64')
  const fixture=join(privateRoot,'fixtures')
  const pkg=report(join(privateRoot,'evidence','package-verification.json'))
  expect(pkg.asarSha256).toBe('191f0388e8e7c30228fad55986ba901b87977d513b645ecf57f367a38596d214')
  const resources=realpathSync(join(pkg.appPath,'Contents/Resources/native'))
  const bundledNode=join(resources,'software-node','arm64','node')
  expect(realpathSync(bundledNode)).toBe(bundledNode)
  expect(sha(join(pkg.appPath,'Contents/Resources/app.asar'))).toBe(pkg.asarSha256)
  const pins=report(join(fixture,'original-oracle-pins.json'))
  expect(Object.keys(pins)).toHaveLength(4)
  for(const [path,digest] of Object.entries(pins))expect(sha(join(fixture,path))).toBe(digest)
  const original=report(join(fixture,'D22-independent-final-oracle.json'))
  const ac=Array.from({length:28},(_,i)=>'AC'+String(i+1).padStart(2,'0'))
  expect(original.selectedAC).toEqual(ac)
  expect(original.sha).toBe('fedd060e8858512de11f5162a41483910e8078e6')
  expect(original.objective).toMatchObject({status:0,passed:28,cases:28})
  expect(original.python).toEqual({path:'/opt/anaconda3/bin/python3',version:'Python 3.12.7'})
  expect(existsSync(original.python.path)).toBe(false)
  const originalTestBytes=readFileSync(join(fixture,'oracle/test_acceptance.py'),'utf8')
  expect(originalTestBytes).toContain('http.client.HTTPConnection("127.0.0.1", port, timeout=5)')
  expect(originalTestBytes.match(/def test_AC2[2-8]_http_/g)).toHaveLength(7)
  const python=realpathSync('/opt/homebrew/bin/python3'),pythonSha=sha(python)
  const recipe=trustedNodeRecipeSchema.parse({node:python,executableDigest:pythonSha,libraries:[],
    entry:'oracle/run_oracle.py',requiredFiles:['oracle/test_acceptance.py'],
    cases:[{id:'AC01',stdin:'',args:[],expectedStdout:'',expectedExitCode:0}]})
  // This test reaches only the validated-runtime boundary. The fixture never
  // claims a host-approved recipe, a business case result or a PASS.
  const db=new Database(join(privateRoot,'tmp','private-approval.sqlite'))
  let probeCalls=0,blocked=''
  try{
    runBundledMigrations(db)
    const works=new BotWorkService(db,join(privateRoot,'tmp','work-content'))
    const config=new BotConfigurationService(db,join(privateRoot,'tmp','bot-content'))
    const teams=new BotTeamService(config)
    const actors=new BotActorService(works,teams),plans=new BotPlanService(works,teams,actors)
    const approval=new SoftwareVerificationApprovals({db,actors,plans,validateRuntime:r=>assertBundledSoftwareNode(resources,r),
      probeEnvironment:()=>{probeCalls++;throw new Error('Unexpected environment probe in interpreter rejection')}})
    try{approval.probeApprovedEnvironment(recipe)}catch(error){blocked=(error as Error).message}
    expect(blocked).toBe('软件验证配方没有绑定到本应用获准的固定运行器')
    expect(probeCalls).toBe(0)
    const approved={node:bundledNode,executableDigest:release.darwin.arm64.executableSha256,libraries:[]}
    expect(()=>assertBundledSoftwareNode(resources,approved)).not.toThrow()
    expect(sha(bundledNode)).toBe(approved.executableDigest)
    const env={HOME:join(privateRoot,'home'),TMPDIR:join(privateRoot,'tmp'),PATH:'/usr/bin:/bin',LANG:'C'}
    const version=spawnSync(bundledNode,['--version'],{encoding:'utf8',cwd:fixture,env,timeout:4000})
    expect(version.status).toBe(0);expect(version.stdout.trim()).toBe('v'+release.version)
    const dry=spawnSync(bundledNode,['--check',join(fixture,'oracle','run_oracle.py')],{encoding:'utf8',cwd:fixture,env,timeout:4000})
    expect(dry.status).toBe(1);expect(dry.signal).toBeNull();expect(dry.stderr).toMatch(/SyntaxError|ERR_UNKNOWN_FILE_EXTENSION/)
    expect(dry.stdout).toBe('')
    const zero=Object.fromEntries(['bot_works','bot_work_runs','bot_execution_attempts','bot_review_receipts','agent_tasks','capability_runs','app_secrets'].map(
      t=>[t,db.prepare('SELECT count(*) FROM '+t).pluck().get()]))
    expect(Object.values(zero).every(n=>n===0)).toBe(true)
    writeFileSync(join(privateRoot,'evidence','actual-current-runtime.json'),JSON.stringify({
      scope:'production recipe runtime guard and syntax-only check; no model, sandbox environment probe, oracle execution, HTTP or claimed QA result',
      packageAsarSha256:pkg.asarSha256,pins,originalExactArchive:{sha:original.sha,passed:original.objective.passed,cases:28,archivedOnly:true,
        sha256:sha(join(fixture,'D22-independent-final-oracle.json')),python:original.python,pythonStillPresent:false,loopbackAC:ac.slice(21)},
      pythonAlternativeGuard:{interpreter:python,sha256:pythonSha,blocked,probeCalls},
      shippedNode:{...approved,version:version.stdout.trim(),frozenPythonEntryDryCheck:{exitCode:dry.status,signal:dry.signal,stderr:dry.stderr}},
      zero
    },null,2)+'\n',{flag:'wx',mode:0o600})
  }finally{db.close()}
})
