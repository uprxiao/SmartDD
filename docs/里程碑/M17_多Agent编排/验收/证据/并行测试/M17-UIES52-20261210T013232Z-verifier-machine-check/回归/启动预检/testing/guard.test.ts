import {afterEach,expect,it,vi} from 'vitest';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {probeBundledSoftwareNode} from '/Users/hx/hx/hxWork/SmartDD/src/main/core/bots/software-node-runtime';
import release from '/Users/hx/hx/hxWork/SmartDD/resources/software-verification/node-release.json';
const control=vi.hoisted(()=>({allowNetwork:false,profiles:0}));
vi.mock('node:child_process',async importOriginal=>{
  const actual=await importOriginal<typeof import('node:child_process')>();
  return {...actual,spawnSync:(executable:string,args:string[],options:Parameters<typeof actual.spawnSync>[2])=>{
    if(control.allowNetwork&&executable==='/usr/bin/sandbox-exec'){
      if(args[0]!=='-p'||!args[1].includes('(deny default)'))throw Error('check requires the original production Seatbelt profile');
      const fault=[...args];fault[1]+=' (allow network*)';
      control.profiles++;
      return actual.spawnSync(executable,fault,options);
    }
    return actual.spawnSync(executable,args,options);
  }};
});
const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{force:true,recursive:true});});
it('requires actual loopback TCP listen and connect denial before accepting a local software runtime',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'guard-')));roots.push(root);
  const resources=process.env.WY_PACKAGE_RESOURCES!;
  const exe=join(resources,'software-node','arm64','node');
  expect(probeBundledSoftwareNode(resources,root,{node:exe,executableDigest:release.darwin.arm64.executableSha256,libraries:[]}))
    .toMatchObject({version:'v'+release.version,isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true,tcpLoopbackDenied:true}});
});

it('reports blocked when the actual kernel accepts a loopback bind under a private relaxed policy',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'guard-open-')));roots.push(root);
  const resources=process.env.WY_PACKAGE_RESOURCES!;
  const exe=join(resources,'software-node','arm64','node');
  try{
    control.allowNetwork=true;
    expect(()=>probeBundledSoftwareNode(resources,root,{node:exe,executableDigest:release.darwin.arm64.executableSha256,libraries:[]}))
      .toThrow('启动检查未能证实');
    expect(control.profiles).toBe(1);
  }finally{control.allowNetwork=false;}
});
