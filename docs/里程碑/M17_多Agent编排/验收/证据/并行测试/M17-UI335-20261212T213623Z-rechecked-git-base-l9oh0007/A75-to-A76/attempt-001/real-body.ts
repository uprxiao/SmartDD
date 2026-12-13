import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
it('replays the exact IES326 second author dispatch source and intent readback',async()=>{
  const b=readFileSync('../original-base.json');
  expect(createHash('sha256').update(b).digest('hex')).toBe('ee0c06d5ce7d5fa17f12c4f64e1fc63c90d1178e5f49c735c8b3baf7a28398b9');
  const intent=JSON.parse(b.toString()),parsed=managedGitBaseSchema.parse(intent);
  expect(parsed).toStrictEqual(intent);
  expect(Object.keys(intent.source)).toEqual(['path','device','inode','directoryId']);
  expect(Object.keys(parsed.source!)).toEqual(['directoryId','path','device','inode']);
  expect(JSON.stringify(parsed)).not.toBe(JSON.stringify(intent));
  const {result,delegateManaged}=dispatch(intent,()=>parsed);
  await expect(result).resolves.toStrictEqual(intent);
  expect(delegateManaged).toHaveBeenCalledTimes(1);
});
