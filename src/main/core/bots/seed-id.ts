import { createHash } from 'node:crypto';
// Stable namespace-derived UUID, reserved for bundled product seeds. Never a
// display name, account identity or authority to adopt a native capability.
export function botSeedId(kind:string,key:string){
  const bytes=createHash('sha256').update('willyou.bot-seed/v1\0'+kind+'\0'+key).digest().subarray(0,16);
  bytes[6]=(bytes[6]&15)|80;bytes[8]=(bytes[8]&63)|128;
  const h=bytes.toString('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
