import { sql } from 'drizzle-orm';
import { blob, check, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const capabilityRegistry = sqliteTable('capability_registry', {
  id: text('id').primaryKey(), kind: text('kind').notNull(), name: text('name').notNull(), runner: text('runner').notNull(),
  sourcePath: text('source_path').notNull(), sourceScope: text('source_scope').notNull(), projectRoot: text('project_root'),
  sourceLabel: text('source_label').notNull(), version: text('version'), collectionJson: text('collection_json'), skillTargets: text('skill_targets'), validity: text('validity').notNull(), issues: text('issues').notNull(),
  managed: integer('managed', {mode:'boolean'}).notNull().default(false), enabled: integer('enabled', {mode:'boolean'}).notNull().default(true),
  autoApprove: integer('auto_approve', {mode:'boolean'}).notNull().default(false), present: integer('present', {mode:'boolean'}).notNull().default(true),
  discoveredAt: integer('discovered_at').notNull(), scannedAt: integer('scanned_at').notNull(),
});
export const capabilityRegistryPreferences = sqliteTable('capability_registry_preferences', {
  id: integer('id').primaryKey(), autoManage: integer('auto_manage', {mode:'boolean'}).notNull().default(false),builtinDisabled:text('builtin_disabled').notNull().default('[]'),
});
export const capabilitySkillPlacements=sqliteTable('capability_skill_placements',{
  id:text('id').primaryKey(), capabilityId:text('capability_id').notNull().references(()=>capabilityRegistry.id),
  targetRoot:text('target_root').notNull(), name:text('name').notNull(), projectRoot:text('project_root'),
});

// Column layout of `sessions` / `app_secrets` matches the M0 tables so the first
// migration (CREATE TABLE IF NOT EXISTS) adopts existing databases unchanged.

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  runner: text('runner').notNull(),
  cwd: text('cwd').notNull(),
  nativeSessionId: text('native_session_id'),
  title: text('title').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** safeStorage ciphertext (base64); the master key lives in the macOS Keychain. */
export const appSecrets = sqliteTable('app_secrets', {
  key: text('key').primaryKey(),
  secret: text('secret').notNull(),
});

/** One row per settings key holding only the delta from defaults (JSON). */
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

// ---- M2: projects and their resources ----
// Secrets are never stored here: passwords live in `app_secrets` under keys derived
// from the row id (see src/main/core/projects/secret-keys.ts).

const timestamps = {
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
};

/** Result of the last connection test, kept on the row so the card can show it. */
const lastTest = {
  lastTestAt: integer('last_test_at'),
  lastTestOk: integer('last_test_ok', { mode: 'boolean' }),
  lastTestCategory: text('last_test_category'),
  lastTestMessage: text('last_test_message'),
  lastTestMs: integer('last_test_ms'),
};

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** JSON string[]: names used to match natural language ("AIS"). */
  aliases: text('aliases').notNull().default('[]'),
  description: text('description').notNull().default(''),
  rulesPath: text('rules_path'),
  /** Bumped on every change to the project or its resources; sessions record the version they started with. */
  configVersion: integer('config_version').notNull().default(1),
  archivedAt: integer('archived_at'),
  ...timestamps,
});

export const projectDirs = sqliteTable(
  'project_dirs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    label: text('label').notNull().default(''),
    path: text('path').notNull(),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => ({ byProject: index('project_dirs_project_idx').on(t.projectId) })
);

export const projectDatabases = sqliteTable(
  'project_databases',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    /** dev / test / prod, or a custom label. */
    env: text('env').notNull(),
    label: text('label').notNull().default(''),
    aliases: text('aliases').notNull().default('[]'),
    vendor: text('vendor').notNull(),
    host: text('host').notNull(),
    port: integer('port').notNull(),
    database: text('database').notNull().default(''),
    schema: text('schema'),
    username: text('username').notNull().default(''),
    accessLevel: text('access_level', { enum: ['readonly', 'readwrite'] }).notNull().default('readonly'),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    note: text('note').notNull().default(''),
    ...lastTest,
    ...timestamps,
  },
  (t) => ({ byProject: index('project_databases_project_idx').on(t.projectId) })
);

export const projectServers = sqliteTable(
  'project_servers',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    env: text('env').notNull(),
    label: text('label').notNull().default(''),
    aliases: text('aliases').notNull().default('[]'),
    host: text('host').notNull(),
    port: integer('port').notNull().default(22),
    username: text('username').notNull(),
    authType: text('auth_type', { enum: ['password', 'key'] }).notNull(),
    privateKeyPath: text('private_key_path'),
    /** Mirrors remote-password-ssh: log in, then `sudo -i`. */
    defaultRoot: integer('default_root', { mode: 'boolean' }).notNull().default(false),
    /** none: no sudo; same-as-login: reuse the login password; separate: its own secret. */
    sudoPolicy: text('sudo_policy', { enum: ['none', 'same-as-login', 'separate'] })
      .notNull()
      .default('none'),
    appRoot: text('app_root'),
    logsPath: text('logs_path'),
    note: text('note').notNull().default(''),
    ...lastTest,
    ...timestamps,
  },
  (t) => ({ byProject: index('project_servers_project_idx').on(t.projectId) })
);

// ---- M3: AI profiles and tasks ----

/** Runner + environment (PRD F04). Secret variable values live in `app_secrets` (`ai:<id>:env:<NAME>`). */
export const aiProfiles = sqliteTable('ai_profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  runner: text('runner').notNull(),
  /** null: the runner's own command on the login shell's PATH. */
  executable: text('executable'),
  /** JSON [{ name, secret, value }]; value is null for secret variables. */
  env: text('env').notNull().default('[]'),
  /** JSON string[] passed before SmartDD's own arguments. */
  args: text('args').notNull().default('[]'),
  color: text('color'),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
  /** Imported command unavailable on this computer; a manual configuration/test releases it. */
  commandPending: integer('command_pending', { mode: 'boolean' }).notNull().default(false),
  /** Last health result: a test, or an API answer seen in a task (the latest wins). */
  checkStatus: text('check_status', { enum: ['ok', 'failed', 'warning'] }),
  checkCategory: text('check_category'),
  /** manual / auto / task:<taskId> */
  checkSource: text('check_source'),
  checkMessage: text('check_message'),
  checkMs: integer('check_ms'),
  checkAt: integer('check_at'),
  ...timestamps,
});

/** M13 keeps profile IDs stable so existing task references and encrypted keys survive migration. */
export const aiTools = sqliteTable('ai_tools', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  executable: text('executable').notNull(),
  customPath: text('custom_path'),
  version: text('version'),
  installed: integer('installed', { mode: 'boolean' }).notNull().default(false),
  login: text('login', { enum: ['none', 'subscription', 'api', 'local'] }).notNull().default('none'),
  ...timestamps,
});

export const aiProviders = sqliteTable('ai_providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  preset: text('preset'),
  endpoints: text('endpoints').notNull(),
  authType: text('auth_type', { enum: ['bearer', 'api-key'] }).notNull().default('bearer'),
  secretRef: text('secret_ref'),
  keyHint: text('key_hint'),
  identityRevision: integer('identity_revision').notNull().default(1),
  models: text('models').notNull().default('[]'),
  recommended: text('recommended').notNull().default('{}'),
  refreshedAt: integer('refreshed_at'),
  ...timestamps,
});

export const aiRunConfigs = sqliteTable('ai_run_configs', {
  profileId: text('profile_id').primaryKey().references(() => aiProfiles.id, { onDelete: 'cascade' }),
  toolId: text('tool_id').notNull().references(() => aiTools.id),
  source: text('source', { enum: ['login', 'provider', 'legacy'] }).notNull(),
  providerId: text('provider_id').references(() => aiProviders.id),
  models: text('models').notNull().default('[]'),
  defaultModel: text('default_model'),
  homeVisible: integer('home_visible', { mode: 'boolean' }).notNull().default(true),
  loggedOut: integer('logged_out', { mode: 'boolean' }).notNull().default(false),
  nameCustomized: integer('name_customized', { mode: 'boolean' }).notNull().default(true),
  sortOrder: integer('sort_order').notNull(),
  legacyReason: text('legacy_reason'),
  migrationVersion: integer('migration_version').notNull().default(1),
});

/**
 * A task is one CLI conversation (PRD F05; called "session" in the PRD). Only metadata is kept,
 * never terminal output. Profile and project fields are snapshots taken at launch.
 */
export const tasks = sqliteTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    dirId: text('dir_id').references(() => projectDirs.id, { onDelete: 'set null' }),
    cwd: text('cwd').notNull(),
    aiProfileId: text('ai_profile_id').references(() => aiProfiles.id, { onDelete: 'set null' }),
    aiProfileName: text('ai_profile_name'),
    runner: text('runner').notNull(),
    nativeSessionId: text('native_session_id'),
    title: text('title').notNull(),
    firstMessage: text('first_message').notNull().default(''),
    /** JSON string[] of variable names given to the CLI on the last launch (no values). */
    injectedEnvNames: text('injected_env_names').notNull().default('[]'),
    configVersion: integer('config_version'),
    /** CLAUDE_CONFIG_DIR / CODEX_HOME in effect, so resume looks for the session file in the right place. */
    stateRoot: text('state_root'),
    /** NULL: unknown or running without evidence; false: owned exit without history; true: history observed. */
    nativeHistoryObserved: integer('native_history_observed', { mode: 'boolean' }),
    /** M4: version pins, hashes and injection self-check, never secret values. */
    runtimeSnapshot: text('runtime_snapshot'),
    archivedAt: integer('archived_at'),
    lastLaunchedAt: integer('last_launched_at'),
    ...timestamps,
  },
  (t) => ({ byProject: index('tasks_project_idx').on(t.projectId) })
);

// Installed standard packages are immutable; upgrading switches the active version only.
export const aiTaskSnapshots = sqliteTable('ai_task_snapshots', {
  taskId: text('task_id').primaryKey().references(() => tasks.id, { onDelete: 'cascade' }),
  snapshot: text('snapshot').notNull(),
});

export const skillVersions = sqliteTable('skill_versions', {
  id: text('id').primaryKey(),
  skillId: text('skill_id').notNull(),
  name: text('name').notNull(),
  version: text('version').notNull(),
  hash: text('hash').notNull(),
  installedAt: integer('installed_at').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(false),
});

/** Absence means enabled (new projects get the standard catalog by default). */
export const projectCapabilities = sqliteTable('project_capabilities', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  capabilityId: text('capability_id').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
});

