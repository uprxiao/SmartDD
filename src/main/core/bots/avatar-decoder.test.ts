import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {makeBotAvatarDecoder} from './avatar-decoder';

// Actual 64x64 static WebP from the isolated B004 fixture. The original
// production app previewed these exact bytes but rejected saving with nativeImage.
const original=Buffer.from('UklGRhoCAABXRUJQVlA4IA4CAADwEQCdASpAAEAAPi0UiEKhoSEXCSQAGALEsQA76Pmf4wfkz0fW1XfLDAvw35M+wD+AfiB1AH9g/QDfAfwD/AfsB7IH6AdgB/QP8B1gHoLdJz+0f7Qex3CAHWlmgH9V0UbUUf0bzSv4DwD/YA/jH8u/xX8n4Sj9dB4tZecgw83hbF68HI70k/jIo5dYXshsQEClbrbWAAMhAAD+/KaX/xw/v/7/VNnyr9PwzzPqPSca9Y3//5yyMJVyUEqYzKZs1YpmQtZ7p4cp//9fOtRZcmxB5som/IN8EnYBz3+8X/n5P9ak8PlPWbJsLheDVrYfRgJxCubtidg3lMyWRDBI+Sx3BgXShlxYpriE2vHpqyN4T410g8pw/RWfBFLVpX8EVtUfLQuWeNoPqGpB7k9DKlQuha9cV1OUJcx4amsXFTiY1SN7ILBR1Wh+fq76TYsKz0903Ib7/8Xz3gWlvN5LxuUUfM/2K3ENrwO9//p05sNDt4p8aDgboh4/56a4X9RF9571qzDoXGNBy2pwuuXA+R3NO3/E2YSHcF+Lo243fc+Rt6Rfu8dLzkibeNV6VZ18RUitAUVs4yWX4777JIyEcMyn2/vkyPrkzcFz1vioDdQsds4eX15G9LBo0h7kHHhGZJ1G5gYHV1l18ymAaWeyN6WuKS8DOwmEAv/WHSnKplrzw+H9moh0sBEZHle1QAAA','base64');
describe.skipIf(process.platform!=='darwin')('B004 actual byte-only avatar ImageIO decoder',()=>{
  let root:string|undefined,executable:string;
  beforeAll(()=>{
    if(process.env.SMARTDD_PREBUILT_TEST_FILE_BROKER){executable=process.env.SMARTDD_PREBUILT_TEST_FILE_BROKER;return;}
    root=mkdtempSync(join(tmpdir(),'wy-avatar-b004-'));executable=join(root,'willyou-files');
    execFileSync('xcrun',['clang++','-std=c++17','-fobjc-arc','-O1','-Wno-deprecated-declarations','-framework','Foundation','-framework','AppKit','-framework','ImageIO','-framework','CoreGraphics','-framework','CoreText',resolve('native/files/broker.mm'),'-o',executable]);
  },120000);
  afterAll(()=>{if(root)rmSync(root,{recursive:true,force:true});});
  it('decodes the exact originally rejected WebP through the real bounded native helper; rejects incomplete and non-image bytes',()=>{
    const decode=makeBotAvatarDecoder(()=>null,executable),before=Buffer.from(original);
    expect(decode(original)).toEqual({width:64,height:64});expect(original.equals(before)).toBe(true);
    expect(decode(original.subarray(0,original.length-1))).toBeNull();
    // Structurally complete RIFF, but does not contain a decodable image.
    const fake=Buffer.alloc(22);fake.write('RIFF',0);fake.writeUInt32LE(14,4);fake.write('WEBPVP8 ',8);fake.writeUInt32LE(2,16);
    expect(decode(fake)).toBeNull();
    expect(decode(Buffer.from('not an image despite the extension'))).toBeNull();
    expect(makeBotAvatarDecoder(()=>null,join(tmpdir(),'absent-avatar-broker'))(original)).toBeNull();
  });
  it('does not let this avatar-only WebP entry widen the existing Office raster operation',()=>{
    const response=execFileSync(executable,[],{input:JSON.stringify({operation:'avatar-webp-inspect',mime:'image/webp',base64:original.toString('base64')}),encoding:'utf8'});
    expect(JSON.parse(response)).toEqual({result:{width:64,height:64}});
    expect(()=>execFileSync(executable,[],{input:JSON.stringify({operation:'raster-inspect',mime:'image/webp',base64:original.toString('base64')}),stdio:['pipe','pipe','pipe']})).toThrow();
    const badType=()=>execFileSync(executable,[],{input:JSON.stringify({operation:'avatar-webp-inspect',mime:'image/png',base64:original.toString('base64')}),stdio:['pipe','pipe','pipe']});
    expect(badType).toThrow();
  });
});
