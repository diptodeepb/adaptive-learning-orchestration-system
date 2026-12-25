import { useState } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Check,
  Server,
  Sliders,
  Database,
  BrainCircuit,
  ShieldAlert,
  ChevronDown,
} from 'lucide-react';

const VALID_MODELS = [
  'mistral/open-mistral-nemo',
  'groq/llama-3.3-70b-versatile',
  'groq/llama-3.1-8b-instant',
];

const DEFAULT_CONFIG = {
  defaultStudentId: 'u63386',
  model: 'mistral/open-mistral-nemo',
  tracingEnabled: true,
  confidenceThreshold: 0.7,
  maxContextLogs: 50,
};

export default function Settings() {
  const [isSaved, setIsSaved] = useState(false);
  const [config, setConfig] = useState<typeof DEFAULT_CONFIG>(() => {
    try {
      const saved = localStorage.getItem('alo_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!VALID_MODELS.includes(parsed.model)) {
          parsed.model = DEFAULT_CONFIG.model;
        }
        return { ...DEFAULT_CONFIG, ...parsed };
      }
    } catch {
      // Ignore malformed stored settings
    }
    return DEFAULT_CONFIG;
  });

  const handleSave = () => {
    localStorage.setItem('alo_settings', JSON.stringify(config));
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleChange = (key: string, value: string | boolean | number) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-6 pb-8 max-w-6xl mx-auto w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4 pb-5 border-b border-line-strong/70">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
            <SettingsIcon className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-accent shrink-0" />
            <span className="break-words">System Configuration</span>
          </h1>
          <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
            Configure orchestration settings, LLM routing, and system logging.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="w-full sm:w-auto justify-center bg-accent hover:bg-accent-hover text-accent-fg py-2.5 px-5 rounded-lg font-medium btn-3d-primary flex items-center gap-2 text-sm min-h-[42px] shrink-0"
        >
          {isSaved ? <Check className="w-4 h-4 shrink-0" /> : <Save className="w-4 h-4 shrink-0" />}
          <span>{isSaved ? 'Saved!' : 'Save Configuration'}</span>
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
                  Capture detailed per-agent events during each orchestration run.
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
                Max Log Entries in Memory
              </label>
              <input
                id="max-log-entries"
                type="number"
                min={1}
                max={1000}
                inputMode="numeric"
                value={config.maxContextLogs}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  handleChange('maxContextLogs', Number.isNaN(parsed) ? 0 : Math.max(0, parsed));
                }}
                className="w-full bg-subtle rounded-lg px-3.5 py-2.5 min-h-[42px] text-ink tabular-nums focus:outline-none input-3d"
              />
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
              <div className="relative w-full min-w-0">
                <select
                  id="primary-llm-provider"
                  value={config.model}
                  onChange={(e) => handleChange('model', e.target.value)}
                  className="w-full appearance-none bg-subtle rounded-lg pl-3.5 pr-10 py-2.5 min-h-[42px] focus:outline-none text-ink text-xs sm:text-sm cursor-pointer truncate input-3d"
                >
                  <option value="mistral/open-mistral-nemo">Mistral (Open-Nemo) - Primary</option>
                  <option value="groq/llama-3.3-70b-versatile">Groq (Llama 3.3 70B)</option>
                  <option value="groq/llama-3.1-8b-instant">Groq (Llama 3.1 8B Instant)</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-ink-muted">
                  <ChevronDown className="h-4 w-4" />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-brass-soft text-brass p-3.5 rounded-lg card-3d-sm flex items-start gap-3 text-xs font-mono leading-relaxed">
            <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>Make sure the selected provider&apos;s API key is configured on the backend.</span>
          </div>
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
                  value={config.defaultStudentId}
                  onChange={(e) => handleChange('defaultStudentId', e.target.value)}
                  className="w-full bg-subtle rounded-lg pl-10 pr-3.5 py-2.5 min-h-[42px] text-ink focus:outline-none input-3d"
                />
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                Fallback student ID if a random student cannot be fetched on a new tab.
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
                  {config.confidenceThreshold.toFixed(2)}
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
                  <span>0.00</span>
                  <span>0.50</span>
                  <span>1.00</span>
                </div>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                The minimum confidence score an agent needs for its proposal to be considered.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
