import {expect,it} from 'vitest';
import {NavigationStore} from '@renderer/core/navigation';
import {record} from '@main/core/bots/formal-b-fixture';
it('B031 B036 repeated real NavigationStore group/source scope preserves selected original directory and panel task; any changed group/project/source is cleared',()=>{
 const navigation=new NavigationStore(),history:any[]=[];const capture=(step:string)=>{const value={view:navigation.currentViewId,project:navigation.currentProjectId,team:navigation.currentBotTeamId,source:navigation.currentBotSourceTaskId,dir:navigation.currentBotDirectoryId,panelTask:navigation.currentBotPanelTaskId};history.push({step,...value});return [value.dir,value.panelTask];};
 navigation.openBotGroup('p1','team1');navigation.setBotWorkspace('p1-selected-dir','exact-task-1');expect(capture('initial exact selected scope')).toEqual(['p1-selected-dir','exact-task-1']);
 navigation.openBotGroup('p1','team1');expect(capture('same group repeated')).toEqual(['p1-selected-dir','exact-task-1']);
 navigation.openBotGroup('p1','team2');expect(capture('different team/group same project')).toEqual([null,null]);navigation.setBotWorkspace('p1-second-dir','exact-task-2');
 navigation.openBotGroup('p2','team3');expect(capture('different project')).toEqual([null,null]);navigation.setBotWorkspace('p2-dir','exact-task-3');
 navigation.openBotGroup('p2','team3','actual-source-original');expect(capture('different origin')).toEqual([null,null]);navigation.setBotWorkspace('p2-source-dir','exact-linked-original-task');
 navigation.openBotGroup('p2','team3','actual-source-original');expect(capture('same group and origin repeated')).toEqual(['p2-source-dir','exact-linked-original-task']);
 navigation.openProject('p1');navigation.setBotWorkspace('out-of-view-dir','out-of-view-task');capture('other view ignores bot workspace update');navigation.openBotGroup('p2','team3','actual-source-original');expect(capture('return after leaving group always clears before real scope effect')).toEqual([null,null]);
 record('DEV12-B031-B036-real-navigation-scope-transitions',{history,boundary:'real production NavigationStore state transitions with synthetic local identities; DOM layout group test separately; no CDP, App or native PTY'});
});
