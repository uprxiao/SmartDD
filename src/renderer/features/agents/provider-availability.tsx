import { useRef, useState, type ReactNode } from 'react';
import { Check, CircleCheck, CircleX, LoaderCircle, Pencil, RotateCw, Star, X } from 'lucide-react';
import type { CodeAgentKind, ProviderModel } from '@shared/ai-agents';
import { contextWindowInput, contextWindowSourceLabel, effectiveContextWindow, formatContextWindow, parseContextWindowInput } from '@shared/provider-context-window';
import './provider-availability.css';

type Availability = 'available' | 'unavailable' | 'untested' | 'unsupported' | 'testing';

export function ProviderAvailabilityTable({ tools, showContext, children }: {
  tools: readonly { kind: CodeAgentKind; label: ReactNode }[];
  showContext: boolean;
  children: ReactNode;
}) {
  return <div className="m13-availability-scroll" role="region" aria-label="模型表格滚动区" tabIndex={0}>
    <table className={'m13-availability-table' + (showContext ? ' has-context' : '') + (tools.length === 3 ? ' three-tools' : '')}
      aria-label="模型可用性">
      <colgroup>
        <col className="m13-availability-model-col"/>
        {showContext && <col className="m13-availability-context-col"/>}
        {tools.map(({ kind }) => <col key={kind}/>)}
      </colgroup>
      <thead><tr>
        <th scope="col">模型</th>
        {showContext && <th scope="col">上下文</th>}
        {tools.map(({ kind, label }) => <th key={kind} scope="col" className="m13-availability-tool">
          <span className="m13-availability-heading">{label}</span>
        </th>)}
      </tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}

export function ProviderContextCell({ model, editing, disabled, onEdit, onCancel, onSave }: {
  model: Pick<ProviderModel, 'name' | 'contextWindow' | 'contextWindowSource' | 'contextWindowOverride'>;
  editing: boolean; disabled?: boolean; onEdit(): void; onCancel(): void;
  onSave(value: number | null, expected: number | null): Promise<void>;
}) {
  const tokens = effectiveContextWindow(model);
  const [draft, setDraft] = useState(() => contextWindowInput(tokens));
  const [error, setError] = useState('');
  const expected = useRef<number | null>(model.contextWindowOverride ?? null);
  const saving = useRef(false);
  const source = contextWindowSourceLabel(model);
  const tip = `${tokens.toLocaleString('en-US')} Tokens · ${source}；供应商 Codex 启动使用此配置，其他执行器以原生机制为准`;
  const save = async (restore = false) => {
    if (disabled || saving.current) return;
    const value = restore ? null : parseContextWindowInput(draft);
    if (!restore && value === null) { setError('请输入有效容量，如 128、128K、1M'); return; }
    setError(''); saving.current = true;
    try { await onSave(value, expected.current); }
    catch (e) { setError(e instanceof Error ? e.message : '保存失败，请重试'); }
    finally { saving.current = false; }
  };
  return <td className="m13-context-cell" title={!editing ? tip : undefined} data-context-source={source}>
    {editing ? <div className="m13-context-editor" onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!disabled && !saving.current) onCancel(); }
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); void save(); }
    }}>
      <input autoFocus type="text" spellCheck={false} aria-label="上下文窗口（Tokens）" aria-invalid={!!error}
        title="无单位按 K；支持 128K、1M、1048576T" placeholder="128K / 1M" value={draft} disabled={disabled}
        onChange={event => { setDraft(event.target.value); setError(''); }}/>
      <div className="m13-context-actions">
        <button type="button" className="m13-context-icon" aria-label="保存上下文窗口" title="保存" disabled={disabled} onClick={()=>void save()}><Check size={14}/></button>
        <button type="button" className="m13-context-icon" aria-label="取消编辑上下文窗口" title="取消" disabled={disabled} onClick={onCancel}><X size={14}/></button>
        {model.contextWindowOverride != null&&<button type="button" className="m13-context-icon" aria-label="恢复自动值" title="恢复自动值" disabled={disabled} onClick={()=>void save(true)}><RotateCw size={14}/></button>}
      </div>
      {error&&<span className="m13-context-error" role="alert">{error}</span>}
    </div> : <button type="button" className="m13-context-value" aria-label={`编辑 ${model.name} 的上下文窗口`} title={tip} disabled={disabled}
      onClick={()=>{expected.current=model.contextWindowOverride??null;setDraft(contextWindowInput(tokens));setError('');onEdit();}}>
      <span>{formatContextWindow(tokens)}</span><Pencil size={12} aria-hidden="true"/>
    </button>}
  </td>;
}

export function ProviderAvailabilityCell({ tool, state, detail, isDefault, retry, disabled }: {
  tool: CodeAgentKind;
  state: Availability;
  detail?: string;
  isDefault?: boolean;
  retry?: () => void;
  disabled?: boolean;
}) {
  if (state === 'unsupported') {
    const reason = detail || '供应商没有这个工具所需的协议';
    return <td className="m13-availability-tool" title={reason} aria-label={reason}/>;
  }
  const tip = [detail, isDefault && '默认模型'].filter(Boolean).join(' · ');
  if (state === 'untested') {
    return <td className="m13-availability-tool" data-tool={tool} data-avail={state} aria-label="未测试" title={tip || '未测试'}/>;
  }
  const label = state === 'available' ? '可用' : state === 'unavailable' ? '不可用' : '测试中';
  const Icon = state === 'available' ? CircleCheck : state === 'unavailable' ? CircleX : LoaderCircle;
  return <td className="m13-availability-tool" data-tool={tool} data-avail={state} title={tip || label}>
    <span className="m13-availability-icons">
      <Icon size={16} className={state === 'testing' ? 'm13-spin' : 'm13-availability-' + state} role="img" aria-label={label}/>
      {state === 'available' && isDefault && <Star size={13} className="m13-availability-default" role="img" aria-label="默认模型"/>}
      {state === 'unavailable' && <button type="button" className="m13-availability-retry" title="重测" aria-label="重测"
        aria-description={tip || undefined} disabled={disabled} onClick={retry}><RotateCw size={16} aria-hidden="true"/></button>}
    </span>
  </td>;
}

export function RecommendedModelMark() {
  return <span title="推荐"><Star size={13} className="m13-availability-recommended" role="img" aria-label="推荐"/></span>;
}

export function ProviderAvailabilityLegend() {
  return <div className="m13-availability-legend" aria-label="图标说明">
    <span><Star size={13} className="m13-availability-recommended" aria-hidden="true"/>推荐</span>
    <span><Star size={13} className="m13-availability-default" aria-hidden="true"/>默认模型</span>
    <span><CircleCheck size={14} className="m13-availability-available" aria-hidden="true"/>可用</span>
    <span><CircleX size={14} className="m13-availability-unavailable" aria-hidden="true"/>不可用</span>
    <span><RotateCw size={14} className="m13-availability-retry-icon" aria-hidden="true"/>重测</span>
    <span>未测试或缺少协议留空</span>
  </div>;
}
