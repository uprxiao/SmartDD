import { describe, expect, it } from 'vitest';
import type { ProviderModel, ProviderView } from './ai-agents';
import { providerModelOptions, resolveModelEffort } from './agent-model-choice';
import { modelHubEndpoints } from './provider-catalog';

const ids = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'];
const levels = ['low', 'medium', 'high', 'xhigh', 'max'];
const model = (id: string, patch: Partial<ProviderModel> = {}): ProviderModel => ({
  id, name: id, contextWindow: null, offline: false, availability: { claude: 'available', codex: 'unavailable' }, ...patch,
});
const hub = (models: ProviderModel[], patch: Partial<ProviderView> = {}): ProviderView => ({
  id: 'fixture', name: 'Model Hub', preset: 'ultracloud', endpoints: modelHubEndpoints,
  authType: 'bearer', hasKey: true, identityRevision: 1, recommended: {}, refreshedAt: null, models, ...patch,
});
const options = (provider: ProviderView) => providerModelOptions(provider, { kind: 'claude', models: provider.models.map(m => m.id) });

describe('BUGFIX Model Hub Claude effort', () => {
  it('offers the documented five levels for the four exact verified Model Hub models even when the saved catalog has no Claude metadata', () => {
    const configured = options(hub(ids.map(id => model(id))));
    expect(configured).toEqual(ids.map(id => ({ id, name: id, efforts: levels, defaultEffort: undefined })));
    // Missing supplier default is not a request to change the existing default.
    expect(configured.map(m => resolveModelEffort(m, undefined, false))).toEqual([undefined, undefined, undefined, undefined]);
    expect(configured.map(m => resolveModelEffort(m, 'xhigh', false))).toEqual(ids.map(() => 'xhigh'));
  });

  it('uses explicit supplier declarations (including an explicit empty set) before the fallback, never guesses aliases or unverified/offline routes', () => {
    const verified = model(ids[0], { claude: { reasoningLevels: ['low', 'high'], defaultReasoning: 'high' } });
    const unsupported = model(ids[1], { claude: { reasoningLevels: [], defaultReasoning: null } });
    const unverified = model(ids[2], { availability: { claude: 'untested', codex: 'unavailable' } });
    const offline = model(ids[3], { offline: true });
    const unknown = model('claude-opus-5-5-other');
    const codexOnly = model('gpt-6.2-sol', { codex: { reasoningLevels: ['high'], defaultReasoning: 'high', inputModalities: ['text'], supportVerbosity: false } });
    expect(options(hub([verified, unsupported, unverified, offline, unknown, codexOnly]))).toEqual([
      { id: verified.id, name: verified.id, efforts: ['low', 'high'], defaultEffort: 'high' },
    ]);
    expect(options(hub([model(ids[0], { availability: { claude: 'unavailable', codex: 'available' } })]))).toEqual([]);
    expect(options(hub([model(ids[0])], { endpoints: { anthropic: 'https://different.example' } }))).toEqual([]);
    expect(options(hub([model(ids[0])], { preset: 'custom' }))).toEqual([]);
    expect(options(hub([model(ids[0])], { endpoints: { responses: modelHubEndpoints.responses } }))).toEqual([]);
  });
});
