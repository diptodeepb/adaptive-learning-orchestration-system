import { useState, useEffect } from 'react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { Loader2, Database, Network } from 'lucide-react';
import { apiUrl } from '../../lib/api';

function useIsDarkMode() {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

function useIsCompactScreen() {
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 479px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 479px)');
    const onChange = (e: MediaQueryListEvent) => setIsCompact(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isCompact;
}

function mapMetricDotColor(_rawColor: string | undefined, idx: number): string {
  return idx % 2 === 0 ? 'bg-ink' : 'bg-ink-muted';
}

export default function Analytics() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const isDark = useIsDarkMode();
  const isCompact = useIsCompactScreen();

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const response = await fetch(apiUrl('/api/v1/analytics'));
        if (response.ok) {
          const json = await response.json();
          setData(json);
        }
      } catch (e) {
        console.error('Failed to fetch analytics', e);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh]">
        <Loader2 className="w-7 h-7 animate-spin text-ink-muted mb-3" />
        <span className="font-mono text-sm text-ink-secondary">Loading analytics...</span>
      </div>
    );
  }

  const { subjectMastery, radarData, questionProficiency } = data;

  const chartColors = isDark
    ? {
        grid: '#524D45',
        angleTick: '#E0D6C4',
        radiusTick: '#9E9689',
        stroke: '#DEBC80',
        fill: '#DEBC80',
        fillOpacity: 0.18,
        tooltipBg: '#24221F',
        tooltipBorder: '#C9BEAA',
        tooltipText: '#F0EADE',
      }
    : {
        grid: '#A89480',
        angleTick: '#2A1A13',
        radiusTick: '#705341',
        stroke: '#5C3A26',
        fill: '#8A581A',
        fillOpacity: 0.14,
        tooltipBg: '#FDFAF4',
        tooltipBorder: '#4A2F23',
        tooltipText: '#2A1A13',
      };

  return (
    <div className="space-y-8 pb-6 min-w-0">

      {/* Global Distribution Analysis */}
      <section>
        <div className="flex items-center gap-2.5 mb-5 border-b border-line-strong/70 pb-3">
          <Database className="w-5 h-5 text-accent shrink-0" />
          <h2 className="text-base sm:text-lg lg:text-xl font-semibold font-mono text-ink uppercase tracking-wider break-words">
            EDNet Dataset Overview
          </h2>
        </div>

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
        <div className="flex items-center gap-2.5 mb-5 border-b border-line-strong/70 pb-3 mt-4">
          <Network className="w-5 h-5 text-tealstone shrink-0" />
          <h2 className="text-base sm:text-lg lg:text-xl font-semibold font-mono text-ink uppercase tracking-wider break-words">
            Student Distribution Radar
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Radar Chart */}
          <div className="bg-surface rounded-xl card-3d p-2 sm:p-6 flex flex-col items-center justify-center min-h-[290px] sm:min-h-[390px] min-w-0">
            <div className="w-full h-[270px] sm:h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart
                  cx="50%"
                  cy="50%"
                  outerRadius={isCompact ? '52%' : '68%'}
                  data={radarData}
                >
                  <PolarGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{
                      fill: chartColors.angleTick,
                      fontSize: isCompact ? 9 : 10.5,
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tick={{
                      fill: chartColors.radiusTick,
                      fontSize: isCompact ? 8.5 : 10,
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartColors.tooltipBg,
                      borderColor: chartColors.tooltipBorder,
                      borderRadius: '8px',
                      fontFamily: 'IBM Plex Mono, monospace',
                      fontSize: '12px',
                      color: chartColors.tooltipText,
                      boxShadow: isDark ? '3px 3px 0 0 #4A453D' : '3px 3px 0 0 #5C3A26',
                    }}
                  />
                  <Radar
                    name="EDNet Global"
                    dataKey="A"
                    stroke={chartColors.stroke}
                    strokeWidth={2}
                    fill={chartColors.fill}
                    fillOpacity={chartColors.fillOpacity}
                    dot={{ r: isCompact ? 3 : 3.5, fill: chartColors.stroke }}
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
                <div
                  className={`text-xl font-semibold tabular-nums shrink-0 ${
                    parseFloat(item.score) < 85 ? 'text-brass' : 'text-sage'
                  }`}
                >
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
