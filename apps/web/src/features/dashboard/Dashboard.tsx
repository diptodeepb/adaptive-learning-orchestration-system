import React, { useState } from 'react';
import { BookOpen, Target, Brain, Loader2, Database, Code, ShieldAlert, Cpu } from 'lucide-react';
import { apiUrl } from '../../lib/api';
import { formatPercent } from '../../lib/format';
import { DEFAULT_STUDENT_ID, loadSettings } from '../../lib/settings';

function renderJsonValue(value: unknown): React.ReactNode {
  if (typeof value === 'string') {
    return <span className="text-sage">{JSON.stringify(value)}</span>;
  }
  if (typeof value === 'number') {
    return <span className="text-brass">{String(value)}</span>;
  }
  if (typeof value === 'boolean' || value === null) {
    return <span className="text-mauve">{String(value)}</span>;
  }
  return <span className="text-code-ink">{JSON.stringify(value)}</span>;
}

function renderFormattedJson(data: unknown): React.ReactNode {
  const lines = JSON.stringify(data, null, 2).split('\n');
  return lines.map((line, i) => {
    const match = line.match(/^(\s*)"([^"]+)":\s*(.*?)(,?)$/);
    if (match) {
      const [, indent, key, rawVal, comma] = match;
      let parsed: unknown = rawVal;
      let isScalar = true;
      try {
        parsed = JSON.parse(rawVal);
        isScalar = parsed === null || typeof parsed !== 'object';
      } catch {
        isScalar = false;
      }
      return (
        <div key={i}>
          {indent}
          <span className="text-slate-ink">&quot;{key}&quot;</span>
          <span className="text-ink-muted">: </span>
          {isScalar ? renderJsonValue(parsed) : <span className="text-code-ink">{rawVal}</span>}
          <span className="text-ink-muted">{comma}</span>
        </div>
      );
    }
    return (
      <div key={i} className="text-ink-muted">
        {line}
      </div>
    );
  });
}

function getAgentLabelClass(agent: string): string {
  const normalized = agent.toUpperCase();
  if (normalized.includes('KNOWLEDGE')) return 'text-slate-ink';
  if (normalized.includes('PEDAGOG')) return 'text-mauve';
  return 'text-tealstone';
}

const DEFAULT_SUBJECT_ID_MIN_LEN = 2;
const DEFAULT_SUBJECT_ID_MAX_LEN = 12;
const SUBJECT_ID_CHARS_RE = /^[a-z0-9]+$/;

function sanitizeSubjectId(raw: string, maxLen: number): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, maxLen);
}

function getFallbackStudentId(): string {
  return DEFAULT_STUDENT_ID;
}

