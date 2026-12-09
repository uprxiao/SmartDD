import { eq, sql } from 'drizzle-orm';
import { existsSync,lstatSync,realpathSync } from 'node:fs';
import { isAbsolute,relative,sep } from 'node:path';
import { z } from 'zod';
import type { FileScope } from '@shared/files';
import { FileError } from '@shared/files';
import type { AppDb } from '../../db/client';
import { projectDirs, projects, tasks } from '../../db/schema';
import type { RootSource, SourceResolver } from './roots';
import { hasProjectTextCandidateClaim,projectTextCandidateKinds } from '../agent/host-artifact-workspace';
import { directoryIdentity } from '../agent/directory-queue';

const contains=(root:string,path:string)=>{const r=relative(root,path);return r===''||!(isAbsolute(r)||r==='..'||r.startsWith('..'+sep));};

/** Read the explicit source fields, not project connection credentials or a
 * renderer-supplied path. A host candidate claim requires an additional
 * physical check of the existing private task root; never expose its checkout. */
export class FileSourceResolver implements SourceResolver {
  constructor(private readonly db:AppDb,private readonly scheduleRoot?:(taskId:string)=>{path:string;branch:string}|undefined,
    private readonly cleanupHold?:(path:string)=>boolean){}
  private available(source:RootSource){
    if(this.cleanupHold?.(source.path))throw new FileError('STALE_ROOT','原工作副本清理请求尚待核实，保留原文件和编辑资料');
    return source;
  }
  private childWorkspaces(taskId:string){
    return this.db.all<{workspace_id:string;path:string;branch:string|null;state:string;linkedIntent:number;linkedReceipt:number;depsResult:string|null}>(sql`
      SELECT w.workspace_id,w.path,w.branch,w.state,w.deps_result AS depsResult,
        EXISTS(SELECT 1 FROM agent_intents i WHERE i.intent_id=w.workspace_id AND i.action='child_result_commit') AS linkedIntent,
        EXISTS(SELECT 1 FROM bot_work_events e WHERE e.causation_id=w.workspace_id AND e.kind IN (${projectTextCandidateKinds.physical},${projectTextCandidateKinds.done})) AS linkedReceipt
      FROM agent_workspaces w WHERE w.child_task_id=${taskId} ORDER BY w.rowid DESC`);
  }
  sources(scope: FileScope): RootSource[] {
    const result: RootSource[] = [];
    let projectId: string | null;
    if (scope.kind === 'task') {
      const task = this.db.select({ id: tasks.id, projectId: tasks.projectId, cwd: tasks.cwd }).from(tasks).where(eq(tasks.id, scope.taskId)).get();
      if (!task) throw new FileError('MISSING', '任务已不存在');
      projectId = task.projectId;
      const scheduled=this.scheduleRoot?.(task.id);
      if(scheduled){
        if(this.childWorkspaces(task.id).some(w=>w.state!=='archived'&&hasProjectTextCandidateClaim(w)))throw new FileError('MISSING','计划执行目录与宿主候选登记冲突');
        return [this.available({kind:'task-cwd',id:task.id,path:scheduled.path,label:'计划工作副本 · '+scheduled.branch,projectId})];
      }
      const agent = this.db.get<{ parent_task_id: string | null }>(sql`SELECT parent_task_id FROM agent_tasks WHERE task_id=${task.id}`);
      if (agent?.parent_task_id) {
        const workspaces=this.childWorkspaces(task.id),workspace=workspaces[0],claims=workspaces.filter(hasProjectTextCandidateClaim);
        const delegation = this.db.get<{ target_json: string }>(sql`SELECT target_json FROM agent_delegations WHERE child_task_id=${task.id}`);
        if(claims.length){
          // An artifact claim is not execution or file permission. Only
          // retain the original independent private task root, if proven.
          try{
            if(claims.length!==workspaces.length||!delegation)throw Error('conflicting workspace');
            const target=z.object({managed:z.literal(true),strategy:z.literal('private'),privateWorkspace:z.object({path:z.string(),identity:z.string(),device:z.string(),inode:z.string()}).strict()}).parse(JSON.parse(delegation.target_json));
            const p=target.privateWorkspace,stat=lstatSync(task.cwd,{bigint:true});
            if(p.path!==task.cwd||realpathSync(task.cwd)!==task.cwd||!stat.isDirectory()||stat.isSymbolicLink()||(Number(stat.mode)&0o077)||
              String(stat.dev)!==p.device||String(stat.ino)!==p.inode||directoryIdentity(p.path,[p.path]).identity!==p.identity||
              claims.some(w=>{const c=existsSync(w.path)?realpathSync(w.path):w.path;return contains(c,p.path)||contains(p.path,c);}))throw Error('private root changed');
            return [this.available({kind:'task-cwd',id:task.id,path:p.path,label:'子任务工作目录',projectId})];
          }catch{throw new FileError('MISSING','宿主成果候选不是任务执行文件根，原独立私有目录或归属不可核');}
        }
        if (workspace?.state === 'ready') return [this.available({ kind: 'task-cwd', id: task.id, path: workspace.path, label: `工作副本 · ${workspace.branch ?? '未命名分支'}`, projectId })];
        if (workspace?.state === 'archived') throw new FileError('MISSING', '原工作副本已归档，不能回退到其他同名目录；封存成果和任务历史仍可核对');
        if (delegation && JSON.parse(delegation.target_json).strategy === 'git') throw new FileError('MISSING', '子任务工作副本尚未就绪');
        // Shared-directory children still use their own task scope and buffers; never import the parent's other project roots.
        return [this.available({ kind: 'task-cwd', id: task.id, path: task.cwd, label: '子任务工作目录', projectId })];
      }
      // Put the launch snapshot first. It stays distinct when a project's path
      // is edited, even if its directory record still has the same ID.
      result.push(this.available({ kind: 'task-cwd', id: task.id, path: task.cwd, label: '任务启动目录', projectId }));
    } else projectId = scope.projectId;
    if (projectId) {
      const project = this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
      if (!project && scope.kind === 'project') throw new FileError('MISSING', '项目已不存在');
      if (project) for (const dir of this.db.select({ id: projectDirs.id, label: projectDirs.label, path: projectDirs.path }).from(projectDirs).where(eq(projectDirs.projectId, projectId)).all()) {
        if(!this.cleanupHold?.(dir.path))result.push({ kind: 'project-directory', id: dir.id, path: dir.path, label: dir.label, projectId });
      }
    }
    return result;
  }
}
