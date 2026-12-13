import assert from 'node:assert/strict';
import {configureExistingFreshTeam} from './ui-preparation.mjs';
import {actualRules} from './scenario.mjs';

function activeField(selector,label){
  const field=document.activeElement;
  const controls=[...document.querySelectorAll(selector)].filter(el=>label===undefined||el.closest('label')?.querySelector(':scope > span')?.textContent.trim()===label);
  if(controls.length!==1||field!==controls[0]||field.disabled||field.readOnly||typeof field.value!=='string')return null;
  return {value:field.value,length:field.value.length,from:field.selectionStart,to:field.selectionEnd};
}

// Ports I290's exact owner, CDP methods and allowlisted read checker. Call
// inside the owner after package signature and isolated native profile
// receipt checks. Extension sends only ordinary renderer input and a narrow
// team rule configuration precondition.
export function uiForBoundOwner(owner){
  const {click,select,obs,pressTab,inspect,until,input,invokeFixtureConfig,checkpoint}=owner;
  for(const candidate of [click,select,obs,pressTab,inspect,until,input,invokeFixtureConfig,checkpoint])assert.equal(typeof candidate,'function');
  return {click,select,obs,pressTab,inspect,until,checkpoint,
    async replaceText(spec,value){
      await click(spec);
      const read=()=>obs(activeField,spec.selector,spec.label);
      const original=await read();
      assert(original,'The exact CDP draft text input must own focus');
      if(original.value!==value){
        const selectAll={key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4};
        await input('dispatchKeyEvent',{type:'rawKeyDown',...selectAll});
        await input('dispatchKeyEvent',{type:'keyUp',...selectAll});
        await until(read,v=>v?.from===0&&v.to===v.length,'exact source value selected in original focused field');
        await input('insertText',{text:value});
        await until(read,v=>v?.value===value,'exact draft text confirmed after original input');
      }
    },
    async saveRulesPrerequisite(payload){
      const {projectId,teamId,expectedTeamRevision,expectedRuleRevisionId,rules}=payload;
      const team=await inspect('botTeams.team',{projectId,teamId});
      assert.equal(team.configRevision,expectedTeamRevision);
      assert.equal(team.ruleRevision.id,expectedRuleRevisionId);
      const original=actualRules(team);
      assert(!original.hasWait);
      const oneChange=structuredClone(team.ruleRevision.rules);
      oneChange.rules.find(rule=>rule.id===original.final.rule.id).checks[0].waitForKinds=['coverage','review'];
      assert.deepEqual(rules,oneChange,'fixture configuration call may only supply the not-editable prerequisite');
      return invokeFixtureConfig('botTeams.saveRules',payload);
    },
  };
}
export const adapterDomChecks=[activeField];
export const setupA045InGuardedOwner=(owner,scope)=>configureExistingFreshTeam(uiForBoundOwner(owner),scope);