export default function Dashboard() {
  const [idConstraints, setIdConstraints] = useState<{ minLength: number; maxLength: number }>({
    minLength: DEFAULT_SUBJECT_ID_MIN_LEN,
    maxLength: DEFAULT_SUBJECT_ID_MAX_LEN,
  });
  const [subjectId, setSubjectId] = useState<string>(() => {
    const saved = sessionStorage.getItem('dash_subject_id');
    return saved ? sanitizeSubjectId(saved, DEFAULT_SUBJECT_ID_MAX_LEN) : '';
  });
  const [initializingStudent, setInitializingStudent] = useState<boolean>(
    () => !sessionStorage.getItem('dash_subject_id')
  );
  const [learnerState, setLearnerState] = useState<any>(() => {
    try {
      const saved = sessionStorage.getItem('dash_learner_state');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [decisionData, setDecisionData] = useState<any>(() => {
    try {
      const saved = sessionStorage.getItem('dash_decision_data');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch dynamic Student ID length bounds from DB max(char_length(subject_id))
  React.useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl('/api/v1/learner/constraints'), { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const minLen = Number(data?.min_length);
        const maxLen = Number(data?.max_length);
        if (
          Number.isInteger(minLen) &&
          Number.isInteger(maxLen) &&
          minLen >= 1 &&
          maxLen >= minLen &&
          maxLen <= 32
        ) {
          setIdConstraints({ minLength: minLen, maxLength: maxLen });
          setSubjectId((prev) => sanitizeSubjectId(prev, maxLen));
        }
      })
      .catch(() => {
        // Keep safe defaults if endpoint is unreachable
      });
    return () => controller.abort();
  }, []);

  // Pick a random student from the database once per new tab / fresh session
  React.useEffect(() => {
    if (sessionStorage.getItem('dash_subject_id')) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort('timeout'), 6000);

    const initRandomStudent = async () => {
      try {
        const res = await fetch(apiUrl('/api/v1/learner/random'), {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.subject_id) {
            const picked = sanitizeSubjectId(String(data.subject_id), DEFAULT_SUBJECT_ID_MAX_LEN);
            if (picked) {
              sessionStorage.setItem('dash_subject_id', picked);
              setSubjectId(picked);
              setInitializingStudent(false);
              return;
            }
          }
        }
      } catch (e: any) {
        if (controller.signal.aborted && controller.signal.reason !== 'timeout') {
          return;
        }
        console.error('Failed to fetch initial random student', e);
      } finally {
        window.clearTimeout(timeoutId);
      }

      const fallback = getFallbackStudentId();
      sessionStorage.setItem('dash_subject_id', fallback);
      setSubjectId(fallback);
      setInitializingStudent(false);
    };

    initRandomStudent();
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort('cleanup');
    };
  }, []);

  React.useEffect(() => {
    if (subjectId) {
      sessionStorage.setItem('dash_subject_id', subjectId);
    } else {
      sessionStorage.removeItem('dash_subject_id');
    }
  }, [subjectId]);

  React.useEffect(() => {
    if (learnerState) sessionStorage.setItem('dash_learner_state', JSON.stringify(learnerState));
    else sessionStorage.removeItem('dash_learner_state');
  }, [learnerState]);

  React.useEffect(() => {
    if (decisionData) sessionStorage.setItem('dash_decision_data', JSON.stringify(decisionData));
    else sessionStorage.removeItem('dash_decision_data');
  }, [decisionData]);

  const runSimulation = async (overrideId?: string) => {
    const rawTarget = (overrideId ?? subjectId).trim();
    const targetId = sanitizeSubjectId(rawTarget, idConstraints.maxLength);

    if (
      rawTarget !== targetId ||
      targetId.length < idConstraints.minLength ||
      targetId.length > idConstraints.maxLength ||
      !SUBJECT_ID_CHARS_RE.test(targetId)
    ) {
      setDecisionData(null);
      setLearnerState(null);
      setError(
        `Invalid Student ID format. Enter ${idConstraints.minLength}–${idConstraints.maxLength} lowercase alphanumeric characters (a-z, 0-9).`
      );
      return;
    }

    setLoading(true);
    setError('');
    setDecisionData(null);
    setLearnerState(null);

    const activeSettings = loadSettings();

    try {
      // 1. Fetch verified student state from Supabase (never proceed if missing/invalid)
      const stateRes = await fetch(apiUrl(`/api/v1/learner/${encodeURIComponent(targetId)}/state`));
      if (!stateRes.ok) {
        let message =
          stateRes.status === 404
            ? `Student ID '${targetId}' was not found in the dataset.`
            : 'Failed to fetch student state.';
        try {
          const errBody = await stateRes.json();
          if (typeof errBody?.detail === 'string' && errBody.detail.trim()) {
            message = errBody.detail;
          }
        } catch {
          // keep fallback message
        }
        throw new Error(message);
      }
      const state = await stateRes.json();
      setLearnerState(state);

      // 2. Fetch Orchestrator Decision (backend re-verifies X-Subject-Id & applies all Settings)
      const existingSessionId = sessionStorage.getItem('active_session_id');
      const existingSessionToken = sessionStorage.getItem('active_session_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Subject-Id': targetId,
        'X-LLM-Model': activeSettings.model,
        'X-Confidence-Threshold': activeSettings.confidenceThreshold.toFixed(2),
        'X-Verbose-Logging': String(activeSettings.tracingEnabled),
        'X-Max-Log-Entries': String(activeSettings.maxContextLogs),
      };
      if (existingSessionToken) {
        headers['X-Session-Token'] = existingSessionToken;
      }
      if (existingSessionId && existingSessionId.startsWith('ALO-SES-')) {
        headers['X-Session-Id'] = existingSessionId;
      }

      const decisionRes = await fetch(apiUrl('/api/v1/decisions'), {
        method: 'POST',
        headers,
        body: JSON.stringify(state)
      });
      if (!decisionRes.ok) {
        let message = 'Orchestrator pipeline failed.';
        try {
          const errBody = await decisionRes.json();
          if (typeof errBody?.detail === 'string' && errBody.detail.trim()) {
            message = errBody.detail;
          }
        } catch {
          // keep fallback message
        }
        throw new Error(message);
      }
      const data = await decisionRes.json();
      setDecisionData(data);

      if (data.session_id) {
        sessionStorage.setItem('active_session_id', data.session_id);
      }
      if (data.session_token) {
        sessionStorage.setItem('active_session_token', data.session_token);
      }
      if (data.session_id || data.session_token) {
        window.dispatchEvent(new Event('sessionUpdate'));
      }
    } catch (err: any) {
      setLearnerState(null);
      setDecisionData(null);
      setError(err?.message || 'Unexpected error while evaluating student.');
    } finally {
      setLoading(false);
    }
  };

  const handleRandomize = async () => {
    if (loading || initializingStudent) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(apiUrl('/api/v1/learner/random'));
      if (res.ok) {
        const data = await res.json();
        const picked = sanitizeSubjectId(String(data.subject_id || ''), idConstraints.maxLength);
        if (!picked) {
          throw new Error('Received an invalid Student ID from the server.');
        }
        sessionStorage.setItem('dash_subject_id', picked);
        setSubjectId(picked);
        await runSimulation(picked);
      } else {
        setError('Unable to load a random Student ID right now.');
        setLoading(false);
      }
    } catch (e: any) {
      console.error(e);
      setError(e?.message || 'Unable to load a random Student ID right now.');
      setLoading(false);
    }
  };

  const activeSettingsSnapshot = loadSettings();
  const activeModelName = decisionData?.settings_applied?.model || activeSettingsSnapshot.model;
  const activeThreshold: number =
    typeof decisionData?.settings_applied?.confidence_threshold === 'number'
      ? decisionData.settings_applied.confidence_threshold
      : activeSettingsSnapshot.confidenceThreshold;
  const activeVerbose: boolean =
    typeof decisionData?.settings_applied?.verbose_logging === 'boolean'
      ? decisionData.settings_applied.verbose_logging
      : activeSettingsSnapshot.tracingEnabled;
  const activeLogCap: number =
    typeof decisionData?.settings_applied?.max_context_logs === 'number'
      ? decisionData.settings_applied.max_context_logs
      : activeSettingsSnapshot.maxContextLogs;
  const filteredAgents: string[] = Array.isArray(decisionData?.filtered_agents)
    ? decisionData.filtered_agents
    : [];
  const modelsUsed: Record<string, string> =
    decisionData?.models_used && typeof decisionData.models_used === 'object'
      ? decisionData.models_used
      : {};
  const modelsAttempted: Record<string, string[]> =
    decisionData?.models_attempted && typeof decisionData.models_attempted === 'object'
      ? decisionData.models_attempted
      : {};
  const modelEntries = Object.entries(modelsUsed);
  const usedDifferentModels =
    new Set(modelEntries.map(([, model]) => model)).size > 1;
  const fallbackSteps = modelEntries.filter(
    ([step, model]) => model !== activeModelName || (modelsAttempted[step]?.length ?? 0) > 1
  );
  const usedFallback = fallbackSteps.length > 0;
  const actualModelUsed =
    modelsUsed.orchestrator || modelsUsed.pedagogical || activeModelName;

  const isBusy = loading || initializingStudent;

  return (
    <div className="space-y-6 pb-6 min-w-0">

      {/* Research Header */}
      <div className="flex flex-col xl:flex-row justify-between xl:items-end gap-4 pb-5 border-b border-line-strong/70">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
            <Brain className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-accent shrink-0" />
            <span className="break-words">Orchestration Diagnostics</span>
          </h1>
          <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
            Multi-agent orchestration over EDNet learner states.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 bg-surface p-2.5 rounded-xl card-3d w-full xl:w-auto shrink-0">
          <div className="flex items-center gap-2.5 flex-1 sm:flex-initial min-w-0">
            <div className="flex items-center gap-1.5 pl-1 shrink-0">
              <Database size={14} className="text-ink-muted" />
              <span className="text-[11px] font-mono font-semibold text-ink-secondary uppercase tracking-wider">
                Student ID
              </span>
            </div>
            <input
              type="text"
              value={subjectId}
              placeholder={initializingStudent ? 'Loading...' : 'e.g. u63386'}
              disabled={initializingStudent}
              maxLength={idConstraints.maxLength}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              pattern="[a-z0-9]+"
              aria-label="Student ID (lowercase alphanumeric)"
              title={`${idConstraints.minLength}–${idConstraints.maxLength} lowercase alphanumeric characters (a-z, 0-9)`}
              onChange={(e) => {
                const cleaned = sanitizeSubjectId(e.target.value, idConstraints.maxLength);
                setSubjectId(cleaned);
                if (error) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isBusy && subjectId.length >= idConstraints.minLength) {
                  runSimulation();
                }
              }}
              className="bg-subtle rounded-lg px-3 py-2 min-h-[40px] text-sm font-mono text-ink placeholder:text-ink-muted flex-1 sm:flex-initial sm:w-32 min-w-0 focus:outline-none input-3d disabled:opacity-70"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRandomize}
              disabled={isBusy}
              className={`text-ink-secondary hover:text-ink px-3.5 py-2 min-h-[40px] flex items-center justify-center gap-2 rounded-lg bg-subtle btn-3d-sm shrink-0 text-sm font-medium whitespace-nowrap ${
                isBusy ? 'opacity-50 cursor-not-allowed' : 'hover:bg-hover'
              }`}
              title="Load random EDNet subject"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M16 3h5v5" /><path d="M4 20L21 3" /><path d="M21 16v5h-5" /><path d="M15 15l6 6" /><path d="M4 4l5 5" /></svg>
              <span>Randomize</span>
            </button>
            <button
              onClick={() => runSimulation()}
              disabled={isBusy || subjectId.length < idConstraints.minLength}
              className="flex-1 sm:flex-initial bg-accent hover:bg-accent-hover text-accent-fg py-2 px-4 min-h-[40px] rounded-lg font-medium btn-3d-primary flex items-center justify-center gap-2 disabled:opacity-65 disabled:cursor-not-allowed text-sm whitespace-nowrap"
            >
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Brain className="w-4 h-4 shrink-0" />}
              Run Orchestrator
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-oxide-soft text-oxide p-4 rounded-xl card-3d-sm flex items-start gap-3 min-w-0">
          <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span className="font-mono text-sm break-words min-w-0">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* Learner State Telemetry */}
        <div className="bg-surface p-4 sm:p-5 rounded-xl card-3d flex flex-col min-w-0">
          <h2 className="text-xs font-mono font-semibold text-ink-secondary uppercase tracking-[0.12em] mb-4 flex items-center gap-2 border-b border-line pb-3">
            <Target className="w-4 h-4 text-slate-ink shrink-0" />
            Subject State Profile
          </h2>

          {learnerState ? (
            <div className="flex-1 flex flex-col gap-4 font-mono text-sm min-w-0">
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                <div className="bg-subtle p-3.5 rounded-lg card-3d-sm">
                  <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">Mastery Score</div>
                  <div className="text-2xl font-semibold text-slate-ink tabular-nums">
                    {formatPercent(learnerState.mastery)}
                  </div>
                </div>
                <div className="bg-subtle p-3.5 rounded-lg card-3d-sm">
                  <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">Uncertainty</div>
                  <div className="text-2xl font-semibold text-brass tabular-nums">
                    {formatPercent(learnerState.uncertainty)}
                  </div>
                </div>
              </div>
              <div className="bg-subtle p-3.5 rounded-lg card-3d-sm min-w-0">
                <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">Current Concept Node</div>
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-ink-muted shrink-0" />
                  <span className="font-semibold text-ink break-all">{learnerState.concept_id}</span>
                </div>
              </div>
              <div className="flex-1 bg-code rounded-lg p-3.5 sm:p-4 overflow-x-auto card-3d-sm max-w-full">
                <div className="text-[10px] uppercase tracking-wider text-ink-muted mb-2 font-medium">
                  Raw API Payload (Backend Decimal Values)
                </div>
                <pre className="text-code-ink text-xs leading-relaxed">
                  {renderFormattedJson(learnerState)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-ink-muted py-12 sm:py-14">
              <Database className="w-10 h-10 mb-3 opacity-40" strokeWidth={1.5} />
              <p className="text-sm font-mono text-center">No student loaded yet.</p>
            </div>
          )}
        </div>

        {/* Orchestrator Output */}
        <div className="bg-surface p-4 sm:p-5 rounded-xl card-3d flex flex-col min-w-0">
          <h2 className="text-xs font-mono font-semibold text-ink-secondary uppercase tracking-[0.12em] mb-4 flex items-center gap-2 border-b border-line pb-3">
            <Brain className="w-4 h-4 text-accent shrink-0" />
            Orchestrator Output
          </h2>

          {decisionData ? (
            <div className="space-y-4 font-mono text-sm min-w-0">
              <div className="bg-accent-soft p-4 rounded-lg card-3d-sm">
                <div className="text-ink-secondary dark:text-[#443E35] text-[11px] uppercase font-semibold tracking-wider mb-1.5">
                  Final Orchestrator Decision
                </div>
                <div className="text-base sm:text-xl font-semibold text-ink dark:text-[#181614] break-words">
                  {decisionData.decision}
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-ink-muted text-[11px] uppercase font-semibold tracking-wider">
                  Agent Proposals
                </div>
                {decisionData.proposals.map((p: any, idx: number) => {
                  const isFiltered = filteredAgents.includes(String(p.agent));
                  return (
                    <div
                      key={idx}
                      className={`bg-subtle p-3.5 rounded-lg card-3d-sm min-w-0 ${
                        isFiltered ? 'opacity-75' : ''
                      }`}
                    >
                      <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                        <span className={`font-semibold uppercase text-xs tracking-wide ${getAgentLabelClass(String(p.agent || ''))}`}>
                          [{p.agent}]
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isFiltered && (
                            <span className="text-[10px] bg-oxide-soft text-oxide px-2 py-0.5 rounded font-semibold uppercase tracking-wide badge-3d">
                              Filtered &lt; {formatPercent(activeThreshold, 0)}
                            </span>
                          )}
                          <span className="text-[11px] bg-surface dark:bg-accent dark:text-accent-fg px-2 py-0.5 rounded text-ink-secondary font-medium tabular-nums badge-3d">
                            Conf: {formatPercent(p.confidence)}
                          </span>
                        </div>
                      </div>
                      <div className="text-ink font-semibold mb-1.5 text-sm break-words">
                        Action: {p.action}
                      </div>
                      <div className="text-ink-secondary text-xs leading-relaxed break-words">
                        {p.reasoning}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-ink-muted py-12 sm:py-14 text-center px-4">
              <Code className="w-10 h-10 mb-3 opacity-40" strokeWidth={1.5} />
              <p className="text-sm font-mono">Click Run Orchestrator to evaluate this student.</p>
            </div>
          )}
        </div>
      </div>

      {/* System Execution Telemetry Panel */}
      {decisionData && (
        <div className="bg-surface p-4 sm:p-5 rounded-xl card-3d animate-fade-in min-w-0">
          <h2 className="text-xs font-mono font-semibold text-ink-secondary uppercase tracking-[0.12em] mb-4 flex items-center gap-2 border-b border-line pb-3">
            <Cpu className="w-4 h-4 text-sage shrink-0" />
            Execution Details
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 font-mono text-sm">
            <div className="bg-subtle p-3.5 sm:p-4 rounded-lg card-3d-sm min-w-0">
              <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">
                LLM Inference Engine
              </div>
              {usedDifferentModels ? (
                <div className="space-y-1 text-xs">
                  {modelEntries.map(([step, model]) => (
                    <div key={step} className="font-semibold text-ink break-all">
                      <span className="text-ink-muted font-medium capitalize">{step}: </span>
                      {model}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="font-semibold text-ink break-all text-xs sm:text-sm">
                  {actualModelUsed}
                </div>
              )}
              {usedFallback && (
                <div className="text-[11px] text-brass mt-1 break-all">
                  {fallbackSteps
                    .map(([step]) => {
                      const chain = modelsAttempted[step];
                      if (chain && chain.length > 1) {
                        return `Fallback (${step}): ${chain.join(' → ')}`;
                      }
                      return `Fallback from ${activeModelName}`;
                    })
                    .join(' · ')}
                </div>
              )}
            </div>
            <div className="bg-subtle p-3.5 sm:p-4 rounded-lg card-3d-sm min-w-0">
              <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">
                Session Trace ID
              </div>
              <div className="font-semibold text-sage tabular-nums text-xs sm:text-sm">
                {decisionData.session_id || 'SYS-IDLE'}
              </div>
            </div>
            <div className="bg-subtle p-3.5 sm:p-4 rounded-lg card-3d-sm min-w-0">
              <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">
                Execution Status
              </div>
              <div className="font-semibold text-slate-ink uppercase text-xs sm:text-sm break-words">
                {decisionData.validation_status || 'PASSED'}
              </div>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3.5 font-mono">
            <div className="bg-subtle px-3.5 py-2.5 rounded-lg card-3d-sm flex items-center justify-between gap-2 min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-ink-muted font-medium whitespace-nowrap">
                Threshold
              </span>
              <span className="text-xs sm:text-sm font-semibold text-ink tabular-nums">
                {formatPercent(activeThreshold, 0)}
              </span>
            </div>
            <div className="bg-subtle px-3.5 py-2.5 rounded-lg card-3d-sm flex items-center justify-between gap-2 min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-ink-muted font-medium whitespace-nowrap">
                Verbose Logs
              </span>
              <span
                className={`text-xs sm:text-sm font-semibold ${
                  activeVerbose ? 'text-sage' : 'text-ink-secondary'
                }`}
              >
                {activeVerbose ? 'ON' : 'OFF'}
              </span>
            </div>
            <div className="bg-subtle px-3.5 py-2.5 rounded-lg card-3d-sm flex items-center justify-between gap-2 min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-ink-muted font-medium whitespace-nowrap">
                Log Cap
              </span>
              <span className="text-xs sm:text-sm font-semibold text-ink tabular-nums">
                {activeLogCap}
              </span>
            </div>
            <div
              className={`px-3.5 py-2.5 rounded-lg card-3d-sm flex items-center justify-between gap-2 min-w-0 ${
                filteredAgents.length > 0 ? 'bg-oxide-soft text-oxide' : 'bg-subtle'
              }`}
            >
              <span
                className={`text-[10px] uppercase tracking-wider font-medium whitespace-nowrap shrink-0 ${
                  filteredAgents.length > 0 ? 'text-oxide/80' : 'text-ink-muted'
                }`}
              >
                Filtered
              </span>
              <span
                className={`text-xs font-semibold text-right break-words min-w-0 ${
                  filteredAgents.length > 0 ? 'text-oxide' : 'text-ink-secondary'
                }`}
              >
                {filteredAgents.length > 0 ? filteredAgents.join(', ') : 'None'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
