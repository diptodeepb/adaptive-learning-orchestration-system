export const DEFAULT_STUDENT_ID = 'u63386';
export const MIN_LOG_ENTRIES = 1;
export const MAX_LOG_ENTRIES = 1000;
export const MODEL_OPTIONS = [
  {
    value: 'groq/qwen/qwen3.8-27b',
    label: 'Qwen 3.8 27B (Groq)',
    provider: 'Groq',
    badge: 'Default',
    description: 'Fast 27B open-weight model on Groq',
  },
  {
    value: 'groq/openai/gpt-oss-20b',
    label: 'GPT-OSS 20B (Groq)',
    provider: 'Groq',
    badge: 'Fast',
    description: 'Compact 20B open-weight model on Groq',
  },
  {
    value: 'groq/openai/gpt-oss-120b',
    label: 'GPT-OSS 120B (Groq)',
    provider: 'Groq',
    badge: 'Capable',
    description: 'Larger 120B open-weight model on Groq',
  },
  {
    value: 'mistral/ministral-14b-latest',
    label: 'Ministral 14B (Mistral)',
    provider: 'Mistral',
    badge: 'Balanced',
    description: '14B open-weight model via Mistral',
  },
] as const;

export const VALID_MODELS = [
  'groq/qwen/qwen3.8-27b',
  'groq/openai/gpt-oss-20b',
  'groq/openai/gpt-oss-120b',
  'mistral/ministral-14b-latest',
] as const;

export interface AlosSettings {
  defaultStudentId: string;
  model: string;
  tracingEnabled: boolean;
  confidenceThreshold: number;
  maxContextLogs: number;
}

export const DEFAULT_SETTINGS: AlosSettings = {
  defaultStudentId: DEFAULT_STUDENT_ID,
  model: 'groq/qwen/qwen3.8-27b',
  tracingEnabled: true,
  confidenceThreshold: 0.7,
  maxContextLogs: 100,
};

export function sanitizeSettings(raw: Partial<AlosSettings> | null | undefined): AlosSettings {
  const model =
    raw?.model && (VALID_MODELS as readonly string[]).includes(String(raw.model))
      ? String(raw.model)
      : DEFAULT_SETTINGS.model;

  const parsedLogs = Number(raw?.maxContextLogs);
  const maxContextLogs = Number.isFinite(parsedLogs)
    ? Math.max(MIN_LOG_ENTRIES, Math.min(MAX_LOG_ENTRIES, Math.trunc(parsedLogs)))
    : DEFAULT_SETTINGS.maxContextLogs;

  const parsedThreshold = Number(raw?.confidenceThreshold);
  const confidenceThreshold = Number.isFinite(parsedThreshold)
    ? Math.max(0, Math.min(1, Math.round(parsedThreshold * 100) / 100))
    : DEFAULT_SETTINGS.confidenceThreshold;

  return {
    defaultStudentId: DEFAULT_STUDENT_ID, // Locked — never editable or loaded from untrusted storage
    model,
    tracingEnabled:
      typeof raw?.tracingEnabled === 'boolean'
        ? raw.tracingEnabled
        : DEFAULT_SETTINGS.tracingEnabled,
    confidenceThreshold,
    maxContextLogs,
  };
}

export function loadSettings(): AlosSettings {
  try {
    const saved = localStorage.getItem('alo_settings');
    if (saved) {
      return sanitizeSettings(JSON.parse(saved));
    }
  } catch {
    // Ignore malformed stored settings
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(raw: Partial<AlosSettings>): AlosSettings {
  const clean = sanitizeSettings(raw);
  try {
    localStorage.setItem('alo_settings', JSON.stringify(clean));
    window.dispatchEvent(new Event('settingsUpdate'));
  } catch {
    // Ignore storage quota/access errors
  }
  return clean;
}
