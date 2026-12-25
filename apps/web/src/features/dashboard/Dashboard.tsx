import React, { useState } from 'react';
import { BookOpen, Target, Brain, Loader2, Database, Code, ShieldAlert, Cpu } from 'lucide-react';
import { apiUrl } from '../../lib/api';

function getFallbackStudentId(): string {
  try {
    const raw = localStorage.getItem('alo_settings');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.defaultStudentId) return String(parsed.defaultStudentId);
    }
  } catch {
    // ignore malformed storage
  }
  return 'u63386';
}

export default function Dashboard() {
  const [subjectId, setSubjectId] = useState<string>(
    () => sessionStorage.getItem('dash_subject_id') || ''
  );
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
            const picked = String(data.subject_id);
            sessionStorage.setItem('dash_subject_id', picked);
            setSubjectId(picked);
            setInitializingStudent(false);
            return;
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
    const targetId = (overrideId || subjectId).trim();
    if (!targetId) return;

    setLoading(true);
    setError('');
    setDecisionData(null);
    setLearnerState(null);

    let selectedModel = 'mistral/open-mistral-nemo';
    try {
      const settingsStr = localStorage.getItem('alo_settings');
      const settings = settingsStr ? JSON.parse(settingsStr) : null;
      if (settings?.model) selectedModel = settings.model;
    } catch {
      // ignore malformed storage
    }

    try {
      // 1. Fetch real student state from Supabase
      const stateRes = await fetch(apiUrl(`/api/v1/learner/${targetId}/state`));
      if (!stateRes.ok) throw new Error('Failed to fetch student state.');
      const state = await stateRes.json();
      setLearnerState(state);

      // 2. Fetch Orchestrator Decision (scoped to this tab's session token + display ID)
      const existingSessionId = sessionStorage.getItem('active_session_id');
      const existingSessionToken = sessionStorage.getItem('active_session_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-LLM-Model': selectedModel,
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
      if (!decisionRes.ok) throw new Error('Orchestrator pipeline failed');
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
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRandomize = async () => {
    if (loading || initializingStudent) return;
    setLoading(true);

    try {
      const res = await fetch(apiUrl('/api/v1/learner/random'));
      if (res.ok) {
        const data = await res.json();
        const picked = String(data.subject_id);
        sessionStorage.setItem('dash_subject_id', picked);
        setSubjectId(picked);
        await runSimulation(picked);
      } else {
        setLoading(false);
      }
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const activeModelName = (() => {
    try {
      const raw = localStorage.getItem('alo_settings');
      return raw ? JSON.parse(raw).model || 'mistral/open-mistral-nemo' : 'mistral/open-mistral-nemo';
    } catch {
      return 'mistral/open-mistral-nemo';
    }
  })();

  const isBusy = loading || initializingStudent;

  return (
    <div className="space-y-6 pb-6 min-w-0">

      {/* Research Header */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4 pb-5 border-b border-line-strong/70">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
            <Brain className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-accent shrink-0" />
            <span className="break-words">Orchestration Diagnostics</span>
          </h1>
          <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
            Evaluate the multi-agent pipeline on EDNet student records.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 bg-surface p-2.5 rounded-xl card-3d w-full lg:w-auto shrink-0">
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
              onChange={(e) => setSubjectId(e.target.value)}
              className="bg-subtle rounded-lg px-3 py-2 min-h-[40px] text-sm font-mono text-ink placeholder:text-ink-muted flex-1 sm:flex-initial sm:w-32 min-w-0 focus:outline-none input-3d disabled:opacity-70"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRandomize}
              disabled={isBusy}
              className={`text-ink-secondary hover:text-ink p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-subtle btn-3d-sm shrink-0 ${
                isBusy ? 'opacity-50 cursor-not-allowed' : 'hover:bg-hover'
              }`}
              title="Load random EDNet subject"
              aria-label="Load random EDNet subject"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 3h5v5" /><path d="M4 20L21 3" /><path d="M21 16v5h-5" /><path d="M15 15l6 6" /><path d="M4 4l5 5" /></svg>
            </button>
            <button
              onClick={() => runSimulation()}
              disabled={isBusy || !subjectId.trim()}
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
                    {learnerState.mastery.toFixed(2)}
                  </div>
                </div>
                <div className="bg-subtle p-3.5 rounded-lg card-3d-sm">
                  <div className="text-ink-muted text-[11px] uppercase tracking-wider mb-1 font-medium">Uncertainty</div>
                  <div className="text-2xl font-semibold text-brass tabular-nums">
                    {learnerState.uncertainty.toFixed(2)}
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
                <pre className="text-code-ink text-xs leading-relaxed">
                  {JSON.stringify(learnerState, null, 2)}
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
                <div className="text-base sm:text-xl font-semibold text-ink dark:text-[#141311] break-words">
                  {decisionData.decision}
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-ink-muted text-[11px] uppercase font-semibold tracking-wider">
                  Agent Proposals
                </div>
                {decisionData.proposals.map((p: any, idx: number) => (
                  <div key={idx} className="bg-subtle p-3.5 rounded-lg card-3d-sm min-w-0">
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                      <span className="font-semibold text-ink uppercase text-xs tracking-wide">
                        [{p.agent}]
                      </span>
                      <span className="text-[11px] bg-surface dark:bg-accent dark:text-accent-fg px-2 py-0.5 rounded text-ink-secondary font-medium tabular-nums badge-3d">
                        Conf: {p.confidence}
                      </span>
                    </div>
                    <div className="text-ink font-semibold mb-1.5 text-sm break-words">
                      Action: {p.action}
                    </div>
                    <div className="text-ink-secondary text-xs leading-relaxed break-words">
                      {p.reasoning}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-ink-muted py-12 sm:py-14 text-center px-4">
              <Code className="w-10 h-10 mb-3 opacity-40" strokeWidth={1.5} />
              <p className="text-sm font-mono">No run yet. Click Run Orchestrator to see agent outputs.</p>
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
              <div className="font-semibold text-ink break-all text-xs sm:text-sm">
                {activeModelName}
              </div>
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
              <div className="font-semibold text-slate-ink uppercase text-xs sm:text-sm">
                {decisionData.validation_status || 'PASSED'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
