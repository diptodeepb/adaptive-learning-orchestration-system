import { useState, useEffect } from 'react';
import { Brain, LayoutDashboard, Settings, Activity, FileCode2, Fingerprint, Menu, X } from 'lucide-react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';

const REPO_URL = 'https://github.com/diptodeepb/adaptive-learning-orchestration-system';
const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;

function GitHubLink() {
  return (
    <a
      href={REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-surface text-ink-secondary hover:text-ink hover:bg-hover transition-colors btn-3d-sm shrink-0"
      aria-label="View source repository on GitHub"
      title="View source repository on GitHub"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 .5C5.649.5.5 5.649.5 12c0 5.084 3.292 9.397 7.861 10.918.575.106.785-.249.785-.556 0-.274-.01-1-.015-1.963-3.198.695-3.873-1.541-3.873-1.541-.523-1.329-1.277-1.682-1.277-1.682-1.044-.713.079-.699.079-.699 1.154.081 1.761 1.185 1.761 1.185 1.026 1.758 2.692 1.25 3.347.956.104-.743.402-1.25.731-1.537-2.553-.29-5.236-1.276-5.236-5.68 0-1.255.448-2.28 1.183-3.084-.119-.29-.513-1.459.112-3.041 0 0 .965-.309 3.162 1.178a11.01 11.01 0 0 1 2.878-.387c.977.005 1.96.132 2.878.387 2.195-1.487 3.159-1.178 3.159-1.178.627 1.582.233 2.751.114 3.041.737.804 1.181 1.829 1.181 3.084 0 4.415-2.687 5.387-5.248 5.672.413.356.78 1.057.78 2.131 0 1.539-.014 2.78-.014 3.158 0 .309.208.668.791.555C20.211 21.394 23.5 17.082 23.5 12 23.5 5.649 18.351.5 12 .5Z" />
      </svg>
    </a>
  );
}

export default function Layout() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionId, setSessionId] = useState(sessionStorage.getItem('active_session_id') || 'SYS-IDLE');

  useEffect(() => {
    const updateSessionId = () => {
      const active = sessionStorage.getItem('active_session_id');
      if (active) setSessionId(active);
    };

    window.addEventListener('sessionUpdate', updateSessionId);
    return () => window.removeEventListener('sessionUpdate', updateSessionId);
  }, []);

  const tabs = [
    { id: 'dashboard', path: '/dashboard', icon: <LayoutDashboard size={18} strokeWidth={1.85} />, label: 'Dashboard' },
    { id: 'analytics', path: '/analytics', icon: <Activity size={18} strokeWidth={1.85} />, label: 'Analytics' },
    { id: 'logs', path: '/session-logs', icon: <FileCode2 size={18} strokeWidth={1.85} />, label: 'Session Logs' },
    { id: 'settings', path: '/settings', icon: <Settings size={18} strokeWidth={1.85} />, label: 'Settings' },
  ];

  return (
    <div className="flex h-[100dvh] bg-transparent text-ink overflow-hidden">

      {/* Mobile Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[min(17rem,85vw)] md:w-60 lg:w-64 md:relative flex flex-col bg-sidebar border-r border-line-strong/70 shadow-rail text-ink transition-transform duration-200 ease-out transform md:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5 flex items-center justify-between md:justify-start gap-3 border-b border-line">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-accent text-accent-fg rounded-lg flex items-center justify-center flex-shrink-0 card-3d-sm">
              <Brain size={21} />
            </div>
            <span className="font-semibold text-lg tracking-wider font-mono text-ink">ALOS</span>
          </div>
          <button
            className="md:hidden p-1.5 rounded-md text-ink-secondary hover:text-ink hover:bg-hover transition-colors"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Navigation
          </div>
          {tabs.map(tab => {
            const isActive = location.pathname.includes(tab.path);
            return (
              <Link
                key={tab.id}
                to={tab.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`relative w-full flex items-center px-3 py-2.5 rounded-lg text-sm transition-all duration-150 ${
                  isActive
                    ? 'bg-accent text-accent-fg font-semibold btn-3d-sm'
                    : 'border border-transparent text-ink-secondary hover:bg-hover/85 hover:text-ink font-medium'
                }`}
              >
                <div className="flex items-center justify-start w-full gap-3">
                  <span className={isActive ? 'text-accent-fg' : 'text-ink-muted'}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Left Session ID Indicator */}
        <div className="p-4 border-t border-line mt-auto bg-sidebar">
          <div className="flex items-center justify-start gap-3 px-3 py-2.5 rounded-lg bg-surface card-3d-sm">
            <Fingerprint size={16} className="text-ink-muted shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[10px] font-mono uppercase font-semibold tracking-wider text-ink-muted">
                Active Session
              </span>
              <span className="font-mono text-xs text-ink font-semibold truncate tabular-nums">
                {sessionId}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Container */}
      <main className="flex-1 relative overflow-y-auto overflow-x-hidden bg-transparent transition-colors flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="md:hidden sticky top-0 grid grid-cols-[1fr_auto_1fr] items-center px-3.5 sm:px-4 py-3 bg-surface/95 backdrop-blur-sm border-b border-line-strong shadow-control z-30 shrink-0">
          <button
            className="justify-self-start p-2 -ml-2 text-ink-secondary rounded-lg hover:bg-hover hover:text-ink transition-colors"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={22} />
          </button>
          <div className="justify-self-center flex items-center gap-2">
            <Brain size={19} className="text-accent" />
            <span className="font-semibold font-mono text-ink tracking-wider">ALOS</span>
          </div>
          <div className="justify-self-end flex items-center gap-2">
            <GitHubLink />
            <ThemeToggle />
          </div>
        </header>

        {/* Desktop utility bar */}
        <div className="hidden md:flex items-center justify-end gap-2.5 px-6 lg:px-10 pt-5 pb-1 max-w-7xl mx-auto w-full shrink-0">
          <GitHubLink />
          <ThemeToggle />
        </div>

        <div className="px-3.5 pt-5 pb-6 sm:px-6 md:px-6 lg:px-10 md:pt-2 md:pb-8 max-w-7xl mx-auto flex-1 w-full min-w-0">
          <Outlet />
        </div>

        {/* Research Disclaimer Footer */}
        <footer className="px-3.5 py-5 sm:px-6 md:px-6 lg:px-10 max-w-7xl mx-auto w-full shrink-0">
          <div className="border-t border-line/60 pt-4 flex flex-col gap-2 text-xs sm:text-[13px] leading-relaxed text-ink-muted">
            <p className="font-medium text-ink-secondary">
              &copy; 2026 Diptodeep Biswas &middot; All Rights Reserved.
            </p>
            <p className="max-w-3xl text-pretty break-words">
              Original bonafide academic research work (UEM Kolkata, Academic Session 2026-2027). Source code is public solely for auditing and research transparency; unauthorized copying, redistribution, or claiming authorship is prohibited under the{' '}
              <span className="whitespace-nowrap">
                <a
                  href={LICENSE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 text-ink-secondary hover:text-ink transition-colors"
                >
                  ALOS Custom License
                </a>
                .
              </span>
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
