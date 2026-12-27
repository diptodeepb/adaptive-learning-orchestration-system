import { useEffect, useState } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Check,
  Server,
  Sliders,
  Database,
  BrainCircuit,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import ModelSelect from '../../components/ModelSelect';

import { apiUrl } from '../../lib/api';
import { formatPercent } from '../../lib/format';
import {
  DEFAULT_STUDENT_ID,
  MAX_LOG_ENTRIES,
  MIN_LOG_ENTRIES,
  MODEL_OPTIONS,
  VALID_MODELS,
  loadSettings,
  saveSettings,
  type AlosSettings,
} from '../../lib/settings';

const REQUIRED_PROVIDERS = Array.from(
  new Set(MODEL_OPTIONS.map((option) => option.provider.toLowerCase()))
);

const PROVIDER_KEY_LABELS: Record<string, string> = {
  mistral: 'MISTRAL_API_KEY',
  groq: 'GROQ_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
};

export default function Settings() {
  const [isSaved, setIsSaved] = useState(false);
  const [config, setConfig] = useState<AlosSettings>(() => loadSettings());
  const [maxLogsInput, setMaxLogsInput] = useState<string>(() =>
    String(loadSettings().maxContextLogs)
  );
  const [providerStatus, setProviderStatus] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl('/api/v1/health'), { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ai_providers && typeof data.ai_providers === 'object') {
          setProviderStatus(data.ai_providers as Record<string, boolean>);
        }
      })
      .catch(() => {
        // Leave warning hidden when backend status cannot be fetched
      });
    return () => controller.abort();
  }, []);

  const missingProviders = providerStatus
    ? REQUIRED_PROVIDERS.filter((provider) => providerStatus[provider] === false)
    : [];

  const commitMaxLogs = (raw: string): number => {
    const parsed = parseInt(raw, 10);
    const clamped = Number.isFinite(parsed)
      ? Math.max(MIN_LOG_ENTRIES, Math.min(MAX_LOG_ENTRIES, parsed))
      : config.maxContextLogs;
    setMaxLogsInput(String(clamped));
    return clamped;
  };

  const handleSave = () => {
    const clampedLogs = commitMaxLogs(maxLogsInput);
    const clean = saveSettings({ ...config, maxContextLogs: clampedLogs });
    setConfig(clean);
    setMaxLogsInput(String(clean.maxContextLogs));
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleChange = (key: keyof AlosSettings, value: string | boolean | number) => {
    if (key === 'defaultStudentId') return; // Locked field
    setConfig((prev) => {
      if (key === 'model') {
        const nextModel = (VALID_MODELS as readonly string[]).includes(String(value))
          ? String(value)
          : prev.model;
        return { ...prev, model: nextModel };
      }
      if (key === 'tracingEnabled') {
        return { ...prev, tracingEnabled: Boolean(value) };
      }
      if (key === 'maxContextLogs') {
        const parsed = Number(value);
        const clamped = Number.isFinite(parsed)
          ? Math.max(MIN_LOG_ENTRIES, Math.min(MAX_LOG_ENTRIES, Math.trunc(parsed)))
          : MIN_LOG_ENTRIES;
        return { ...prev, maxContextLogs: clamped };
      }
      if (key === 'confidenceThreshold') {
        const parsed = Number(value);
        const clamped = Number.isFinite(parsed)
          ? Math.max(0, Math.min(1, Math.round(parsed * 100) / 100))
          : prev.confidenceThreshold;
        return { ...prev, confidenceThreshold: clamped };
      }
      return prev;
    });
  };

  return (
    <div className="space-y-6 pb-8 max-w-6xl mx-auto w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4 pb-5 border-b border-line-strong/70">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
            <SettingsIcon className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-accent shrink-0" />
            <span className="break-words">Settings</span>
          </h1>
          <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
            LLM routing, logging, and validator thresholds.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="w-full sm:w-auto justify-center bg-accent hover:bg-accent-hover text-accent-fg py-2.5 px-5 rounded-lg font-medium btn-3d-primary flex items-center gap-2 text-sm min-h-[42px] shrink-0"
        >
          {isSaved ? <Check className="w-4 h-4 shrink-0" /> : <Save className="w-4 h-4 shrink-0" />}
          <span>{isSaved ? 'Saved' : 'Save Changes'}</span>
        </button>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pipeline & Tracing */}
        <section className="bg-surface p-4 sm:p-6 rounded-xl card-3d space-y-5 min-w-0">
          <h2 className="text-xs font-mono font-semibold text-ink-secondary uppercase tracking-[0.12em] flex items-center gap-2 border-b border-line pb-3">
            <Server className="w-4 h-4 text-slate-ink shrink-0" />
            System Logging
          </h2>

          <div className="space-y-5 font-mono text-sm">
            <div className="flex items-center justify-between gap-4 py-1">
              <div className="min-w-0">
                <label
                  htmlFor="verbose-logging-toggle"
                  className="text-ink font-medium block cursor-pointer"
                >
                  Enable Verbose Logging
                </label>
                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                  Record per-agent proposals and routing steps per run.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  id="verbose-logging-toggle"
                  type="checkbox"
                  className="sr-only peer"
                  checked={config.tracingEnabled}
                  onChange={(e) => handleChange('tracingEnabled', e.target.checked)}
                />
                <div className="w-11 h-6 bg-hover rounded-full border border-line-strong shadow-[2px_2px_0_0_var(--shadow-well)] transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40 peer-checked:bg-accent peer-checked:border-accent after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface after:border after:border-line-strong after:rounded-full after:h-5 after:w-5 after:transition-transform after:duration-150 peer-checked:after:translate-x-5 peer-checked:after:border-transparent" />
              </label>
            </div>

            <div className="space-y-2 pt-3 border-t border-line">
              <label
                htmlFor="max-log-entries"
                className="text-ink font-medium block"
              >
                Max Log Entries per Session
              </label>
              <input
                id="max-log-entries"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={maxLogsInput}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                  setMaxLogsInput(digitsOnly);
                  const parsed = parseInt(digitsOnly, 10);
                  if (Number.isFinite(parsed) && parsed >= MIN_LOG_ENTRIES && parsed <= MAX_LOG_ENTRIES) {
                    handleChange('maxContextLogs', parsed);
                  }
                }}
                onBlur={() => {
                  const clamped = commitMaxLogs(maxLogsInput);
                  handleChange('maxContextLogs', clamped);
                }}
                className="w-full bg-subtle rounded-lg px-3.5 py-2.5 min-h-[42px] text-ink tabular-nums focus:outline-none input-3d"
              />
              <p className="text-xs text-ink-muted leading-relaxed">
                Supabase query limit: {MIN_LOG_ENTRIES}–{MAX_LOG_ENTRIES} entries.
              </p>
            </div>
          </div>
        </section>

        {/* Inference Routing */}
        <section className="bg-surface p-4 sm:p-6 rounded-xl card-3d space-y-5 flex flex-col justify-between min-w-0">
          <div className="space-y-5">
            <h2 className="text-xs font-mono font-semibold text-ink-secondary uppercase tracking-[0.12em] flex items-center gap-2 border-b border-line pb-3">
              <BrainCircuit className="w-4 h-4 text-mauve shrink-0" />
            Inference Routing
          </h2>

            <div className="space-y-2 font-mono text-sm">
              <label
                htmlFor="primary-llm-provider"
                className="text-ink font-medium block"
              >
                Primary LLM Provider
              </label>
              <ModelSelect
                id="primary-llm-provider"
                value={config.model}
                onChange={(nextModel) => handleChange('model', nextModel)}
              />
            </div>
          </div>

          {missingProviders.length > 0 && (
            <div className="bg-brass-soft text-brass p-3.5 rounded-lg card-3d-sm flex items-start gap-3 text-xs font-mono leading-relaxed">
              <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Requires the matching provider API key in the backend environment (missing:{' '}
                {missingProviders.map((provider) => PROVIDER_KEY_LABELS[provider] ?? provider).join(', ')}
                ).
              </span>
            </div>
          )}
        </section>

        {/* Heuristics */}
        <section className="bg-surface p-4 sm:p-6 rounded-xl card-3d space-y-5 lg:col-span-2 min-w-0">
          <h2 className="text-xs font-mono font-semibold text-ink-secondary uppercase tracking-[0.12em] flex items-center gap-2 border-b border-line pb-3">
            <Sliders className="w-4 h-4 text-sage shrink-0" />
            Orchestrator Parameters
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-mono text-sm">
            <div className="space-y-2 min-w-0">
              <label
                htmlFor="default-subject-id"
                className="text-ink font-medium block"
              >
                Default Subject ID
              </label>
              <div className="relative">
                <Database className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
                <input
                  id="default-subject-id"
                  type="text"
                  value={DEFAULT_STUDENT_ID}
                  readOnly
                  disabled
                  aria-readonly="true"
                  className="w-full bg-subtle/70 rounded-lg pl-10 pr-10 py-2.5 min-h-[42px] text-ink-muted cursor-not-allowed select-none opacity-80 input-3d"
                />
                <Lock className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                Read-only fallback ID if random learner lookup fails.
              </p>
            </div>

            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="confidence-threshold"
                  className="text-ink font-medium"
                >
                  Agent Confidence Threshold
                </label>
                <span className="px-2.5 py-0.5 rounded bg-subtle dark:bg-accent dark:text-accent-fg text-ink font-semibold text-xs tabular-nums badge-3d">
                  {formatPercent(config.confidenceThreshold, 0)}
                </span>
              </div>
              <div className="py-1">
                <input
                  id="confidence-threshold"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={config.confidenceThreshold}
                  onChange={(e) => handleChange('confidenceThreshold', parseFloat(e.target.value))}
                  className="w-full alos-slider cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-ink-muted mt-1.5 tabular-nums font-medium">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100%</span>
                </div>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                Minimum proposal confidence required by the validator.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
