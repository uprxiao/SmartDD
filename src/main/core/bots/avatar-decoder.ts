import {spawnSync} from 'node:child_process';
import {isAbsolute} from 'node:path';
import {z} from 'zod';
import type {BotAvatarDecoder} from './configuration-service';

const maxBytes=2*1024*1024;
const dimensions=z.object({result:z.object({width:z.number().int().positive().max(4096),height:z.number().int().positive().max(4096)}).strict()}).strict();
const webp=(data:Buffer)=>data.length>=12&&data.subarray(0,4).toString('ascii')==='RIFF'&&data.subarray(8,12).toString('ascii')==='WEBP';
/** RIFF length and every chunk must be complete, including alignment. The
 * trusted pixel decoder still has to succeed; a header is not an image. */
function completeWebp(data:Buffer){
  if(!webp(data)||data.readUInt32LE(4)+8!==data.length)return false;
  let offset=12,image=false;
  while(offset<data.length){
    if(offset+8>data.length)return false;
    const name=data.toString('ascii',offset,offset+4),length=data.readUInt32LE(offset+4);
    if(['VP8 ','VP8L','ANMF'].includes(name)&&length>0)image=true;
    offset+=8+length+(length&1);
    if(offset>data.length)return false;
  }
  return image&&offset===data.length;
}
/** Electron's nativeImage does not decode WebP on this macOS runtime.
 * Reuse the shipped, bounded, byte-only macOS ImageIO file helper.
 * No user path, shell, network or renderer-asserted dimensions reach it.
 * This small synchronous prevalidation is bounded because configuration
 * versions are written through an existing synchronous SQLite contract. */
export function makeBotAvatarDecoder(primary:BotAvatarDecoder,brokerExecutable:string,platform:NodeJS.Platform=process.platform):BotAvatarDecoder{
  return data=>{
    if(!data.length||data.length>maxBytes)return null;
    if(!webp(data))return primary(data);
    if(!completeWebp(data))return null;
    if(platform!=='darwin')return primary(data);
    if(!isAbsolute(brokerExecutable))return null;
    try{
      const result=spawnSync(brokerExecutable,[],{input:JSON.stringify({operation:'avatar-webp-inspect',mime:'image/webp',base64:data.toString('base64')}),
        encoding:'utf8',timeout:3000,maxBuffer:64*1024,windowsHide:true,shell:false,env:{PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'}});
      if(result.error||result.status!==0||result.signal||!result.stdout)return null;
      const parsed=dimensions.safeParse(JSON.parse(result.stdout));
      return parsed.success?parsed.data.result:null;
    }catch{return null;}
  };
}
