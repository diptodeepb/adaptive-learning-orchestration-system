import { useState, useEffect, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Loader2, BarChart3 } from 'lucide-react';
import { apiUrl } from '../../lib/api';
import {
  computeSessionModelMetrics,
  parseBenchmarkModelAccuracy,
  type ModelAccuracySourceFilter,
  type ModelEvaluationSummary,
  type SessionLogRecord,
} from '../../lib/modelMetrics';
import {
  getChartColors,
  getTooltipItemStyle,
  getTooltipLabelStyle,
  getTooltipStyle,
  useIsDarkMode,
  useIsMobileChart,
} from './chartTheme';

function displayPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value}%`;
}

function displayMs(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${Math.round(value)} ms`;
}

function pctToneClass(value: number | null): string {
  if (value === null) return 'text-ink-muted';
  if (value < 60) return 'text-oxide';
  return 'text-ink';
}

export default function ModelAnalytics() {
  const [payload, setPayload] = useState<any>(null);
  const [sourceFilter, setSourceFilter] = useState<ModelAccuracySourceFilter>('all');
  const [sessionLogs, setSessionLogs] = useState<SessionLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const isDark = useIsDarkMode();
  const isMobile = useIsMobileChart();

  const fetchSessionLogs = useCallback(async () => {
    let token: string | null = null;
    try {
      token = sessionStorage.getItem('active_session_token');
    } catch {
      token = null;
    }
    if (!token) {
      setSessionLogs([]);
      return;
    }
    try {
      const res = await fetch(apiUrl('/api/v1/logs?limit=1000'), {
        headers: { 'X-Session-Token': token },
      });
      if (res.ok) {
        const rows = await res.json();
        setSessionLogs(Array.isArray(rows) ? rows : []);
      }
    } catch (e) {
      console.error('Failed to fetch session logs for model metrics', e);
    }
  }, []);

  const fetchModels = useCallback(async (source: ModelAccuracySourceFilter) => {
    try {
      const res = await fetch(
        apiUrl(`/api/v1/analytics/models?source=${encodeURIComponent(source)}`)
      );
      if (res.ok) {
        setPayload(await res.json());
      }
    } catch (e) {
      console.error('Failed to fetch model analytics', e);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      await Promise.all([fetchModels(sourceFilter), fetchSessionLogs()]);
      if (active) setLoading(false);
    };
    loadAll();

    const handleSessionUpdate = () => {
      fetchSessionLogs();
      fetchModels(sourceFilter);
    };
    window.addEventListener('sessionUpdate', handleSessionUpdate);
    return () => {
      active = false;
      window.removeEventListener('sessionUpdate', handleSessionUpdate);
    };
  }, [sourceFilter, fetchModels, fetchSessionLogs]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh]">
        <Loader2 className="w-7 h-7 animate-spin text-ink-muted mb-3" />
        <span className="font-mono text-sm text-ink-secondary">Loading model analytics...</span>
      </div>
    );
  }

  const historicalSummary = parseBenchmarkModelAccuracy(
    payload?.modelAccuracy,
    payload?.modelAccuracyMeta
  );
  const modelSummary: ModelEvaluationSummary =
    historicalSummary ??
    (sourceFilter === 'benchmark'
      ? computeSessionModelMetrics([])
      : computeSessionModelMetrics(sessionLogs));

  const modelChartData = modelSummary.models.map((m) => ({
    name: m.shortLabel,
    fullLabel: m.label,
    modelId: m.modelId,
    runs: m.runs,
    'Rule Accuracy': m.ruleAccuracyPct,
    'Primary Success': m.primarySuccessPct,
    'Validation Pass': m.validationPassPct,
    'Avg Confidence': m.avgConfidencePct,
  }));

  const colors = getChartColors(isDark);
  const tooltipStyle = getTooltipStyle(colors);
  const tooltipLabelStyle = getTooltipLabelStyle(colors);
  const tooltipItemStyle = getTooltipItemStyle(colors);
  const legendFormatter = (value: string) => (
    <span style={{ color: colors.legendText }}>{value}</span>
  );

  const sourceBadgeLabel =
    modelSummary.source === 'all'
      ? `${modelSummary.totalRuns} ${modelSummary.totalRuns === 1 ? 'run' : 'runs'}`
      : modelSummary.source === 'benchmark'
      ? `${modelSummary.totalRuns} benchmark ${modelSummary.totalRuns === 1 ? 'run' : 'runs'}`
      : modelSummary.source === 'live'
      ? `${modelSummary.totalRuns} live ${modelSummary.totalRuns === 1 ? 'run' : 'runs'}`
      : modelSummary.source === 'session'
      ? `Current session (${modelSummary.totalRuns})`
      : 'No runs yet';

  const sourceBadgeClass = 'bg-subtle text-ink-secondary';

  const modelKpis = [
    {
      label: 'Rule Accuracy',
      sublabel: 'Matches rubric',
      value: modelSummary.overallRuleAccuracyPct,
    },
    {
      label: 'Primary Success',
      sublabel: 'No fallback needed',
      value: modelSummary.overallPrimarySuccessPct,
    },
    {
      label: 'Validation Pass',
      sublabel: 'Passed threshold check',
      value: modelSummary.overallValidationPassPct,
    },
    {
      label: 'Semantic Agreement',
      sublabel: 'Same intent as rule agent',
      value: modelSummary.overallAgreementPct,
    },
  ];

  const mobileChartHeight = Math.max(320, modelChartData.length * 86 + 64);

  return (
    <div className="space-y-6 pb-6 min-w-0">
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4 pb-5 border-b border-line-strong/70">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
            <BarChart3 className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-ink-secondary shrink-0" />
            <span className="break-words">Model Accuracy</span>
          </h1>
          <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
            Accuracy, reliability, and latency across saved runs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-subtle p-0.5 border border-line-strong/70 font-mono text-[10px] sm:text-[11px]">
            {(['all', 'live', 'benchmark'] as ModelAccuracySourceFilter[]).map((opt) => {
              const active = sourceFilter === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSourceFilter(opt)}
                  className={`px-2.5 py-1.5 rounded-md font-semibold uppercase tracking-wider transition-colors ${
                    active ? 'bg-accent text-accent-fg' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <span
            className={`px-2.5 py-1 rounded font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider badge-3d whitespace-nowrap ${sourceBadgeClass}`}
          >
            {sourceBadgeLabel}
          </span>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        {modelKpis.map((kpi, idx) => (
          <div
            key={idx}
            className="bg-surface p-3 sm:p-5 rounded-xl card-3d-interactive font-mono flex flex-col justify-between min-w-0"
          >
            <div className="mb-2 sm:mb-3">
              <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-ink-muted font-medium leading-snug break-words">
                {kpi.label}
              </div>
              <div className={`text-xl sm:text-2xl font-semibold tabular-nums mt-1 ${pctToneClass(kpi.value)}`}>
                {displayPct(kpi.value)}
              </div>
            </div>
            <div className="w-full bg-subtle border border-line-strong/70 rounded-sm h-2 mb-2 overflow-hidden">
              <div
                className="bg-accent h-full rounded-sm transition-all duration-500"
                style={{ width: kpi.value !== null ? `${Math.max(0, Math.min(100, kpi.value))}%` : '0%' }}
              />
            </div>
            <div className="text-[10px] sm:text-[11px] text-ink-secondary leading-snug">
              {kpi.sublabel}
            </div>
          </div>
        ))}
      </div>

      {/* Responsive Percentage Bar Chart: Horizontal on Mobile, Vertical on Desktop */}
      <div className="bg-surface rounded-xl card-3d p-3.5 sm:p-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 font-mono">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-secondary">
            Model Comparison
          </h2>
          <span className="text-[11px] text-ink-muted">0–100%</span>
        </div>

        <div
          className="relative w-full"
          style={{ height: isMobile ? `${mobileChartHeight}px` : '350px' }}
        >
          <ResponsiveContainer width="100%" height="100%">
            {isMobile ? (
              <BarChart
                data={modelChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 0, bottom: 8 }}
                barGap={2}
                barCategoryGap="24%"
              >
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{
                    fill: colors.radiusTick,
                    fontSize: 9.5,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={{ stroke: colors.axisLine }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={94}
                  tick={{
                    fill: colors.angleTick,
                    fontSize: 9.5,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: colors.cursor }}
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  labelFormatter={(_label, items) =>
                    String(items?.[0]?.payload?.fullLabel ?? _label)
                  }
                  formatter={(value: unknown, name: unknown) => [
                    typeof value === 'number' && Number.isFinite(value) ? `${value}%` : 'No data',
                    String(name),
                  ]}
                />
                <Legend
                  formatter={legendFormatter}
                  wrapperStyle={{
                    fontFamily: 'IBM Plex Mono, monospace',
                    fontSize: '10px',
                    paddingTop: '10px',
                  }}
                />
                <Bar dataKey="Rule Accuracy" fill={colors.barRule} radius={[0, 3, 3, 0]} maxBarSize={12} />
                <Bar dataKey="Primary Success" fill={colors.barPrimary} radius={[0, 3, 3, 0]} maxBarSize={12} />
                <Bar dataKey="Validation Pass" fill={colors.barValidation} radius={[0, 3, 3, 0]} maxBarSize={12} />
                <Bar dataKey="Avg Confidence" fill={colors.barConfidence} radius={[0, 3, 3, 0]} maxBarSize={12} />
              </BarChart>
            ) : (
              <BarChart
                data={modelChartData}
                margin={{ top: 8, right: 16, left: -4, bottom: 12 }}
                barGap={4}
              >
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{
                    fill: colors.angleTick,
                    fontSize: 11,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={{ stroke: colors.axisLine }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{
                    fill: colors.radiusTick,
                    fontSize: 10.5,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: colors.cursor }}
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  labelFormatter={(_label, items) =>
                    String(items?.[0]?.payload?.fullLabel ?? _label)
                  }
                  formatter={(value: unknown, name: unknown) => [
                    typeof value === 'number' && Number.isFinite(value) ? `${value}%` : 'No data',
                    String(name),
                  ]}
                />
                <Legend
                  formatter={legendFormatter}
                  wrapperStyle={{
                    fontFamily: 'IBM Plex Mono, monospace',
                    fontSize: '11px',
                    paddingTop: '12px',
                  }}
                />
                <Bar dataKey="Rule Accuracy" fill={colors.barRule} radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="Primary Success" fill={colors.barPrimary} radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="Validation Pass" fill={colors.barValidation} radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="Avg Confidence" fill={colors.barConfidence} radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            )}
          </ResponsiveContainer>

          {modelSummary.source === 'none' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 pb-10">
              <div className="bg-subtle/95 border border-line-strong/80 rounded-lg px-4 py-3 text-center max-w-md card-3d-sm font-mono">
                <p className="text-xs font-semibold text-ink">
                  No {sourceFilter === 'all' ? '' : `${sourceFilter} `}runs recorded yet
                </p>
                <p className="text-[11px] text-ink-secondary mt-1 leading-relaxed">
                  Apply <code className="text-ink">20261227000000_model_evaluations.sql</code>, then evaluate from the Dashboard or run <code className="text-ink">benchmark_models.py --save-db</code>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Per-Model Percentage Breakdown Table */}
      <div className="bg-surface rounded-xl table-3d overflow-hidden min-w-0 font-mono">
        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-line">
          {modelSummary.models.map((m) => (
            <div key={m.modelId} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink">{m.label}</div>
                  <div className="text-[10px] text-ink-muted break-all mt-0.5">{m.modelId}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-subtle text-ink-secondary text-[10px] font-semibold uppercase badge-3d shrink-0 tabular-nums">
                  {m.runs} {m.runs === 1 ? 'run' : 'runs'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-ink-muted">Rule Acc</span>
                  <span className={`font-semibold ${pctToneClass(m.ruleAccuracyPct)}`}>{displayPct(m.ruleAccuracyPct)}</span>
                </div>
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-ink-muted">Primary</span>
                  <span className="font-semibold text-ink">{displayPct(m.primarySuccessPct)}</span>
                </div>
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-ink-muted">Validated</span>
                  <span className="font-semibold text-ink">{displayPct(m.validationPassPct)}</span>
                </div>
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-ink-muted">Avg Conf</span>
                  <span className="font-semibold text-ink">{displayPct(m.avgConfidencePct)}</span>
                </div>
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-ink-muted">Agreement</span>
                  <span className="font-semibold text-ink">{displayPct(m.agreementPct)}</span>
                </div>
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-ink-muted">Fallback</span>
                  <span className="font-semibold text-ink">{displayPct(m.fallbackRatePct)}</span>
                </div>
                <div className="bg-subtle/70 rounded px-2.5 py-1.5 flex justify-between gap-2 col-span-2">
                  <span className="text-ink-muted">Avg Latency</span>
                  <span className="font-semibold text-ink">{displayMs(m.avgLatencyMs)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line-strong/70 text-[11px] uppercase tracking-wider text-ink-secondary font-semibold">
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Runs</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Rule Acc</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Primary</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Validated</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Avg Conf</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Agreement</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Fallback</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Latency</th>
              </tr>
            </thead>
            <tbody className="text-xs sm:text-sm divide-y divide-line tabular-nums">
              {modelSummary.models.map((m) => (
                <tr key={m.modelId} className="hover:bg-hover/55 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-ink">{m.label}</div>
                    <div className="text-[11px] text-ink-muted break-all">{m.modelId}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-ink-secondary font-medium">{m.runs}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${pctToneClass(m.ruleAccuracyPct)}`}>
                    {displayPct(m.ruleAccuracyPct)}
                  </td>
                  <td className="px-4 py-3 text-right text-ink font-medium">{displayPct(m.primarySuccessPct)}</td>
                  <td className="px-4 py-3 text-right text-ink font-medium">{displayPct(m.validationPassPct)}</td>
                  <td className="px-4 py-3 text-right text-ink font-medium">{displayPct(m.avgConfidencePct)}</td>
                  <td className="px-4 py-3 text-right text-ink font-medium">{displayPct(m.agreementPct)}</td>
                  <td className="px-4 py-3 text-right text-ink-secondary font-medium">{displayPct(m.fallbackRatePct)}</td>
                  <td className="px-4 py-3 text-right text-ink-secondary font-medium whitespace-nowrap">{displayMs(m.avgLatencyMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="font-mono text-[11px] text-ink-muted leading-relaxed">
        Tracks how closely each model follows the pedagogical rubric and stays online, separate from EDNet student scores on the Dataset page. Heuristic fallbacks:{' '}
        <span className="font-semibold text-ink tabular-nums">{modelSummary.heuristicFallbackRuns}</span>
        {modelSummary.source === 'session' && (
          <span> (showing this tab&apos;s session until saved runs exist in <code className="text-ink">public.model_evaluations</code>).</span>
        )}
      </p>
    </div>
  );
}