/** Committed atomically with an imported project. Contains no credentials. */
export const projectImportReceipts = sqliteTable('project_import_receipts', {
  requestId: text('request_id').primaryKey(),
  fingerprint: text('fingerprint').notNull(),
  result: text('result').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** Ownership survives resource deletion until the unreferenced file is removed. */
export const importedKeys = sqliteTable('imported_keys', {
  serverId: text('server_id').primaryKey(),
  path: text('path').notNull(),
  createdAt: integer('created_at').notNull(),
});

// ---- M10: immutable application packages and durable session/resource ownership ----
// Session snapshots intentionally have no FK to tasks: native-history tombstones retain resources.
export const capabilityResources = sqliteTable('capability_resources', {
  resourceId: text('resource_id').primaryKey(), kind: text('kind').notNull(), contentHash: text('content_hash').notNull(),
  ownerStoreId: text('owner_store_id').notNull(), pathScope: text('path_scope', { enum: ['C', 'H'] }).notNull(),
  relativePath: text('relative_path').notNull(),scopeIdentity: text('scope_identity').notNull().default(''),scopeRelativePath: text('scope_relative_path'),
  state: text('state', { enum: ['staged', 'verified', 'ready', 'deleting', 'removed', 'recovery-required'] }).notNull(),
  generation: integer('generation').notNull().default(1), integrity: text('integrity', { enum: ['unknown', 'valid', 'invalid'] }).notNull(), operationId: text('operation_id'),
}, t => ({ ownedPath: uniqueIndex('capability_resources_owned_path').on(t.ownerStoreId, t.pathScope, t.relativePath),discoveryPath: uniqueIndex('capability_resources_discovery_path').on(t.scopeIdentity,t.scopeRelativePath).where(sql`${t.pathScope}='H' AND ${t.state}<>'removed'`) }));
export const capabilityResourceDependencies = sqliteTable('capability_resource_dependencies', {
  resourceId: text('resource_id').notNull().references(() => capabilityResources.resourceId),
  dependencyId: text('dependency_id').notNull().references(() => capabilityResources.resourceId),
}, t => ({ pk: primaryKey({ columns: [t.resourceId, t.dependencyId] }) }));
export const capabilityResourceLeases = sqliteTable('capability_resource_leases', {
  leaseId: text('lease_id').primaryKey(), resourceId: text('resource_id').notNull().references(() => capabilityResources.resourceId),
  ownerKind: text('owner_kind').notNull(), ownerId: text('owner_id').notNull(), hostInstanceId: text('host_instance_id').notNull(),
  pid: integer('pid'), processStartedAt: text('process_started_at'), state: text('state').notNull(), createdAt: text('created_at').notNull(), endedAt: text('ended_at'),
}, t => ({ byResource: index('capability_resource_leases_resource_idx').on(t.resourceId, t.state) }));
export const capabilityResourceOperations = sqliteTable('capability_resource_operations', {
  operationId: text('operation_id').primaryKey(), kind: text('kind').notNull(), ownerStoreId: text('owner_store_id').notNull(),
  state: text('state').notNull(), planJson: text('plan_json').notNull(), errorCode: text('error_code'), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
});
export const capabilityPackages = sqliteTable('capability_packages', {
  packageHash: text('package_hash').primaryKey(), appId: text('app_id').notNull(), version: text('version').notNull(), hashAlgorithm: text('hash_algorithm').notNull(),
  relativePath: text('relative_path').notNull(), manifestJson: text('manifest_json').notNull(), resourceId: text('resource_id').notNull().references(() => capabilityResources.resourceId), installedAt: text('installed_at').notNull(),
}, t => ({ identity: uniqueIndex('capability_packages_identity').on(t.appId, t.version) }));
export const capabilityActivePackages = sqliteTable('capability_active_packages', {
  appId: text('app_id').primaryKey(), packageHash: text('package_hash').notNull().references(() => capabilityPackages.packageHash), activationGeneration: integer('activation_generation').notNull(), activatedAt: text('activated_at').notNull(),
});
export const capabilityInstallJournal = sqliteTable('capability_install_journal', {
  installId: text('install_id').primaryKey().references(() => capabilityResourceOperations.operationId), hostBuild: text('host_build').notNull(), fromGeneration: integer('from_generation'), toGeneration: integer('to_generation'),
  state: text('state').notNull(), planJson: text('plan_json').notNull(), backupPath: text('backup_path'), errorCode: text('error_code'), updatedAt: text('updated_at').notNull(),
});
export const capabilitySessionSnapshots = sqliteTable('capability_session_snapshots', {
  taskId: text('task_id').primaryKey(), schemaVersion: integer('schema_version').notNull(), snapshotJson: text('snapshot_json').notNull(), snapshotHash: text('snapshot_hash').notNull(), createdAt: text('created_at').notNull(), legacyStatus: text('legacy_status').notNull(), retentionState: text('retention_state', { enum: ['active', 'tombstone', 'hold'] }).notNull(),
});
export const capabilitySessionRefs = sqliteTable('capability_session_refs', {
  taskId: text('task_id').notNull().references(() => capabilitySessionSnapshots.taskId), refKind: text('ref_kind').notNull(), refId: text('ref_id').notNull().references(() => capabilityResources.resourceId), refHash: text('ref_hash').notNull(), relativePath: text('relative_path').notNull(),
}, t => ({ pk: primaryKey({ columns: [t.taskId, t.refKind, t.refId] }), byResource: index('capability_session_refs_resource_idx').on(t.refId) }));
export const capabilityRuns = sqliteTable('capability_runs', {
  runId: text('run_id').primaryKey(),
  // 0037：task_id 不再只指向旧单任务快照；旧运行须有快照、新运行须有完整绑定（触发器核验）。
  taskId: text('task_id').notNull(), projectId: text('project_id').notNull(), runner: text('runner').notNull(), pid: integer('pid'), processStartedAt: text('process_started_at'), state: text('state').notNull(), startedAt: text('started_at').notNull(), endedAt: text('ended_at'), errorCode: text('error_code'), snapshotHash: text('snapshot_hash'),ownerInstanceId: text('owner_instance_id'),ownerPid: integer('owner_pid'),ownerStartedAt: text('owner_started_at'),bindingsJson: text('bindings_json').notNull().default('[]'),bindingMode:text('binding_mode',{enum:['current','run']}).notNull().default('current'),ptyId: text('pty_id'),revocationState: text('revocation_state').notNull().default('open'),
  bindingId: text('binding_id'), capabilitySessionId: text('capability_session_id'), generation: integer('generation'), driverId: text('driver_id'), launchPlanHash: text('launch_plan_hash'),
});
export const capabilitySchemaMigrations = sqliteTable('capability_schema_migrations', {
  appId: text('app_id').notNull(), migrationId: text('migration_id').notNull(), checksum: text('checksum').notNull(), fromVersion: integer('from_version').notNull(), toVersion: integer('to_version').notNull(), appliedAt: text('applied_at').notNull(), hostBuild: text('host_build').notNull(),
}, t => ({ pk: primaryKey({ columns: [t.appId, t.migrationId] }) }));

export const applicationConnections = sqliteTable('application_connections', {
  id: text('id').primaryKey(), appId: text('app_id').notNull(), providerId: text('provider_id').notNull(), name: text('name').notNull(), configSchemaVersion: integer('config_schema_version').notNull().default(1), configJson: text('config_json').notNull(),
  revision: integer('revision').notNull(), configRevision: integer('config_revision').notNull(), identityRevision: integer('identity_revision').notNull(), verifiedIdentityJson: text('verified_identity_json').notNull(), identityHash: text('identity_hash').notNull(),
  secretRef: text('secret_ref'), secretRevision: integer('secret_revision').notNull(), policyRevision: integer('policy_revision').notNull(), enabled: integer('enabled', { mode: 'boolean' }).notNull(), authState: text('auth_state').notNull(), health: text('health').notNull(), healthCode: text('health_code'), healthMessage: text('health_message'), testedAt: text('tested_at'), deletedAt: text('deleted_at'), cleanupPending: integer('cleanup_pending', { mode: 'boolean' }).notNull().default(false), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
}, t => ({ byProvider: index('application_connections_provider_idx').on(t.providerId, t.appId), identityKey: uniqueIndex('application_connections_identity_key').on(t.id, t.providerId, t.appId) }));
export const applicationSecretChanges = sqliteTable('application_secret_changes', {
  operationId: text('operation_id').primaryKey(), connectionId: text('connection_id').notNull(), expectedRevision: integer('expected_revision').notNull(), oldSecretRef: text('old_secret_ref'), newSecretRef: text('new_secret_ref'), candidateHash: text('candidate_hash').notNull(), candidateJson: text('candidate_json').notNull(), verifiedIdentityJson: text('verified_identity_json'), compatibilityPlanJson: text('compatibility_plan_json'), expiresAt: text('expires_at').notNull(), state: text('state').notNull(), errorCode: text('error_code'), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
});
export const applicationCatalogState = sqliteTable('application_catalog_state', {
  appId: text('app_id').primaryKey(), added: integer('added', { mode: 'boolean' }).notNull(), enabled: integer('enabled', { mode: 'boolean' }).notNull(), revision: integer('revision').notNull(), updatedAt: text('updated_at').notNull(),
});
export const applicationProjectSettings = sqliteTable('application_project_settings', {
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }), appId: text('app_id').notNull(), enabled: integer('enabled', { mode: 'boolean' }).notNull(), bindingRevision: integer('binding_revision').notNull(), policyRevision: integer('policy_revision').notNull().default(0), pendingOperationId: text('pending_operation_id'), updatedAt: text('updated_at').notNull(),
}, t => ({ pk: primaryKey({ columns: [t.projectId, t.appId] }) }));
export const applicationProjectBindings = sqliteTable('application_project_bindings', {
  projectId: text('project_id').notNull(), appId: text('app_id').notNull(), slot: text('slot').notNull(), connectionId: text('connection_id').notNull(), identityRevision: integer('identity_revision').notNull(),
}, t => ({ pk: primaryKey({ columns: [t.projectId, t.appId, t.slot] }), connectionRole: foreignKey({ columns: [t.connectionId, t.slot, t.appId], foreignColumns: [applicationConnections.id, applicationConnections.providerId, applicationConnections.appId] }), projectScope: foreignKey({ columns: [t.projectId, t.appId], foreignColumns: [applicationProjectSettings.projectId, applicationProjectSettings.appId] }).onDelete('cascade') }));
export const applicationBindingChanges = sqliteTable('application_binding_changes', {
  operationId: text('operation_id').primaryKey(), projectId: text('project_id').notNull(), appId: text('app_id').notNull(), fromRevision: integer('from_revision').notNull(), toRevision: integer('to_revision'), previousJson: text('previous_json').notNull(), nextJson: text('next_json').notNull(), state: text('state').notNull(), errorCode: text('error_code'), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
});

// M10 persistent mail business objects have no cascading project/task deletion:
// ordinary application removal and native-history cleanup must retain their data.
export const mailBlobObjects = sqliteTable('mail_blob_objects', {
  contentHash: text('content_hash').primaryKey(), byteSize: integer('byte_size').notNull(), createdAt: text('created_at').notNull(),
});
export const mailAttachmentObjects = sqliteTable('mail_attachment_objects', {
  id: text('id').primaryKey(), projectId: text('project_id').notNull(), contentHash: text('content_hash').notNull().references(() => mailBlobObjects.contentHash),
  filename: text('filename').notNull(), contentType: text('content_type').notNull(), byteSize: integer('byte_size').notNull(), kind: text('kind', { enum: ['attachment','message'] }).notNull().default('attachment'), createdAt: text('created_at').notNull(),
});
export const mailBlobWrites = sqliteTable('mail_blob_writes', {
  operationId: text('operation_id').primaryKey(), attachmentId: text('attachment_id').notNull(), projectId: text('project_id').notNull(), requestHash: text('request_hash').notNull(), metadataJson: text('metadata_json').notNull(), state: text('state').notNull(), errorCode: text('error_code'), cleanupPending: integer('cleanup_pending', { mode: 'boolean' }).notNull().default(false), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
});
export const mailDrafts = sqliteTable('mail_drafts', {
  id: text('id').primaryKey(), projectId: text('project_id').notNull(), sourceTaskId: text('source_task_id'), copiedFromDraftId: text('copied_from_draft_id'),
  subject: text('subject').notNull(), attachmentCount: integer('attachment_count').notNull(), currentRevision: integer('current_revision').notNull(), state: text('state').notNull(), activeIntentId: text('active_intent_id'), lastExecutionId: text('last_execution_id'), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
},t => ({ byProject: index('mail_drafts_project_updated').on(t.projectId,t.updatedAt,t.id), sourceDraft: foreignKey({ columns: [t.copiedFromDraftId], foreignColumns: [t.id] }) }));
export const mailDraftRevisions = sqliteTable('mail_draft_revisions', {
  draftId: text('draft_id').notNull().references(() => mailDrafts.id), revision: integer('revision').notNull(), contentJson: text('content_json').notNull(), contentHash: text('content_hash').notNull(), actorTaskId: text('actor_task_id'), createdAt: text('created_at').notNull(),
},t => ({ pk: primaryKey({ columns: [t.draftId,t.revision] }) }));
export const mailDraftMutations = sqliteTable('mail_draft_mutations', {
  projectId: text('project_id').notNull(), operationId: text('operation_id').notNull(), requestHash: text('request_hash').notNull(), draftId: text('draft_id').notNull().references(() => mailDrafts.id), resultJson: text('result_json').notNull(), createdAt: text('created_at').notNull(),
},t => ({ pk: primaryKey({ columns: [t.projectId,t.operationId] }) }));

