import { MODEL_OPTIONS } from './settings';

export type ModelAccuracySourceFilter = 'all' | 'benchmark' | 'live';

export interface SessionLogRecord {
  time: string;
  tag: string;
  type: string;
  text: string;
  session_id: string;
}

export interface ModelAccuracyEntry {
  modelId: string;
  label: string;
  shortLabel: string;
  badge: string;
  runs: number;
  ruleAccuracyPct: number | null;
  primarySuccessPct: number | null;
  validationPassPct: number | null;
  avgConfidencePct: number | null;
  agreementPct: number | null;
  fallbackRatePct: number | null;
  avgLatencyMs: number | null;
}

export interface ModelEvaluationSummary {
  source: 'all' | 'benchmark' | 'live' | 'session' | 'none';
  totalRuns: number;
  heuristicFallbackRuns: number;
  overallRuleAccuracyPct: number | null;
  overallPrimarySuccessPct: number | null;
  overallValidationPassPct: number | null;
  overallAgreementPct: number | null;
  models: ModelAccuracyEntry[];
}

interface ParsedRun {
  requestedModel?: string;
  mastery?: number;
  knowledgeAction?: string;
  knowledgeConfidence?: number;
  pedagogicalAction?: string;
  pedagogicalConfidence?: number;
  validationStatus?: string;
  modelsUsed: Record<string, string>;
  hasFallbackPath: boolean;
}

const ACTION_EQUIVALENCE_GROUPS: Record<string, string> = {
  LEARN: 'FOUNDATION',
  REMEDIATE: 'FOUNDATION',
  PRACTICE: 'REINFORCE',
  REVISE: 'REINFORCE',
  CHALLENGE: 'EXTEND',
  ADVANCE: 'EXTEND',
  ASSESS: 'ASSESS',
  SWITCH_MODALITY: 'SWITCH_MODALITY',
  PAUSE: 'PAUSE',
};

function canonicalAction(action: string): string {
  const normalized = action.trim().toUpperCase();
  return ACTION_EQUIVALENCE_GROUPS[normalized] ?? normalized;
}

function isRuleConsistent(mastery: number, action: string): boolean {
  const uncertainty = Math.round((1 - mastery) * 100) / 100;
  const normalized = action.toUpperCase();
  if (uncertainty > 0.7) {
    return normalized === 'ASSESS';
  }
  if (mastery < 0.4) {
    return normalized === 'LEARN' || normalized === 'REMEDIATE';
  }
  if (mastery >= 0.8) {
    return normalized === 'ADVANCE' || normalized === 'CHALLENGE';
  }
  return normalized === 'PRACTICE' || normalized === 'REVISE';
}

function pct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function avgPct(values: number[]): number | null {
  if (values.length === 0) return null;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.round(mean * 1000) / 10;
}

const KNOWN_SHORT_LABELS: Record<string, string> = {
  'groq/qwen/qwen3.8-27b': 'Qwen 3.8 27B',
  'groq/openai/gpt-oss-20b': 'GPT-OSS 20B',
  'groq/openai/gpt-oss-120b': 'GPT-OSS 120B',
  'mistral/ministral-14b-latest': 'Ministral 14B',
  'mistral/open-mistral-nemo': 'Open-Nemo',
  'mistral/ministral-8b-latest': 'Ministral 8B',
  'mistral/codestral-latest': 'Codestral',
};

const KNOWN_DISPLAY_LABELS: Record<string, string> = {
  'mistral/open-mistral-nemo': 'Open-Nemo (Legacy)',
  'mistral/ministral-8b-latest': 'Ministral 8B (Mistral)',
  'mistral/codestral-latest': 'Codestral (Mistral)',
};

function shortModelLabel(label: string, modelId?: string): string {
  if (modelId && KNOWN_SHORT_LABELS[modelId]) {
    return KNOWN_SHORT_LABELS[modelId];
  }
  const stripped = label.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const tail = stripped.includes('/') ? stripped.split('/').pop() || stripped : stripped;
  return tail.length > 16 ? `${tail.slice(0, 15)}…` : tail;
}

