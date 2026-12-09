import {createBotDraftController} from './core/bots/draft-controller';
import type {BotDraftService} from './core/bots/draft-service';
import {createBotGroupController} from './core/bots/group-controller';
import type {BotGroupService} from './core/bots/group-service';
import {createBotDocumentController,type BotDocumentLinks} from './core/bots/document-links';
import type { BotPreparationService } from './core/bots/preparation-service';
import { createBotMemoryController } from './core/bots/memory-controller';
import type { BotMemoryService } from './core/bots/memory-service';
import { createBotTeamController } from './core/bots/team-controller';
import { createBotWorkController } from './core/bots/work-controller';
import { createBotPlanController } from './core/bots/plan-controller';
import { createBotExecutionController } from './core/bots/execution-controller';
import { createBotControlController } from './core/bots/control-controller';
import type { BotPlanService } from './core/bots/plan-service';
import type { BotWorkService } from './core/bots/work-service';
import type { BotLaunchService } from './core/bots/launch-service';
import type { BotTeamService } from './core/bots/team-service';
import { createBotConfigurationController } from './core/bots/controller';
import {createNativeProfileController} from './core/bots/native-profile-controller';
import type {NativeProfileQualificationService} from './core/bots/native-profile-qualification';
import type { BotConfigurationService } from './core/bots/configuration-service';
import {setNativeOverlay,mainWindowForContents} from './app/window-host';
import {z} from 'zod';
import { createAgentTransferController } from './core/ai/agent-transfer-controller';
import { createProviderSetupController } from './core/ai/provider-setup-controller';
import type { AgentTransferService } from './core/ai/agent-transfer';
import { createVoiceController } from './core/voice/controller';
import type { VoiceService } from './core/voice/voice-service';
import { app, dialog, shell, type IpcMainInvokeEvent } from 'electron';
import {getMainWindow} from './app/window-host';
import type { AppSettingsKey } from '@shared/app-settings';
import { createRPCController, createRPCRouter, createScopedRPCController } from '@shared/ipc/rpc';
import { createAiProfileController } from './core/ai/controller';
import type { AiProfileService } from './core/ai/ai-profile-service';
import { createAgentController } from './core/ai/agent-controller';
import type { AgentService } from './core/ai/agent-service';
import type { AgentToolService } from './core/ai/agent-tools';
import type { ProviderService } from './core/ai/provider-service';
import type { ProfileHealth } from './core/ai/profile-health';
import { codexConfigNotices } from './core/ai/codex-config-notices';
import { createCapabilityController } from './core/capabilities/controller';
import type { CapabilityService } from './core/capabilities/capability-service';
import type { CapabilityRegistryService } from './core/capabilities/capability-registry';
import { createProjectControllers } from './core/projects/controller';
import type { ProjectService } from './core/projects/project-service';
import { createAppSettingsController } from './core/settings/controller';
import type { SettingsStore } from './core/settings/settings-service';
import type { AgentSupportService } from './core/applications/agent-support-service';
import { createApplicationController } from './core/applications/controller';
import type { ApplicationService } from './core/applications/application-service';
import type { AgentSupportState } from '@shared/capability-bundles';
import type { DbClient } from './db/client';
import { runProbes } from './probes';
import type { PtyManager } from './pty-manager';
import { createPtyController, type PtyAccess } from './pty-access';
import { createTransferController } from './core/projects/transfer-controller';
import type { ProjectTransferService } from './core/projects/transfer-service';
import { createFileController } from './core/files/controller';
import type { FileService } from './core/files/file-service';
import { FileWorkspacePersistence } from './core/files/workspace-persistence';
import { FileTerminalService } from './core/files/terminal-context';
import {createScheduleController} from './core/schedules/controller';
import type {ScheduleService} from './core/schedules/service';
import {createBrowserController} from './core/browser/controller';
import type {BrowserService} from './core/browser/service';
import { createAgentTaskController } from './core/agent/controller';
import type { AgentWorkspace } from './core/agent/wiring';

export interface RpcDeps {
  files: FileService;
  trustedRenderer: (event: IpcMainInvokeEvent) => boolean;
  projectTransfer: ProjectTransferService;
  voice: VoiceService;
  client: DbClient;
  dbFile: string;
  settings: SettingsStore;
  projects: ProjectService;
  botConfigurations: BotConfigurationService;
  botDrafts:BotDraftService;
  botGroup:BotGroupService;
  botNativeProfiles:NativeProfileQualificationService;
  botLinks:BotDocumentLinks;
  botTeams: BotTeamService;
  botWorks: BotWorkService;
  botPreparation:BotPreparationService;
  botLaunches: BotLaunchService;
  botPlans: BotPlanService;
  botExecution: Parameters<typeof createBotExecutionController>[0];
  botControls: Parameters<typeof createBotControlController>[0];
  botMemory:BotMemoryService;
  aiProfiles: AiProfileService;
  agents: AgentService;
  agentTransfer: AgentTransferService;
  agentTools: AgentToolService;
  providers: ProviderService;
  health: ProfileHealth;
  capabilities: CapabilityService;
  capabilityRegistry?:CapabilityRegistryService;
  onCapabilityChanged?:()=>void;
  agentSupport?: AgentSupportService;
  applications?: ApplicationService;
  browser?:BrowserService;
  schedules?:ScheduleService;
  agentWorkspace?: AgentWorkspace;
  onProjectDeleted?:()=>void;
  ptys: PtyManager;
  ptyAccess: PtyAccess;
  baseEnv: () => Record<string, string>;
  onSettingChanged: (key: AppSettingsKey) => void;
}

