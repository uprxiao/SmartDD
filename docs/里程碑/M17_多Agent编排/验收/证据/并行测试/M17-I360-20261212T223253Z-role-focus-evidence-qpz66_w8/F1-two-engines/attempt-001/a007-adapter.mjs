import assert from 'node:assert/strict';
import { library, uuid } from './qualify-a76.mjs';

const group='[data-testid="bot-group"]';
const members='[data-testid="project-bots"]';
const botsNav='[data-testid="nav-bots"]';
const fromLabel=(s,label)=>`${s}[aria-label=${JSON.stringify(label)}]`;
const model='[aria-label="目标模型"]';
const effort='[aria-label="目标推理档位"]';
export function selectValue(selector,label) {
  const items=[...document.querySelectorAll(selector)].filter(e=>e.closest('label')?.querySelector(':scope > span')?.textContent?.trim()===label);
  if(items.length!==1) return null;
  const select=items[0],box=select.getBoundingClientRect();
  if(!box.width||!box.height||select.disabled) return null;
  return {value:select.value,items:[...select.options].map(o=>({id:o.value,disabled:o.disabled}))};
}
export function visibleField(selector) {
  const items=[...document.querySelectorAll(selector)].filter(e=>{
    const box=e.getBoundingClientRect();return box.width&&box.height&&getComputedStyle(e).visibility==='visible';
  });
  return items.length===1?{value:items[0].value,focus:document.activeElement===items[0]}:null;
}

export function installA007Ui(base) {
  for(const fn of ['guard','input','openProject','click','button','tab','select','obs','inspect','until','shot','dbRead','fill'])
    assert.equal(typeof base[fn],'function',fn);
  async function currentSelectionThroughUi(spec) {
    const visible=await base.until(()=>base.obs(selectValue,spec.selector,spec.label),Boolean,'unique visible real role select');
    return visible.value;
  }
  async function replace(selector, next) {
    const read=()=>base.obs(visibleField,selector);
    const present=await base.until(read,Boolean,'unique actual rendered model field');
    if(present.value===next) return;
    if(!present.value) {await base.fill({selector},next);return;}
    await base.click({selector});
    assert.equal((await read())?.focus,true);
    const selectAll={key:'a',code:'KeyA',modifiers:4,windowsVirtualKeyCode:65};
    await base.input('dispatchKeyEvent',{...selectAll,type:'rawKeyDown',commands:['selectAll']});
    await base.input('dispatchKeyEvent',{...selectAll,type:'keyUp'});
    await base.input('insertText',{text:next});
    assert.equal((await read())?.value,next);
  }
  async function openQualificationEditor({target,selectProfile,reader}) {
    await base.click({selector:botsNav});
    const profileField=()=>base.obs(selectValue,selectProfile.selector,selectProfile.label);
    if(!(await profileField())) {
      await base.button('新建 Bot',library+' header button');
      await base.tab('模型与 Skills','Bot 配置');
    }
    const field=await base.until(profileField,Boolean,'current official visible Profile settings');
    const exact=field.items.filter(x=>x.id===target.profileId&&!x.disabled);
    assert.equal(exact.length,1,'exact current isolated Profile must be available in official UI');
    await base.select(selectProfile,target.profileId);
    assert.equal((await profileField()).value,target.profileId);
    await replace(model,target.model);
    await replace(effort,target.effort);
    const scopedReader=await base.obs(selector=>{
      const e=document.querySelector(selector);if(!e)return false;
      const rect=e.getBoundingClientRect();return rect.width>0&&rect.height>0;
    },reader);
    assert(scopedReader,'qualified target must render authoritative probe panel');
  }
  async function openTeamThroughUi(ids) {
    const projectId=ids.P1??ids.projectId,teamId=ids.team??ids.teamId;
    assert(uuid.test(projectId)&&uuid.test(teamId));
    await base.openProject(projectId);
    const expectation=await base.inspect('botTeams.team',{projectId,teamId});
    assert.equal(expectation.id,teamId);
    if(ids.G) assert.equal(expectation.groupId,ids.G);
    const shown=await base.obs((s,title)=>[...document.querySelectorAll(s)].filter(e=>e.innerText?.trim()===title&&e.getBoundingClientRect().width>0).length,
      group+' header h1',expectation.name);
    if(shown!==1) await base.button('打开团队群',members+' button');
    await base.until(()=>base.obs((s,title)=>[...document.querySelectorAll(s)].some(e=>e.innerText?.trim()===title&&e.getBoundingClientRect().width>0),
      group+' header h1',expectation.name),Boolean,'exact owned team title from actual project ID');
  }
  async function openTeamRulesThroughUi(ids) {
    await openTeamThroughUi(ids);
    await base.button('管理团队',group+' header button');
    await base.tab('工作规则','团队管理');
  }
  async function openExactMemberThroughUi({projectId,teamId,instanceId}) {
    assert.match(instanceId,uuid);
    await openTeamThroughUi({projectId,teamId});
    await base.button('管理团队',group+' header button');
    const team=await base.inspect('botTeams.team',{projectId,teamId});
    const target=team.members.find(x=>x.id===instanceId);
    assert(target);
    const aria=target.revision.config.name+' · '+instanceId;
    await base.click({selector:fromLabel(members+' .wy-bot-member-grid button',aria)});
  }
  async function openExistingWorkThroughUi({scope,title}) {
    await openTeamThroughUi(scope);
    await base.click({selector:group+' .wy-bot-work-list button strong',text:title});
    const match=await base.until(()=>base.obs((s,title,shortId)=>{
      const head=document.querySelector(s),name=head?.querySelector('h2')?.innerText?.trim(),meta=head?.querySelector('p')?.innerText;
      return name===title&&meta?.includes('Work '+shortId);
    },group+' .wy-bot-work-detail .wy-bot-detail-head',title,scope.workId.slice(0,12)),Boolean,'same original named Work and exact visible ID');
    assert.equal(match,true);
  }
  return {...base,currentSelectionThroughUi,openQualificationEditor,openTeamThroughUi,openTeamRulesThroughUi,openExactMemberThroughUi,openExistingWorkThroughUi};
}
