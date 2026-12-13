import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createHash } from 'node:crypto';

const files=['docs/spec.md','docs/result.txt'];
const sha=data=>createHash('sha256').update(data).digest('hex');
const selectedRoot=path=>'.fw-root-folder[title='+JSON.stringify(path)+']';
const treeRow=path=>'[data-testid="file-workspace"] [role="treeitem"][data-file-path='+JSON.stringify(path)+']';
const projectRow=id=>'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(id)+']';
const byPath=path=>'[data-testid="file-workspace"] [role="tab"][title='+JSON.stringify(path)+'][aria-selected="true"]';
const visibleCount=selector=>[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length).length;
function editor(tab){
  const visible=e=>!!e?.getClientRects().length;
  if(!visible(document.querySelector(tab)))return null;
  const panel=document.querySelector('[data-testid="file-workspace"]');
  const active=[...panel.querySelectorAll('.fw-content .cm-editor')].find(visible);
  const content=active?.querySelector('.cm-content');
  const state=(content?.cmTile??active?.cmTile)?.root?.view?.state;
  return state?{source:state.doc.toString()}:null;
}
export function offlineFileExpressions(expression,p1){return [expression(visibleCount,selectedRoot(p1)),expression(editor,byPath(join(p1,files[0])))];}

export async function compareP2Files(config){
  const {p1,p2,click,button,fill,inspect,obs,until,shot,reserve,save,sameP1}=config;
  const p2Name='M18-B025 A75 独立对照项目 P2';
  const getProjects=()=>inspect('projects.list',{includeArchived:false});
  const inFilePanel=async({id,root,lane})=>{
    await click({selector:projectRow(id)+' [data-testid="sidebar-project-more"]'});
    await click({selector:'[data-testid="sidebar-project-edit"]'});
    const toggler='[data-testid="project-files"]';
    const open=await until(()=>obs(s=>document.querySelector(s)?.getAttribute('aria-pressed')??null,toggler),v=>v!==null,'project file toolbar');
    if(open==='false')await click({selector:toggler});
    const folderRoot=selectedRoot(root);
    await until(()=>obs(visibleCount,folderRoot),n=>n===1,'registered actual project directory root');
    if(await obs(visibleCount,folderRoot+'[aria-expanded="false"]'))await click({selector:folderRoot});
    const docs=treeRow(join(root,'docs'));
    await until(()=>obs(visibleCount,docs),n=>n===1,'actual docs folder');
    if(await obs(visibleCount,docs+'[aria-expanded="false"]'))await click({selector:docs});
    const rows=[];
    for(const file of files){
      const absolute=join(root,file),tab=byPath(absolute);
      await click({selector:treeRow(absolute)});
      await until(()=>obs(visibleCount,tab),n=>n===1,'selected exact normal file tab');
      const sourceButton='[data-testid="file-workspace"] button[aria-label="查看源码"]';
      if(file.endsWith('.md')&&await obs(visibleCount,sourceButton))await click({selector:sourceButton});
      const raw=readFileSync(absolute);
      const expected=raw.toString().replace(/^\ufeff/,'').replace(/\r\n?/g,'\n');
      const actual=await until(()=>obs(editor,tab),v=>v?.source===expected,'actual editor contents for exact file tab');
      rows.push({lane,id,root,file,absolute,diskDigest:sha(raw),editorDigest:sha(actual.source)});
      await shot(lane+'-'+basename(file));
    }
    return rows;
  };
  await click({selector:'[data-testid="nav-home"]'});
  assert(!(await getProjects()).some(row=>row.name===p2Name));
  await click({selector:'[data-testid="sidebar-new-project"]'});
  await button('新建项目','[role="menuitem"]');
  await fill({selector:'#project-name'},p2Name);
  await fill({selector:'#project-dir'},p2);
  reserve('p2-registration',{name:p2Name,root:p2});
  await button('创建','[role="dialog"] button');
  const record=await until(async()=>(await getProjects()).find(row=>row.name===p2Name),Boolean,'unique actual P2 project');
  assert.notEqual(record.id,p1.id);
  const registered=await inspect('projects.get',record.id);
  assert.deepEqual(registered.dirs.map(dir=>dir.path),[p2]);
  const p1Rows=await inFilePanel(p1);
  const p2Rows=await inFilePanel({id:record.id,root:p2,lane:'P2'});
  for(const [i,entry] of p1Rows.entries()){
    assert.equal(entry.file,p2Rows[i].file);
    assert.notEqual(entry.editorDigest,p2Rows[i].editorDigest);
  }
  assert.deepEqual(await inspect('botTeams.list',{projectId:record.id,includeArchived:false}),[]);
  assert(!(await inspect('agentTasks.list')).some(row=>row.projectId===record.id));
  await sameP1();
  const result={p1:p1Rows,p2:p2Rows,sameP1TaskWorkRun:true,p2NoModelInput:true,p2O2AndParallelTeamNotExecuted:true};
  save('actual-B025-P2-file-project-ownership',result,'wx');
  return result;
}
