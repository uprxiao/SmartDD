// @vitest-environment jsdom
// Merge as src/renderer/lib/layout/task-search.test.tsx.
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProjectList:()=>({data:[{id:'p',name:'Project'}]})}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{agentTasks:{list:()=>Promise.resolve([])}},events:{on:()=>()=>{}}}));
import {navigation} from '@renderer/core/navigation';
import {agentTasksStore} from '@renderer/core/agent-tasks-store';
import {TaskSearchDialog} from '@renderer/lib/layout/task-search';
afterEach(()=>{cleanup();navigation.setSearchOpen(false);agentTasksStore.tasks=[];});
it('ordinary task search does not expose specific schedule-owned sessions or descendants',()=>{
  const task=(taskId:string,scheduleOwned:boolean,parentTaskId:string|null=null)=>({taskId,projectId:'p',title:taskId,scheduleOwned,parentTaskId,status:'completed'}) as typeof agentTasksStore.tasks[number];
  agentTasksStore.tasks=[task('ordinary visible',false),task('existing ordinary bound',false),task('schedule secret',true),task('schedule child',true,'schedule secret')];
  navigation.setSearchOpen(true);render(<TaskSearchDialog/>);
  expect(screen.getAllByTestId('task-search-result').map(x=>x.getAttribute('data-task-id'))).toEqual(['ordinary visible','existing ordinary bound']);
  fireEvent.change(screen.getByTestId('task-search-input'),{target:{value:'schedule'}});
  expect(screen.queryAllByTestId('task-search-result')).toHaveLength(0);
});
