import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync,constants,existsSync,fstatSync,lstatSync,openSync,readdirSync,readFileSync,readlinkSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';

const root='/private/tmp/willyou-python-runner-proof.RcIKZJ7e';
assert.equal(realpathSync(root),root);
const runs=join(root,'runs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>JSON.parse(readFileSync(join(runs,name+'.json'),'utf8'));
const details=s=>({device:String(s.dev),inode:String(s.ino),size:Number(s.size),mode:(s.mode&0o7777n).toString(8),
    uid:Number(s.uid),gid:Number(s.gid),mtimeNs:String(s.mtimeNs),ctimeNs:String(s.ctimeNs)});
const same=(a,b)=>assert.deepEqual(details(a),details(b));
function pathInfo(source) {
  const at=lstatSync(source,{bigint:true}),base=details(at);
  if(at.isSymbolicLink())return {...base,kind:'symlink',link:readlinkSync(source),realpath:realpathSync(source)};
  if(at.isDirectory())return {...base,kind:'directory',realpath:realpathSync(source)};
  assert(at.isFile());
  const fd=openSync(source,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    same(at,fstatSync(fd,{bigint:true}));
    const data=readFileSync(fd);
    same(at,fstatSync(fd,{bigint:true}));same(at,lstatSync(source,{bigint:true}));
    return {...base,kind:'file',realpath:realpathSync(source),sha256:sha(data)};
  }finally{closeSync(fd);}
}
const command=(path,args)=>{
  const x=spawnSync(path,args,{cwd:root,encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:join(root,'isolated-home'),LANG:'C',LC_ALL:'C'},
    timeout:8000,maxBuffer:1024*1024});
  return {code:x.status,stdout:x.stdout??'',stderr:x.stderr??'',error:x.error?.message??null};
};
function signed(path) {
  const described=command('/usr/bin/codesign',['-dvvv','--arch','arm64',path]);
  const checked=command('/usr/bin/codesign',['--verify','--strict','--verbose=2',path]);
  const links=command('/usr/bin/otool',['-arch','arm64','-L',path]);
  const attributes=[...described.stderr.split('\n'),...described.stdout.split('\n')]
    .filter(s=>/^(Executable|Identifier|Format|CodeDirectory|CDHash|Signature|Authority|TeamIdentifier|Runtime Version|Sealed Resources)=/.test(s)||s.startsWith('CodeDirectory '));
  return {identity:pathInfo(path),signature:{status:described.code,attributes},strictVerify:checked,dylibs:links};
}
function scan(base) {
  const entries={};
  function walk(dir){
    for(const entry of readdirSync(dir).sort()){
      const file=join(dir,entry),rel=relative(base,file),k=lstatSync(file);
      if(rel==='site-packages'){entries[rel]={kind:'excluded-global-site',root:pathInfo(file)};continue;}
      if(k.isDirectory()){
        entries[rel]=pathInfo(file);walk(file);
      }else entries[rel]=pathInfo(file);
    }
  }
  walk(base);
  const files=Object.values(entries).filter(e=>e.kind==='file');
  const hostUid=process.getuid();
  return {root:pathInfo(base),files:files.length,bytes:files.reduce((n,f)=>n+f.size,0),
    pyc:Object.keys(entries).filter(p=>p.endsWith('.pyc')).length,
    links:Object.values(entries).filter(e=>e.kind==='symlink').length,
    filesWritableByCurrentUidMode:files.filter(e=>e.uid===hostUid&&(parseInt(e.mode,8)&0o200)).length,
    entries};
}
for(const name of ['xcode','homebrew']){
  const clean=read(name+'-clean'),trap=read(name+'-trap'),noSite=read(name+'-no-site');
  for(const probe of [clean,trap,noSite]){
    assert.equal(probe.realExecutable,clean.realExecutable);
    assert.equal(probe.trapVisible,false);assert.deepEqual(probe.importErrors,{});
    assert.equal(probe.dyldObserverError,null);assert.equal(probe.localSmokes.networkConnectAttempts,0);
    assert.equal(probe.cwd,join(root,'private-cwd'));assert.equal(probe.home,join(root,'isolated-home'));
  }
  assert.deepEqual(clean.moduleOrigins,trap.moduleOrigins);
  assert.deepEqual(clean.moduleOrigins,noSite.moduleOrigins);
  assert.equal(noSite.flags.no_site,1);assert.deepEqual(noSite.siteEffects,{});
  assert.equal(noSite.paths.filter(p=>p.exists).length,2);
  const [entry,exe]=readFileSync(join(runs,name+'.path'),'utf8').trim().split('\n');
  assert.equal(realpathSync(entry),exe);assert.equal(exe,clean.realExecutable);
  const stdlib=clean.stdlib;
  const first=scan(stdlib), second=scan(stdlib);
  assert.deepEqual(first,second);
  const imagePaths=[...new Set(noSite.nonSystemDyldImagesWithObserver)].sort();
  const binaries={};
  for(const file of [exe,...imagePaths]){
    assert(file.startsWith(name==='xcode'?'/Applications/Xcode.app/':'/opt/homebrew/Cellar/'));
    const fileReal=realpathSync(file);
    if(!Object.hasOwn(binaries,fileReal))binaries[fileReal]=signed(fileReal);
  }
  const externalSite=clean.paths.filter(p=>p.exists&&!noSite.paths.some(x=>x.text===p.text)).map(p=>{
    const dir=p.realpath;
    return {realpath:dir,identity:pathInfo(dir),pth:readdirSync(dir).filter(n=>n.endsWith('.pth')).sort().map(n=>({name:n,...pathInfo(join(dir,n))}))};
  });
  const phy={
    name,version:clean.version,arch:clean.machine,entrypoint:pathInfo(entry),executable:exe,
    standardLibrary:{...first,entries:undefined,manifestSha256:sha(JSON.stringify(first.entries)),twoCompleteScansEqual:true},
    frozenLibraryManifest:join(runs,name+'-stdlib-files.json'),
    ordinaryIsolatedPath:clean.paths,defaultSiteEffects:clean.siteEffects,externalSite,
    noSitePath:noSite.paths,localSmokes:clean.localSmokes,
    lastPhysicalParents:[pathInfo(dirname(exe)),pathInfo(dirname(stdlib)),pathInfo(dirname(dirname(exe)))],
    rawMachOAndSignatures:binaries,nonSystemImages: imagePaths,systemSharedCacheImageCount:noSite.systemDyldImageCount,
  };
  writeFileSync(phy.frozenLibraryManifest,JSON.stringify(first.entries,null,2)+'\n',{mode:0o600});
  writeFileSync(join(runs,name+'-physical.json'),JSON.stringify(phy,null,2)+'\n',{mode:0o600});
  const stats=Object.values(binaries);
  console.log(JSON.stringify({name,ver:clean.versionInfo.slice(0,3),exe,exeSha256:binaries[exe].identity.sha256,
    stdlibFiles:first.files,pyc:first.pyc,stdlibDigest:phy.standardLibrary.manifestSha256,externalSite:externalSite.map(x=>x.realpath),
    signature:binaries[exe].signature.attributes.filter(s=>/^(Signature|TeamIdentifier|CDHash)=/.test(s)),
    strictVerifyStatus:binaries[exe].strictVerify.code,binariesChecked:stats.length,binariesStrictValid:stats.filter(v=>v.strictVerify.code===0).length,
    dylibs:stats.filter(v=>v.dylibs.code===0).length}));
}
