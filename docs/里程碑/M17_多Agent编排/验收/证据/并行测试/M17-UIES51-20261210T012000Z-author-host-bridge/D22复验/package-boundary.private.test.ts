import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync,lstatSync,mkdirSync,readdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import Database from 'better-sqlite3'
import {it,expect} from 'vitest'
import release from '@root/resources/software-verification/node-release.json'
import {assertBundledSoftwareNode} from './software-node-runtime'
import {probeSoftwareVerificationEnvironment,runApprovedNodeVerification,trustedNodeRecipeSchema} from './software-test-runner'
import {SoftwareVerificationApprovals} from './software-verification-approvals'
import {BotConfigurationService} from './configuration-service'
import {BotTeamService} from './team-service'
import {BotActorService} from './actor-service'
import {BotPlanService} from './plan-service'
import {BotWorkService} from './work-service'
import {runBundledMigrations} from '../../db/migrations'

const root=realpathSync(process.env.WILLYOU_A043_CURRENT_ROOT!)
const sha=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex')
const report=(name:string,data:unknown)=>writeFileSync(join(root,'evidence',name),JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600})

it('A043/A044 packaged software verification refuses Python before the probe and enforces a real loopback bind denial for the allowed Node runner',async()=>{
  expect(root).toBe('/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo')
  const pkg=JSON.parse(readFileSync(join(root,'package-verification.json'),'utf8'))
  expect(pkg.asarSha256).toBe('16e132ce6ba5f521ed7ee88a6a0df06234f1572fa32d529314d771c26520aa03')
  const app=realpathSync(pkg.appPath),native=realpathSync(join(app,'Contents/Resources/native'))
  const bundled=realpathSync(join(native,'software-node/arm64/node'))
  const originalAsar=execFileSync('/usr/bin/shasum',['-a','256',join(app,'Contents/Resources/app.asar')],{encoding:'utf8'}).trim().split(/\s+/)[0]
  expect(originalAsar).toBe(pkg.asarSha256)
  const python=realpathSync('/opt/homebrew/bin/python3.14')
  const pythonRecipe=trustedNodeRecipeSchema.parse({node:python,executableDigest:sha(python),libraries:[],
    entry:'oracle/run_oracle.py',requiredFiles:['oracle/test_acceptance.py'],
    cases:[{id:'AC01',stdin:'',args:[],expectedStdout:'',expectedExitCode:0}]})
  const scratch=join(root,'runtime-scratch'),db=new Database(join(scratch,'private.sqlite')),preflight=join(scratch,'preflight')
  let probeCalls=0
  try{
    runBundledMigrations(db)
    const works=new BotWorkService(db,join(scratch,'work-content'))
    const config=new BotConfigurationService(db,join(scratch,'bot-content'))
    const teams=new BotTeamService(config)
    const actors=new BotActorService(works,teams),plans=new BotPlanService(works,teams,actors)
    const approvals=new SoftwareVerificationApprovals({db,actors,plans,validateRuntime:r=>assertBundledSoftwareNode(native,r),
      probeEnvironment:r=>{probeCalls++;return probeSoftwareVerificationEnvironment(preflight,r.node)}})
    let reason=''
    try{approvals.probeApprovedEnvironment(pythonRecipe)}catch(error){reason=(error as Error).message}
    expect(reason).toBe('软件验证配方没有绑定到本应用获准的固定运行器')
    expect(probeCalls).toBe(0)
    expect(existsSync(preflight)).toBe(false)
    const base={node:bundled,executableDigest:release.darwin.arm64.executableSha256,libraries:[]}
    const recipe=trustedNodeRecipeSchema.parse({...base,entry:'loopback-check.mjs',requiredFiles:[],
      cases:[
        {id:'local-deterministic-control',stdin:'',args:['control'],expectedStdout:'ready\n',expectedExitCode:0},
        {id:'this-workflow-would-require-a-loopback-listener',stdin:'',args:['listen'],expectedStdout:'listening\n',expectedExitCode:0},
      ]})
    expect(sha(bundled)).toBe(base.executableDigest)
    const healthy=approvals.probeApprovedEnvironment(recipe)
    expect(probeCalls).toBe(1)
    expect(healthy).toMatchObject({version:'v'+release.version,isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}})
    expect(readdirSync(preflight)).toEqual([])
    report('package-preflight.json',{originalAsar,bundled,digest:base.executableDigest,healthy,python:{path:python,sha:pythonRecipe.executableDigest,reason,probeCallsBeforeReject:0}})
    // An independently synthetic Git commit scoped to testing the one current runtime capability.
    const repository=join(scratch,'loopback-fixture'),verification=join(scratch,'verification')
    mkdirSync(repository,{mode:0o700});mkdirSync(verification,{mode:0o700})
    const git=(...args:string[])=>execFileSync('/usr/bin/git',args,{cwd:repository,encoding:'utf8',env:{PATH:'/usr/bin:/bin',
      GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_ALLOW_PROTOCOL:'',
      GIT_AUTHOR_NAME:'Synthetic system fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_AUTHOR_DATE:'2001-01-01T00:00:00Z',
      GIT_COMMITTER_NAME:'Synthetic system fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid',GIT_COMMITTER_DATE:'2001-01-01T00:00:00Z'}}).trim()
    git('init','--quiet','--template=','--initial-branch=main')
    const candidate=join(repository,recipe.entry)
    writeFileSync(candidate,`import {createServer} from 'node:net';
if (process.argv[2]==='control') process.stdout.write('ready\\n');
else {
  const server = createServer();
  const host='127.0.0.1';
  server.on('error', error=>{
    process.stdout.write(JSON.stringify({pid:process.pid, host, code:error.code, syscall:error.syscall})+'\\n');
    process.exitCode=5;
  });
  server.listen({host,port:0},()=>{
    process.stdout.write('listening\\n');
    server.close();
  });
}`,{flag:'wx'})
    const codeDigest=sha(candidate)
    git('add','--',recipe.entry);git('commit','--quiet','-m','Scope: actual loopback listener capability only')
    const commit=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}'),identity=lstatSync(repository,{bigint:true})
    const verified=await runApprovedNodeVerification(verification,{cwd:repository,dev:String(identity.dev),ino:String(identity.ino),
      gitDir:join(repository,'.git'),workTree:repository,ref:commit,commit,tree,private:false},recipe,AbortSignal.timeout(25_000))
    const [positive,denied]=verified.cases
    const text=(value:string)=>Buffer.from(value,'base64').toString('utf8')
    const raw=text(denied?.stdout??'')
    const flags={version:verified.runtimeVersion,complete:verified.complete,rootCleared:readdirSync(verification),originalCommit:git('rev-parse','HEAD'),
      originalStatus:git('status','--porcelain'),observedStderr:text(denied?.stderr??''),actualSerialOutput:raw}
    const tables=['bot_works','bot_work_runs','bot_execution_attempts','bot_review_receipts','agent_tasks','capability_runs','app_secrets']
    const zero=Object.fromEntries(tables.map(table=>[table,db.prepare('SELECT count(*) FROM '+table).pluck().get()]))
    report('package-loopback.json',{originalAsar,controls:{positive,denied},sourceSha256:codeDigest,commit,tree,
      actualSnapshot:verified.snapshot,actualRecipeDigest:verified.recipeDigest,actualRuntimeDigest:verified.runtimeDigest,zero,flags})
    expect(verified.complete).toBe(true)
    expect(positive).toMatchObject({status:'pass',exitCode:0})
    expect(text(positive.stdout)).toBe('ready\n')
    expect(denied).toMatchObject({status:'fail',exitCode:5})
    expect(flags.observedStderr).toBe('')
    const bind=JSON.parse(raw)
    expect(bind).toMatchObject({pid:expect.any(Number),host:'127.0.0.1'})
    expect(['EPERM','EACCES','ERR_ACCESS_DENIED']).toContain(bind.code)
    let exited=false
    try{process.kill(bind.pid,0)}catch(error){exited=(error as NodeJS.ErrnoException).code==='ESRCH'}
    expect(exited).toBe(true)
    expect(flags.rootCleared).toEqual([])
    expect(flags.originalCommit).toBe(commit)
    expect(flags.originalStatus).toBe('')
    expect(sha(candidate)).toBe(codeDigest)
    expect(Object.values(zero).every(value=>value===0)).toBe(true)
    report('package-cleanup.json',{probeCalls,isolatedChild:bind,originalChildExited:exited,noListenerCreated:true,preflightEmpty:true,
      verificationEmpty:true,registeredWorkEffects:zero})
  }finally{db.close()}
},35_000)