function buildEmptyModels(): ModelAccuracyEntry[] {
  return MODEL_OPTIONS.map((opt) => ({
    modelId: opt.value,
    label: opt.label,
    shortLabel: shortModelLabel(opt.label, opt.value),
    badge: opt.badge,
    runs: 0,
    ruleAccuracyPct: null,
    primarySuccessPct: null,
    validationPassPct: null,
    avgConfidencePct: null,
    agreementPct: null,
    fallbackRatePct: null,
    avgLatencyMs: null,
  }));
}

/**
 * Normalizes backend historical/benchmark payloads (`GET /api/v1/analytics -> modelAccuracy`).
 * Accepts either 0–1 decimals (backend standard) or 0–100 percentages cleanly.
 */
function toPercentValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return null;
  const normalized = num >= 0 && num <= 1 ? num * 100 : num;
  return Math.round(Math.max(0, Math.min(100, normalized)) * 10) / 10;
}

export function parseBenchmarkModelAccuracy(
  raw: unknown,
  meta?: { source?: string; heuristicFallbackRuns?: number } | null
): ModelEvaluationSummary | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const byId = new Map<string, ModelAccuracyEntry>();
  for (const empty of buildEmptyModels()) {
    byId.set(empty.modelId, empty);
  }

  let heuristicFallbackRuns = Math.max(0, Math.trunc(Number(meta?.heuristicFallbackRuns ?? 0)));
  let summedHeuristic = 0;

  for (const item of raw as any[]) {
    const modelId = String(item?.modelId ?? item?.model ?? 'unknown');
    const known = MODEL_OPTIONS.find((opt) => opt.value === modelId);
    const label = String(item?.label ?? known?.label ?? KNOWN_DISPLAY_LABELS[modelId] ?? modelId);
    const rawLatency = item?.avgLatencyMs;
    const latency =
      rawLatency !== null && rawLatency !== undefined && Number.isFinite(Number(rawLatency))
        ? Math.round(Number(rawLatency))
        : null;
    summedHeuristic += Math.max(0, Math.trunc(Number(item?.heuristicFallbackRuns ?? 0)));

    byId.set(modelId, {
      modelId,
      label,
      shortLabel: shortModelLabel(label, modelId),
      badge: String(item?.badge ?? known?.badge ?? 'Legacy'),
      runs: Math.max(0, Math.trunc(Number(item?.runs ?? item?.sampleSize ?? 0))),
      ruleAccuracyPct: toPercentValue(item?.ruleAccuracy ?? item?.accuracy),
      primarySuccessPct: toPercentValue(item?.primarySuccess),
      validationPassPct: toPercentValue(item?.validationPass ?? item?.jsonValidity),
      avgConfidencePct: toPercentValue(item?.avgConfidence),
      agreementPct: toPercentValue(item?.agreement),
      fallbackRatePct: toPercentValue(item?.fallbackRate),
      avgLatencyMs: latency,
    });
  }

  if (!meta?.heuristicFallbackRuns && summedHeuristic > 0) {
    heuristicFallbackRuns = summedHeuristic;
  }

  const models = Array.from(byId.values());
  const totalRuns = models.reduce((sum, m) => sum + m.runs, 0);
  const weightedAvg = (getter: (m: ModelAccuracyEntry) => number | null): number | null => {
    let weightedSum = 0;
    let totalWeight = 0;
    for (const m of models) {
      const val = getter(m);
      if (val === null) continue;
      const weight = m.runs > 0 ? m.runs : 1;
      weightedSum += val * weight;
      totalWeight += weight;
    }
    return totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 10) / 10 : null;
  };

  const resolvedSource: 'all' | 'benchmark' | 'live' =
    meta?.source === 'benchmark'
      ? 'benchmark'
      : meta?.source === 'live'
      ? 'live'
      : 'all';

  return {
    source: resolvedSource,
    totalRuns,
    heuristicFallbackRuns,
    overallRuleAccuracyPct: weightedAvg((m) => m.ruleAccuracyPct),
    overallPrimarySuccessPct: weightedAvg((m) => m.primarySuccessPct),
    overallValidationPassPct: weightedAvg((m) => m.validationPassPct),
    overallAgreementPct: weightedAvg((m) => m.agreementPct),
    models,
  };
}

