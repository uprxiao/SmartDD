import type { IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { createScopedRPCController } from '@shared/ipc/rpc';
import { botPlanRunScopeSchema } from '@shared/bot-plan';
import { botArtifactIdSchema,botArtifactRefSchema,botAttemptIdSchema } from '@shared/bot-execution';
import type { BotPlanService } from './plan-service';
import type { BotAttemptService } from './attempt-service';
import { assertArtifactReadable,type BotArtifactRepository,type BotArtifactView } from './artifact-repository';
import type { BotQualityService } from './quality-service';
import type { BotResultService } from './result-service';
import type { BotArtifactDiffService } from './artifact-diff-service';
import {botCanonicalDigest} from './content-store';
type Scope=z.input<typeof botPlanRunScopeSchema>;
export function createBotExecutionController(services:{plans:BotPlanService;attempts:BotAttemptService;artifacts:BotArtifactRepository;quality:BotQualityService;results:BotResultService;artifactDiff?:BotArtifactDiffService},trustedRenderer:(event:IpcMainInvokeEvent)=>boolean){
  const authorized=(event:IpcMainInvokeEvent,scope:Scope)=>{
    if(!trustedRenderer(event))throw new Error('仅可信主界面可以查看团队工作收据');
    const input=botPlanRunScopeSchema.parse(scope),actual=services.plans.hostRun(input.workRunId);
    if(actual.run.work_id!==input.workId||actual.run.project_id!==input.projectId||actual.run.team_id!==input.teamId)throw new Error('WorkRun 归属不符');
    return actual;
  };
  const projectArtifact=(scope:Scope,artifact:BotArtifactView)=>{
    try{
      assertArtifactReadable(services.artifacts.db,artifact,scope.projectId,scope.teamId);
      return artifact;
    }catch{
      // Preserve the historical receipt while withholding the currently inaccessible document.
      return {...artifact,markdown:null};
    }
  };
  const projectNodeGate=(scope:Scope,gate:ReturnType<BotQualityService['nodeGate']>)=>
    ({...gate,artifacts:gate.artifacts.map(artifact=>projectArtifact(scope,artifact))});
  return createScopedRPCController({
    attempts:(event,input:Scope)=>{const actual=authorized(event,input);return services.attempts.listInternal(actual.run.id);},
    handoff:(event,input:{scope:Scope;attemptId:string})=>{const actual=authorized(event,input.scope);return services.attempts.handoffForUser(actual.run.id,botAttemptIdSchema.parse(input.attemptId));},
    attemptTimeline:(event,input:{scope:Scope;attemptId:string;before?:number;query?:string})=>{const actual=authorized(event,input.scope);return services.attempts.timelineForUser(actual.run.id,botAttemptIdSchema.parse(input.attemptId),input.before,input.query);},
    attemptContextReceipts:(event,input:{scope:Scope;attemptId:string;before?:number})=>{const actual=authorized(event,input.scope);return services.attempts.contextReceiptsForUser(actual.run.id,botAttemptIdSchema.parse(input.attemptId),input.before);},
    attemptOutcomes:(event,input:{scope:Scope;attemptId:string})=>{
      const actual=authorized(event,input.scope),id=botAttemptIdSchema.parse(input.attemptId),attempt=services.attempts.row(id);
      if(attempt.work_run_id!==actual.run.id)throw new Error('尝试成果不属于此 Work');
      return {artifacts:services.artifacts.forAttempt(actual.run.id,id).map(artifact=>projectArtifact(input.scope,artifact)),
        recordedReviews:services.quality.recordedReviewsForAttempt(actual.run.id,id)};
    },
    artifacts:(event,input:Scope)=>{const actual=authorized(event,input);return services.artifacts.listCurrent(actual.run.id).map(artifact=>projectArtifact(input,artifact));},
    artifact:(event,input:{scope:Scope;ref:z.input<typeof botArtifactRefSchema>})=>{
      const actual=authorized(event,input.scope);
      return projectArtifact(input.scope,services.artifacts.exact(actual.run.id,botArtifactRefSchema.parse(input.ref)));
    },
    artifactHistory:(event,input:{scope:Scope;artifactId:string})=>{
      const actual=authorized(event,input.scope);
      return services.artifacts.history(actual.run.id,botArtifactIdSchema.parse(input.artifactId)).map(artifact=>projectArtifact(input.scope,artifact));
    },
    artifactDiffFiles:(event,input:Parameters<BotArtifactDiffService['files']>[0])=>{
      authorized(event,input.scope);if(!services.artifactDiff)throw Error('原成果差异服务不可用');return services.artifactDiff.files(input);
    },
    artifactDiffPatch:(event,input:Parameters<BotArtifactDiffService['patch']>[0])=>{
      authorized(event,input.scope);if(!services.artifactDiff)throw Error('原成果差异服务不可用');return services.artifactDiff.patch(input);
    },
    artifactDiffPatchBody:(event,input:Parameters<BotArtifactDiffService['patchBody']>[0])=>{
      authorized(event,input.scope);if(!services.artifactDiff)throw Error('原成果差异服务不可用');return services.artifactDiff.patchBody(input);
    },
    artifactQuality:(event,input:{scope:Scope;ref:z.input<typeof botArtifactRefSchema>})=>{
      const actual=authorized(event,input.scope),artifact=services.artifacts.exact(actual.run.id,botArtifactRefSchema.parse(input.ref));
      if(!artifact.current)return {state:'STALE' as const,validation:[],gates:[],historicalReviews:services.quality.recordedReviewsForArtifact(actual.run.id,artifact.ref),reason:'历史成果作为原件只读；不将当前门判决套用到旧版'};
      const node=services.quality.nodeGate(actual.run.id,artifact.nodeKey),gates=services.quality.artifactGates(actual.run.id,artifact.ref);
      return {state:node.status,validation:node.validation,gates,historicalReviews:[],reason:node.reason};
    },
    gates:(event,input:{scope:Scope;nodeKey:string})=>{
      const actual=authorized(event,input.scope);
      return projectNodeGate(input.scope,services.quality.nodeGate(actual.run.id,input.nodeKey));
    },
    missingOutputSupplements:(event,input:Scope)=>{const actual=authorized(event,input);return services.quality.missingOutputSupplements(actual.run.id);},
    executionFaults:(event,input:Scope)=>{
      const actual=authorized(event,input);return services.quality.executionFaults(actual.run.id);
    },
    deliveryReadiness:(event,input:Scope)=>{
      const actual=authorized(event,input),facts=services.quality.deliveryReadiness(actual.run.id),db=services.artifacts.db;
      const readiness={...facts,nodes:facts.nodes.map(node=>({...projectNodeGate(input,node),nodeKey:node.nodeKey}))};
      const raw=z.object({id:z.string(),payload_json:z.string(),persisted_at:z.number()}).optional().parse(db.prepare("SELECT id,payload_json,persisted_at FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' ORDER BY seq DESC LIMIT 1").get(actual.run.id));
      if(!raw)return {...readiness,delivery:null};
      const value=z.object({source:z.object({taskId:z.string(),runId:z.string(),turnId:z.string(),memberId:z.string(),actorBindingId:z.string()}),factsDigest:z.string(),summary:z.string(),intentDigest:z.string()}).parse(JSON.parse(raw.payload_json));
      const {intentDigest,...original}=value;
      if(botCanonicalDigest(original)!==intentDigest)throw new Error('原交付汇总摘要不符');
      const confirmed=actual.run.state==='delivered'&&!!db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified' AND json_extract(payload_json,'$.proof.receiptId')=?").get(actual.run.id,raw.id);
      return {...readiness,delivery:{id:raw.id,source:value.source,summary:value.summary,createdAt:raw.persisted_at,state:confirmed?'delivered' as const:'pending-original-drain' as const}};
    },
    results:(event,input:Scope)=>{const actual=authorized(event,input);return services.results.list(actual.run.id);},
  });
}
