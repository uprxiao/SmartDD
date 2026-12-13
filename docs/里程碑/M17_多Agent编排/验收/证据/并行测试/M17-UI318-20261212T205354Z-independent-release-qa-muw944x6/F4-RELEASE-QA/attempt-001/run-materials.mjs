import assert from 'node:assert/strict';
import {lstatSync,realpathSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {configurationIdentity,planIdentity,materialForConfirmation,planningPrompt,roles,labels,rolePrompt,criteria,caseBlock} from './scenario.mjs';
export const privateRoot='/private/tmp/willyou-independent-release-qa.muw944x6';
const sha=b=>createHash('sha256').update(b).digest('hex');
const knownInputs={counter:'d7c191a63654205a9b468c5df2c0d51ec57f0bc015442e09793328efd2eb914f',
  spec:'8f77f8c55e6f48812bcd17dee048f13c43a00a8135037b96ca5096eb577a7f6e',
  author:'23be3be784fdfcd804c62d5b32812915d67dabf3fc2bc9c1727190aeed552d6c',
  qa:'70584c664bad536de3a4583af1b99170af791885d224c1c71db6fbda41c96970'};
export function freshProject(path){
  assert.equal(realpathSync(privateRoot),privateRoot);
  assert(path.startsWith(privateRoot+'/a045-f4-project-')&&/^a045-f4-project-[a-z0-9-]+$/.test(path.slice(privateRoot.length+1)));
  assert.notEqual(path,privateRoot+'/a045-f4-project-preflight','preflight repository is retained and cannot be used for a real round');
  assert.equal(realpathSync(path),path);
  assert.equal(lstatSync(path).mode&0o777,0o700);
  for(const [filename,digest] of [['counter.mjs',knownInputs.counter],['spec.md',knownInputs.spec],['author-check.mjs',knownInputs.author],['qa-final.mjs',knownInputs.qa]]){
    const current=join(path,filename);
    const l=lstatSync(current);assert(l.isFile()&&!l.isSymbolicLink()&&l.nlink===1);
    assert.equal(sha(readFileSync(current)),digest);
  }
  return path;
}
export function roleSettings(workTypeId,profilesByRole){
  assert(typeof workTypeId==='string'&&workTypeId.length);
  assert.equal(Object.keys(profilesByRole).length,Object.keys(roles).length);
  for(const key of Object.keys(roles)){
    const target=profilesByRole[key];
    assert(target&&target.model?.kind==='profile'&&typeof target.model.profileId==='string'&&typeof target.model.model==='string'&&target.state==='verified');
    assert(typeof target.readerReceipt==='string'&&target.readerReceipt.length);
    if(key==='A')assert(typeof target.writerReceipt==='string'&&target.writerReceipt.length);
    assert(typeof target.driverId==='string'&&target.driverId.length);
  }
  assert(new Set(Object.values(profilesByRole).map(model=>model.driverId)).size>=2,'F1 needs two actually verified executors in the same round');
  return Object.fromEntries(Object.keys(roles).map(key=>[key,{name:labels[key],description:'独立 F4 合成项目中实际角色的冻结配置',
    avatar:{kind:'initials',color:'#277f86'},workTypeIds:[workTypeId],roleKeys:[roles[key]],model:profilesByRole[key].model,skills:[],
    soul:rolePrompt(key),scope:'仅处理此工作冻结路径、验证、输入和范围。',sop:'按受准原工具读取原合同、执行权限内动作并核实际收据。'}]));
}
export function newDraftMaterials(path,team,scope,workTypeId){
  const project=freshProject(path);
  const config=configurationIdentity(team,scope),material=materialForConfirmation(config);
  const spec=readFileSync(join(project,'spec.md'),'utf8');
  const markdown=spec+'\n\n本轮业务验收使用独立 Node 两项可判定原规格。只允许作者修改 counter.mjs。独立 QA 两次均分别按原用例对专属集成候选快照实测。\n\n'+
    '原业务用例规格如下，实际独立用例成员确认并产出后由 P 审核，QA 从正式输入取得对应版本。\n\n'+caseBlock+'\n\n'+planningPrompt(config);
  return {requirement:{title:'M17-A045 F4 当前专属集成与独立终验',markdown,workTypeId,acceptanceCriteria:criteria,attachments:[material.attachment]},recipeDigest:material.digest};
}
export function plannerInput(team,requirement,scope){
  const actual=planIdentity(team,requirement,scope);
  return '原已确认稿已存在，按产品真实工具读取并绑定当前 revision/digest。'+planningPrompt(actual);
}