export const mailSendIntents = sqliteTable('mail_send_intents', {
  id: text('id').primaryKey(),projectId: text('project_id').notNull(),sourceTaskId: text('source_task_id'),sourceRunId: text('source_run_id'),operationId: text('operation_id').notNull(),requestHash: text('request_hash').notNull(),
  draftId: text('draft_id').notNull(),draftRevision: integer('draft_revision').notNull(),draftContentHash: text('draft_content_hash').notNull(),connectionId: text('connection_id').notNull().references(() => applicationConnections.id),
  identityRevision: integer('identity_revision').notNull(),configRevision: integer('config_revision').notNull(),policyRevision: integer('policy_revision').notNull(),bindingRevision: integer('binding_revision').notNull(),senderIdentityHash:text('sender_identity_hash'),identityJson: text('identity_json').notNull(),smtpConfigJson: text('smtp_config_json').notNull(),
  rawWriteId: text('raw_write_id').notNull(),rawObjectId: text('raw_object_id').references(() => mailAttachmentObjects.id),rawHash: text('raw_hash'),frozenHash: text('frozen_hash'),envelopeJson: text('envelope_json'),messageId: text('message_id').notNull(),reviewJson: text('review_json'),reviewHash: text('review_hash'),state: text('state').notNull(),grantId: text('grant_id'),executionId: text('execution_id'),cancelRequestedAt: text('cancel_requested_at'),
  ownerInstanceId: text('owner_instance_id').notNull(),ownerPid: integer('owner_pid').notNull(),ownerStartedAt: text('owner_started_at').notNull(),errorCode: text('error_code'),createdAt: text('created_at').notNull(),updatedAt: text('updated_at').notNull(),
},t => ({ operation: uniqueIndex('mail_send_intents_operation').on(t.projectId,t.operationId),byProject: index('mail_send_intents_project_updated').on(t.projectId,t.updatedAt,t.id),activity:index('mail_send_intents_activity_time').on(t.createdAt,t.id),revision: foreignKey({ columns: [t.draftId,t.draftRevision],foreignColumns: [mailDraftRevisions.draftId,mailDraftRevisions.revision] }) }));
export const mailSendGrants = sqliteTable('mail_send_grants', {
  id: text('id').primaryKey(),intentId: text('intent_id').notNull().references(() => mailSendIntents.id),source: text('source').notNull(),evidenceId: text('evidence_id').notNull(),evidenceHash: text('evidence_hash').notNull(),reviewHash: text('review_hash').notNull(),evidenceJson: text('evidence_json').notNull(),state: text('state').notNull(),expiresAt: text('expires_at').notNull(),createdAt: text('created_at').notNull(),
},t => ({ sourceEvent: uniqueIndex('mail_send_grants_source_event').on(t.source,t.evidenceId) }));
export const mailSendExecutions = sqliteTable('mail_send_executions', {
  id: text('id').primaryKey(),intentId: text('intent_id').notNull().references(() => mailSendIntents.id),projectId: text('project_id').notNull(),draftId: text('draft_id').notNull(),draftRevision: integer('draft_revision').notNull(),reviewHash: text('review_hash').notNull(),state: text('state').notNull(),resultJson: text('result_json'),secretRevision: integer('secret_revision').notNull(),ownerInstanceId: text('owner_instance_id').notNull(),startedAt: text('started_at').notNull(),endedAt: text('ended_at'),
},t => ({ oncePerIntent: uniqueIndex('mail_send_executions_intent').on(t.intentId),oncePerRevision: uniqueIndex('mail_send_executions_draft_revision').on(t.draftId,t.draftRevision) }));

export const applicationBindingSlotRevisions = sqliteTable('application_binding_slot_revisions', {
  projectId: text('project_id').notNull(),appId: text('app_id').notNull(),slot: text('slot').notNull(),revision: integer('revision').notNull(),
},t => ({ pk: primaryKey({ columns: [t.projectId,t.appId,t.slot] }),projectScope: foreignKey({ columns: [t.projectId,t.appId],foreignColumns: [applicationProjectSettings.projectId,applicationProjectSettings.appId] }).onDelete('cascade') }));

export const capabilitySessionIdentities = sqliteTable('capability_session_identities', {
  taskId: text('task_id').primaryKey().references(() => capabilitySessionSnapshots.taskId),runner: text('runner').notNull(),identityRoot: text('identity_root').notNull(),sessionId: text('session_id'),cwd: text('cwd').notNull(),discoveryHome: text('discovery_home').notNull(),selectionHash: text('selection_hash').notNull(),createdAt: text('created_at').notNull(),updatedAt: text('updated_at').notNull(),
},t => ({ nativeIdentity: uniqueIndex('capability_session_native_identity').on(t.runner,t.identityRoot,t.sessionId) }));
export const capabilitySessionMcpNames = sqliteTable('capability_session_mcp_names', {
  serverName: text('server_name').primaryKey(),taskId: text('task_id').notNull().references(() => capabilitySessionSnapshots.taskId),kind: text('kind').notNull(),
},t => ({ taskKind: uniqueIndex('capability_session_mcp_task_kind').on(t.taskId,t.kind) }));

export const capabilitySnapshotVersions = sqliteTable('capability_snapshot_versions', {
  snapshotHash: text('snapshot_hash').primaryKey(),taskId: text('task_id').notNull().references(() => capabilitySessionSnapshots.taskId),snapshotJson: text('snapshot_json').notNull(),selectionHash: text('selection_hash').notNull(),createdAt: text('created_at').notNull(),
});
export const capabilitySessionHolds = sqliteTable('capability_session_holds', {
  taskId: text('task_id').primaryKey().references(() => capabilitySessionSnapshots.taskId),previousRetention: text('previous_retention').notNull(),reason: text('reason').notNull(),createdAt: text('created_at').notNull(),
});

export const capabilityLeaseResources = sqliteTable('capability_lease_resources', {
  leaseId: text('lease_id').notNull().references(() => capabilityResourceLeases.leaseId),resourceId: text('resource_id').notNull().references(() => capabilityResources.resourceId),contentHash: text('content_hash').notNull(),generation: integer('generation').notNull(),
},t => ({ pk: primaryKey({ columns: [t.leaseId,t.resourceId] }) }));
export const capabilityRunProcesses = sqliteTable('capability_run_processes', {
  processId: text('process_id').primaryKey(),runId: text('run_id').notNull().references(() => capabilityRuns.runId),kind: text('kind').notNull(),launchKey: text('launch_key').notNull().unique(),state: text('state').notNull(),pid: integer('pid'),processStartedAt: text('process_started_at'),armedAt: text('armed_at'),attachedAt: text('attached_at'),endedAt: text('ended_at'),
},t => ({ byRun: index('capability_run_processes_run_idx').on(t.runId),oneCli: uniqueIndex('capability_run_one_cli_idx').on(t.runId).where(sql`${t.kind} = 'cli'`) }));
export const capabilityRunActivities = sqliteTable('capability_run_activities', {
  activityId: text('activity_id').primaryKey(),runId: text('run_id').notNull().references(() => capabilityRuns.runId),state: text('state').notNull(),startedAt: text('started_at').notNull(),endedAt: text('ended_at'),
});
export const capabilityStoreState = sqliteTable('capability_store_state', {
  singleton: integer('singleton').primaryKey(),storeId: text('store_id').notNull(),resourceGeneration: integer('resource_generation').notNull().default(1),maintenanceState: text('maintenance_state').notNull(),maintenanceOperationId: text('maintenance_operation_id'),
});

export const applicationInvocations = sqliteTable('application_invocations', {
  operationId: text('operation_id').primaryKey(),runId: text('run_id').notNull().references(() => capabilityRuns.runId),requestId: text('request_id').notNull(),requestHash: text('request_hash').notNull(),projectId: text('project_id').notNull(),taskId: text('task_id').notNull(),appId: text('app_id').notNull(),packageHash: text('package_hash').notNull(),toolName: text('tool_name').notNull(),contractMajor: integer('contract_major').notNull(),connectionId: text('connection_id'),semantics: text('semantics').notNull(),state: text('state').notNull(),attemptCount: integer('attempt_count').notNull().default(0),errorCode: text('error_code'),effectState: text('effect_state').notNull(),startedAt: text('started_at').notNull(),endedAt: text('ended_at'),
},t => ({ request: uniqueIndex('application_invocations_run_request').on(t.runId,t.requestId),project: index('application_invocations_project_idx').on(t.projectId,t.startedAt),activity:index('application_invocations_activity_time').on(t.startedAt,t.operationId) }));

export const capabilityPackageContracts = sqliteTable('capability_package_contracts', {
  packageHash: text('package_hash').notNull().references(() => capabilityPackages.packageHash),toolName: text('tool_name').notNull(),inputSource: text('input_source').notNull(),outputSource: text('output_source').notNull(),
},t => ({ pk: primaryKey({ columns: [t.packageHash,t.toolName] }) }));

export const capabilityAgentAdapters = sqliteTable('capability_agent_adapters', {
  agentId: text('agent_id').notNull(),version: text('version').notNull(),adapterHash: text('adapter_hash').notNull().unique(),resourceId: text('resource_id').notNull().references(() => capabilityResources.resourceId),manifestJson: text('manifest_json').notNull(),
},t => ({ pk: primaryKey({ columns: [t.agentId,t.version] }) }));

export const capabilityDiscoveryRoots = sqliteTable('capability_discovery_roots', { homeId: text('home_id').primaryKey(),canonicalHome: text('canonical_home').notNull().unique() });


export const capabilityBuiltinPackageSources = sqliteTable('capability_builtin_package_sources', {
  packageHash: text('package_hash').notNull().references(() => capabilityPackages.packageHash),
  sourceIndexHash: text('source_index_hash').notNull(),sourceIndexJson: text('source_index_json').notNull(),approvedAt: text('approved_at').notNull(),
},t => ({ pk: primaryKey({ columns: [t.packageHash,t.sourceIndexHash] }) }));


// Business provenance retains IDs after project/package cleanup without pinning obsolete code.
export const applicationDataOperations = sqliteTable('application_data_operations', {
  operationId:text('operation_id').primaryKey(),callerKind:text('caller_kind').notNull(),scopeKind:text('scope_kind').notNull(),standaloneTaskId:text('standalone_task_id'),projectId:text('project_id'),taskId:text('task_id'),runId:text('run_id'),jobId:text('job_id'),parentOperationId:text('parent_operation_id'),
  appId:text('app_id').notNull(),packageHash:text('package_hash').notNull(),dataApi:integer('data_api').notNull(),action:text('action').notNull(),semantics:text('semantics').notNull(),scopeHash:text('scope_hash').notNull(),targetsJson:text('targets_json').notNull().default('[]'),attemptCount:integer('attempt_count').notNull().default(1),state:text('state').notNull(),errorCode:text('error_code'),startedAt:text('started_at').notNull(),endedAt:text('ended_at'),
},t=>({project:index('application_data_operations_project').on(t.projectId,t.startedAt),activity:index('application_data_operations_activity_time').on(t.startedAt,t.operationId)}));
export const applicationDataResources = sqliteTable('application_data_resources', {
  resourceId:text('resource_id').primaryKey(),projectId:text('project_id').notNull(),appId:text('app_id').notNull(),backingKind:text('backing_kind').notNull(),objectId:text('object_id').notNull(),objectRevision:text('object_revision').notNull(),part:text('part').notNull(),dataContractMajor:integer('data_contract_major').notNull(),permission:text('permission').notNull(),contentHash:text('content_hash').notNull(),byteSize:integer('byte_size').notNull(),mediaType:text('media_type').notNull(),mintedPackageHash:text('minted_package_hash').notNull(),mintedOperationId:text('minted_operation_id').notNull(),createdAt:text('created_at').notNull(),
},t=>({businessIdentity:uniqueIndex('application_data_resources_identity').on(t.projectId,t.appId,t.backingKind,t.objectId,t.objectRevision,t.part,t.dataContractMajor)}));

