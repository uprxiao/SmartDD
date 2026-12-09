/** Optional host-I callback adapter. No Apps/CLI/model are launched here;
 * no authority is minted. The owner must independently validate current
 * source, PID/birth, original proof, private paths and authorized stage.
 * Write only a new private chain of actual helper observations. */
import assert from 'node:assert/strict';
import {closeSync,fsyncSync,lstatSync,linkSync,mkdirSync,openSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,relative,isAbsolute,sep} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {canonicalJson} from '../applications/manifest';
import type {A005Options} from './dev116-a005-single-document-observed';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const inside=(root:string,p:string)=>{const rel=relative(root,p);return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);};
export function createDev116WorkWitnessWriter(runRoot:string,opts:{
 authorizeStage:A005Options['armStage'];assertScope:A005Options['assertScope'];
}):Pick<A005Options,'armStage'|'observeNativeWitness'|'observeHostCatalog'|'observeHostCall'|'assertScope'>{
 assert(runRoot.startsWith('/private/tmp/')&&realpathSync(runRoot)===runRoot);
 const root=lstatSync(runRoot);assert(root.isDirectory()&&root.uid===process.getuid?.()&&!(root.mode&0o077));
 const path=join(runRoot,'dev116-work-witness');assert(inside(runRoot,path));mkdirSync(path,{mode:0o700});
 let sequence=0,previous:string|null=null;
 let original:Readonly<Record<string,unknown>>|null=null;
 const record=(kind:string,facts:Readonly<Record<string,unknown>>)=>{
  opts.assertScope();
  const dir=lstatSync(path);assert(realpathSync(path)===path&&dir.isDirectory()&&dir.uid===root.uid&&!(dir.mode&0o077));
  const next=sequence+1,payload={schema:1,sequence:next,kind,previousDigest:previous,facts};
  const bytes=canonicalJson(payload),digest=sha(bytes);assert(Buffer.byteLength(bytes)<=256*1024);
  const text=JSON.stringify({payload,digest})+'\n',dest=join(path,String(next).padStart(6,'0')+'-'+kind+'.json');
  const tmp=join(path,'.write-'+randomUUID());const fd=openSync(tmp,'wx',0o600);
  try{writeFileSync(fd,text,'utf8');fsyncSync(fd);}finally{closeSync(fd);}
  try{linkSync(tmp,dest);}finally{unlinkSync(tmp);}
  sequence=next;previous=digest;
 };
 const identity=(facts:Readonly<Record<string,unknown>>)=>Object.fromEntries(['fixture','runRoot','userData','hostIdentity','database','projectId','teamId','leadId','leadRevisionId','workId','requirementRevisionId','requirementDigest','target','originalProof'].map(k=>[k,facts[k]]));
 return {
  assertScope:opts.assertScope,
  async armStage(stage,facts){
   const a=identity(facts);assert.equal(a.runRoot,runRoot);if(original)assert.equal(canonicalJson(a),canonicalJson(original));else original=a;
   record('phase',{stage,...facts});
   // The coordinator, not this writer/HELPER, decides whether the explicitly
   // allowed independent stage can run before the first real request.
   await opts.authorizeStage(stage,facts);
  },
  observeNativeWitness:facts=>record('native',facts),
  observeHostCatalog:facts=>record('catalog',facts),
  observeHostCall:facts=>record('host-call',facts)
 };
}
