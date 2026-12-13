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

export async function observeProjectFiles({p1,p2,click,inspect,obs,until,shot,save}){
  assert.notEqual(p1.id,p2.id);assert.notEqual(p1.root,p2.root);
  for(const project of [p1,p2])assert.deepEqual((await inspect('projects.get',project.id)).dirs.map(dir=>dir.path),[project.root]);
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
  const p1Rows=await inFilePanel(p1);
  const p2Rows=await inFilePanel(p2);
  for(const [i,entry] of p1Rows.entries()){
    assert.equal(entry.file,p2Rows[i].file);
    assert.notEqual(entry.editorDigest,p2Rows[i].editorDigest);
  }
  const result={p1:p1Rows,p2:p2Rows,actualFileOwnership:true,phase:'before-O1-transfer'};
  save('actual-C1-file-project-ownership-before-transfer',result,'wx');
  return result;
}