// Fetched ZenTao history remains source-scoped; original package references do not own business data.
export const applicationZentaoRevisions=sqliteTable('application_zentao_revisions',{
  objectKey:text('object_key').primaryKey(),projectId:text('project_id').notNull(),connectionId:text('connection_id').notNull(),identityRevision:integer('identity_revision').notNull(),objectKind:text('object_kind').notNull(),nativeId:text('native_id').notNull(),contentRevision:text('content_revision').notNull(),representation:text('representation').notNull(),payloadJson:text('payload_json').notNull(),fetchedAt:text('fetched_at').notNull(),
},t=>({identity:uniqueIndex('application_zentao_revisions_identity').on(t.projectId,t.connectionId,t.identityRevision,t.objectKind,t.nativeId,t.contentRevision,t.representation)}));
export const applicationZentaoFiles=sqliteTable('application_zentao_files',{
  objectKey:text('object_key').notNull().references(()=>applicationZentaoRevisions.objectKey),fileId:text('file_id').notNull(),contentHash:text('content_hash').notNull(),bytes:blob('bytes',{mode:'buffer'}).notNull(),mediaType:text('media_type').notNull(),byteSize:integer('byte_size').notNull(),fetchedAt:text('fetched_at').notNull(),
},t=>({pk:primaryKey({columns:[t.objectKey,t.fileId,t.contentHash]})}));
export const applicationZentaoCursors=sqliteTable('application_zentao_cursors',{
  cursorId:text('cursor_id').primaryKey(),projectId:text('project_id').notNull(),targetJson:text('target_json').notNull(),objectKind:text('object_kind').notNull(),pageSize:integer('page_size').notNull(),pageNo:integer('page_no').notNull(),expectedTotal:integer('expected_total').notNull(),seenJson:text('seen_json').notNull(),expiresAt:text('expires_at').notNull(),
});
export const applicationZentaoOperationObjects=sqliteTable('application_zentao_operation_objects',{
  operationId:text('operation_id').notNull(),objectKey:text('object_key').notNull().references(()=>applicationZentaoRevisions.objectKey),
},t=>({pk:primaryKey({columns:[t.operationId,t.objectKey]})}));
export const applicationReadReceiptChecks=sqliteTable('application_read_receipt_checks',{
  checkOperationId:text('check_operation_id').primaryKey(),originalOperationId:text('original_operation_id').notNull(),checkedAt:text('checked_at').notNull(),
});

export const applicationZentaoOperationResources=sqliteTable('application_zentao_operation_resources',{
  operationId:text('operation_id').primaryKey(),backingJson:text('backing_json').notNull(),
});

// Operational lineage only; mail index/body/resource bytes remain in the quota-controlled cache.
export const applicationIndexWaiters=sqliteTable('application_index_waiters',{
 indexOperationId:text('index_operation_id').notNull().references(()=>applicationDataOperations.operationId),parentOperationId:text('parent_operation_id').notNull().references(()=>applicationDataOperations.operationId),sourceKey:text('source_key').notNull(),joinedAt:text('joined_at').notNull(),endedAt:text('ended_at'),state:text('state').notNull(),
},t=>({pk:primaryKey({columns:[t.indexOperationId,t.parentOperationId]})}));
export const applicationMailOperationSources=sqliteTable('application_mail_operation_sources',{
 operationId:text('operation_id').primaryKey().references(()=>applicationDataOperations.operationId),sourceKey:text('source_key').notNull(),sourceRevision:text('source_revision').notNull(),operationKind:text('operation_kind').notNull(),provenanceJson:text('provenance_json').notNull(),createdAt:text('created_at').notNull(),
});

export const mailUserActionSources=sqliteTable('mail_user_action_sources',{
  evidenceId:text('evidence_id').primaryKey(),intentId:text('intent_id').notNull().references(()=>mailSendIntents.id),sourceKind:text('source_kind').notNull(),sourceHash:text('source_hash').notNull(),provenanceJson:text('provenance_json').notNull(),createdAt:text('created_at').notNull(),
});

// Host-recorded references help trace activity; they confer no business authority.
export const applicationActivitySubjects=sqliteTable('application_activity_subjects',{
 operationId:text('operation_id').notNull().references(()=>applicationDataOperations.operationId,{onDelete:'cascade'}),kind:text('kind').notNull(),subjectId:text('subject_id').notNull(),
},t=>({pk:primaryKey({columns:[t.operationId,t.kind,t.subjectId]}),lookup:index('application_activity_subjects_lookup').on(t.kind,t.subjectId,t.operationId)}));

// Fixed host preparation and kernel-verified bridge observations, scoped per run.
export const capabilityRunPreparations = sqliteTable('capability_run_preparations', {
 runId:text('run_id').primaryKey().references(()=>capabilityRuns.runId),evidenceJson:text('evidence_json').notNull(),evidenceHash:text('evidence_hash').notNull(),preparedAt:text('prepared_at').notNull(),
},t=>({time:index('capability_run_evidence_time').on(t.preparedAt,t.runId)}));
export const capabilityBridgeObservations = sqliteTable('capability_bridge_observations', {
 runId:text('run_id').notNull().references(()=>capabilityRuns.runId),bridgeId:text('bridge_id').notNull().references(()=>capabilityRunProcesses.processId),evidenceJson:text('evidence_json').notNull(),evidenceHash:text('evidence_hash').notNull(),observedAt:text('observed_at').notNull(),
},t=>({pk:primaryKey({columns:[t.runId,t.bridgeId]})}));

// M4 source preservation is distinct from the later schema2 migration/Agent resume.
export const capabilityLegacyMigrationPreparations = sqliteTable('capability_legacy_migration_preparations', {
 taskId: text('task_id').primaryKey().references(() => capabilitySessionSnapshots.taskId),
 sourceSnapshotJson: text('source_snapshot_json').notNull(),sourceRecordJson: text('source_record_json').notNull(),sourceSnapshotHash: text('source_snapshot_hash').notNull(),sourceIdentityJson: text('source_identity_json').notNull(),boundNativeSessionId: text('bound_native_session_id'),
 evidenceJson: text('evidence_json'),evidenceHash: text('evidence_hash'),manifestJson: text('manifest_json'),manifestHash: text('manifest_hash'),
 hBindingHash:text('h_binding_hash'),state: text('state',{enum:['held','prepared','migrated']}).notNull(),issueCode: text('issue_code'),createdAt: text('created_at').notNull(),updatedAt: text('updated_at').notNull(),
}, t=>({byState:index('capability_legacy_preparation_state').on(t.state,t.taskId)}));

// Derived original H aliases survive UI task deletion without replacing fixed S.
export const capabilityLegacyHBindings=sqliteTable('capability_legacy_h_bindings',{
 taskId:text('task_id').primaryKey().references(()=>capabilityLegacyMigrationPreparations.taskId),
 bindingJson:text('binding_json').notNull(),bindingHash:text('binding_hash').notNull(),createdAt:text('created_at').notNull(),
});

// Host-observed metadata retained per run; never used as application authority.
export const capabilitySkillObservations=sqliteTable('capability_skill_observations',{
 runId:text('run_id').notNull().references(()=>capabilityRuns.runId),appId:text('app_id').notNull(),skillId:text('skill_id').notNull(),kind:text('kind',{enum:['discovery','read']}).notNull(),evidenceJson:text('evidence_json').notNull(),evidenceHash:text('evidence_hash').notNull(),observedAt:text('observed_at').notNull(),
},t=>({pk:primaryKey({columns:[t.runId,t.appId,t.skillId,t.kind]})}));

export const mailSenderConfirmations=sqliteTable('mail_sender_confirmations',{projectId:text('project_id').primaryKey(),bindingHash:text('binding_hash').notNull(),bindingJson:text('binding_json').notNull(),method:text('method').notNull(),receiptId:text('receipt_id').notNull().unique(),senderId:text('sender_id'),confirmedAt:text('confirmed_at').notNull(),recordHash:text('record_hash').notNull()});

export const mailSenderConfirmationVersions=sqliteTable('mail_sender_confirmation_versions',{projectId:text('project_id').notNull(),bindingHash:text('binding_hash').notNull(),bindingJson:text('binding_json').notNull(),method:text('method').notNull(),receiptId:text('receipt_id').notNull().unique(),senderId:text('sender_id'),confirmedAt:text('confirmed_at').notNull(),recordHash:text('record_hash').notNull()},t=>({pk:primaryKey({columns:[t.projectId,t.bindingHash,t.receiptId]})}));

export const pluginPackages=sqliteTable('plugin_packages',{
  packageHash:text('package_hash').primaryKey(),bundleHash:text('bundle_hash').notNull(),appId:text('app_id').notNull(),version:text('version').notNull(),relativePath:text('relative_path').notNull().unique(),manifestJson:text('manifest_json').notNull(),createdAt:text('created_at').notNull(),
});
export const pluginInstallations=sqliteTable('plugin_installations',{
  appId:text('app_id').primaryKey(),packageHash:text('package_hash').references(()=>pluginPackages.packageHash),installed:integer('installed',{mode:'boolean'}).notNull(),enabled:integer('enabled',{mode:'boolean'}).notNull(),revision:integer('revision').notNull(),updatedAt:text('updated_at').notNull(),
});
export const pluginLifecycleChanges=sqliteTable('plugin_lifecycle_changes',{
  changeId:text('change_id').primaryKey(),appId:text('app_id').notNull(),kind:text('kind',{enum:['install','update','uninstall']}).notNull(),fromHash:text('from_hash'),toHash:text('to_hash'),fromRevision:integer('from_revision').notNull(),previousEnabled:integer('previous_enabled',{mode:'boolean'}).notNull(),state:text('state',{enum:['preparing','prepared','swapping','committed','rolled-back','recovery-required']}).notNull(),payloadJson:text('payload_json').notNull(),errorCode:text('error_code'),hostInstanceId:text('host_instance_id').notNull(),createdAt:text('created_at').notNull(),updatedAt:text('updated_at').notNull(),
},t=>({pending:uniqueIndex('plugin_lifecycle_pending').on(t.appId).where(sql`${t.state} IN ('preparing','prepared','swapping','recovery-required')`)}));
export const pluginRuntimeLeases=sqliteTable('plugin_runtime_leases',{
  leaseId:text('lease_id').primaryKey(),appId:text('app_id').notNull(),packageHash:text('package_hash').notNull().references(()=>pluginPackages.packageHash),kind:text('kind',{enum:['invocation','activation']}).notNull(),hostInstanceId:text('host_instance_id').notNull(),hostPid:integer('host_pid').notNull(),hostStartedAt:text('host_started_at').notNull(),pid:integer('pid'),processStartedAt:text('process_started_at'),state:text('state',{enum:['reserved','launching','running','closed']}).notNull(),createdAt:text('created_at').notNull(),endedAt:text('ended_at'),
});
export const pluginRuntimeHealth=sqliteTable('plugin_runtime_health',{
  appId:text('app_id').primaryKey(),failuresJson:text('failures_json').notNull(),paused:integer('paused',{mode:'boolean'}).notNull(),errorCode:text('error_code'),updatedAt:text('updated_at').notNull(),
});
export const pluginUiReads=sqliteTable('plugin_ui_reads',{
  operationId:text('operation_id').primaryKey().references(()=>applicationDataOperations.operationId,{onDelete:'cascade'}),hostInstanceId:text('host_instance_id').notNull(),hostPid:integer('host_pid').notNull(),hostStartedAt:text('host_started_at').notNull(),
});
export const pluginWriteApprovals=sqliteTable('plugin_write_approvals',{
  operationId:text('operation_id').primaryKey().references(()=>applicationInvocations.operationId),approvalId:text('approval_id').notNull().unique(),runId:text('run_id').notNull(),appId:text('app_id').notNull(),packageHash:text('package_hash').notNull(),capability:text('capability').notNull(),inputHash:text('input_hash').notNull(),reviewHash:text('review_hash').notNull(),policyHash:text('policy_hash').notNull(),state:text('state').notNull(),hostInstanceId:text('host_instance_id').notNull(),hostPid:integer('host_pid').notNull(),hostStartedAt:text('host_started_at').notNull(),provenanceJson:text('provenance_json'),createdAt:integer('created_at').notNull(),expiresAt:integer('expires_at').notNull(),decidedAt:integer('decided_at'),
});
export const pluginConnectionDefaults=sqliteTable('plugin_connection_defaults',{
  appId:text('app_id').primaryKey(),connectionId:text('connection_id').references(()=>applicationConnections.id),revision:integer('revision').notNull(),
});
export const pluginProjectPreferences=sqliteTable('plugin_project_preferences',{
  projectId:text('project_id').notNull(),appId:text('app_id').notNull(),mode:text('mode',{enum:['follow','individual']}).notNull(),
},t=>({pk:primaryKey({columns:[t.projectId,t.appId]}),project:foreignKey({columns:[t.projectId,t.appId],foreignColumns:[applicationProjectSettings.projectId,applicationProjectSettings.appId]}).onDelete('cascade')}));
export const pluginBuiltinMigrations=sqliteTable('plugin_builtin_migrations',{
  appId:text('app_id').primaryKey(),migrationVersion:integer('migration_version').notNull(),packageHash:text('package_hash').notNull(),sourceHash:text('source_hash').notNull(),tablesJson:text('tables_json').notNull(),completedAt:text('completed_at').notNull(),
});