export function createRpcRouter(d: RpcDeps) {
  const notices = codexConfigNotices(d.client.db);
  const agentTasks = d.agentWorkspace?.tasks;
  return createRPCRouter({
    files: createFileController(d.files, d.trustedRenderer, new FileWorkspacePersistence(d.client.db), new FileTerminalService({
      access: d.ptyAccess, roots: d.files.roots, taskProject: (terminalKey) => d.agentWorkspace?.terminals?.project(terminalKey) ?? null,
      source: (owner, target, identity) => d.files.terminalSource(owner, target, identity),
      bracketedPaste: (ptyId) => d.ptys.bracketedPaste(ptyId), write: (ptyId, data) => d.ptys.writeControlled(ptyId, data),
    }), agentTasks ? ({ taskId, turnId, index }) => agentTasks.messageAttachmentFile(taskId, turnId, index) : undefined,
    request=>d.botWorks.attachmentPreviewSource(request),request=>d.botExecution.artifacts.previewSource(request)),
    app: createRPCController({
      getInfo: () => ({
        version: app.getVersion(),
        electron: process.versions.electron,
        userDataPath: app.getPath('userData'),
        dbFile: d.dbFile,
      }),
      revealDataDir: () => shell.openPath(app.getPath('userData')),
      /** Links clicked in a terminal; anything but http(s) is refused. */
      openExternal: async (url: string) => {
        if (!/^https?:\/\//i.test(url)) throw new Error(`Refusing to open ${url.slice(0, 40)}`);
        await shell.openExternal(url);
      },
    }),
    agentSupport: createScopedRPCController({ status: (event) => { d.ptyAccess.requireSender(event); return d.agentSupport?.status() ?? { state: 'unavailable',errorCode: 'CAPABILITY_UNAVAILABLE',legacyResourceCount: 0,runtimeHash: null,adapters: [],applications: [] } as AgentSupportState; } }),
    applications: createApplicationController(d.applications,event=>d.ptyAccess.requireSender(event)),
    nativeSurface:createScopedRPCController({overlay:(event,input:{owner:string;open:boolean})=>{
      if(!d.trustedRenderer(event))throw new Error('仅可信主界面可以控制原生显示层');
      const root=mainWindowForContents(event.sender);if(!root)throw new Error('原主界面已关闭');
      const v=z.strictObject({owner:z.string().uuid(),open:z.boolean()}).parse(input);setNativeOverlay(root,v.owner,v.open);
    }}),
    browser:createBrowserController(d.browser,d.trustedRenderer),
    schedule:createScheduleController(d.schedules,d.trustedRenderer),
    voice: createVoiceController(d.voice),
    projectTransfer: createTransferController(d.projectTransfer),
    appSettings: createAppSettingsController(d.settings, d.onSettingChanged, d.voice),
    botConfig: createBotConfigurationController(d.botConfigurations,d.trustedRenderer,d.botDrafts),
    botDrafts:createBotDraftController(d.botDrafts,d.trustedRenderer),
    botGroup:createBotGroupController(d.botGroup,d.trustedRenderer),
    botNativeProfile:createNativeProfileController(d.botNativeProfiles,d.trustedRenderer),
    botLinks:createBotDocumentController(d.botLinks,d.trustedRenderer),
    botTeams: createBotTeamController(d.botTeams,d.trustedRenderer),
    botWorks: createBotWorkController(d.botWorks,d.botLaunches,d.trustedRenderer,d.botPreparation),
    botPlans: createBotPlanController(d.botPlans,d.trustedRenderer),
    botExecution: createBotExecutionController(d.botExecution,d.trustedRenderer),
    botControls: createBotControlController(d.botControls,d.trustedRenderer),
    botMemory:createBotMemoryController(d.botMemory,d.trustedRenderer),
    ...createProjectControllers(d.projects, { agentTasks: d.agentWorkspace?.projectResources, deleted: () => { d.onProjectDeleted?.();d.schedules?.auditConfigurations(); } }),
    ...createAiProfileController(d.aiProfiles, d.health, d.baseEnv),
    ...createAgentController(d.agents,d.agentTools,d.providers,d.aiProfiles,undefined,()=>d.schedules?.auditConfigurations()),
    codexConfig: createScopedRPCController({
      notices: event => { d.ptyAccess.requireSender(event); return notices.list(); },
      dismissNotice: (event, id: string) => { d.ptyAccess.requireSender(event); notices.dismiss(id); },
      open: (event, id: string) => { d.ptyAccess.requireSender(event); return shell.openPath(notices.path(id)); },
    }),
    agentTransfer: createAgentTransferController(d.agentTransfer),
    providerSetup: createProviderSetupController(d.providers),
    ...createAgentTaskController(d.agentWorkspace, (event) => d.ptyAccess.requireSender(event), d.files),
    ...createCapabilityController(d.capabilities, d.aiProfiles, d.baseEnv,d.capabilityRegistry,d.onCapabilityChanged),
    dialog: createRPCController({
      /** Native folder picker; null when cancelled. */
      pickDirectory: async (defaultPath?: string) => {
        const win = getMainWindow();
        const opts: Electron.OpenDialogOptions = { properties: ['openDirectory', 'createDirectory'], defaultPath };
        const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      },
      pickFile: async (defaultPath?: string) => {
        const win = getMainWindow();
        const opts: Electron.OpenDialogOptions = { properties: ['openFile', 'showHiddenFiles'], defaultPath };
        const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      },
    }),
    pty: createPtyController(d.ptyAccess),
    probes: createRPCController({
      run: () => runProbes(d.client, d.dbFile, d.baseEnv()),
    }),
  });
}

export type RpcRouter = ReturnType<typeof createRpcRouter>;