/**
 * Fallback aggregator from the current tab's session logs when historical
 * `public.model_evaluations` rows are not yet available.
 */
export function computeSessionModelMetrics(logs: SessionLogRecord[]): ModelEvaluationSummary {
  if (!Array.isArray(logs) || logs.length === 0) {
    return {
      source: 'none',
      totalRuns: 0,
      heuristicFallbackRuns: 0,
      overallRuleAccuracyPct: null,
      overallPrimarySuccessPct: null,
      overallValidationPassPct: null,
      overallAgreementPct: null,
      models: buildEmptyModels(),
    };
  }

  const chronological = [...logs].reverse();
  const runs: ParsedRun[] = [];
  let current: ParsedRun | null = null;

  for (const entry of chronological) {
    const tag = String(entry.tag || '');
    const text = String(entry.text || '');

    if (tag === 'SYSTEM' && text.startsWith('Evaluating verified student ')) {
      if (current) runs.push(current);
      const modelMatch = text.match(/Config:\s*model=([^,\s]+)/i);
      const masteryMatch = text.match(/Mastery:\s*(0(?:\.\d+)?|1(?:\.0+)?)/i);
      current = {
        requestedModel: modelMatch?.[1],
        mastery: masteryMatch ? Number(masteryMatch[1]) : undefined,
        modelsUsed: {},
        hasFallbackPath: false,
      };
      continue;
    }

    if (!current) continue;

    if (tag === 'AGENT (KNOWLEDGE)') {
      const m = text.match(/Proposed intervention:\s*([A-Z_]+)\s*\(Confidence:\s*(0(?:\.\d+)?|1(?:\.0+)?)/i);
      if (m) {
        current.knowledgeAction = m[1].toUpperCase();
        current.knowledgeConfidence = Number(m[2]);
      }
    } else if (tag === 'AGENT (PEDAGOGICAL)') {
      const m = text.match(/Proposed intervention:\s*([A-Z_]+)\s*\(Confidence:\s*(0(?:\.\d+)?|1(?:\.0+)?)/i);
      if (m) {
        current.pedagogicalAction = m[1].toUpperCase();
        current.pedagogicalConfidence = Number(m[2]);
      }
    } else if (tag === 'ORCHESTRATOR') {
      const modelsMatch = text.match(/Models used:\s*(.+?)(?:\.\s+Fallback path|\.\s*$|$)/i);
      if (modelsMatch?.[1]) {
        const pairs = modelsMatch[1].split(',');
        for (const pair of pairs) {
          const idx = pair.indexOf('=');
          if (idx > 0) {
            const step = pair.slice(0, idx).trim();
            const model = pair.slice(idx + 1).trim();
            if (step && model) {
              current.modelsUsed[step] = model;
            }
          }
        }
      }
      if (text.includes('Fallback path')) {
        current.hasFallbackPath = true;
      }
    } else if (tag === 'VALIDATION') {
      const statusMatch = text.match(/Status:\s*([A-Z_]+)/i);
      if (statusMatch?.[1]) {
        current.validationStatus = statusMatch[1].toUpperCase();
      }
    }
  }

  if (current) runs.push(current);

  const completedRuns = runs.filter((r) => Boolean(r.requestedModel && r.validationStatus));
  if (completedRuns.length === 0) {
    return {
      source: 'none',
      totalRuns: 0,
      heuristicFallbackRuns: 0,
      overallRuleAccuracyPct: null,
      overallPrimarySuccessPct: null,
      overallValidationPassPct: null,
      overallAgreementPct: null,
      models: buildEmptyModels(),
    };
  }

  interface Bucket {
    runs: number;
    ruleChecked: number;
    ruleCorrect: number;
    primaryChecked: number;
    primaryHits: number;
    validationPassed: number;
    confidences: number[];
    agreementChecked: number;
    agreements: number;
    fallbackRuns: number;
  }

  const buckets = new Map<string, Bucket>();
  const ensureBucket = (modelId: string): Bucket => {
    let b = buckets.get(modelId);
    if (!b) {
      b = {
        runs: 0,
        ruleChecked: 0,
        ruleCorrect: 0,
        primaryChecked: 0,
        primaryHits: 0,
        validationPassed: 0,
        confidences: [],
        agreementChecked: 0,
        agreements: 0,
        fallbackRuns: 0,
      };
      buckets.set(modelId, b);
    }
    return b;
  };

  let overallRuleChecked = 0;
  let overallRuleCorrect = 0;
  let overallPrimaryChecked = 0;
  let overallPrimaryHits = 0;
  let overallValidationPassed = 0;
  let overallAgreementChecked = 0;
  let overallAgreements = 0;
  let heuristicFallbackRuns = 0;

  for (const run of completedRuns) {
    const modelId = run.requestedModel!;
    const b = ensureBucket(modelId);
    b.runs += 1;

    const passed =
      run.validationStatus === 'PASSED' ||
      run.validationStatus === 'PASSED_FILTERED' ||
      run.validationStatus === 'RESOLVED_BY_ORCHESTRATOR' ||
      run.validationStatus === 'RESOLVED_FILTERED';
    if (passed) {
      b.validationPassed += 1;
      overallValidationPassed += 1;
    }

    const usedHeuristic = Object.values(run.modelsUsed).includes('heuristic-fallback');
    if (usedHeuristic) heuristicFallbackRuns += 1;

    const winner = run.modelsUsed.pedagogical;
    if (winner) {
      b.primaryChecked += 1;
      overallPrimaryChecked += 1;
      if (winner === modelId && !run.hasFallbackPath) {
        b.primaryHits += 1;
        overallPrimaryHits += 1;
      } else {
        b.fallbackRuns += 1;
      }
    } else if (run.hasFallbackPath || usedHeuristic) {
      b.fallbackRuns += 1;
    }

    if (typeof run.pedagogicalConfidence === 'number' && Number.isFinite(run.pedagogicalConfidence)) {
      b.confidences.push(run.pedagogicalConfidence);
    }

    if (run.pedagogicalAction && typeof run.mastery === 'number' && Number.isFinite(run.mastery)) {
      b.ruleChecked += 1;
      overallRuleChecked += 1;
      if (isRuleConsistent(run.mastery, run.pedagogicalAction)) {
        b.ruleCorrect += 1;
        overallRuleCorrect += 1;
      }
    }

    if (run.knowledgeAction && run.pedagogicalAction) {
      b.agreementChecked += 1;
      overallAgreementChecked += 1;
      if (canonicalAction(run.knowledgeAction) === canonicalAction(run.pedagogicalAction)) {
        b.agreements += 1;
        overallAgreements += 1;
      }
    }
  }

  const models: ModelAccuracyEntry[] = MODEL_OPTIONS.map((opt) => {
    const b = buckets.get(opt.value);
    if (!b || b.runs === 0) {
      return {
        modelId: opt.value,
        label: opt.label,
        shortLabel: shortModelLabel(opt.label, opt.value),
        badge: opt.badge,
        runs: 0,
        ruleAccuracyPct: null,
        primarySuccessPct: null,
        validationPassPct: null,
        avgConfidencePct: null,
        agreementPct: null,
        fallbackRatePct: null,
        avgLatencyMs: null,
      };
    }
    return {
      modelId: opt.value,
      label: opt.label,
      shortLabel: shortModelLabel(opt.label, opt.value),
      badge: opt.badge,
      runs: b.runs,
      ruleAccuracyPct: pct(b.ruleCorrect, b.ruleChecked),
      primarySuccessPct: pct(b.primaryHits, b.primaryChecked),
      validationPassPct: pct(b.validationPassed, b.runs),
      avgConfidencePct: avgPct(b.confidences),
      agreementPct: pct(b.agreements, b.agreementChecked),
      fallbackRatePct: pct(b.fallbackRuns, b.runs),
      avgLatencyMs: null,
    };
  });

  return {
    source: 'session',
    totalRuns: completedRuns.length,
    heuristicFallbackRuns,
    overallRuleAccuracyPct: pct(overallRuleCorrect, overallRuleChecked),
    overallPrimarySuccessPct: pct(overallPrimaryHits, overallPrimaryChecked),
    overallValidationPassPct: pct(overallValidationPassed, completedRuns.length),
    overallAgreementPct: pct(overallAgreements, overallAgreementChecked),
    models,
  };
}