export const builtinPluginDefaults=sqliteTable('builtin_plugin_defaults',{
  appId:text('app_id').notNull(),slot:text('slot').notNull(),connectionId:text('connection_id').references(()=>applicationConnections.id),revision:integer('revision').notNull().default(0),
},t=>({pk:primaryKey({columns:[t.appId,t.slot]})}));
export const builtinPluginProjectPreferences=sqliteTable('builtin_plugin_project_preferences',{
  projectId:text('project_id').notNull(),appId:text('app_id').notNull(),slot:text('slot').notNull(),mode:text('mode',{enum:['follow','individual']}).notNull(),
},t=>({pk:primaryKey({columns:[t.projectId,t.appId,t.slot]}),project:foreignKey({columns:[t.projectId,t.appId],foreignColumns:[applicationProjectSettings.projectId,applicationProjectSettings.appId]}).onDelete('cascade')}));

// M16 scheduled plans share the application's existing SQLite transaction boundary.
export const schedulePlans=sqliteTable('schedule_plans',{
  id:text('id').primaryKey(),purpose:text('purpose',{enum:['formal','trial','optimization']}).notNull().default('formal'),revision:integer('revision').notNull(),schedule:text('schedule').notNull(),config:text('config').notNull(),grace:integer('grace').notNull(),enabled:integer('enabled').notNull(),archived:integer('archived').notNull().default(0),ended:integer('ended').notNull().default(0),nextDue:integer('next_due'),zone:text('zone').notNull(),boundTask:text('bound_task'),repair:text('repair'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),
},t=>({due:index('schedule_due_idx').on(t.nextDue).where(sql`${t.enabled}=1 AND ${t.archived}=0 AND ${t.ended}=0 AND ${t.repair} IS NULL`)}));
export const scheduleOccurrences=sqliteTable('schedule_occurrences',{
  id:text('id').primaryKey(),planId:text('plan_id').notNull().references(()=>schedulePlans.id,{onDelete:'restrict'}),revision:integer('revision').notNull(),occurrenceKey:text('occurrence_key').notNull(),trigger:text('trigger').notNull(),due:integer('due').notNull(),claimedAt:integer('claimed_at').notNull(),missedFrom:integer('missed_from'),status:text('status').notNull(),attempts:integer('attempts').notNull().default(0),taskId:text('task_id'),inputId:text('input_id').notNull().unique(),snapshot:text('snapshot').notNull(),turnId:text('turn_id'),reason:text('reason'),startedAt:integer('started_at'),finishedAt:integer('finished_at'),workspaceId:text('workspace_id'),actualConfig:text('actual_config'),
},t=>({occurrence:uniqueIndex('schedule_occurrence_key').on(t.planId,t.occurrenceKey),plan:uniqueIndex('schedule_active_plan').on(t.planId).where(sql`${t.status} IN ('claimed','preparing','dispatching','running','waiting','unknown')`),target:uniqueIndex('schedule_active_target').on(t.taskId).where(sql`${t.taskId} IS NOT NULL AND ${t.status} IN ('claimed','preparing','dispatching','running','waiting','unknown')`),history:index('schedule_history_idx').on(t.planId,t.claimedAt)}));
export const scheduleManualRequests=sqliteTable('schedule_manual_requests',{
  planId:text('plan_id').notNull().references(()=>schedulePlans.id,{onDelete:'restrict'}),requestId:text('request_id').notNull(),semantic:text('semantic').notNull(),receipt:text('receipt').notNull(),runId:text('run_id'),createdAt:integer('created_at').notNull()
},t=>({pk:primaryKey({columns:[t.planId,t.requestId]})}));
export const scheduleWorkspaceLinks=sqliteTable('schedule_workspace_links',{
  id:text('id').primaryKey(),ownerKind:text('owner_kind').notNull(),ownerId:text('owner_id').notNull(),projectId:text('project_id'),repo:text('repo'),path:text('path').notNull().unique(),baseRef:text('base_ref'),baseCommit:text('base_commit'),branch:text('branch'),status:text('status').notNull(),reason:text('reason'),createdAt:integer('created_at').notNull()
},t=>({owner:uniqueIndex('schedule_workspace_owner').on(t.ownerKind,t.ownerId)}));
export const scheduledTurnOrigins=sqliteTable('scheduled_turn_origins',{
  turnId:text('turn_id').primaryKey(),occurrenceId:text('occurrence_id').notNull().references(()=>scheduleOccurrences.id,{onDelete:'restrict'}),taskId:text('task_id').notNull(),inputId:text('input_id').notNull(),rootTurnId:text('root_turn_id').notNull(),parentTurnId:text('parent_turn_id')
},t=>({input:uniqueIndex('scheduled_origin_input').on(t.taskId,t.inputId),occurrence:index('scheduled_origin_occurrence').on(t.occurrenceId)}));
export const scheduleNotificationEvents=sqliteTable('schedule_notification_events',{
  key:text('key').primaryKey(),planId:text('plan_id').notNull(),runId:text('run_id'),taskId:text('task_id'),turnId:text('turn_id'),requestId:text('request_id'),status:text('status').notNull(),createdAt:integer('created_at').notNull(),deliveredAt:integer('delivered_at')
});

