import { mkdtempSync,mkdirSync,realpathSync,rmSync,symlinkSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect,it } from 'vitest';
import { assertCodexSkillDiscoveryCurrent,assertCodexSkillDiscoveryReceipt,confirmCodexSkillDiscovery,freezeCodexSkillDiscovery,supportsCodexSkillOnlyDiscovery } from './codex-skill-discovery';

function fixture(){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'willyou-codex-skill-discovery-'))),cwd=join(root,'project'),library=join(root,'library','format-fixture');
  mkdirSync(library,{recursive:true});mkdirSync(join(cwd,'.agents','skills'),{recursive:true});
  const sourcePath=join(library,'SKILL.md'),target=join(cwd,'.agents','skills','format-fixture');
  writeFileSync(sourcePath,'---\nname: format-fixture\ndescription: benign synthetic format method\n---\n');symlinkSync(library,target,'dir');
  const selected=[{id:'fixture-selection',name:'format-fixture',sourcePath}],projection={configured:['fixture-selection'],references:[{name:'format-fixture',path:join(target,'SKILL.md')}],issues:[]};
  return {root,cwd,sourcePath,target,selected,projection,expectation:freezeCodexSkillDiscovery(selected,projection),close:()=>rmSync(root,{recursive:true,force:true})};
}

it('admits only the observed ordinary Skill directory version and platform, never general adapter grades',()=>{
  expect(supportsCodexSkillOnlyDiscovery('0.173.0','darwin','arm64')).toBe(true);
  for(const version of ['0.166.0','0.172.0','0.174.0',undefined])expect(supportsCodexSkillOnlyDiscovery(version,'darwin','arm64')).toBe(false);
  expect(supportsCodexSkillOnlyDiscovery('0.173.0','darwin','x64')).toBe(false);expect(supportsCodexSkillOnlyDiscovery('0.173.0','linux','arm64')).toBe(false);
});
it('binds the selected registry source to the actual canonical discovery path with an exact file receipt',()=>{
  const f=fixture();try{
    const listed={data:[{cwd:f.cwd,errors:[],skills:[{name:'format-fixture',path:f.sourcePath,enabled:true,scope:'user'},{name:'other-native',path:'/ordinary/unrelated/SKILL.md',enabled:true,scope:'system'}]}]};
    const receipt=confirmCodexSkillDiscovery(f.expectation,f.cwd,listed);
    expect(receipt).toMatchObject({kind:'listed',refs:[{id:'fixture-selection',name:'format-fixture',path:f.projection.references[0].path,nativePath:f.sourcePath,digest:f.expectation.refs[0].digest}]});
    assertCodexSkillDiscoveryReceipt(f.expectation,f.cwd,receipt);assertCodexSkillDiscoveryCurrent(f.expectation,f.selected);
    expect(()=>assertCodexSkillDiscoveryReceipt(f.expectation,f.cwd,undefined)).toThrow('回执');
    expect(()=>confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{cwd:f.cwd,errors:[],skills:[]}]})).toThrow('唯一发现');
    expect(()=>confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{cwd:f.cwd,errors:[],skills:[{name:'format-fixture',path:f.sourcePath,enabled:false,scope:'user'}]}]})).toThrow('唯一发现');
    expect(()=>confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{cwd:f.cwd,errors:[],skills:[listed.data[0].skills[0],listed.data[0].skills[0]]}]})).toThrow('唯一发现');
    expect(()=>confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{...listed.data[0],errors:[{path:f.sourcePath,message:'fixture unreadable directory'}]}]})).toThrow('项目或结构不符');
    expect(()=>confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{...listed.data[0],errors:undefined}]})).toThrow('项目或结构不符');
    const project={name:'other-project-skill',path:'/ordinary/canonical-project/SKILL.md',enabled:true,scope:'repo'};
    expect(()=>confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{...listed.data[0],skills:[...listed.data[0].skills,project]}]},true)).toThrow('原生项目 Skill 仍启用');
    expect(confirmCodexSkillDiscovery(f.expectation,f.cwd,{data:[{...listed.data[0],skills:[...listed.data[0].skills,{...project,enabled:false}]}]},true).refs).toHaveLength(1);
  }finally{f.close();}
});
it('does not carry a selected method into a subsequent turn when its registry selection or exact file changes',()=>{
  const f=fixture();try{
    expect(()=>assertCodexSkillDiscoveryCurrent(f.expectation,[])).toThrow('已变化');
    expect(()=>freezeCodexSkillDiscovery(f.selected,{...f.projection,configured:[],references:[]})).toThrow('投影');
    writeFileSync(f.sourcePath,'new legitimate document revision');
    expect(()=>assertCodexSkillDiscoveryCurrent(f.expectation,f.selected)).toThrow('文件或投影已变化');
  }finally{f.close();}
});
