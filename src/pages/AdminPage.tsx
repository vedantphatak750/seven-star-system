import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

type AiConfigKey = 'STANDARD' | 'RECKLESS';

interface SanitizedAiConfig {
  configKey: AiConfigKey;
  provider: 'google-genai' | 'openai' | 'anthropic' | 'custom-openai' | string;
  baseUrl: string;
  hasSavedApiKey: boolean;
  apiKeyMask: string | null;
  useServerEnvKey: boolean;
  serverEnvKeyConfigured: boolean;
  model: string;
  outputFormat: 'json_schema' | 'structured_text' | string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  rateLimitPerMinute: number;
  fallbackEnabled: boolean;
  isEnabled: boolean;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  updatedAt: string;
}

interface AiConfigStats {
  calls24h: number;
  errors24h: number;
  fallbacks24h: number;
  tokens24h: number;
}

interface AiUsageLogItem {
  id: number;
  configKey: string;
  endpoint: string;
  provider: string;
  model: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  status: string;
  isTest: boolean;
  errorMessage: string | null;
  createdAt: string;
}

interface AiConfigSectionData {
  config: SanitizedAiConfig;
  stats: AiConfigStats;
  logs: AiUsageLogItem[];
}

interface AdminOverview {
  standard: AiConfigSectionData;
  reckless: AiConfigSectionData;
  invitations: Array<{
    id: number;
    inviteCode: string;
    label: string;
    invitedEmail: string | null;
    usesCount: number;
    maxUses: number;
    isActive: boolean;
  }>;
  integrityFlags: Array<{
    id: number;
    userId: number;
    flagType: string;
    severity: string;
    description: string;
    resolved: boolean;
    createdAt: string;
  }>;
  players: Array<{
    id: number;
    email: string;
    role: string;
    isAllowed: boolean;
    displayName: string | null;
    refinedTier: string | null;
    currentRankOrder: number | null;
    lifetimeXp: number | null;
    recklessAiEnabled: boolean | null;
  }>;
}

const MODEL_SUGGESTIONS: Record<string, string[]> = {
  'google-genai': [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-4-neon',
    'gemini-4-carbon',
    'gemini-4-argon',
  ],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
  anthropic: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'],
  'custom-openai': ['llama-3.3-70b-versatile', 'qwen-2.5-72b-instruct', 'gpt-4o-mini'],
};