export const scheduleWorkbenchDrafts=sqliteTable('schedule_workbench_drafts',{
  id:text('id').primaryKey(),revision:integer('revision').notNull(),basePlanId:text('base_plan_id').references(()=>schedulePlans.id,{onDelete:'restrict'}),baseRevision:integer('base_revision'),content:text('content').notNull(),publishedPlanId:text('published_plan_id').references(()=>schedulePlans.id,{onDelete:'restrict'}),adoptedTrialId:text('adopted_trial_id'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()
});
export const scheduleWorkbenchRuns=sqliteTable('schedule_workbench_runs',{
  runId:text('run_id').primaryKey().references(()=>scheduleOccurrences.id,{onDelete:'restrict'}),draftId:text('draft_id').notNull().references(()=>scheduleWorkbenchDrafts.id,{onDelete:'restrict'}),requestId:text('request_id').notNull(),kind:text('kind',{enum:['trial','optimization']}).notNull(),draftRevision:integer('draft_revision').notNull(),signature:text('signature').notNull(),snapshot:text('snapshot').notNull(),environment:text('environment',{enum:['directory','worktree']}),previousRunId:text('previous_run_id'),feedback:text('feedback'),semantic:text('semantic').notNull(),createdAt:integer('created_at').notNull()
},t=>({request:uniqueIndex('schedule_workbench_request').on(t.draftId,t.requestId),history:index('schedule_workbench_history').on(t.draftId,t.createdAt)}));

// ---- M18: explicit Bot configuration and immutable content references ----
// The original Agent/Profile/Registry tables keep their identities. No Bot
// tables confer execution authority, or contain a credentials column.
export const botWorkTypes = sqliteTable('bot_work_types', {
  id: text('id').primaryKey(), name: text('name').notNull(),
  normalizedName: text('normalized_name').notNull().unique(), createdAt: integer('created_at').notNull(),
});
export const botContentOperations = sqliteTable('bot_content_operations', {
  id: text('id').primaryKey(), ownerKind: text('owner_kind').notNull(), ownerId: text('owner_id').notNull(),
  projectId: text('project_id'), state: text('state', { enum: ['prepared', 'committed', 'aborted'] }).notNull(),
  manifestJson: text('manifest_json').notNull(), createdAt: integer('created_at').notNull(),
  settledAt: integer('settled_at'),
}, t => ({ byOwner: index('bot_content_operations_owner_idx').on(t.ownerKind,t.ownerId,t.state) }));
export const botContentObjects = sqliteTable('bot_content_objects', {
  id: text('id').primaryKey(), operationId: text('operation_id').notNull().references(() => botContentOperations.id),
  ownerKind: text('owner_kind').notNull(), ownerId: text('owner_id').notNull(), projectId: text('project_id'),
  contentKind: text('content_kind').notNull(), digest: text('digest').notNull(), bytes: integer('bytes').notNull(),
  createdAt: integer('created_at').notNull(),
}, t => ({ byOwner: index('bot_content_objects_owner_idx').on(t.ownerKind,t.ownerId) }));
export const botTemplates = sqliteTable('bot_templates', {
  id: text('id').primaryKey(), originJson: text('origin_json').notNull(),
  state: text('state', { enum: ['active','archived'] }).notNull().default('active'),
  // A template is inserted and receives its first revision in the same
  // transaction. No externally observable template has a missing pointer.
  currentRevisionId: text('current_revision_id'), createdAt: integer('created_at').notNull(),
});
export const botTemplateRevisions = sqliteTable('bot_template_revisions', {
  id: text('id').primaryKey(), templateId: text('template_id').notNull().references(() => botTemplates.id),
  revisionNo: integer('revision_no').notNull(), savedAt: integer('saved_at').notNull(),
  configJson: text('config_json').notNull(), digest: text('digest').notNull(),
}, t => ({
  identity: uniqueIndex('bot_template_revisions_version_idx').on(t.templateId,t.revisionNo),
}));

export const botTeamTemplates=sqliteTable('bot_team_templates',{
  id:text('id').primaryKey(),originJson:text('origin_json').notNull(),state:text('state',{enum:['active','archived']}).notNull().default('active'),
  currentRevisionId:text('current_revision_id'),createdAt:integer('created_at').notNull(),
});
export const botTeamTemplateRevisions=sqliteTable('bot_team_template_revisions',{
  id:text('id').primaryKey(),templateId:text('template_id').notNull().references(()=>botTeamTemplates.id),
  revisionNo:integer('revision_no').notNull(),savedAt:integer('saved_at').notNull(),configJson:text('config_json').notNull(),digest:text('digest').notNull(),
},t=>({version:uniqueIndex('bot_team_template_version_idx').on(t.templateId,t.revisionNo)}));
export const botTeams=sqliteTable('bot_teams',{
  id:text('id').primaryKey(),projectId:text('project_id').notNull().references(()=>projects.id),
  groupId:text('group_id').notNull().unique(),name:text('name').notNull(),state:text('state',{enum:['active','archived']}).notNull().default('active'),
  configRevision:integer('config_revision').notNull().default(1),leadInstanceId:text('lead_instance_id'),
  ruleRevisionId:text('rule_revision_id'),sourceTemplateRevisionId:text('source_template_revision_id').references(()=>botTeamTemplateRevisions.id),
  createdAt:integer('created_at').notNull(),
},t=>({activeProject:uniqueIndex('bot_teams_active_project_idx').on(t.projectId).where(sql`state='active'`)}));
export const botInstances=sqliteTable('bot_instances',{
  id:text('id').primaryKey(),teamId:text('team_id').notNull().references(()=>botTeams.id),
  templateId:text('template_id').notNull().references(()=>botTemplates.id),
  sourceSlotId:text('source_slot_id'),
  currentRevisionId:text('current_revision_id'),state:text('state',{enum:['active','disabled','archived']}).notNull().default('active'),
  createdAt:integer('created_at').notNull(),
},t=>({team:index('bot_instances_team_idx').on(t.teamId),slot:uniqueIndex('bot_instances_source_slot_idx').on(t.teamId,t.sourceSlotId).where(sql`source_slot_id IS NOT NULL`)}));
export const botInstanceRevisions=sqliteTable('bot_instance_revisions',{
  id:text('id').primaryKey(),instanceId:text('instance_id').notNull().references(()=>botInstances.id),
  sourceTemplateRevisionId:text('source_template_revision_id').notNull().references(()=>botTemplateRevisions.id),
  revisionNo:integer('revision_no').notNull(),savedAt:integer('saved_at').notNull(),configJson:text('config_json').notNull(),
  reviewJson:text('review_json').notNull(),digest:text('digest').notNull(),
},t=>({version:uniqueIndex('bot_instance_version_idx').on(t.instanceId,t.revisionNo)}));
export const botRuleRevisions=sqliteTable('bot_rule_revisions',{
  id:text('id').primaryKey(),teamId:text('team_id').notNull().references(()=>botTeams.id),
  revisionNo:integer('revision_no').notNull(),savedAt:integer('saved_at').notNull(),
  rulesJson:text('rules_json').notNull(),digest:text('digest').notNull(),
},t=>({version:uniqueIndex('bot_rule_version_idx').on(t.teamId,t.revisionNo)}));

// ---- M17/M18: stable Work, confirmation and original launch ledger ----
export const botWorks=sqliteTable('bot_works',{
  id:text('id').primaryKey(),projectId:text('project_id').notNull().references(()=>projects.id),
  teamId:text('team_id').notNull().references(()=>botTeams.id),
  entryKind:text('entry_kind',{enum:['group','task']}).notNull(),originId:text('origin_id').notNull(),
  sourceTaskId:text('source_task_id').references(()=>tasks.id),directoryId:text('directory_id'),
  createRequestId:text('create_request_id').notNull(),createIntentDigest:text('create_intent_digest').notNull(),
  state:text('state',{enum:['draft','confirmed','cancelled','accepted']}).notNull().default('draft'),
  currentRevisionId:text('current_revision_id'),confirmationId:text('confirmation_id'),createdAt:integer('created_at').notNull(),
},t=>({
  sourceRequest:uniqueIndex('bot_work_source_request_idx').on(t.entryKind,t.originId,t.createRequestId),
  originalTask:uniqueIndex('bot_work_original_task_idx').on(t.sourceTaskId).where(sql`source_task_id IS NOT NULL AND state<>'cancelled'`),
  team:index('bot_work_team_idx').on(t.projectId,t.teamId,t.createdAt),
  originCheck:check('bot_work_source_check',sql`(entry_kind='group' AND source_task_id IS NULL) OR (entry_kind='task' AND source_task_id=origin_id AND source_task_id IS NOT NULL)`),
  stateCheck:check('bot_work_confirmation_state_check',sql`(state='draft' AND confirmation_id IS NULL) OR (state IN ('confirmed','accepted') AND confirmation_id IS NOT NULL) OR state='cancelled'`),
}));
export const botRequirementRevisions=sqliteTable('bot_requirement_revisions',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),
  revisionNo:integer('revision_no').notNull(),savedAt:integer('saved_at').notNull(),
  contentId:text('content_id').notNull().references(()=>botContentObjects.id),
  contentJson:text('content_json').notNull(),digest:text('digest').notNull(),
},t=>({version:uniqueIndex('bot_requirement_version_idx').on(t.workId,t.revisionNo)}));
export const botWorkConfirmations=sqliteTable('bot_work_confirmations',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),
  requirementRevisionId:text('requirement_revision_id').notNull().references(()=>botRequirementRevisions.id),
  requirementDigest:text('requirement_digest').notNull(),actorRef:text('actor_ref').notNull(),
  confirmedAt:integer('confirmed_at').notNull(),
},t=>({version:uniqueIndex('bot_confirmation_revision_idx').on(t.workId,t.requirementRevisionId)}));
export const botLaunchPreparations=sqliteTable('bot_launch_preparations',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),
  originKind:text('origin_kind',{enum:['group','task']}).notNull(),originId:text('origin_id').notNull(),clientRequestId:text('client_request_id').notNull(),
  intentDigest:text('intent_digest').notNull(),inputJson:text('input_json').notNull(),
  expectedConfigDigest:text('expected_config_digest'),candidateJson:text('candidate_json'),candidateDigest:text('candidate_digest'),
  checksJson:text('checks_json').notNull(),preparedAt:integer('prepared_at').notNull(),expiresAt:integer('expires_at').notNull(),
  state:text('state',{enum:['prepared','accepted','rejected']}).notNull(),receiptId:text('receipt_id').unique(),
  rejectReason:text('reject_reason'),settledAt:integer('settled_at'),workRunId:text('work_run_id').unique(),
},t=>({
  sourceRequest:uniqueIndex('bot_launch_source_request_idx').on(t.originKind,t.originId,t.clientRequestId),
  onePending:uniqueIndex('bot_launch_work_pending_idx').on(t.workId).where(sql`state='prepared'`),
  history:index('bot_launch_work_history_idx').on(t.workId,t.preparedAt),
  stateCheck:check('bot_launch_receipt_state_check',sql`(state='prepared' AND receipt_id IS NULL AND settled_at IS NULL AND reject_reason IS NULL AND work_run_id IS NULL) OR (state='rejected' AND receipt_id IS NOT NULL AND settled_at IS NOT NULL AND reject_reason IS NOT NULL AND work_run_id IS NULL) OR (state='accepted' AND receipt_id IS NOT NULL AND settled_at IS NOT NULL AND reject_reason IS NULL AND work_run_id IS NOT NULL AND candidate_json IS NOT NULL)`),
  deadline:check('bot_launch_deadline_check',sql`expires_at>prepared_at AND (settled_at IS NULL OR settled_at>=prepared_at)`),
  snapshot:check('bot_launch_candidate_check',sql`(candidate_json IS NULL AND candidate_digest IS NULL AND expected_config_digest IS NULL) OR (candidate_json IS NOT NULL AND candidate_digest IS NOT NULL AND expected_config_digest IS NOT NULL)`),
}));
export const botWorkRuns=sqliteTable('bot_work_runs',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id).unique(),
  projectId:text('project_id').notNull().references(()=>projects.id),teamId:text('team_id').notNull().references(()=>botTeams.id),
  launchId:text('launch_id').notNull().references(()=>botLaunchPreparations.id).unique(),launchReceiptId:text('launch_receipt_id').notNull().unique(),
  confirmationId:text('confirmation_id').notNull().references(()=>botWorkConfirmations.id),
  requirementRevisionId:text('requirement_revision_id').notNull().references(()=>botRequirementRevisions.id),requirementDigest:text('requirement_digest').notNull(),
  snapshotId:text('snapshot_id').notNull().unique(),currentPlanRevisionId:text('current_plan_revision_id').notNull(),currentPlanDigest:text('current_plan_digest').notNull(),
  state:text('state',{enum:['awaiting-continue','running','waiting','paused','blocked','needs-user','unknown','delivered','cancelled','failed']}).notNull(),
  version:integer('version').notNull(),createdAt:integer('created_at').notNull(),endedAt:integer('ended_at'),
},t=>({team:index('bot_work_runs_team_idx').on(t.teamId,t.state)}));
export const botTeamExecutionSnapshots=sqliteTable('bot_team_execution_snapshots',{
  id:text('id').primaryKey(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id).unique(),
  teamId:text('team_id').notNull().references(()=>botTeams.id),executionDigest:text('execution_digest').notNull(),
  snapshotJson:text('snapshot_json').notNull(),digest:text('digest').notNull(),createdAt:integer('created_at').notNull(),
});
export const botWorkEvents=sqliteTable('bot_work_events',{
  seq:integer('seq').primaryKey({autoIncrement:true}),id:text('id').notNull().unique(),
  workId:text('work_id').notNull().references(()=>botWorks.id),workRunId:text('work_run_id').references(()=>botWorkRuns.id),
  kind:text('kind').notNull(),authority:text('authority').notNull(),causationId:text('causation_id').notNull(),
  payloadJson:text('payload_json').notNull(),persistedAt:integer('persisted_at').notNull(),
},t=>({work:index('bot_work_event_work_idx').on(t.workId,t.seq)}));
export const botLaunchClock=sqliteTable('bot_launch_clock',{
  id:integer('id').primaryKey(),lastWall:integer('last_wall').notNull(),lastUptime:integer('last_uptime').notNull(),effectiveTime:integer('effective_time').notNull(),
},t=>({singleton:check('bot_launch_clock_singleton',sql`id=1 AND last_wall>=0 AND last_uptime>=0 AND effective_time>=last_wall`)}));

