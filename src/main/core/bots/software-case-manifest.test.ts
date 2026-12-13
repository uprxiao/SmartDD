import {randomUUID} from 'node:crypto';
import {expect,it} from 'vitest';
import {botArtifactRefSchema} from '@shared/bot-execution';
import {markdownTemplate,renderArtifact} from './work-markdown';
import {readCoveredSoftwareCases} from './software-case-manifest';

const recipe=[{id:'due-count',stdin:'',args:[],expectedStdout:'3\n',expectedStderr:'',expectedExitCode:0}];
const block=(data:string)=>'逐条核对当前数量。\n\n```willyou-software-cases\n'+data+'\n```';
const data=(cases:typeof recipe)=>JSON.stringify({schema:'willyou-software-cases/v1',cases},null,2);
function covered(cases:string){
  const sections=Object.fromEntries(markdownTemplate('test-cases').sections.map(([key])=>[key,key==='cases'?cases:'当前已核原输入。']));
  const ref=botArtifactRefSchema.parse({artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'a'.repeat(64)});
  const {bytes}=renderArtifact('test-cases',{},sections);
  return {artifact:{ref,markdown:bytes.toString('utf8')},reviews:[{receiptId:randomUUID(),memberId:randomUUID(),evidenceIds:[randomUUID()]}]};
}

it('retains the exact reviewed case bytes and rejects a changed expected result under the same case ID',()=>{
  const original=covered(block(data(recipe))),{bindings:result}=readCoveredSoftwareCases([original],recipe);
  expect(result).toMatchObject([{artifact:original.artifact.ref,reviews:original.reviews,cases:['due-count']}]);
  const changed=covered(block(data([{...recipe[0],expectedStdout:'9\n'}])));
  expect(()=>readCoveredSoftwareCases([changed],recipe)).toThrow('输入或预期与冻结配方不符');
  const distinct=covered(block(data(recipe))+'\n\n补充当前边界说明。');
  expect(readCoveredSoftwareCases([distinct],recipe).bindings[0].sectionDigest).not.toBe(result[0].sectionDigest);
});

it('rejects a missing block, duplicate fields and duplicate cases across separately covered artifacts',()=>{
  expect(()=>readCoveredSoftwareCases([],recipe)).toThrow('输入或预期与冻结配方不符');
  expect(()=>readCoveredSoftwareCases([covered('人读覆盖结果。')],recipe)).toThrow('缺唯一可核的软件用例块');
  const ambiguous=data(recipe).replace('"expectedExitCode": 0','"expectedExitCode": 1,\n      "expectedExitCode": 0');
  expect(()=>readCoveredSoftwareCases([covered(block(ambiguous))],recipe)).toThrow('无法无歧义核对原字段');
  const manifest=block(data(recipe));
  expect(()=>readCoveredSoftwareCases([covered(manifest),covered(manifest)],recipe)).toThrow('同一软件用例编号');
});

it('accepts only a top-level closed case block rendered as code',()=>{
  const manifest=block(data(recipe));
  expect(()=>readCoveredSoftwareCases([covered('````markdown\n'+manifest+'\n````')],recipe)).toThrow('缺唯一可核的软件用例块');
  expect(()=>readCoveredSoftwareCases([covered(manifest.split('\n').map(line=>'> '+line).join('\n'))],recipe)).toThrow('缺唯一可核的软件用例块');
  expect(()=>readCoveredSoftwareCases([covered(manifest.slice(0,-4))],recipe)).toThrow('缺唯一可核的软件用例块');
});

it('builds an independently covered case set after launch when the approval did not freeze assertions',()=>{
  const first=covered(block(data(recipe)));
  const laterCase={...recipe[0],id:'late-bound-input',stdin:'9\n',expectedStdout:'9\n'};
  const second=covered(block(data([laterCase])));
  const verified=readCoveredSoftwareCases([first,second]);
  expect(verified.cases).toEqual([...recipe,laterCase]);
  expect(verified.bindings.map(binding=>binding.reviews)).toEqual([first.reviews,second.reviews]);
  expect(()=>readCoveredSoftwareCases([])).toThrow();
});
