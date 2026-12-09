import assert from 'node:assert/strict';import fs from 'node:fs';import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const result=[];
const phase=process.env.D13_PHASE||'green',dest='/tmp/d13-ui/'+phase;fs.mkdirSync(dest,{recursive:true});
const props=['display','alignItems','justifyContent','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderRadius','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','fontSize','lineHeight','textAlign','color','backgroundColor','height','boxSizing'];
const getStyle=async loc=>loc.evaluate((e,props)=>Object.fromEntries(props.map(k=>[k,getComputedStyle(e)[k]])),props);
for(const theme of ['dark','light']){
 const group=await browser.newPage({viewport:{width:1440,height:900}}),orig=await browser.newPage({viewport:{width:1440,height:900}});const errs=[];for(const p of [group,orig])p.on('pageerror',e=>errs.push(e.message));
 await orig.goto('http://127.0.0.1:5179/?preview=m14&m14=done&theme='+theme);await orig.getByRole('button',{name:'打开右侧面板',exact:true}).first().click();
 await group.goto('http://127.0.0.1:5179/?preview=m18&theme='+theme);await group.getByRole('button',{name:'打开右侧面板',exact:true}).click();
 const targets=[['root','.fw-tree-row.fw-root-folder'],['directory','.fw-tree-row[aria-expanded][role=treeitem]'],['leaf','.fw-tree-row[role=treeitem][data-path="docs/需求.md"]'],['filter','.fw-filter input']];
 const styles={};
 for(const [id,selector] of targets){const l=orig.locator(selector).first(),r=group.locator(selector).first();await l.waitFor();await r.waitFor();styles[id]={original:await getStyle(l),group:await getStyle(r)}}
 await orig.screenshot({path:dest+'/'+theme+'-original.png'});await group.screenshot({path:dest+'/'+theme+'-group.png'});
 // Native component design controls must be unmodified; exact per-row indentation varies by tree root/depth only.
 let mismatches=[];
 for(const [id,x] of Object.entries(styles)) {
   for(const k of props) if(x.original[k]!==x.group[k])mismatches.push({id,property:k,original:x.original[k],group:x.group[k]});
 }
 // Test expand/collapse folder and file selection, filtering and keyboard.
 const folder=group.locator('.fw-tree-row[aria-expanded][role=treeitem]').first(),was=await folder.getAttribute('aria-expanded');await folder.click();assert.notEqual(await folder.getAttribute('aria-expanded'),was);await folder.click();assert.equal(await folder.getAttribute('aria-expanded'),was);
 const f=group.getByLabel('筛选文件',{exact:true});await f.fill('需求');await orig.getByLabel('筛选文件',{exact:true}).fill('需求');const origLeaf=orig.locator('.fw-tree-row[role=treeitem]:not([aria-expanded])').filter({hasText:'需求.md'}).first();await origLeaf.waitFor();await origLeaf.click();const leaf=group.locator('.fw-tree-row[role=treeitem]:not([aria-expanded])').filter({hasText:'需求.md'}).first();await leaf.waitFor();await leaf.click();assert.equal(await leaf.getAttribute('aria-selected'),'true');assert.equal(await origLeaf.getAttribute('aria-selected'),'true');await orig.mouse.move(10,20);await group.mouse.move(10,20);assert.deepEqual(await getStyle(leaf),await getStyle(origLeaf));await leaf.dblclick();await group.locator('.file-workspace').getByText('需求.md',{exact:true}).first().waitFor();await group.screenshot({path:dest+'/'+theme+'-file-open.png'});
 assert.deepEqual(errs,[]);result.push({theme,styles,mismatches,interaction:'pass'});await group.close();await orig.close();
}
await browser.close();fs.writeFileSync(dest+'/results.json',JSON.stringify(result,null,2));console.log(result.map(r=>({theme:r.theme,mismatchCount:r.mismatches.length,mismatches:r.mismatches})));assert(result.every(r=>!r.mismatches.length),'Native file tree style differs');