// ---- M17: actual native actor association and versioned dynamic plan ----
export const botWorkActorBindings=sqliteTable('bot_work_actor_bindings',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),
  instanceId:text('instance_id').notNull().references(()=>botInstances.id),instanceRevisionId:text('instance_revision_id').notNull().references(()=>botInstanceRevisions.id),
  taskId:text('task_id').notNull().references(()=>tasks.id).unique(),
  phase:text('phase',{enum:['preparation','accepted']}).notNull(),workRunId:text('work_run_id').references(()=>botWorkRuns.id),nodeKey:text('node_key'),
  state:text('state',{enum:['active','revoked']}).notNull().default('active'),createdAt:integer('created_at').notNull(),revokedAt:integer('revoked_at'),
},t=>({byWork:index('bot_actor_work_idx').on(t.workId,t.state),
  phase:check('bot_actor_phase_check',sql`(phase='preparation' AND work_run_id IS NULL AND node_key IS NULL) OR (phase='accepted' AND work_run_id IS NOT NULL)`),
  lifetime:check('bot_actor_lifetime_check',sql`(state='active' AND revoked_at IS NULL) OR (state='revoked' AND revoked_at IS NOT NULL)`),
}));
export const botPlanRevisions=sqliteTable('bot_plan_revisions',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),
  ordinal:integer('ordinal').notNull(),state:text('state',{enum:['rejected','validated','sealed','superseded']}).notNull(),
  sourceActorId:text('source_actor_id').notNull().references(()=>botWorkActorBindings.id),
  sourceTaskId:text('source_task_id').notNull().references(()=>tasks.id),sourceRunId:text('source_run_id').notNull(),sourceTurnId:text('source_turn_id').notNull(),
  clientRequestId:text('client_request_id').notNull(),intentDigest:text('intent_digest').notNull(),originalJson:text('original_json').notNull(),
  documentJson:text('document_json'),planDigest:text('plan_digest'),diagnosticsJson:text('diagnostics_json').notNull(),
  requirementRevisionId:text('requirement_revision_id').notNull().references(()=>botRequirementRevisions.id),requirementDigest:text('requirement_digest').notNull(),
  configDigest:text('config_digest').notNull(),baseRevisionId:text('base_revision_id'),sealedRunId:text('sealed_run_id').references(()=>botWorkRuns.id),
  createdAt:integer('created_at').notNull(),sealedAt:integer('sealed_at'),
},t=>({ordinal:uniqueIndex('bot_plan_ordinal_idx').on(t.workId,t.ordinal),request:uniqueIndex('bot_plan_request_idx').on(t.workId,t.sourceTaskId,t.clientRequestId),
  work:index('bot_plan_revision_work_idx').on(t.workId,t.state),
}));
export const botPlanHeads=sqliteTable('bot_plan_heads',{
  workId:text('work_id').primaryKey().references(()=>botWorks.id),
  candidateRevisionId:text('candidate_revision_id').references(()=>botPlanRevisions.id),sealedRevisionId:text('sealed_revision_id').references(()=>botPlanRevisions.id),
  revision:integer('revision').notNull(),
});
export const botPlanNodes=sqliteTable('bot_plan_nodes',{
  planRevisionId:text('plan_revision_id').notNull().references(()=>botPlanRevisions.id),
  nodeKey:text('node_key').notNull(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),
  instanceId:text('instance_id').notNull().references(()=>botInstances.id),contractJson:text('contract_json').notNull(),
  contractDigest:text('contract_digest').notNull(),dependenciesJson:text('dependencies_json').notNull(),state:text('state',{enum:['pending','claimed','in-flight','unknown','waiting-gate','complete','blocked','failed','cancelled']}).notNull(),
  version:integer('version').notNull(),createdAt:integer('created_at').notNull(),
},t=>({identity:primaryKey({columns:[t.planRevisionId,t.nodeKey]}),run:index('bot_plan_nodes_run_idx').on(t.workRunId,t.state)}));

// ---- M17: versioned handoff, real attempt and original evidence ledgers ----
export const botExecutionAttempts=sqliteTable('bot_execution_attempts',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),
  planRevisionId:text('plan_revision_id').notNull().references(()=>botPlanRevisions.id),nodeKey:text('node_key').notNull(),ordinal:integer('ordinal').notNull(),
  reason:text('reason').notNull(),previousAttemptId:text('previous_attempt_id'),
  memberId:text('member_id').notNull().references(()=>botInstances.id),memberRevisionId:text('member_revision_id').notNull().references(()=>botInstanceRevisions.id),
  contractDigest:text('contract_digest').notNull(),inputDigest:text('input_digest').notNull(),inputsJson:text('inputs_json').notNull(),
  instruction:text('instruction').notNull(),requestKey:text('request_key').notNull().unique(),intentDigest:text('intent_digest').notNull(),
  sourceActorId:text('source_actor_id').notNull().references(()=>botWorkActorBindings.id),sourceTaskId:text('source_task_id').notNull().references(()=>tasks.id),
  sourceRunId:text('source_run_id').notNull(),sourceTurnId:text('source_turn_id').notNull(),
  state:text('state').notNull(),agentTaskId:text('agent_task_id').references(()=>tasks.id),delegationId:text('delegation_id'),agentAttemptId:text('agent_attempt_id'),
  agentRunId:text('agent_run_id'),agentTurnId:text('agent_turn_id'),terminalJson:text('terminal_json'),
  createdAt:integer('created_at').notNull(),settledAt:integer('settled_at'),
},t=>({ordinal:uniqueIndex('bot_attempt_ordinal_idx').on(t.workRunId,t.nodeKey,t.ordinal),member:index('bot_attempt_member_idx').on(t.memberId,t.state)}));
export const botHandoffs=sqliteTable('bot_handoffs',{
  id:text('id').primaryKey(),attemptId:text('attempt_id').notNull().references(()=>botExecutionAttempts.id).unique(),
  workId:text('work_id').notNull().references(()=>botWorks.id),contentId:text('content_id').notNull().references(()=>botContentObjects.id),
  contentRefJson:text('content_ref_json').notNull(),relativePath:text('relative_path').notNull(),digest:text('digest').notNull(),createdAt:integer('created_at').notNull(),
});
export const botArtifacts=sqliteTable('bot_artifacts',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),
  nodeKey:text('node_key').notNull(),outputKey:text('output_key').notNull(),currentVersionId:text('current_version_id'),createdAt:integer('created_at').notNull(),
},t=>({identity:uniqueIndex('bot_artifact_identity_idx').on(t.workRunId,t.nodeKey,t.outputKey)}));
export const botArtifactVersions=sqliteTable('bot_artifact_versions',{
  id:text('id').primaryKey(),artifactId:text('artifact_id').notNull().references(()=>botArtifacts.id),ordinal:integer('ordinal').notNull(),
  attemptId:text('attempt_id').notNull().references(()=>botExecutionAttempts.id),authorId:text('author_id').notNull().references(()=>botInstances.id),
  actorBindingId:text('actor_binding_id').notNull().references(()=>botWorkActorBindings.id),sourceTaskId:text('source_task_id').notNull().references(()=>tasks.id),
  sourceRunId:text('source_run_id').notNull(),sourceTurnId:text('source_turn_id').notNull(),clientRequestId:text('client_request_id').notNull(),intentDigest:text('intent_digest').notNull(),
  artifactType:text('artifact_type').notNull(),templateJson:text('template_json').notNull(),contentId:text('content_id').notNull().references(()=>botContentObjects.id),
  contentRefJson:text('content_ref_json').notNull(),relativePath:text('relative_path').notNull(),digest:text('digest').notNull(),
  inputsJson:text('inputs_json').notNull(),gitProofJson:text('git_proof_json'),createdAt:integer('created_at').notNull(),
},t=>({version:uniqueIndex('bot_artifact_version_idx').on(t.artifactId,t.ordinal),request:uniqueIndex('bot_artifact_request_idx').on(t.attemptId,t.clientRequestId),
  oncePerAttempt:uniqueIndex('bot_artifact_attempt_idx').on(t.artifactId,t.attemptId)}));
export const botOperationEvidence=sqliteTable('bot_operation_evidence',{
  id:text('id').primaryKey(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),attemptId:text('attempt_id').notNull().references(()=>botExecutionAttempts.id),
  originTaskId:text('origin_task_id').notNull().references(()=>tasks.id),originRunId:text('origin_run_id').notNull(),originTurnId:text('origin_turn_id').notNull(),
  operationRef:text('operation_ref').notNull(),originalOperationId:text('original_operation_id').notNull(),
  proofJson:text('proof_json').notNull(),proofDigest:text('proof_digest').notNull(),createdAt:integer('created_at').notNull(),
},t=>({request:uniqueIndex('bot_evidence_request_idx').on(t.attemptId,t.operationRef),actual:uniqueIndex('bot_evidence_original_idx').on(t.workRunId,t.originalOperationId),attempt:index('bot_evidence_attempt_idx').on(t.attemptId)}));
export const botReviewReceipts=sqliteTable('bot_review_receipts',{
  id:text('id').primaryKey(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),attemptId:text('attempt_id').notNull().references(()=>botExecutionAttempts.id),
  targetArtifactId:text('target_artifact_id').notNull().references(()=>botArtifacts.id),targetVersionId:text('target_version_id').notNull().references(()=>botArtifactVersions.id),
  targetDigest:text('target_digest').notNull(),bindingKey:text('binding_key').notNull(),reviewerId:text('reviewer_id').notNull().references(()=>botInstances.id),
  reportVersionId:text('report_version_id').notNull().references(()=>botArtifactVersions.id),requestId:text('request_id').notNull(),
  intentDigest:text('intent_digest').notNull(),inputJson:text('input_json').notNull(),dimensionsJson:text('dimensions_json').notNull(),verdict:text('verdict').notNull(),createdAt:integer('created_at').notNull(),
},t=>({request:uniqueIndex('bot_review_request_idx').on(t.attemptId,t.requestId),one:uniqueIndex('bot_review_attempt_target_idx').on(t.attemptId,t.targetVersionId,t.bindingKey),
  history:index('bot_review_history_idx').on(t.targetArtifactId,t.bindingKey,t.createdAt)}));
export const botActualResults=sqliteTable('bot_actual_results',{
  id:text('id').primaryKey(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),attemptId:text('attempt_id').notNull().references(()=>botExecutionAttempts.id),
  taskId:text('task_id').notNull().references(()=>tasks.id),actualAttemptId:text('actual_attempt_id').notNull(),resultRevision:integer('result_revision').notNull(),
  proofJson:text('proof_json').notNull(),proofDigest:text('proof_digest').notNull(),state:text('state').notNull(),
  consumerKey:text('consumer_key'),consumerDigest:text('consumer_digest'),consumerReceiptId:text('consumer_receipt_id'),
  createdAt:integer('created_at').notNull(),consumedAt:integer('consumed_at'),
},t=>({identity:uniqueIndex('bot_actual_result_identity_idx').on(t.taskId,t.actualAttemptId,t.resultRevision),work:index('bot_actual_result_work_idx').on(t.workRunId,t.state)}));

// ---- M17: stable member admission and explicit host budget receipts ----
export const botBudgetRevisions=sqliteTable('bot_budget_revisions',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),ordinal:integer('ordinal').notNull(),
  policyJson:text('policy_json').notNull(),digest:text('digest').notNull(),reason:text('reason').notNull(),actorRef:text('actor_ref').notNull(),createdAt:integer('created_at').notNull(),
},t=>({version:uniqueIndex('bot_budget_version_idx').on(t.workId,t.ordinal)}));
export const botBudgetOperations=sqliteTable('bot_budget_operations',{
  id:text('id').primaryKey(),workId:text('work_id').notNull().references(()=>botWorks.id),workRunId:text('work_run_id').references(()=>botWorkRuns.id),
  attemptId:text('attempt_id').references(()=>botExecutionAttempts.id),taskId:text('task_id').notNull().references(()=>tasks.id),turnId:text('turn_id').notNull(),
  operationKey:text('operation_key').notNull().unique(),intentDigest:text('intent_digest').notNull(),inputJson:text('input_json').notNull(),
  budgetRevisionId:text('budget_revision_id').references(()=>botBudgetRevisions.id),quoteJson:text('quote_json').notNull(),quoteDigest:text('quote_digest').notNull(),
  state:text('state',{enum:['reserved','issued','settled','unknown','cancelled']}).notNull(),usageJson:text('usage_json'),usageDigest:text('usage_digest'),
  createdAt:integer('created_at').notNull(),issuedAt:integer('issued_at'),settledAt:integer('settled_at'),
},t=>({work:index('bot_budget_operation_work_idx').on(t.workId,t.state)}));
export const botAdmissions=sqliteTable('bot_admissions',{
  sequence:integer('sequence').primaryKey({autoIncrement:true}),id:text('id').notNull().unique(),workId:text('work_id').notNull().references(()=>botWorks.id),
  workRunId:text('work_run_id').references(()=>botWorkRuns.id),attemptId:text('attempt_id').references(()=>botExecutionAttempts.id),
  memberId:text('member_id').notNull().references(()=>botInstances.id),taskId:text('task_id').notNull().references(()=>tasks.id),turnId:text('turn_id').notNull(),
  requestJson:text('request_json').notNull(),intentDigest:text('intent_digest').notNull(),state:text('state',{enum:['queued','claimed','unknown','released','cancelled']}).notNull(),
  reason:text('reason').notNull(),ownerEpoch:text('owner_epoch'),resourceProofJson:text('resource_proof_json'),resourceProofDigest:text('resource_proof_digest'),
  budgetOperationId:text('budget_operation_id').references(()=>botBudgetOperations.id),runId:text('run_id'),drainProofJson:text('drain_proof_json'),drainProofDigest:text('drain_proof_digest'),
  createdAt:integer('created_at').notNull(),claimedAt:integer('claimed_at'),releasedAt:integer('released_at'),
},t=>({turn:uniqueIndex('bot_admission_turn_idx').on(t.taskId,t.turnId),memberActive:uniqueIndex('bot_admission_member_active_idx').on(t.memberId).where(sql`state IN ('claimed','unknown')`),
  queue:index('bot_admission_queue_idx').on(t.memberId,t.state,t.sequence)}));
