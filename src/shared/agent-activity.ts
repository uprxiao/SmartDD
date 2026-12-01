export type AgentActivityStatus = 'running' | 'completed' | 'failed' | 'interrupted';

export interface AgentRetryProgress {
  status: AgentActivityStatus;
  attempt?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  /** 重试前已有多久没收到模型数据：原生报告首字节超时时取原生值，否则由宿主按最后一次模型数据计时。 */
  waitedMs?: number;
  /** 原生报告上一次请求在首字节窗口内没有收到响应头。 */
  noResponse?: boolean;
  httpStatus?: number;
}

export interface AgentActivityError {
  code?: string;
  message?: string;
  limited?: { kind: 'usage' | 'rate' | 'output' | 'context'; resetAt?: string };
}

/** A driver can report these facts without teaching the task view its protocol. */
export type AgentActivityUpdate =
  | { kind: 'compaction'; id: string; status: AgentActivityStatus; message?: string }
  | ({ kind: 'retry' } & AgentRetryProgress & AgentActivityError);
