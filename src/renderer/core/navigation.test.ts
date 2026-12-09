import {describe,expect,it} from 'vitest';
import {NavigationStore} from './navigation';

describe('M18 group workspace scope',()=>{
  it('retains the selected real task/directory on a second click of the same group, but never transfers them to another scope',()=>{
    const navigation=new NavigationStore();
    navigation.openBotGroup('p1','team1');
    navigation.setBotWorkspace('dir1','task1','work1');
    navigation.openBotGroup('p1','team1');
    expect([navigation.currentBotDirectoryId,navigation.currentBotPanelTaskId]).toEqual(['dir1','task1']);
    expect(navigation.currentBotWorkId).toBe('work1');
    navigation.setBotWorkspace('dir1','link-task');expect(navigation.currentBotWorkId).toBe('work1');
    navigation.openBotGroup('p1','team2');expect([navigation.currentBotDirectoryId,navigation.currentBotPanelTaskId]).toEqual([null,null]);
    expect(navigation.currentBotWorkId).toBeNull();
    navigation.setBotWorkspace('dir2','task2');
    navigation.openBotGroup('p2','team3');expect([navigation.currentBotDirectoryId,navigation.currentBotPanelTaskId]).toEqual([null,null]);
    navigation.setBotWorkspace('dir3','task3');
    navigation.openBotGroup('p2','team3','other-source');expect([navigation.currentBotDirectoryId,navigation.currentBotPanelTaskId]).toEqual([null,null]);
  });
});
