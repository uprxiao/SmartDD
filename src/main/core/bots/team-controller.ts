import type { IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { createScopedRPCController } from '@shared/ipc/rpc';
import type {
  botTeamTemplateCreateSchema,botTeamTemplateUpdateSchema,botTeamTemplateArchiveSchema,botTeamCreateSchema,
  botMemberAddSchema,botMemberUpdateSchema,botMemberStateChangeSchema,botSetLeadSchema,botRuleSaveSchema,botTeamArchiveSchema,botMemberUpgradeSchema,
} from '@shared/bot-config';
import type { BotTeamService } from './team-service';

type TeamScope={projectId:string;teamId:string};
type MemberScope=TeamScope&{instanceId:string};
export function createBotTeamController(service:BotTeamService,trustedRenderer:(event:IpcMainInvokeEvent)=>boolean){
  const authorize=(event:IpcMainInvokeEvent)=>{if(!trustedRenderer(event))throw new Error('仅可信主界面可以读取或编辑团队配置');};
  return createScopedRPCController({
    templates:(event,input?:{includeArchived?:boolean})=>{authorize(event);return service.listTeamTemplates(input);},
    template:(event,input:{templateId:string})=>{authorize(event);return service.getTeamTemplate(input);},
    templateRevision:(event,input:{templateId:string;revisionId:string})=>{authorize(event);return service.getTeamTemplateRevision(input);},
    templateHistory:(event,input:{templateId:string})=>{authorize(event);return service.listTeamTemplateHistory(input);},
    createTemplate:(event,input:z.input<typeof botTeamTemplateCreateSchema>)=>{authorize(event);return service.createTeamTemplate(input);},
    updateTemplate:(event,input:z.input<typeof botTeamTemplateUpdateSchema>)=>{authorize(event);return service.updateTeamTemplate(input);},
    setTemplateArchived:(event,input:z.input<typeof botTeamTemplateArchiveSchema>)=>{authorize(event);return service.setTeamTemplateArchived(input);},
    list:(event,input:{projectId:string;includeArchived?:boolean})=>{authorize(event);return service.listTeams(input);},
    team:(event,input:TeamScope)=>{authorize(event);return service.getTeam(input);},
    copySources:(event,input:{projectId:string})=>{authorize(event);return service.listCopySources(input);},
    createTeam:(event,input:z.input<typeof botTeamCreateSchema>)=>{authorize(event);return service.createTeam(input);},
    addMember:(event,input:z.input<typeof botMemberAddSchema>)=>{authorize(event);return service.addMember(input);},
    member:(event,input:MemberScope)=>{authorize(event);return service.getMember(input);},
    memberHistory:(event,input:MemberScope)=>{authorize(event);return service.listMemberHistory(input);},
    updateMember:(event,input:z.input<typeof botMemberUpdateSchema>)=>{authorize(event);return service.updateMember(input);},
    previewUpgrade:(event,input:MemberScope)=>{authorize(event);return service.previewUpgrade(input);},
    upgradeMember:(event,input:z.input<typeof botMemberUpgradeSchema>)=>{authorize(event);return service.upgradeMember(input);},
    setMemberState:(event,input:z.input<typeof botMemberStateChangeSchema>)=>{authorize(event);return service.setMemberState(input);},
    setLead:(event,input:z.input<typeof botSetLeadSchema>)=>{authorize(event);return service.setLead(input);},
    ruleHistory:(event,input:TeamScope)=>{authorize(event);return service.listRuleHistory(input);},
    saveRules:(event,input:z.input<typeof botRuleSaveSchema>)=>{authorize(event);return service.saveRules(input);},
    setTeamArchived:(event,input:z.input<typeof botTeamArchiveSchema>)=>{authorize(event);return service.setTeamArchived(input);},
  });
}
