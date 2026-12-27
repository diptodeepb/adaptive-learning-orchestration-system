import { useState, useEffect } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Loader2, Database, Network } from 'lucide-react';
import { apiUrl } from '../../lib/api';
import {
  getChartColors,
  getTooltipItemStyle,
  getTooltipLabelStyle,
  getTooltipStyle,
  useIsDarkMode,
  useIsMobileChart,
} from './chartTheme';

function mapMetricDotColor(_rawColor: string | undefined, idx: number): string {
  return idx % 2 === 0 ? 'bg-ink' : 'bg-ink-muted';
}

function compactRadarLabel(label: string): string {
  const map: Record<string, string> = {
    'Global Accuracy': 'Accuracy',
    'Engagement (Vol)': 'Engagement',
    'Advanced %': 'Advanced',
    'Intermediate %': 'Intermed.',
    'Beginner %': 'Beginner',
  };
  return map[label] ?? label;
}

export default function DatasetAnalytics() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const isDark = useIsDarkMode();
  const isMobile = useIsMobileChart();

  useEffect(() => {
    const fetchDataset = async () => {
      try {
        const response = await fetch(apiUrl('/api/v1/analytics/dataset'));
        if (response.ok) {
          setData(await response.json());
        }
      } catch (e) {
        console.error('Failed to fetch dataset analytics', e);
      } finally {
        setLoading(false);
      }
    };
    fetchDataset();
  }, []);

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh]">
        <Loader2 className="w-7 h-7 animate-spin text-ink-muted mb-3" />
        <span className="font-mono text-sm text-ink-secondary">Loading dataset analytics...</span>
      </div>
    );
  }

  const { subjectMastery, radarData, questionProficiency } = data;
  const colors = getChartColors(isDark);
  const tooltipStyle = getTooltipStyle(colors);
  const tooltipLabelStyle = getTooltipLabelStyle(colors);
  const tooltipItemStyle = getTooltipItemStyle(colors);

  return (
    <div className="space-y-8 pb-6 min-w-0">
      <div className="pb-5 border-b border-line-strong/70">
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
          <Database className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-ink-secondary shrink-0" />
          <span className="break-words">Dataset Overview</span>
        </h1>
        <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
          EDNet student accuracy and score breakdown.
        </p>
      </div>

      {/* Global Distribution Analysis */}
      <section>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
          {subjectMastery.map((item: any, idx: number) => (
            <div
              key={idx}
              className="bg-surface p-3 sm:p-5 rounded-xl card-3d-interactive font-mono flex flex-col justify-between min-w-0"
            >
              <div className="mb-2.5 sm:mb-4">
                <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-ink-muted mb-1 sm:mb-1.5 font-medium leading-snug break-words">
                  {item.subject}
                </div>
                <div className="text-base sm:text-xl font-semibold text-ink tabular-nums leading-tight break-words">
                  {item.level}
                </div>
              </div>
              <div className="w-full bg-subtle border border-line-strong/70 rounded-sm h-2 mb-2 sm:mb-2.5 overflow-hidden">
                <div
                  className="bg-accent h-full rounded-sm transition-all duration-500"
                  style={{ width: item.accuracy }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-1 sm:gap-2 text-[10px] sm:text-[11px] text-ink-secondary uppercase tracking-wide tabular-nums font-medium">
                <span>Acc: {item.accuracy}</span>
                <span>Vol: {item.quizzes || item.chapters}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Spider Graph & Telemetry Metrics */}
      <section>
        <div className="flex items-center gap-2.5 mb-5 border-b border-line-strong/70 pb-3">
          <Network className="w-5 h-5 text-ink-secondary shrink-0" />
          <h2 className="text-base sm:text-lg lg:text-xl font-semibold font-mono text-ink uppercase tracking-wider break-words">
            Cohort Breakdown
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Radar Chart */}
          <div className="bg-surface rounded-xl card-3d p-2 sm:p-6 flex flex-col items-center justify-center min-h-[300px] sm:min-h-[390px] min-w-0">
            <div className="w-full h-[280px] sm:h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart
                  cx="50%"
                  cy="50%"
                  outerRadius={isMobile ? '56%' : '68%'}
                  data={radarData}
                >
                  <PolarGrid stroke={colors.grid} strokeDasharray="3 3" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tickFormatter={(val: string) => (isMobile ? compactRadarLabel(val) : val)}
                    tick={{
                      fill: colors.angleTick,
                      fontSize: isMobile ? 9.5 : 10.5,
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{
                      fill: colors.radiusTick,
                      fontSize: isMobile ? 8.5 : 10,
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                    formatter={(value: unknown) => [`${value}%`, 'EDNet Global']}
                  />
                  <Radar
                    name="EDNet Global"
                    dataKey="A"
                    stroke={colors.stroke}
                    strokeWidth={2}
                    fill={colors.fill}
                    fillOpacity={colors.fillOpacity}
                    dot={{ r: isMobile ? 3 : 3.5, fill: colors.stroke }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Raw Metrics List */}
          <div className="flex flex-col gap-3 font-mono min-w-0">
            <div className="bg-code rounded-xl p-4 card-3d-sm text-code-ink text-xs leading-relaxed">
              Aggregated EDNet learner stats from Postgres (Supabase).
            </div>

            {questionProficiency.map((item: any, idx: number) => (
              <div
                key={idx}
                className="bg-surface p-4 rounded-xl card-3d-interactive flex flex-wrap min-[380px]:flex-nowrap items-center justify-between gap-3 sm:gap-4 min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-2.5 h-2.5 rounded-sm shrink-0 ${mapMetricDotColor(item.color, idx)}`} />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm break-words">
                      {item.type}
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5 uppercase tracking-wider">
                      Dataset summary
                    </div>
                  </div>
                </div>
                <div className="text-xl font-semibold tabular-nums shrink-0 text-ink">
                  {item.correct}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
