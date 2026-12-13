import assert from 'node:assert/strict';
const group='[data-testid="bot-group"]';
const members='[data-testid="project-bots"]';
const details=group+' .wy-bot-work-detail';
const label=Object.freeze({pass:'current-v1-pass-and-delivered',waiting:'review-waiting'});

export function visibleOutcome(selector,version,digest,expecting) {
  const detail=document.querySelector(selector);
  if(!detail||!detail.getBoundingClientRect().width) return null;
  const select=[...detail.querySelectorAll('select')].find(x=>x.closest('label')?.querySelector(':scope > span')?.textContent==='精确成果版本');
  if(select?.value!==version) return null;
  const card=select.closest('.wy-bot-card');
  const text=card?.innerText??'';
  const code=expecting==='review-waiting'?'WAITING':'PASS';
  if(!text.includes('摘要 '+digest)||!card?.querySelector('.wy-bot-checklist [data-state="'+code+'"]')) return null;
  const summary=[...detail.querySelectorAll('h4')].find(x=>x.innerText.includes('当前成果与交付质量判决'))?.closest('.wy-bot-card');
  if(!summary) return null;
  const delivered=summary.innerText.includes('原负责人交付回执及安全收尾已核。');
  return {version,digest,code,delivered};
}
export function installReviewUi(base) {
  for(const k of ['openProject','button','click','guard','obs','until','shot','tab']) assert.equal(typeof base[k],'function',k);
  async function openTeamThroughUi(ids) {
    await base.openProject(ids.projectId);
    const team=await base.inspect('botTeams.team',{projectId:ids.projectId,teamId:ids.teamId});
    const exact=()=>base.obs((selector,text)=>[...document.querySelectorAll(selector)].some(e=>e.getBoundingClientRect().width&&e.innerText.trim()===text),group+' header h1',team.name);
    if(!(await exact())) await base.button('打开团队群',members+' button');
    await base.until(exact,Boolean,'original real team group');
  }
  async function showWorkArtifactThroughUi({scope,title,outputKey,ref},phase) {
    assert([label.pass,label.waiting].includes(phase));
    const isWork=()=>base.obs((selector,name,work)=>{
      const detail=document.querySelector(selector);
      return detail?.querySelector('h2')?.innerText?.trim()===name&&detail?.querySelector('p')?.innerText.includes('Work '+work);
    },details+' .wy-bot-detail-head',title,scope.workId.slice(0,12));
    if(!(await isWork())) {
      await openTeamThroughUi(scope);
      await base.click({selector:group+' .wy-bot-work-list button strong',text:title});
      await base.until(isWork,Boolean,'original same formal Work');
    }
    await base.tab('成果','团队工作四页签');
    await base.click({selector:details+' .wy-bot-work-pane button.wy-bot-row-link',contains:outputKey+' ·'});
    const v=await base.until(()=>base.obs(visibleOutcome,details,ref.versionId,ref.digest,phase),
      v=>v&&(phase===label.pass?v.delivered:!v.delivered),'visible exact original artifact and current quality/delivery distinctions');
    await base.shot('A029-B037-'+phase);
    return v;
  }
  return {...base,openTeamThroughUi,showWorkArtifactThroughUi};
}
