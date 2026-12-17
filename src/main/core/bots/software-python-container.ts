import {execFile,spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {userInfo} from 'node:os';
import {dirname,join} from 'node:path';
import {z} from 'zod';
import {botContentRefSchema,type BotContentRef} from '@shared/bot-config';
import type {TreeRef} from '../agent/turn-diff-worker';
import {botCanonicalDigest} from './content-store';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';
import {nodeVerificationCasesSchema,SoftwareVerificationBlocked,withSoftwareVerificationSnapshot} from './software-test-runner';

const image='python@sha256:2199a62885a12290dc9c5be3ca0681d367576ab7bf037da120e564723292a2f0';
const docker='/Applications/Docker.app/Contents/Resources/bin/docker';
const python='/usr/local/bin/python3';
const version='v3.12.8';
const idSchema=z.string().regex(/^[0-9a-f]{64}$/);
const candidatePath='/candidate',scratch='/scratch';
const containerOptions=['--pull=never','--platform=linux/arm64','--network=none','--read-only','--cap-drop=ALL',
  '--security-opt=no-new-privileges=true','--user=65534:65534','--pids-limit=32','--memory=160m','--cpus=0.50',
  '--tmpfs',scratch+':rw,noexec,nosuid,nodev,size=32m,mode=1777','--env','HOME='+scratch,'--env','TMPDIR='+scratch,
  '--workdir',candidatePath,'--entrypoint',python,'--interactive'];
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const isolation={snapshotWritable:false,originalReadable:false,scratchRoundTrip:true,isolatedLoopback:true} as const;
export const pythonContainerRecipeSchema=z.object({
  runtime:z.literal('python-container'),image:z.literal(image),
  entry:projectSnapshotFilePathSchema,requiredFiles:z.array(projectSnapshotFilePathSchema).max(256).default([]),
  cases:nodeVerificationCasesSchema,
}).strict();
const sourceBundle=z.object({entry:projectSnapshotFilePathSchema,files:z.array(z.object({
  path:projectSnapshotFilePathSchema,content:botContentRefSchema,
}).strict()).min(1).max(16)}).strict().refine(bundle=>{
  const paths=bundle.files.map(file=>file.path);
  return paths.includes(bundle.entry)&&new Set(paths).size===paths.length&&
    !paths.some(path=>paths.some(other=>other.startsWith(path+'/')))&&
    bundle.files.reduce((bytes,file)=>bytes+file.content.bytes,0)<=1024*1024;
},'独立验证的冻结脚本清单不符');
export const pythonObserverRecipeSchema=pythonContainerRecipeSchema.extend({
  runtime:z.literal('python-observer'),launcher:sourceBundle,oracle:sourceBundle,
  runs:z.union([z.literal(1),z.literal(2)]),
}).strict().refine(recipe=>!recipe.oracle.files.some(oracle=>recipe.launcher.files.some(launcher=>
  launcher.content.id===oracle.content.id||launcher.content.digest===oracle.content.digest)),'业务启动脚本与独立断言必须分别冻结');
type ObserverRecipe=z.infer<typeof pythonObserverRecipeSchema>;
export type PythonSourceReader=(ref:BotContentRef)=>Buffer;

const guard=`import errno, os, socket, sys
from pathlib import Path
candidate = Path("/candidate/guard-input")
assert candidate.read_bytes() == b"frozen candidate"
try:
    candidate.write_bytes(b"changed")
except OSError as error:
    assert error.errno in (errno.EROFS, errno.EACCES, errno.EPERM)
else:
    raise RuntimeError("candidate is writable")
assert not Path("/original/guard-input").exists()
assert os.getuid() == 65534
assert "CapEff:\\t0000000000000000" in Path("/proc/self/status").read_text()
assert "NoNewPrivs:\\t1" in Path("/proc/self/status").read_text()
assert all(line.split()[0] == "Iface" or line.split()[0] == "lo" for line in Path("/proc/net/route").read_text().splitlines())
assert all(name == "lo" or Path("/sys/class/net", name, "operstate").read_text().strip() == "down" for _, name in socket.if_nameindex())
scratch = Path("/scratch/value")
scratch.write_bytes(b"guard")
assert scratch.read_bytes() == b"guard"
with socket.socket() as server:
    server.settimeout(2)
    server.bind(("127.0.0.1", 0))
    server.listen()
    with socket.create_connection(server.getsockname(), timeout=2) as client, server.accept()[0] as peer:
        client.sendall(b"ok")
        assert peer.recv(2) == b"ok"
print("v" + ".".join(str(part) for part in sys.version_info[:3]))
`;
const bootstrap=`import atexit, runpy, sys
entry, marker, *args = sys.argv[1:]
sys.stderr.write(marker + "\\n")
sys.stderr.flush()
# The CLI can finish without delivering all attached bytes. Frame both pipes.
@atexit.register
def complete():
    for stream in (sys.__stdout__, sys.__stderr__):
        stream.write(marker + ":finished\\n")
        stream.flush()
sys.path.insert(0, "/candidate")
sys.argv = [entry, *args]
runpy.run_path(entry, run_name="__main__")
`;

function privateDirectory(root:string){
  const stat=lstatSync(root,{bigint:true});
  if(realpathSync(root)!==root||!stat.isDirectory()||Number(stat.uid)!==process.getuid?.()||(stat.mode&0o077n)!==0n)
    throw Error('Python 隔离运行的私有目录身份不符');
  return stat;
}

type InspectImage=(reference:string)=>{status:number|null;stdout:Buffer;stderr:Buffer|null};
const imageDetails=z.object({Id:z.string().regex(/^sha256:[a-f0-9]{64}$/),Os:z.literal('linux'),Architecture:z.literal('arm64'),
  RepoDigests:z.array(z.string()),Config:z.object({Volumes:z.record(z.string(),z.unknown()).nullable().optional()})});

export function inspectPythonImage(inspect:InspectImage){
  let result=inspect(image);
  const digest=image.slice(image.indexOf('@')+1);
  // Some local stores expose the pinned digest as an image ID while the
  // repository lookup misses. Never select by tag or accept another ID here.
  const byId=result.status===1&&result.stderr?.toString('utf8').trim()==='Error response from daemon: No such image: '+image;
  if(byId)result=inspect(digest);
  if(result.status!==0)throw new SoftwareVerificationBlocked('python-image-unavailable');
  try{
    const actual=imageDetails.parse(JSON.parse(result.stdout.toString('utf8')));
    if((!byId||actual.Id===digest)&&actual.RepoDigests.some(item=>item===image||item==='docker.io/library/'+image)&&
      !Object.keys(actual.Config.Volumes??{}).length)return actual;
  }catch{
    // Do not include untrusted daemon output in the verification receipt.
  }
  throw new SoftwareVerificationBlocked('python-image-mismatch');
}

function transport(root:string){
  if(process.platform!=='darwin'||process.arch!=='arm64')throw new SoftwareVerificationBlocked('platform-unsupported');
  try{
    const socket=join(userInfo().homedir,'.docker','run','docker.sock'),st=lstatSync(socket,{bigint:true});
    if(!st.isSocket()||Number(st.uid)!==process.getuid?.()||realpathSync(socket)!==socket||realpathSync(docker)!==docker)
      throw Error('unexpected local daemon');
    const executable=lstatSync(docker,{bigint:true});
    if(!executable.isFile()||!(executable.mode&0o111n))throw Error('unexpected Docker executable');
    const assertCurrent=()=>{
      const current=lstatSync(socket,{bigint:true}),cli=lstatSync(docker,{bigint:true});
      if(current.dev!==st.dev||current.ino!==st.ino||realpathSync(socket)!==socket||realpathSync(docker)!==docker||
        cli.dev!==executable.dev||cli.ino!==executable.ino||cli.ctimeNs!==executable.ctimeNs||cli.mtimeNs!==executable.mtimeNs||cli.size!==executable.size)
        throw new SoftwareVerificationBlocked('isolation-not-proven');
    };
    const config=join(root,'docker-config');
    mkdirSync(config,{mode:0o700});
    const env={PATH:'/usr/bin:/bin',HOME:root,DOCKER_CONFIG:config,LANG:'C'};
    const args=['--config',config,'--host','unix://'+socket];
    function command(argv:string[],timeout=5_000){
      assertCurrent();
      return spawnSync(docker,[...args,...argv],{cwd:root,env,timeout,maxBuffer:256*1024,killSignal:'SIGKILL',encoding:'buffer'});
    }
    const actual=inspectPythonImage(reference=>command(['image','inspect','--format','{{json .}}',reference]));
    const runtimeDigest=botCanonicalDigest({image,imageId:actual.Id,docker:hash(readFileSync(docker)),device:String(st.dev),inode:String(st.ino)});
    assertCurrent();
    return {args,env,command,imageId:actual.Id,runtimeDigest,assertCurrent};
  }catch(error){
    if(error instanceof SoftwareVerificationBlocked)throw error;
    throw new SoftwareVerificationBlocked('sandbox-unavailable');
  }
}

type Transport=ReturnType<typeof transport>;
type ContainerMount={host:string;target:'/candidate'|'/launcher'|'/oracle'};
function makeContainer(rt:Transport,mounts:ContainerMount[],cwd:ContainerMount['target'],pythonArgs:string[],peer?:string){
  const mountArgs=mounts.flatMap(({host,target})=>{
    if(realpathSync(host)!==host||/[,\r\n"]/.test(host))throw Error('Python 只读候选路径不能由容器精确表达');
    return ['--mount','type=bind,source='+host+',target='+target+',readonly'];
  });
  rt.assertCurrent();
  const name='willyou-software-'+randomUUID(),label='com.smartdd.software-verification',network=peer?'container:'+idSchema.parse(peer):'none';
  const options=[...containerOptions];
  options[options.indexOf('--network=none')]='--network='+network;
  options[options.indexOf('--workdir')+1]=cwd;
  const remove=()=>{
    rt.assertCurrent();
    const lookup=rt.command(['container','inspect','--format','{{json .}}',name]);
    if(lookup.status===1&&lookup.stderr.toString('utf8').includes('No such'))return;
    if(lookup.status!==0)throw Error('无法核对当前 Python 验证容器的清理身份');
    const identity=z.object({Id:idSchema,Config:z.object({Labels:z.record(z.string(),z.string())})}).parse(JSON.parse(lookup.stdout.toString('utf8')));
    if(identity.Config.Labels[label]!==name)throw Error('Python 验证容器的归属已变化');
    if(rt.command(['container','rm','--force',identity.Id]).status!==0)throw Error('当前 Python 验证容器未清理');
    const gone=rt.command(['container','inspect','--format','{{.Id}}',identity.Id]);
    if(gone.status!==1||!gone.stderr.toString('utf8').includes('No such'))throw Error('无法核对当前 Python 验证容器已退出');
  };
  try{
    const created=rt.command(['container','create','--name',name,'--label',label+'='+name,...options,...mountArgs,rt.imageId,...pythonArgs]);
    if(created.status!==0)throw new SoftwareVerificationBlocked('sandbox-unavailable');
    const id=idSchema.parse(created.stdout.toString('utf8').trim());
    const result=rt.command(['container','inspect','--format','{{json .}}',id]);
    if(result.status!==0)throw new SoftwareVerificationBlocked('isolation-not-proven');
    const current=z.object({Id:idSchema,Image:z.string(),Config:z.object({User:z.literal('65534:65534'),Labels:z.record(z.string(),z.string())}),
      HostConfig:z.object({NetworkMode:z.literal(network),PidMode:z.literal(''),ReadonlyRootfs:z.literal(true),Privileged:z.literal(false),
        CapDrop:z.array(z.string()),SecurityOpt:z.array(z.string())}),
      Mounts:z.array(z.object({Type:z.literal('bind'),Source:z.string(),Destination:z.string(),RW:z.literal(false)}))}).parse(JSON.parse(result.stdout.toString('utf8')));
    if(current.Id!==id||current.Image!==rt.imageId||current.Config.Labels[label]!==name||!current.HostConfig.CapDrop.includes('ALL')||
      !current.HostConfig.SecurityOpt.includes('no-new-privileges=true')||current.Mounts.length!==mounts.length||
      !mounts.every(mount=>current.Mounts.some(actual=>actual.Source===mount.host&&actual.Destination===mount.target)))
      throw new SoftwareVerificationBlocked('isolation-not-proven');
    return {id,remove};
  }catch(error){
    remove();
    if(error instanceof z.ZodError)throw new SoftwareVerificationBlocked('isolation-not-proven');
    throw error;
  }
}

function probe(root:string,rt:Transport,mode:'author'|'observer'='author'){
  const candidate=join(root,'probe-files');
  mkdirSync(candidate,{mode:0o755});
  writeFileSync(join(candidate,'guard-input'),'frozen candidate',{mode:0o444,flag:'wx'});
  const container=makeContainer(rt,[{host:candidate,target:candidatePath}],candidatePath,['-I','-S','-B','-c',guard]);
  try{
    const result=rt.command(['container','start','--attach',container.id],8_000);
    if(result.status!==0||result.stdout.toString('utf8')!==version+'\n')
      throw new SoftwareVerificationBlocked('isolation-not-proven');
    return {version,policyDigest:botCanonicalDigest({guard,...(mode==='author'?{bootstrap}:{}),containerOptions,image,runtime:rt.runtimeDigest}),isolation};
  }finally{container.remove();}
}

export function probePythonContainerEnvironment(root:string,independent=false){
  mkdirSync(root,{recursive:true,mode:0o700});
  const parent=privateDirectory(root),run=mkdtempSync(join(root,'python-preflight-')),identity=privateDirectory(run);
  try{
    const rt=transport(run);
    return independent?probeObserver(run,rt):probe(run,rt);
  }
  finally{
    const current=privateDirectory(run),currentParent=privateDirectory(root);
    if(current.dev!==identity.dev||current.ino!==identity.ino||currentParent.dev!==parent.dev||currentParent.ino!==parent.ino)
      throw Error('Python 隔离预检目录身份已变化');
    rmSync(run,{recursive:true,force:true});
  }
}

function runCase(rt:Transport,id:string,stdin:string,signal:AbortSignal){
  rt.assertCurrent();
  return new Promise<{exitCode:number|null;stdout:Buffer;stderr:Buffer;complete:boolean}>(resolve=>{
    let inputFailed=false;
    const child=execFile(docker,[...rt.args,'container','start','--attach','--interactive',id],{env:rt.env,signal,
      timeout:8_000,killSignal:'SIGKILL',maxBuffer:256*1024,encoding:'buffer'},(error,stdout,stderr)=>{
      const exitCode=error===null?0:typeof error.code==='number'?error.code:null;
      resolve({exitCode,stdout,stderr,complete:exitCode!==null&&!inputFailed&&!signal.aborted});
    });
    child.stdin?.on('error',()=>{inputFailed=stdin.length>0;});
    child.stdin?.end(stdin);
  });
}

export function pythonAuthorCase(
  test:{id:string;expectedExitCode:number;expectedStdout:string;expectedStderr:string},nonce:string,
  result:Awaited<ReturnType<typeof runCase>>,exit:ReturnType<typeof inspectExit>,
){
  const marker=Buffer.from(nonce+'\n'),finish=Buffer.from(nonce+':finished\n');
  const launched=result.stderr.subarray(0,marker.length).equals(marker);
  const errors=launched?result.stderr.subarray(marker.length):result.stderr;
  const ended=(bytes:Buffer)=>bytes.subarray(-finish.length).equals(finish);
  const stdout=ended(result.stdout)?result.stdout.subarray(0,-finish.length):result.stdout;
  const stderr=ended(errors)?errors.subarray(0,-finish.length):errors;
  const complete=result.complete&&launched&&ended(result.stdout)&&ended(errors)&&!exit.Running&&exit.ExitCode===result.exitCode;
  const exitCode=complete?result.exitCode:null;
  const matches=exitCode===test.expectedExitCode&&stdout.equals(Buffer.from(test.expectedStdout))&&stderr.equals(Buffer.from(test.expectedStderr));
  return {id:test.id,exitCode,stdout:stdout.toString('base64'),stderr:stderr.toString('base64'),
    status:exitCode===null?'unknown':matches?'pass':'fail',stdoutDigest:hash(stdout),stderrDigest:hash(stderr)} as const;
}

export async function runApprovedPythonVerification(root:string,ref:TreeRef,rawRecipe:unknown,signal:AbortSignal,expectedEnvironment:string){
  const recipe=pythonContainerRecipeSchema.parse(rawRecipe);
  return withSoftwareVerificationSnapshot(root,ref,recipe,signal,true,async ({run,snapshot,identity})=>{
    const rt=transport(run),observed=probe(run,rt),environmentDigest=pythonEnvironmentDigest(observed);
    if(expectedEnvironment!==environmentDigest)throw new SoftwareVerificationBlocked('isolation-not-proven');
    const startedAt=Date.now(),cases=[];
    const deadline=AbortSignal.any([signal,AbortSignal.timeout(45_000)]);
    for(const test of recipe.cases){
      if(deadline.aborted)break;
      const nonce='willyou-start:'+randomUUID();
      const container=makeContainer(rt,[{host:snapshot,target:candidatePath}],candidatePath,
        ['-I','-S','-B','-c',bootstrap,join(candidatePath,recipe.entry),nonce,...test.args]);
      try{
        const result=await runCase(rt,container.id,test.stdin,deadline);
        cases.push(pythonAuthorCase(test,nonce,result,inspectExit(rt,container.id)));
      }finally{container.remove();}
    }
    rt.assertCurrent();
    return {snapshot:identity,recipeDigest:botCanonicalDigest(recipe),runtimeDigest:rt.runtimeDigest,runtimeVersion:version,environmentDigest,
      command:'python-container-loopback' as const,isolation,startedAt,endedAt:Date.now(),cases,
      complete:!deadline.aborted&&cases.length===recipe.cases.length&&cases.every(test=>test.status!=='unknown')};
  });
}

export function pythonRuntimeId(runtime:'python-container'|'python-observer'='python-container'){
  return 'software-runtime:'+botCanonicalDigest({runtime,image});
}
function pythonEnvironmentDigest(observed:ReturnType<typeof probe>,runtime?:'python-observer'){
  return botCanonicalDigest({runtimeDigest:pythonRuntimeId(runtime).slice('software-runtime:'.length),observed});
}

const peerReady=z.object({port:z.number().int().min(1).max(65535)}).strict();
const namespace=z.string().regex(/^(net|pid):\[\d+\]$/);
const probePeer=`import json, os, socket
from pathlib import Path
assert not Path("/oracle").exists()
with socket.socket() as server:
    server.bind(("127.0.0.1", 0))
    server.listen()
    server.settimeout(8)
    print(json.dumps({"port": server.getsockname()[1]}), flush=True)
    with server.accept()[0] as visitor:
        visitor.sendall(json.dumps([os.readlink("/proc/self/ns/" + kind) for kind in ("net", "pid")]).encode() + b"\\n")
    with server.accept()[0] as visitor:
        visitor.recv(1)
`;
const probeOracle=`import json, os, socket, sys
from pathlib import Path
assert not Path("/candidate").exists() and not Path("/launcher").exists()
assert "CapEff:\\t0000000000000000" in Path("/proc/self/status").read_text()
assert "NoNewPrivs:\\t1" in Path("/proc/self/status").read_text()
with socket.create_connection(("127.0.0.1", int(sys.argv[1])), timeout=2) as visitor:
    peer_net, peer_pid = json.loads(visitor.makefile("rb").readline(128))
assert peer_net == os.readlink("/proc/self/ns/net")
assert peer_pid != os.readlink("/proc/self/ns/pid")
print(json.dumps({"network": peer_net, "candidate": peer_pid, "observer": os.readlink("/proc/self/ns/pid")}))
`;
const runOracle=`import runpy, sys
entry, marker, *args = sys.argv[1:]
sys.stderr.write(marker + "\\n")
sys.stderr.flush()
sys.argv = [entry, *args]
sys.path.insert(0, "/oracle")
try:
    runpy.run_path(entry, run_name="__main__")
except SystemExit as finished:
    if finished.code is None or isinstance(finished.code, int) and 0 <= finished.code <= 255:
        sys.stderr.write(marker + ":finished\\n")
        sys.stderr.flush()
    raise
else:
    sys.stderr.write(marker + ":finished\\n")
    sys.stderr.flush()
`;

function startPeer(rt:Transport,id:string,signal?:AbortSignal){
  signal?.throwIfAborted();
  if(rt.command(['container','start',id],8000).status!==0)
    throw new SoftwareVerificationBlocked('isolation-not-proven');
  const deadline=Date.now()+5000;
  do{
    signal?.throwIfAborted();
    const logs=rt.command(['container','logs',id],1000);
    if(logs.status!==0)throw new SoftwareVerificationBlocked('isolation-not-proven');
    const end=logs.stdout.indexOf(10);
    if(end>=0){
      if(end>64)throw Error('候选没有发出可核对的本机就绪端口');
      return peerReady.parse(JSON.parse(logs.stdout.subarray(0,end).toString('utf8'))).port;
    }
    const state=rt.command(['container','inspect','--format','{{.State.Running}}',id],1000);
    if(state.status!==0||state.stdout.toString('utf8').trim()!=='true')break;
  }while(Date.now()<deadline);
  throw Error('候选启动结束前没有发出可核对的本机就绪端口');
}

function probeObserver(root:string,rt:Transport){
  const author=probe(root,rt,'observer'),peerFiles=join(root,'peer-probe'),oracleFiles=join(root,'oracle-probe');
  mkdirSync(peerFiles,{mode:0o755});mkdirSync(oracleFiles,{mode:0o755});
  const peer=makeContainer(rt,[{host:peerFiles,target:'/launcher'}],'/launcher',['-I','-S','-B','-c',probePeer]);
  try{
    const port=startPeer(rt,peer.id);
    const oracle=makeContainer(rt,[{host:oracleFiles,target:'/oracle'}],'/oracle',['-I','-S','-B','-c',probeOracle,String(port)],peer.id);
    try{
      const result=rt.command(['container','start','--attach',oracle.id],8000);
      if(result.status!==0||result.stderr.length)throw new SoftwareVerificationBlocked('isolation-not-proven');
      const actual=z.object({network:namespace,candidate:namespace,observer:namespace}).strict().parse(JSON.parse(result.stdout.toString('utf8')));
      if(!actual.network.startsWith('net:')||!actual.candidate.startsWith('pid:')||!actual.observer.startsWith('pid:')||
        actual.candidate===actual.observer)throw new SoftwareVerificationBlocked('isolation-not-proven');
      return {...author,policyDigest:botCanonicalDigest({base:author.policyDigest,probePeer,probeOracle,runOracle,topology:'private-pids-shared-loopback'}),
        isolation:{...isolation,independentObserver:true as const}};
    }finally{oracle.remove();}
  }finally{peer.remove();}
}

function writeBundle(root:string,bundle:ObserverRecipe['oracle'],read:PythonSourceReader){
  mkdirSync(root,{mode:0o755});
  for(const file of bundle.files){
    const bytes=read(file.content);
    if(bytes.length!==file.content.bytes||hash(bytes)!==file.content.digest)
      throw Error('独立验证的冻结源文件实际字节不符');
    const path=join(root,file.path);
    mkdirSync(dirname(path),{recursive:true,mode:0o755});
    writeFileSync(path,bytes,{mode:0o444,flag:'wx'});
  }
}

function inspectExit(rt:Transport,id:string){
  const result=rt.command(['container','inspect','--format','{{json .State}}',id]);
  if(result.status!==0)throw Error('独立验证容器的真实退出状态不可核');
  return z.object({Running:z.boolean(),ExitCode:z.number().int().min(0).max(255)}).parse(JSON.parse(result.stdout.toString('utf8')));
}

export async function runApprovedPythonObservation(root:string,ref:TreeRef,rawRecipe:unknown,signal:AbortSignal,
  expectedEnvironment:string,read:PythonSourceReader,
){
  const recipe=pythonObserverRecipeSchema.parse(rawRecipe);
  const startedAt=Date.now(),deadline=AbortSignal.any([signal,AbortSignal.timeout(180_000)]);
  const runs=[];
  for(let index=0;index<recipe.runs;index++){
    const report=await withSoftwareVerificationSnapshot(root,ref,recipe,deadline,true,async ({run,snapshot,identity})=>{
      const rt=transport(run),observed=probeObserver(run,rt),environmentDigest=pythonEnvironmentDigest(observed,'python-observer');
      if(expectedEnvironment!==environmentDigest)throw new SoftwareVerificationBlocked('isolation-not-proven');
      const launcher=join(run,'launcher'),oracle=join(run,'oracle');
      writeBundle(launcher,recipe.launcher,read);writeBundle(oracle,recipe.oracle,read);
      const cases=[],processes=[];
      for(const test of recipe.cases){
        deadline.throwIfAborted();
        const peer=makeContainer(rt,[{host:snapshot,target:candidatePath},{host:launcher,target:'/launcher'}],candidatePath,
          ['-I','-B',join('/launcher',recipe.launcher.entry),join(candidatePath,recipe.entry),test.id]);
        try{
          const port=startPeer(rt,peer.id,deadline);
          const nonce='willyou-start:'+randomUUID(),marker=Buffer.from(nonce+'\n'),finished=Buffer.from(nonce+':finished\n');
          const observer=makeContainer(rt,[{host:oracle,target:'/oracle'}],'/oracle',
            ['-I','-S','-B','-c',runOracle,join('/oracle',recipe.oracle.entry),nonce,String(port),...test.args],peer.id);
          try{
            const result=await runCase(rt,observer.id,test.stdin,deadline);
            const observerExit=inspectExit(rt,observer.id),candidateExit=inspectExit(rt,peer.id);
            const launched=result.stderr.subarray(0,marker.length).equals(marker);
            const completed=launched&&result.stderr.length>=marker.length+finished.length&&result.stderr.subarray(-finished.length).equals(finished);
            const stderr=launched?result.stderr.subarray(marker.length,completed?-finished.length:undefined):result.stderr;
            const exitCode=completed&&!observerExit.Running&&observerExit.ExitCode===result.exitCode?result.exitCode:null;
            const matches=exitCode===test.expectedExitCode&&result.stdout.equals(Buffer.from(test.expectedStdout))&&stderr.equals(Buffer.from(test.expectedStderr));
            cases.push({id:test.id,exitCode,stdout:result.stdout.toString('base64'),stderr:stderr.toString('base64'),
              status:!result.complete||exitCode===null?'unknown':matches?'pass':'fail',stdoutDigest:hash(result.stdout),stderrDigest:hash(stderr)});
            processes.push({id:test.id,candidate:peer.id,observer:observer.id,port,
              candidateExit:candidateExit.Running?null:candidateExit.ExitCode,observerExit:exitCode});
          }finally{observer.remove();}
        }finally{peer.remove();}
      }
      return {snapshot:identity,runtimeDigest:rt.runtimeDigest,environmentDigest,cases,processes};
    });
    runs.push(report);
  }
  const first=runs[0]!;
  if(runs.some(run=>run.runtimeDigest!==first.runtimeDigest||run.environmentDigest!==first.environmentDigest||
    botCanonicalDigest(run.snapshot)!==botCanonicalDigest(first.snapshot)))throw Error('独立复验没有使用同一冻结环境和 Git 版本');
  return {snapshot:first.snapshot,recipeDigest:botCanonicalDigest(recipe),runtimeDigest:first.runtimeDigest,runtimeVersion:version,
    environmentDigest:first.environmentDigest,command:'python-independent-observer' as const,
    isolation:{...isolation,independentObserver:true as const},startedAt,endedAt:Date.now(),cases:first.cases,
    observation:{sourcesDigest:botCanonicalDigest({oracle:recipe.oracle,launcher:recipe.launcher}),runs:runs.map(({cases,processes})=>({cases,processes}))},
    complete:runs.every(run=>run.cases.every(test=>test.status!=='unknown'))};
}
