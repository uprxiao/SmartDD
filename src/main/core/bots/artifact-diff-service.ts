import {z} from 'zod';
import {botArtifactLookupSchema} from '@shared/bot-execution';
import {rangeOf} from '../agent/agent-task-service';
import {sha256} from '../agent/agent-store';
import type {ObservedFile,TurnDiffs} from '../agent/turn-diffs';
import type {BotArtifactRepository} from './artifact-repository';
import type {BotPlanService} from './plan-service';
import type {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import {botCanonicalDigest} from './content-store';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';

const request=botArtifactLookupSchema;
const offset=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const path=z.string().min(1).max(16384);
const filesRequest=request.extend({offset}).strict();
const patchRequest=request.extend({path}).strict();
const bodyRequest=patchRequest.extend({hash:z.string().regex(/^[a-f0-9]{64}$/),offset}).strict();

/** Read the original implementation's Git objects, not a mutable worktree
 * file, a substitute task, or a newly constructed turn snapshot. All worker
 * arguments derive from the exact sealed artifact and current host access. */
export class BotArtifactDiffService {
  constructor(private readonly plans:BotPlanService,private readonly artifacts:BotArtifactRepository,
    private readonly authority:M14GitArtifactAuthority,private readonly diffs:Pick<TurnDiffs,'historicalChanges'|'historicalPatch'>&Partial<Pick<TurnDiffs,'historicalReview'>>){}
  private source(input:z.output<typeof request>,current=false){
    const {scope,ref}=input,actual=this.plans.hostRun(scope.workRunId);
    if(actual.run.project_id!==scope.projectId||actual.run.team_id!==scope.teamId||actual.run.work_id!==scope.workId)
      throw Error('原成果差异不属于此 Work');
    const artifact=this.artifacts.exact(actual.run.id,ref,current);
    return this.authority.historicalSource(artifact,scope.projectId,scope.teamId);
  }
  private async verified<T>(input:z.output<typeof request>,read:(source:ReturnType<BotArtifactDiffService['source']>)=>Promise<T>,current=false){
    const source=this.source(input,current),result=await read(source);
    if(botCanonicalDigest(this.source(input,current))!==botCanonicalDigest(source))throw Error('读取期间原成果 Git 来源或权限已变化');
    return result;
  }
  /** Called only from the actual review attempt's material preparation. */
  async reviewMaterial(input:z.input<typeof request>){
    const d=request.parse(input);
    return this.verified(d,async source=>{
      const material=await this.diffs.historicalReview?.(source);
      if(!material)throw Error('实际审阅缺完整 Git 差异读取服务');
      const {files,patch}=material;
      if(files.some(file=>!projectSnapshotFilePathSchema.safeParse(file.path).success))
        throw Error('原审阅成果包含未获准提供的路径');
      return {baseCommit:source.before.commit,commit:source.after.commit,files,patch};
    },true);
  }
  async files(input:z.input<typeof filesRequest>){
    const d=filesRequest.parse(input),{files:all}=await this.verified(d,source=>this.diffs.historicalChanges(source));
    const files:ObservedFile[]=[];
    for(const f of all.slice(d.offset,d.offset+100)){
      if(Buffer.byteLength(JSON.stringify([...files,f]))>48*1024)break;
      files.push(f);
    }
    if(!files.length&&d.offset<all.length)throw Error('原成果文件路径超过预览预算');
    return {files,total:all.length,next:d.offset+files.length,hasMore:d.offset+files.length<all.length};
  }
  private async exactPatch(d:z.output<typeof patchRequest>){
    const value=await this.verified(d,source=>this.diffs.historicalPatch(source,d.path)),text=JSON.stringify(value);
    return {value,text,hash:sha256(text)};
  }
  async patch(input:z.input<typeof patchRequest>){
    const d=patchRequest.parse(input),p=await this.exactPatch(d);
    return Buffer.byteLength(p.text)<=240*1024?p.value:{path:p.value.path,binary:p.value.binary,patch:null,bodyHash:p.hash};
  }
  async patchBody(input:z.input<typeof bodyRequest>){
    const d=bodyRequest.parse(input),p=await this.exactPatch(d);
    if(p.hash!==d.hash)throw Error('原成果差异正文摘要不符，请重新打开指定版本');
    return rangeOf(p.text,d.offset);
  }
}