const AiConfigSectionCard: React.FC<{
  configKey: AiConfigKey;
  title: string;
  subtitle: string;
  accentType: 'standard' | 'reckless';
  section: AiConfigSectionData;
  onUpdated: () => Promise<void>;
}> = ({ configKey, title, subtitle, accentType, section, onUpdated }) => {
  const cfg = section.config;

  const [provider, setProvider] = useState(cfg.provider);
  const [baseUrl, setBaseUrl] = useState(cfg.baseUrl);
  const [model, setModel] = useState(cfg.model);
  const [outputFormat, setOutputFormat] = useState(cfg.outputFormat);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [useServerEnvKey, setUseServerEnvKey] = useState(cfg.useServerEnvKey);
  const [systemPrompt, setSystemPrompt] = useState(cfg.systemPrompt);
  const [temperature, setTemperature] = useState(cfg.temperature);
  const [maxTokens, setMaxTokens] = useState(cfg.maxTokens);
  const [rateLimitPerMinute, setRateLimitPerMinute] = useState(cfg.rateLimitPerMinute);
  const [fallbackEnabled, setFallbackEnabled] = useState(cfg.fallbackEnabled);
  const [isEnabled, setIsEnabled] = useState(cfg.isEnabled);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [clearingKey, setClearingKey] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setProvider(cfg.provider);
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
    setOutputFormat(cfg.outputFormat);
    setUseServerEnvKey(cfg.useServerEnvKey);
    setSystemPrompt(cfg.systemPrompt);
    setTemperature(cfg.temperature);
    setMaxTokens(cfg.maxTokens);
    setRateLimitPerMinute(cfg.rateLimitPerMinute);
    setFallbackEnabled(cfg.fallbackEnabled);
    setIsEnabled(cfg.isEnabled);
  }, [cfg]);

  const handleProviderChange = (nextProvider: string) => {
    setProvider(nextProvider);
    const suggestions = MODEL_SUGGESTIONS[nextProvider] ?? [];
    if (suggestions.length > 0 && !suggestions.includes(model)) {
      setModel(suggestions[0]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/ai-configs/${configKey}`, {
        method: 'PATCH',
        body: JSON.stringify({
          provider,
          baseUrl: provider === 'custom-openai' ? baseUrl.trim() : '',
          apiKey: apiKeyInput.trim() || undefined,
          useServerEnvKey: provider === 'google-genai' ? useServerEnvKey : false,
          model: model.trim(),
          outputFormat,
          systemPrompt,
          temperature: Number(temperature),
          maxTokens: Number(maxTokens),
          rateLimitPerMinute: Number(rateLimitPerMinute),
          fallbackEnabled,
          isEnabled,
        }),
      });
      setApiKeyInput('');
      setFeedback({ ok: true, text: `${title} saved.` });
      await onUpdated();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || `Failed to save ${title}.` });
    } finally {
      setSaving(false);
    }
  };

  const handleClearApiKey = async () => {
    setClearingKey(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/ai-configs/${configKey}`, {
        method: 'PATCH',
        body: JSON.stringify({ clearApiKey: true }),
      });
      setApiKeyInput('');
      setFeedback({ ok: true, text: 'Stored credential removed.' });
      await onUpdated();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Failed to clear credential.' });
    } finally {
      setClearingKey(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        latencyMs: number;
        message: string;
        preview?: string;
      }>(`/api/admin/ai-configs/${configKey}/test`, {
        method: 'POST',
      });
      setFeedback({
        ok: res.ok,
        text: res.ok
          ? `${res.message}${res.preview ? ` — "${res.preview}"` : ''}`
          : res.message,
      });
      await onUpdated();
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Connection test failed.' });
    } finally {
      setTesting(false);
    }
  };

  const suggestions = MODEL_SUGGESTIONS[provider] ?? [];
  const accentColorVar =
    accentType === 'reckless' ? 'var(--accent-prestige)' : 'var(--accent-primary)';

  return (
    <section className="obsidian-panel rounded-xl overflow-hidden">
      {/* Configuration Header & 24h Telemetry */}
      <div className="p-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="font-display text-lg font-bold tracking-wide text-[var(--text-primary)]">
              {title}
            </h3>
            <span
              className="font-mono text-[11px] font-medium px-2 py-0.5 rounded border"
              style={{
                borderColor: accentColorVar,
                color: accentColorVar,
              }}
            >
              {isEnabled ? 'ENABLED' : 'DISABLED'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <span className="text-[var(--text-muted)] block text-[11px]">24h Calls</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {section.stats.calls24h}
            </span>
          </div>
          <div>
            <span className="text-[var(--text-muted)] block text-[11px]">Errors</span>
            <span
              className="font-mono font-semibold"
              style={{
                color:
                  section.stats.errors24h > 0 ? 'var(--status-danger)' : 'var(--text-primary)',
              }}
            >
              {section.stats.errors24h}
            </span>
          </div>
          <div>
            <span className="text-[var(--text-muted)] block text-[11px]">Fallbacks</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {section.stats.fallbacks24h}
            </span>
          </div>
          <div>
            <span className="text-[var(--text-muted)] block text-[11px]">24h Tokens</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {section.stats.tokens24h.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Independent Form */}
      <form onSubmit={handleSave} className="p-6 space-y-5">
        {feedback && (
          <div
            className="rounded-lg border px-4 py-3 text-xs flex items-start gap-2.5"
            style={{
              backgroundColor: feedback.ok
                ? 'var(--status-success-bg)'
                : 'var(--status-danger-bg)',
              borderColor: feedback.ok
                ? 'var(--status-success-border)'
                : 'var(--status-danger-border)',
              color: feedback.ok ? 'var(--status-success)' : 'var(--status-danger)',
            }}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Provider</label>
            <select
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="void-inset mt-1.5 w-full rounded-lg px-3 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[42px]"
            >
              <option value="google-genai">Google GenAI</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="custom-openai">Custom OpenAI-Compatible</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Model</label>
            <input
              type="text"
              list={`models-${configKey}`}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. gemini-4-hydrogen"
              className="void-inset mt-1.5 w-full rounded-lg px-3 py-2.5 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[42px]"
            />
            <datalist id={`models-${configKey}`}>
              {suggestions.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Output Format</label>
            <select
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value)}
              className="void-inset mt-1.5 w-full rounded-lg px-3 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[42px]"
            >
              <option value="json_schema">Strict JSON Schema</option>
              <option value="structured_text">Structured Text</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Status</label>
            <label className="void-inset mt-1.5 flex items-center justify-between rounded-lg px-3 py-2.5 text-xs text-[var(--text-primary)] cursor-pointer min-h-[42px]">
              <span>Route Active</span>
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          </div>
        </div>

        {provider === 'custom-openai' && (
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">
              Custom HTTPS Endpoint Base URL
            </label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.example.com/v1"
              className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[42px]"
            />
          </div>
        )}

        {/* Encrypted API Key Management (masked on server, never returned in plaintext) */}
        <div className="fortress-surface rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <KeyRound className="w-4 h-4 text-[var(--accent-prestige)]" />
              <span>API Credentials (Server-Side Encrypted)</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              {cfg.hasSavedApiKey ? (
                <span className="text-[var(--accent-prestige)]">
                  Saved Key: {cfg.apiKeyMask || '••••'}
                </span>
              ) : provider === 'google-genai' && useServerEnvKey && cfg.serverEnvKeyConfigured ? (
                <span style={{ color: 'var(--status-success)' }}>
                  Using Server Secret (GEMINI_API_KEY)
                </span>
              ) : (
                <span style={{ color: 'var(--status-warning)' }}>No API Key Saved</span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                cfg.hasSavedApiKey
                  ? 'Enter a new key to replace the stored credential...'
                  : 'Paste provider API key (stored encrypted on server)...'
              }
              autoComplete="new-password"
              className="void-inset flex-1 rounded-lg px-3.5 py-2.5 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[42px]"
            />
            {cfg.hasSavedApiKey && (
              <button
                type="button"
                disabled={clearingKey}
                onClick={handleClearApiKey}
                className="btn-secondary inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium min-h-[42px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{clearingKey ? 'Clearing...' : 'Clear Key'}</span>
              </button>
            )}
          </div>

          {provider === 'google-genai' && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={useServerEnvKey}
                onChange={(e) => setUseServerEnvKey(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>
                Use server <code className="font-mono">GEMINI_API_KEY</code> secret when no custom
                key is stored
              </span>
            </label>
          )}
        </div>

        {/* Temperature, Tokens, Rate Limit */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">
              Temperature ({temperature.toFixed(2)})
            </label>
            <input
              type="number"
              min={0}
              max={2}
              step={0.05}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="void-inset mt-1.5 w-full rounded-lg px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Max Tokens</label>
            <input
              type="number"
              min={128}
              max={8192}
              step={64}
              value={maxTokens}
              onChange={(e) => setMaxTokens(Number(e.target.value))}
              className="void-inset mt-1.5 w-full rounded-lg px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">
              Rate Limit (req/min)
            </label>
            <input
              type="number"
              min={2}
              max={120}
              value={rateLimitPerMinute}
              onChange={(e) => setRateLimitPerMinute(Number(e.target.value))}
              className="void-inset mt-1.5 w-full rounded-lg px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
            />
          </div>
        </div>

        {/* System Prompt Editor */}
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            System Prompt ({configKey})
          </label>
          <textarea
            rows={4}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="void-inset mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {/* Controls & Test Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={fallbackEnabled}
                onChange={(e) => setFallbackEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>Enable deterministic workout fallback if provider fails</span>
            </label>
            {cfg.lastTestMessage && (
              <p className="text-[11px] font-mono text-[var(--text-secondary)]">
                Last test ({cfg.lastTestStatus}): {cfg.lastTestMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-medium disabled:opacity-60 min-h-[42px]"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{testing ? 'Testing...' : 'Test Connection'}</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`${
                accentType === 'reckless' ? 'btn-prestige' : 'btn-primary'
              } inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-60 min-h-[42px]`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : `Save ${configKey}`}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Independent Logs Table for this configuration */}
      <div className="border-t border-[var(--border-subtle)] overflow-x-auto">
        <div className="px-6 py-3 bg-[var(--bg-sidebar)] flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Recent {configKey} Requests &amp; Errors
          </span>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {section.logs.length} entries
          </span>
        </div>
        {section.logs.length === 0 ? (
          <p className="px-6 py-4 text-xs text-[var(--text-muted)]">
            No requests recorded under {configKey} yet.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-inset)]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Time</th>
                <th className="py-2.5 px-4 font-medium">Endpoint</th>
                <th className="py-2.5 px-4 font-medium">Provider / Model</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Latency</th>
                <th className="py-2.5 px-4 font-medium text-right">Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {section.logs.map((log) => (
                <tr key={log.id} className="hover:bg-[var(--bg-elevated)]/45 transition-colors">
                  <td className="py-2 px-4 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </td>
                  <td className="py-2 px-4 text-[var(--text-primary)]">
                    {log.endpoint}
                    {log.isTest && (
                      <span className="ml-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                        [TEST]
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-4 font-mono text-[var(--text-secondary)]">
                    {log.provider} · {log.model}
                  </td>
                  <td className="py-2 px-4">
                    <span
                      className="font-mono font-medium"
                      style={{
                        color:
                          log.status === 'SUCCESS'
                            ? 'var(--status-success)'
                            : log.status === 'FALLBACK'
                            ? 'var(--status-warning)'
                            : 'var(--status-danger)',
                      }}
                    >
                      {log.status}
                    </span>
                    {log.errorMessage && (
                      <span className="block text-[11px] text-[var(--text-muted)] truncate max-w-xs">
                        {log.errorMessage}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-4 font-mono text-right text-[var(--text-primary)]">
                    {log.latencyMs}ms
                  </td>
                  <td className="py-2 px-4 font-mono text-right text-[var(--text-primary)]">
                    {log.promptTokens + log.responseTokens}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};

export const AdminPage: React.FC = () => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newInviteLabel, setNewInviteLabel] = useState('Pilot Slot');
  const [newInviteEmail, setNewInviteEmail] = useState('');

  const loadAdmin = async () => {
    setError(null);
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load Admin Console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/invitations', {
        method: 'POST',
        body: JSON.stringify({
          label: newInviteLabel,
          invitedEmail: newInviteEmail.trim() || null,
        }),
      });
      setNewInviteEmail('');
      await loadAdmin();
    } catch (err: any) {
      setError(err?.message || 'Could not create invitation.');
    }
  };

  const handleResolveFlag = async (id: number) => {
    await apiFetch(`/api/admin/integrity/${id}/resolve`, { method: 'POST' });
    await loadAdmin();
  };

  if (loading) {
    return (
      <div className="obsidian-panel rounded-xl p-8 text-center text-sm text-[var(--text-secondary)]">
        Loading Admin Console...
      </div>
    );
  }

  if (!data) {
    return (
      <div
        className="rounded-xl border p-6 text-sm"
        style={{
          backgroundColor: 'var(--status-danger-bg)',
          borderColor: 'var(--status-danger-border)',
          color: 'var(--status-danger)',
        }}
      >
        {error || 'Administrator privileges required.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <section className="obsidian-panel rounded-xl p-6">
        <div className="flex items-center gap-4">
          <div className="fortress-surface h-11 w-11 rounded-lg flex items-center justify-center shrink-0 border-[var(--accent-primary)]/45">
            <ShieldCheck className="w-5 h-5 text-[var(--accent-primary)]" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
              Admin & Dual AI Gateway Console
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Manage independent Standard and Reckless backend AI configurations, masked credentials,
              connection checks, pilot invitations, and player routing.
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            borderColor: 'var(--status-danger-border)',
            color: 'var(--status-danger)',
          }}
        >
          {error}
        </div>
      )}

      {/* 1. STANDARD AI CONFIGURATION */}
      <AiConfigSectionCard
        configKey="STANDARD"
        title="1. Standard AI Configuration"
        subtitle="Served automatically to accounts without the Reckless entitlement."
        accentType="standard"
        section={data.standard}
        onUpdated={loadAdmin}
      />

      {/* 2. RECKLESS AI CONFIGURATION */}
      <AiConfigSectionCard
        configKey="RECKLESS"
        title="2. Reckless AI Configuration"
        subtitle="Served automatically to accounts entitled via backend access code verification. Never falls back to Standard."
        accentType="reckless"
        section={data.reckless}
        onUpdated={loadAdmin}
      />

      {/* Pilot Invitations & Players */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="obsidian-panel rounded-xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
            Four-Player Pilot Invitations
          </h3>
          <form onSubmit={handleCreateInvite} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newInviteLabel}
              onChange={(e) => setNewInviteLabel(e.target.value)}
              placeholder="Label"
              className="void-inset w-32 rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
            />
            <input
              type="email"
              value={newInviteEmail}
              onChange={(e) => setNewInviteEmail(e.target.value)}
              placeholder="Optional email restriction"
              className="void-inset flex-1 rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[40px]"
            />
            <button
              type="submit"
              className="btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-medium min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create</span>
            </button>
          </form>

          <div className="divide-y divide-[var(--border-subtle)]">
            {data.invitations.map((inv) => (
              <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-mono font-semibold text-[var(--accent-primary)]">
                    {inv.inviteCode}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {inv.label} · <span className="font-mono">{inv.usesCount}/{inv.maxUses}</span>{' '}
                    used
                    {inv.invitedEmail ? ` · ${inv.invitedEmail}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(inv.inviteCode)}
                  className="btn-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] min-h-[32px]"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="obsidian-panel rounded-xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
            Pilot Roster ({data.players.length})
          </h3>
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.players.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    {p.displayName || p.email} · <span className="font-mono">{p.role}</span>
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {p.isAllowed ? 'Active Pilot' : 'Pending Invite'} ·{' '}
                    {p.refinedTier || 'Calibrating'} ·{' '}
                    <span
                      className="font-mono"
                      style={{
                        color: p.recklessAiEnabled
                          ? 'var(--accent-prestige)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {p.recklessAiEnabled ? 'Reckless AI' : 'Standard AI'}
                    </span>
                  </p>
                </div>
                <span className="font-mono font-medium text-[var(--accent-primary)] shrink-0">
                  Rank {p.currentRankOrder ?? 1} · {p.lifetimeXp ?? 0} XP
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Integrity Flags */}
      <section className="obsidian-panel rounded-xl p-6">
        <h3 className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)]">
          Data Integrity Review Queue
        </h3>
        {data.integrityFlags.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-muted)]">No integrity flags recorded.</p>
        ) : (
          <div className="mt-3 divide-y divide-[var(--border-subtle)]">
            {data.integrityFlags.map((flag) => (
              <div key={flag.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    <span className="font-mono">{flag.flagType}</span> · {flag.severity}
                  </p>
                  <p className="text-[var(--text-secondary)]">{flag.description}</p>
                </div>
                {flag.resolved ? (
                  <span className="font-medium text-[var(--accent-prestige)]">Resolved</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleResolveFlag(flag.id)}
                    className="btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px]"
                  >
                    Mark Reviewed
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
