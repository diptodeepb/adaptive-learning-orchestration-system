import React, { useState, useEffect, useCallback } from 'react';
import { Database, Fingerprint, Terminal, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiUrl } from '../../lib/api';
import { formatLogMessagePercentages } from '../../lib/format';
import { loadSettings } from '../../lib/settings';

interface LogEntry {
  time: string;
  tag: string;
  type: string;
  text: string;
  session_id: string;
}

const SessionLogs: React.FC = () => {
  const [idleLog] = useState<LogEntry>(() => ({
    time: new Date().toISOString().slice(11, 19),
    tag: 'SYSTEM',
    type: 'info',
    text: 'System ready. Waiting for student evaluation.',
    session_id: 'SYS-IDLE',
  }));
  const [logs, setLogs] = useState<LogEntry[]>(() =>
    sessionStorage.getItem('active_session_token') ? [] : [idleLog]
  );
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(sessionStorage.getItem('active_session_token'))
  );
  const [sessionId, setSessionId] = useState(sessionStorage.getItem('active_session_id') || 'SYS-IDLE');
  const [maxLogEntries, setMaxLogEntries] = useState<number>(() => loadSettings().maxContextLogs);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const fetchLogs = useCallback(async () => {
    const token = sessionStorage.getItem('active_session_token');
    const limit = loadSettings().maxContextLogs;
    setMaxLogEntries(limit);
    if (!token) {
      setLogs([idleLog]);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(apiUrl(`/api/v1/logs?limit=${encodeURIComponent(String(limit))}`), {
        headers: { 'X-Session-Token': token },
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.length > 0 ? data : [idleLog]);
      }
    } catch (e) {
      console.error('Failed to fetch logs', e);
    } finally {
      setLoading(false);
    }
  }, [idleLog]);

  useEffect(() => {
    let active = true;
    const syncLogs = async () => {
      const token = sessionStorage.getItem('active_session_token');
      const limit = loadSettings().maxContextLogs;
      if (active) setMaxLogEntries(limit);
      if (!token) return;
      try {
        const res = await fetch(apiUrl(`/api/v1/logs?limit=${encodeURIComponent(String(limit))}`), {
          headers: { 'X-Session-Token': token },
        });
        if (res.ok && active) {
          const data = await res.json();
          setLogs(data.length > 0 ? data : [idleLog]);
        }
      } catch (e) {
        console.error('Failed to fetch logs', e);
      } finally {
        if (active) setLoading(false);
      }
    };

    syncLogs();

    const handleSessionUpdate = () => {
      const nextId = sessionStorage.getItem('active_session_id') || 'SYS-IDLE';
      setSessionId(nextId);
      setCurrentPage(1);
      fetchLogs();
    };

    const handleSettingsUpdate = () => {
      setCurrentPage(1);
      fetchLogs();
    };

    window.addEventListener('sessionUpdate', handleSessionUpdate);
    window.addEventListener('settingsUpdate', handleSettingsUpdate);
    window.addEventListener('storage', handleSettingsUpdate);
    const interval = setInterval(fetchLogs, 3000);

    return () => {
      active = false;
      window.removeEventListener('sessionUpdate', handleSessionUpdate);
      window.removeEventListener('settingsUpdate', handleSettingsUpdate);
      window.removeEventListener('storage', handleSettingsUpdate);
      clearInterval(interval);
    };
  }, [fetchLogs, idleLog]);

  // Pagination Logic
  const totalPages = Math.ceil(logs.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentLogs = logs.slice(startIndex, startIndex + itemsPerPage);

  const getTagColor = (tag: string) => {
    if (tag.includes('AGENT')) return 'text-mauve bg-mauve-soft border-mauve/35';
    if (tag === 'SYSTEM') return 'text-ink-secondary bg-subtle border-line-strong/70';
    if (tag === 'ROUTER') return 'text-slate-ink bg-slate-soft border-slate-ink/35';
    if (tag === 'ORCHESTRATOR') return 'text-accent-fg bg-accent border-accent-border';
    if (tag === 'VALIDATION') return 'text-sage bg-sage-soft border-sage/35';
    if (tag === 'DIAGNOSTICS') return 'text-tealstone bg-tealstone-soft border-tealstone/35';
    if (tag === 'ERROR') return 'text-oxide bg-oxide-soft border-oxide/35';
    return 'text-ink-secondary bg-subtle border-line-strong/70';
  };

  const isSessionActive = sessionId !== 'SYS-IDLE';

  return (
    <div className="space-y-6 pb-6 min-w-0">
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4 pb-5 border-b border-line-strong/70">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-mono font-semibold tracking-tight text-ink flex items-center gap-2.5 sm:gap-3">
            <Database className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-accent shrink-0" />
            <span className="break-words">Orchestrator Logs</span>
          </h1>
          <p className="text-ink-secondary mt-2 font-mono text-xs sm:text-sm leading-relaxed">
            Events and decisions recorded for this session.
          </p>
        </div>

        <div className="bg-surface p-2.5 rounded-xl card-3d-sm flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-start gap-2.5 w-full lg:w-auto shrink-0">
          <div className="flex items-center gap-2 px-1">
            <Fingerprint className={`w-4 h-4 shrink-0 ${isSessionActive ? 'text-sage' : 'text-ink-muted'}`} />
            <span className="text-[11px] font-mono font-semibold text-ink-secondary uppercase tracking-wider">
              Active Trace ID
            </span>
          </div>
          <div className="bg-subtle dark:bg-accent dark:text-accent-fg px-3 py-1.5 rounded-lg font-mono text-xs sm:text-sm font-semibold text-ink tabular-nums badge-3d">
            {sessionId}
          </div>
        </div>
      </div>

      <div className="bg-surface rounded-xl table-3d overflow-hidden flex flex-col min-w-0">
        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-line">
          {loading ? (
            <div className="p-8 text-center font-mono text-sm text-ink-muted">
              Loading logs...
            </div>
          ) : currentLogs.length === 0 ? (
            <div className="p-10 text-center font-mono text-sm text-ink-muted">
              <div className="flex flex-col items-center justify-center">
                <Terminal className="w-9 h-9 mb-3 opacity-40" strokeWidth={1.5} />
                <p>No logs for this session yet. Run the orchestrator to start.</p>
              </div>
            </div>
          ) : (
            currentLogs.map((log, idx) => (
              <div key={idx} className="p-4 space-y-2.5 font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${getTagColor(
                      log.tag
                    )} whitespace-nowrap inline-block tracking-wide badge-3d`}
                  >
                    {log.tag}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-ink-muted tabular-nums">{log.time}</span>
                    <span className="text-[10px] text-ink-secondary px-1.5 py-0.5 rounded bg-subtle tabular-nums badge-3d">
                      {log.session_id}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-ink leading-relaxed break-words">
                  {formatLogMessagePercentages(log.text)}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Desktop / Tablet Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-subtle border-b border-line-strong/70 text-[11px] uppercase tracking-wider text-ink-secondary font-semibold font-mono">
                <th className="px-4 py-3 whitespace-nowrap">Time</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3 w-full min-w-[260px]">Event Message</th>
                <th className="px-4 py-3 whitespace-nowrap">Trace ID</th>
              </tr>
            </thead>
            <tbody className="font-mono text-xs sm:text-sm divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-ink-muted">
                    Loading logs...
                  </td>
                </tr>
              ) : currentLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center text-ink-muted">
                      <Terminal className="w-9 h-9 mb-3 opacity-40" strokeWidth={1.5} />
                      <p>No logs for this session yet. Run the orchestrator to start.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                currentLogs.map((log, idx) => (
                  <tr key={idx} className="hover:bg-hover/55 transition-colors">
                    <td className="px-4 py-3.5 text-ink-muted whitespace-nowrap align-top tabular-nums">
                      {log.time}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${getTagColor(
                          log.tag
                        )} whitespace-nowrap inline-block tracking-wide badge-3d`}
                      >
                        {log.tag}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-ink align-top leading-relaxed">
                      {formatLogMessagePercentages(log.text)}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span className="text-[11px] text-ink-secondary px-2 py-0.5 rounded bg-subtle whitespace-nowrap tabular-nums badge-3d">
                        {log.session_id}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {!loading && logs.length > 0 && (
          <div className="bg-subtle/85 border-t border-line-strong/60 px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs sm:text-sm">
            <div className="text-ink-secondary tabular-nums text-center sm:text-left">
              Showing <span className="font-semibold text-ink">{startIndex + 1}</span> to{' '}
              <span className="font-semibold text-ink">{Math.min(startIndex + itemsPerPage, logs.length)}</span> of{' '}
              <span className="font-semibold text-ink">{logs.length}</span> entries
              <span className="text-ink-muted ml-2">(Cap: {maxLogEntries})</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-surface text-ink-secondary hover:text-ink hover:bg-hover disabled:opacity-45 disabled:cursor-not-allowed btn-3d-sm"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-3.5 min-h-[38px] flex items-center justify-center rounded-lg bg-surface font-semibold text-ink tabular-nums text-xs card-3d-sm">
                {currentPage} / {totalPages || 1}
              </div>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages || totalPages === 0}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-surface text-ink-secondary hover:text-ink hover:bg-hover disabled:opacity-45 disabled:cursor-not-allowed btn-3d-sm"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionLogs;