export const botWorkDecisions=sqliteTable('bot_work_decisions',{
  id:text('id').primaryKey(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),requestKey:text('request_key').notNull(),intentDigest:text('intent_digest').notNull(),
  action:text('action').notNull(),inputJson:text('input_json').notNull(),receiptJson:text('receipt_json').notNull(),createdAt:integer('created_at').notNull(),
},t=>({request:uniqueIndex('bot_decision_request_idx').on(t.workRunId,t.requestKey)}));

// ---- M18: separate owner-scoped, immutable private/team memory ----
export const botMemories=sqliteTable('bot_memories',{
  id:text('id').primaryKey(),projectId:text('project_id').notNull().references(()=>projects.id),
  teamId:text('team_id').notNull().references(()=>botTeams.id),memberId:text('member_id').references(()=>botInstances.id),
  ownerKind:text('owner_kind',{enum:['private','team']}).notNull(),state:text('state',{enum:['active','stopped']}).notNull(),
  currentRevisionId:text('current_revision_id'),normalizedTitle:text('normalized_title').notNull(),requestKey:text('request_key').notNull(),
  intentDigest:text('intent_digest').notNull(),createdAt:integer('created_at').notNull(),
},t=>({owner:check('bot_memory_owner_check',sql`(owner_kind='private' AND member_id IS NOT NULL) OR (owner_kind='team' AND member_id IS NULL)`),
  state:check('bot_memory_state_check',sql`state IN ('active','stopped')`),
  privateTitle:uniqueIndex('bot_memory_private_title_idx').on(t.projectId,t.teamId,t.memberId,t.normalizedTitle).where(sql`owner_kind='private'`),
  teamTitle:uniqueIndex('bot_memory_team_title_idx').on(t.projectId,t.teamId,t.normalizedTitle).where(sql`owner_kind='team'`),
  privateRequest:uniqueIndex('bot_memory_private_request_idx').on(t.projectId,t.teamId,t.memberId,t.requestKey).where(sql`owner_kind='private'`),
  teamRequest:uniqueIndex('bot_memory_team_request_idx').on(t.projectId,t.teamId,t.requestKey).where(sql`owner_kind='team'`)}));
export const botMemoryRevisions=sqliteTable('bot_memory_revisions',{
  id:text('id').primaryKey(),memoryId:text('memory_id').notNull().references(()=>botMemories.id),ordinal:integer('ordinal').notNull(),
  contentId:text('content_id').notNull().references(()=>botContentObjects.id),metadataJson:text('metadata_json').notNull(),sourceJson:text('source_json').notNull(),
  digest:text('digest').notNull(),createdAt:integer('created_at').notNull(),
},t=>({version:uniqueIndex('bot_memory_revision_idx').on(t.memoryId,t.ordinal)}));
export const botMemoryProposals=sqliteTable('bot_memory_proposals',{
  id:text('id').primaryKey(),projectId:text('project_id').notNull().references(()=>projects.id),teamId:text('team_id').notNull().references(()=>botTeams.id),
  fromMemberId:text('from_member_id').notNull().references(()=>botInstances.id),memoryId:text('memory_id').notNull().references(()=>botMemories.id),
  revisionId:text('revision_id').notNull().references(()=>botMemoryRevisions.id),requestKey:text('request_key').notNull(),intentDigest:text('intent_digest').notNull(),
  state:text('state',{enum:['pending','published','rejected']}).notNull(),createdAt:integer('created_at').notNull(),settledAt:integer('settled_at'),
  targetMemoryId:text('target_memory_id').references(()=>botMemories.id),targetRevisionId:text('target_revision_id').references(()=>botMemoryRevisions.id),
},t=>({request:uniqueIndex('bot_memory_proposal_request_idx').on(t.teamId,t.fromMemberId,t.requestKey),
  state:check('bot_memory_proposal_state_check',sql`(state='pending' AND settled_at IS NULL AND target_memory_id IS NULL AND target_revision_id IS NULL) OR (state='rejected' AND settled_at IS NOT NULL AND target_memory_id IS NULL AND target_revision_id IS NULL) OR (state='published' AND settled_at IS NOT NULL AND target_memory_id IS NOT NULL AND target_revision_id IS NOT NULL)`)}));

export const botGroupMessages=sqliteTable('bot_group_messages',{
  id:text('id').primaryKey(),projectId:text('project_id').notNull().references(()=>projects.id),
  teamId:text('team_id').notNull().references(()=>botTeams.id),groupId:text('group_id').notNull(),
  workId:text('work_id').references(()=>botWorks.id),clientRequestId:text('client_request_id').notNull(),intentDigest:text('intent_digest').notNull(),
  kind:text('kind',{enum:['question','goal','reply']}).notNull(),recipientInstanceId:text('recipient_instance_id').notNull().references(()=>botInstances.id),
  recipientRevisionId:text('recipient_revision_id').notNull().references(()=>botInstanceRevisions.id),body:text('body').notNull(),
  initialRevisionId:text('initial_revision_id').references(()=>botRequirementRevisions.id),sourceTaskId:text('source_task_id').references(()=>tasks.id),
  sourceTurnId:text('source_turn_id'),state:text('state',{enum:['recorded','blocked','queued','unknown']}).notNull(),detail:text('detail').notNull(),
  createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),
},t=>({request:uniqueIndex('bot_group_original_request_idx').on(t.groupId,t.clientRequestId),work:index('bot_group_message_work_idx').on(t.teamId,t.workId,t.createdAt),
  kind:check('bot_group_kind_check',sql`(kind='question' AND work_id IS NULL AND initial_revision_id IS NULL) OR (kind='goal' AND work_id IS NOT NULL AND initial_revision_id IS NOT NULL) OR (kind='reply' AND work_id IS NOT NULL AND initial_revision_id IS NULL)`),
  receipt:check('bot_group_receipt_check',sql`(source_task_id IS NULL AND source_turn_id IS NULL AND state<>'queued') OR (source_task_id IS NOT NULL AND source_turn_id IS NOT NULL AND state='queued')`),
}));

export const botGroupConversations=sqliteTable('bot_group_conversations',{
  id:text('id').primaryKey(),projectId:text('project_id').notNull().references(()=>projects.id),teamId:text('team_id').notNull().references(()=>botTeams.id),
  groupId:text('group_id').notNull(),memberId:text('member_id').notNull().references(()=>botInstances.id),memberRevisionId:text('member_revision_id').notNull().references(()=>botInstanceRevisions.id),
  taskId:text('task_id').notNull().unique().references(()=>tasks.id),rootPath:text('root_path').notNull(),rootDev:text('root_dev').notNull(),rootIno:text('root_ino').notNull(),createdAt:integer('created_at').notNull(),
},t=>({owner:uniqueIndex('bot_group_conversation_owner_idx').on(t.groupId,t.memberId,t.memberRevisionId)}));
export const botGroupQuestionAdmissions=sqliteTable('bot_group_question_admissions',{
  messageId:text('message_id').primaryKey().references(()=>botGroupMessages.id),conversationId:text('conversation_id').notNull().references(()=>botGroupConversations.id),
  memberId:text('member_id').notNull().references(()=>botInstances.id),taskId:text('task_id').notNull().references(()=>tasks.id),turnId:text('turn_id').notNull().unique(),
  state:text('state',{enum:['queued','claimed','unknown','released']}).notNull(),ownerEpoch:text('owner_epoch'),proofJson:text('proof_json'),proofDigest:text('proof_digest'),
  runId:text('run_id'),issuedAt:integer('issued_at'),drainJson:text('drain_json'),drainDigest:text('drain_digest'),createdAt:integer('created_at').notNull(),releasedAt:integer('released_at'),
},t=>({active:uniqueIndex('bot_group_member_active_idx').on(t.memberId).where(sql`state IN ('claimed','unknown')`),queue:index('bot_group_question_queue_idx').on(t.memberId,t.state,t.createdAt)}));
// The exact global admission order is assigned transactionally by the
// two INSERT triggers in 0053, not by wall-clock time or a second scheduler.
export const botMemberQueueOrder=sqliteTable('bot_member_queue_order',{
  sequence:integer('sequence').primaryKey({autoIncrement:true}),memberId:text('member_id').notNull().references(()=>botInstances.id),
  workAdmissionId:text('work_admission_id').unique().references(()=>botAdmissions.id),groupMessageId:text('group_message_id').unique().references(()=>botGroupQuestionAdmissions.messageId),
  source:text('source',{enum:['actual-accepted','historical-migration']}).notNull(),
},t=>({member:index('bot_member_queue_order_member_idx').on(t.memberId,t.sequence)}));
export const botGroupMessageRoots=sqliteTable('bot_group_message_roots',{
  messageId:text('message_id').primaryKey().references(()=>botGroupMessages.id),directoryId:text('directory_id').notNull().references(()=>projectDirs.id),
  absolutePath:text('absolute_path').notNull(),device:text('device').notNull(),inode:text('inode').notNull(),
});
export const botPrivateWorkspaces=sqliteTable('bot_private_workspaces',{
  id:text('id').primaryKey(),workRunId:text('work_run_id').notNull().references(()=>botWorkRuns.id),
  nodeKey:text('node_key').notNull(),memberId:text('member_id').notNull().references(()=>botInstances.id),
  firstAttemptId:text('first_attempt_id').notNull().references(()=>botExecutionAttempts.id),currentAttemptId:text('current_attempt_id').notNull().references(()=>botExecutionAttempts.id),
  physicalPath:text('physical_path').notNull().unique(),device:text('device').notNull(),inode:text('inode').notNull(),identityDigest:text('identity_digest').notNull(),createdAt:integer('created_at').notNull(),
},t=>({node:uniqueIndex('bot_private_workspace_node_idx').on(t.workRunId,t.nodeKey,t.memberId)}));

export const botNativeProfileProbes=sqliteTable('bot_native_profile_probes',{
  requestId:text('request_id').primaryKey(),profileId:text('profile_id').notNull(),model:text('model').notNull(),effort:text('effort').notNull(),
  profileDigest:text('profile_digest').notNull(),hostContract:text('host_contract').notNull(),state:text('state').notNull(),stage:text('stage').notNull(),
  evidenceJson:text('evidence_json'),evidenceDigest:text('evidence_digest'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),invalidatedAt:integer('invalidated_at'),invalidationReason:text('invalidation_reason'),
},t=>({lookup:index('bot_native_profile_probe_lookup_idx').on(t.profileId,t.model,t.effort,t.createdAt),running:uniqueIndex('bot_native_profile_probe_running_idx').on(t.profileId).where(sql`${t.state}='running'`)}));

export const businessHostEpochs=sqliteTable('business_host_epochs',{
  instanceId:text('instance_id').primaryKey(),ownerPid:integer('owner_pid').notNull(),ownerStartedAt:text('owner_started_at'),
  gateBinding:text('gate_binding').notNull(),acquiredAt:text('acquired_at').notNull(),
},t=>({positivePid:check('business_host_epoch_pid_check',sql`${t.ownerPid}>0`)}));
