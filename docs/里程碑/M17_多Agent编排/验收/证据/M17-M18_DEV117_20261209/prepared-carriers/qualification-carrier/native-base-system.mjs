/** Digest-only base observation of an actually accepted system payload.
 * This is not model/role/Work authorization. Caller must independently prove
 * frozen rolePayload (not chosen by model), exact actual physical scope and
 * directory emptiness before using it. No general substring normalization.
 */
import {createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(v).digest('hex');
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,canonical(x)])):v;
const digest=v=>sha(JSON.stringify(canonical(v)));
const same=(a,b)=>digest(a)===digest(b);
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const ephemeral=v=>same(v,{type:'ephemeral'})||same(v,{type:'ephemeral',ttl:'5m'})||same(v,{type:'ephemeral',ttl:'1h'});
const ROLE='@EXACT_FROZEN_MANAGED_ROLE_PAYLOAD@';
const CWD='@EXACT_OWN_PROBE_CWD@';
const MEMORY='@EXACT_OWN_EMPTY_NATIVE_MEMORY_PATH@';
export function nativeBaseSystemShape(system,{rolePayload,cwd,stateRoot,nativeMemoryEmpty}={}){
 if(typeof rolePayload!=='string'||!rolePayload||rolePayload.length>256*1024||typeof cwd!=='string'||!cwd.startsWith('/private/tmp/')||
    typeof stateRoot!=='string'||!stateRoot.startsWith('/private/tmp/')||nativeMemoryEmpty!==true||cwd===stateRoot)return null;
 const blocks=typeof system==='string'?[{type:'text',text:system}]:system;
 if(!Array.isArray(blocks)||!blocks.length||blocks.some(b=>!object(b)||b.type!=='text'||typeof b.text!=='string'||
    !Object.keys(b).every(k=>['type','text','cache_control'].includes(k))||b.cache_control!==undefined&&!ephemeral(b.cache_control)))return null;
 let count=0,roleBlockIndex=-1;
 const ownMemoryPath=stateRoot+'/projects/'+cwd.replace(/[^A-Za-z0-9_-]/g,'-')+'/memory/';
 const normalized=[];
 for(let i=0;i<blocks.length;i++){
  const b=blocks[i];
  if([ROLE,CWD,MEMORY].some(marker=>b.text.includes(marker)))return null;
  const occurrences=b.text.split(rolePayload).length-1;
  if(occurrences){count+=occurrences;roleBlockIndex=i;}
  const text=b.text.split(rolePayload).join(ROLE).split(ownMemoryPath).join(MEMORY).split(cwd).join(CWD)
    .replace(/cc_version=2\.1\.334\.[a-z0-9]{3}(?=;)/g,'cc_version=2.1.334.@billing@');
  normalized.push({type:'text',text});
 }
 if(count!==1)return null;
 return {schema:1,shapeDigest:digest(normalized),blockDigests:normalized.map(digest),roleBlockIndex,blockCount:normalized.length,rolePayloadDigest:sha(rolePayload)};
}
