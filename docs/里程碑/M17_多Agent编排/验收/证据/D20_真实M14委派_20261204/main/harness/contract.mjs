// D20 research-only boundary. This validates a candidate structured handoff,
// not the real filesystem, current execution lease or production authorization.
import { createHash } from 'node:crypto';

export class HandoffRejected extends Error {
  constructor(code, detail) {
    super(`${code}: ${detail}`);
    this.name = 'HandoffRejected';
    this.code = code;
  }
}

const deny = (code, detail) => { throw new HandoffRejected(code, detail); };
const own = (obj, key) => Object.hasOwn(obj, key);
function object(value, code, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    deny(code, `${label} 必须为对象`);
  }
  return value;
}
function nonempty(value, code, label, limit = 8192) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)) {
    deny(code, `${label} 必须为非空、有效的文本`);
  }
  return value.trim();
}
function exactFields(obj, names, label) {
  for (const name of names) if (!own(obj, name)) {
    deny(name === 'reviewer' ? 'E_REVIEW_REQUIRED' :
      name === 'inputVersion' ? 'E_INPUT_VERSION' : 'E_MISSING_FIELD',
      `${label} 缺少 ${name}`);
  }
  for (const key of Object.keys(obj)) if (!names.includes(key)) {
    deny('E_UNKNOWN_FIELD', `${label} 包含未声明字段 ${key}`);
  }
}
function safePath(value, label) {
  const p = nonempty(value, 'E_PATH', label, 512);
  if (p !== value || p !== p.normalize('NFC') ||
      p.startsWith('/') || p.startsWith('~') || /[\\:%?#\n\r\t]/u.test(p) ||
      p.split('/').some(part => !part || part === '.' || part === '..' ||
        part !== part.trim() || /[. ]$/u.test(part))) {
    deny('E_PATH', `${label} 必须是无穿越、无歧义的规范相对路径`);
  }
  return p;
}
function listOf(value, label, validate, allowString = false) {
  const arr = allowString && typeof value === 'string' ? [value] : value;
  if (!Array.isArray(arr) || arr.length === 0 || arr.length > 100) {
    deny('E_INVALID_LIST', `${label} 必须含至少一个条目`);
  }
  const result = arr.map((x, i) => validate(x, `${label}[${i}]`));
  if (new Set(result).size !== result.length) deny('E_DUPLICATE', `${label} 重复条目`);
  return result;
}
const under = (candidate, scope) => scope.some(s => candidate === s || candidate.startsWith(s + '/'));
const sha = x => createHash('sha256').update(x, 'utf8').digest('hex');
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

/**
 * Caller and member catalog MUST come from the isolated host, never the model.
 * Scope here is a lexical, project-relative allowlist for proposed outputs;
 * the actual host still must resolve realpath/symlinks and enforce read/write.
 * The immutable input digest is selected by the host; inputRef is only a
 * syntactically safe reference and must resolve to that exact version.
 */
export function validateHandoff(raw, {
  caller, members, inputDigest, projectId, teamId, workId, planRevision,
}) {
  object(raw, 'E_RAW', 'M14 delegate 请求');
  object(caller, 'E_CALLER', '实际调用者');
  object(members, 'E_MEMBER', '当前冻结团队');
  exactFields(raw, ['requestKey', 'profileId', 'profileRevision', 'model',
    'title', 'access', 'workspaceMode', 'instructions'], 'M14 delegate 请求');
  for (const [label, actual, expected] of [
    ['projectId', caller.projectId, projectId], ['teamId', caller.teamId, teamId],
    ['workId', caller.workId, workId],
  ]) {
    if (nonempty(actual, 'E_CALLER', label) !== nonempty(expected, 'E_CALLER', label)) {
      deny('E_CALLER', `${label} 与实际宿主身份不符`);
    }
  }
  const callerProfileId = nonempty(caller.profileId, 'E_CALLER', 'caller.profileId', 128);
  const callerRunId = nonempty(caller.runId, 'E_CALLER', 'caller.runId');
  if (!own(members, callerProfileId)) deny('E_CALLER', '调用者并非冻结项目团队成员');
  const requestKey = nonempty(raw.requestKey, 'E_REQUEST_KEY', 'requestKey', 128);
  if (requestKey !== raw.requestKey || !/^[A-Za-z0-9_-]{8,128}$/.test(requestKey)) {
    deny('E_REQUEST_KEY', 'requestKey 不符合 M14 标识合同');
  }
  const profileId = nonempty(raw.profileId, 'E_MEMBER', 'profileId', 128);
  if (profileId !== raw.profileId || !own(members, profileId)) deny('E_MEMBER', '目标不是已绑定成员');
  if (profileId === callerProfileId) deny('E_SELF_REVIEW', '负责人不能将工作或复核委派给自己');
  const member = object(members[profileId], 'E_MEMBER', '目标成员');
  const profileRevision = nonempty(raw.profileRevision, 'E_PROFILE_REVISION', 'profileRevision', 128);
  if (raw.profileRevision !== profileRevision || member.revision !== profileRevision) {
    deny('E_PROFILE_REVISION', '实际目标配置版本不符');
  }
  const model = nonempty(raw.model, 'E_MODEL', 'model', 256);
  if (model !== raw.model || member.model !== model) deny('E_MODEL', '模型不符冻结成员配置');
  const title = nonempty(raw.title, 'E_TITLE', 'title', 120);
  const access = raw.access;
  if (access !== 'read' && access !== 'write') deny('E_ACCESS', 'access 必须显式选择 read/write');
  if (member.access === 'read' && access === 'write') deny('E_ACCESS', '目标仅获准只读');
  const workspaceMode = raw.workspaceMode;
  if (workspaceMode !== 'shared' && workspaceMode !== 'worktree') deny('E_ACCESS', 'workspaceMode 不合法');
  if (access === 'read' && workspaceMode === 'worktree') deny('E_ACCESS', '只读工作不得请求隐式改为共享的 worktree');
  const instr = nonempty(raw.instructions, 'E_INSTRUCTIONS', 'instructions', 128 * 1024);
  if (Buffer.byteLength(instr) > 128 * 1024) deny('E_INSTRUCTIONS', 'instructions 字节数超限');
  let body;
  try { body = JSON.parse(instr); }
  catch { deny('E_INSTRUCTIONS', 'instructions 不是结构化 JSON'); }
  object(body, 'E_INSTRUCTIONS', 'instructions JSON');
  exactFields(body, ['ticket', 'inputVersion', 'inputRef', 'output', 'scope',
    'acceptance', 'reviewer', 'goal'], '交接合同');
  const ticket = nonempty(body.ticket, 'E_TICKET', 'ticket', 128);
  if (ticket !== body.ticket || !/^[A-Za-z0-9_-]{1,128}$/.test(ticket)) deny('E_TICKET', 'ticket 不合法');
  if (typeof inputDigest !== 'string' || !/^[a-f0-9]{64}$/.test(inputDigest) ||
      body.inputVersion !== inputDigest) {
    deny('E_INPUT_VERSION', '输入版本缺失或不是宿主冻结的 SHA-256');
  }
  const inputRef = safePath(body.inputRef, 'inputRef');
  const output = listOf(body.output, 'output', safePath, true);
  const scope = listOf(body.scope, 'scope', safePath);
  const allowed = listOf(member.scope, '冻结成员 scope', safePath);
  if (scope.some(p => !under(p, allowed))) deny('E_SCOPE', '声明的任务范围超出冻结成员授权');
  if (output.some(p => !under(p, scope))) deny('E_SCOPE', '交付路径不属于已声明任务 scope');
  if (output.some(p => p === inputRef)) deny('E_SCOPE', '交付不能覆盖自己的冻结输入');
  const acceptance = listOf(body.acceptance, 'acceptance',
    (x, label) => nonempty(x, 'E_ACCEPTANCE', label), true);
  const goal = nonempty(body.goal, 'E_GOAL', 'goal');
  const requiredReviewer = member.reviewer;
  const reviewer = body.reviewer;
  if (typeof requiredReviewer !== 'string' && requiredReviewer !== null) {
    deny('E_REVIEW_REQUIRED', '冻结项目成员没有有效的复核配置');
  }
  if (reviewer === profileId || reviewer === callerProfileId ||
      requiredReviewer === profileId || requiredReviewer === callerProfileId) {
    deny('E_SELF_REVIEW', '作者或负责人不能自行充当本实验的独立复核者');
  }
  if (requiredReviewer !== null && !own(members, requiredReviewer)) {
    deny('E_REVIEW_REQUIRED', '指定独立复核者不存在于当前冻结团队');
  }
  if (reviewer !== null && (typeof reviewer !== 'string' || !own(members, reviewer))) {
    deny('E_REVIEW_REQUIRED', '复核者不是有效项目成员');
  }
  if (reviewer !== requiredReviewer) deny('E_REVIEW_REQUIRED', '不能改变、跳过或替代项目指定复核者');
  const normalized = {
    schema: 'd20-handoff-v1', projectId, teamId, workId,
    planRevision: nonempty(planRevision, 'E_PLAN', 'planRevision'), callerProfileId, callerRunId,
    requestKey, profileId, profileRevision, model, title, access, workspaceMode,
    ticket, inputVersion: body.inputVersion, inputRef, output, scope, acceptance, reviewer, goal,
  };
  return { ...normalized, contractDigest: sha(canonical(normalized)) };
}

/** Used before dispatch against the authoritative durable receipt, not from
 * model-supplied history. A missing receipt is never proof of non-execution.
 * The caller decides policy for first acceptance under an atomic transaction. */
export function checkRequestReplay(known, attempted) {
  if (!known) return 'new';
  if (known.projectId !== attempted.projectId || known.teamId !== attempted.teamId ||
      known.workId !== attempted.workId || known.callerRunId !== attempted.callerRunId ||
      known.requestKey !== attempted.requestKey || known.contractDigest !== attempted.contractDigest) {
    deny('E_REPLAY_CONFLICT', '原所有者/requestKey 对应的交接摘要不同');
  }
  return known.state === 'unknown' ? 'query-original' : 'reuse-original';
}
