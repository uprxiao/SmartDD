import type { Runner } from './types';

export interface SkillCollectionMember {
  groupId: string;
  sourceId: string;
  name: string;
  version: string | null;
  root: string;
  fingerprint: string | null;
}
export type SkillCollectionChoices = Partial<Record<Runner, string | null>>;

/** Public metadata only. MCP commands, URLs, headers and values stay in main. */
export interface BotMethodRegistryInfo {
  key:string;
  version:string;
  packageDigest:string;
  source:string;
  sourceCommit:string|null;
  license:string;
  files:Record<string,string>;
  available:boolean;
  reason:string|null;
}

export interface ManagedCapabilityView {
  id: string;
  kind: 'skill' | 'mcp';
  name: string;
  runner: Runner;
  sourcePath: string;
  sourceScope: 'user' | 'project' | 'plugin' | 'host' | 'bot-method';
  projectRoot: string | null;
  sourceLabel: string;
  version: string | null;
  managed: boolean;
  enabled: boolean;
  autoApprove: boolean;
  present: boolean;
  status: 'new' | 'managed' | 'conflict' | 'invalid' | 'missing' | 'plugin' | 'host';
  issues: string[];
  loaded: 'unverified';
  collection?: SkillCollectionMember;
  botMethod?: BotMethodRegistryInfo;
  skillTargets?: Runner[];
  bulkEligible?: boolean;
  /** Static, value-free target diagnostics. This never asserts native loading. */
  targetIssues?:Partial<Record<'claude'|'codex',string>>;
}
export interface CapabilityRegistryView {
  items: ManagedCapabilityView[];
  skillAgents: { runner: Runner; label: string }[];
  autoManage: boolean;
  newCount: number;
}
