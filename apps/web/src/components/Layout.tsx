import { useState, useEffect } from 'react';
import { Brain, LayoutDashboard, Settings, Activity, FileCode2, Fingerprint, Menu, X, ChevronRight, BarChart3, Database } from 'lucide-react';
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
  const [sessionId, setSessionId] = useState(() => {
    try {
      return sessionStorage.getItem('active_session_id') || 'SYS-IDLE';
    } catch {
      return 'SYS-IDLE';
    }
  });

  useEffect(() => {
    const updateSessionId = () => {
      try {
        const active = sessionStorage.getItem('active_session_id');
        if (active) setSessionId(active);
      } catch {
        // Ignore restricted storage access
      }
    };

    window.addEventListener('sessionUpdate', updateSessionId);
    return () => window.removeEventListener('sessionUpdate', updateSessionId);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const tabs = [
    { id: 'dashboard', path: '/dashboard', icon: <LayoutDashboard size={18} strokeWidth={1.85} />, label: 'Dashboard' },
    {
      id: 'analytics',
      path: '/analytics',
      icon: <Activity size={18} strokeWidth={1.85} />,
      label: 'Analytics',
      children: [
        { id: 'analytics-models', path: '/analytics/models', icon: <BarChart3 size={15} strokeWidth={1.85} />, label: 'Models' },
        { id: 'analytics-dataset', path: '/analytics/dataset', icon: <Database size={15} strokeWidth={1.85} />, label: 'Dataset' },
      ],
    },
    { id: 'logs', path: '/session-logs', icon: <FileCode2 size={18} strokeWidth={1.85} />, label: 'Session Logs' },
    { id: 'settings', path: '/settings', icon: <Settings size={18} strokeWidth={1.85} />, label: 'Settings' },
  ];

  return (
    <div className="flex h-[100dvh] bg-transparent text-ink overflow-hidden">

      {/* Mobile Overlay */}
      <div
        className={`fixed inset-0 bg-black/45 backdrop-blur-[2px] z-40 md:hidden transition-opacity duration-200 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden={!mobileMenuOpen}
      />

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-2.5 left-2.5 z-50 w-[min(17.5rem,calc(100vw-2.5rem))] rounded-2xl border border-[var(--edge-card)] shadow-[4px_4px_0_0_var(--shadow-card)] dark:shadow-[4px_4px_0_0_rgb(var(--bg-canvas)),5px_5px_0_0_var(--shadow-card)] overflow-hidden md:inset-auto md:relative md:w-60 lg:w-64 md:m-3.5 md:mr-0 md:h-[calc(100dvh-1.75rem)] flex flex-col bg-sidebar text-ink transition-transform duration-200 ease-out transform md:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-[calc(100%+1.5rem)]'
        }`}
      >
        <div className="px-4 py-4 md:px-5 md:py-5 flex items-center justify-between md:justify-start gap-3 border-b border-line/80 bg-surface/45">
          <Link
            to="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 min-w-0 group"
          >
            <img
              src="/logo-light.svg"
              alt="ALOS logo"
              className="w-10 h-10 md:w-11 md:h-11 flex-shrink-0 dark:hidden transition-transform duration-150 group-hover:-translate-y-0.5"
            />
            <img
              src="/logo.svg"
              alt="ALOS logo"
              className="hidden w-10 h-10 md:w-11 md:h-11 flex-shrink-0 dark:block transition-transform duration-150 group-hover:-translate-y-0.5"
            />
            <span className="font-semibold text-lg leading-tight tracking-[0.12em] font-mono text-ink">
              ALOS
            </span>
          </Link>
          <button
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-surface text-ink-secondary hover:text-ink hover:bg-hover transition-colors btn-3d-sm shrink-0"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Navigation
          </div>
          {tabs.map(tab => {
            const hasChildren = Boolean(tab.children && tab.children.length > 0);
            const isActive = hasChildren
              ? location.pathname.startsWith(tab.path)
              : location.pathname.includes(tab.path);
            if (hasChildren && tab.children) {
              return (
                <div key={tab.id} className="space-y-1">
                  <Link
                    to={tab.children[0].path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`group relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm transition-colors duration-150 ${
                      isActive
                        ? 'text-ink font-semibold'
                        : 'text-ink-secondary hover:bg-hover/70 hover:text-ink font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`shrink-0 transition-colors ${
                          isActive ? 'text-accent' : 'text-ink-muted group-hover:text-ink'
                        }`}
                      >
                        {tab.icon}
                      </span>
                      <span className="truncate">{tab.label}</span>
                    </div>
                  </Link>
                  <div className="ml-4 pl-3 border-l border-line-strong/50 space-y-1">
                    {tab.children.map(child => {
                      const isChildActive = location.pathname.startsWith(child.path);
                      return (
                        <Link
                          key={child.id}
                          to={child.path}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`group relative w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] transition-all duration-150 ${
                            isChildActive
                              ? 'bg-accent text-accent-fg font-semibold btn-3d-sm'
                              : 'border border-transparent text-ink-secondary hover:bg-hover/85 hover:text-ink hover:border-line/60 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`shrink-0 transition-colors ${
                                isChildActive ? 'text-accent-fg' : 'text-ink-muted group-hover:text-ink'
                              }`}
                            >
                              {child.icon}
                            </span>
                            <span className="truncate">{child.label}</span>
                          </div>
                          {isChildActive && (
                            <ChevronRight size={14} className="text-accent-fg/80 shrink-0" strokeWidth={2.25} />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            }
            return (
              <Link
                key={tab.id}
                to={tab.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`group relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                  isActive
                    ? 'bg-accent text-accent-fg font-semibold btn-3d-sm'
                    : 'border border-transparent text-ink-secondary hover:bg-hover/85 hover:text-ink hover:border-line/60 font-medium'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`shrink-0 transition-colors ${
                      isActive ? 'text-accent-fg' : 'text-ink-muted group-hover:text-ink'
                    }`}
                  >
                    {tab.icon}
                  </span>
                  <span className="truncate">{tab.label}</span>
                </div>
                {isActive && (
                  <ChevronRight size={15} className="text-accent-fg/80 shrink-0" strokeWidth={2.25} />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Left Session ID Indicator */}
        <div className="p-3.5 border-t border-line/80 mt-auto bg-surface/40">
          <div className="flex items-center justify-start gap-3 px-3 py-2.5 rounded-xl bg-surface card-3d-sm">
            <Fingerprint
              size={16}
              className={`shrink-0 ${sessionId !== 'SYS-IDLE' ? 'text-sage' : 'text-ink-muted'}`}
            />
            <div className="flex flex-col min-w-0">
              <span className="text-[10px] font-mono uppercase font-semibold tracking-wider text-ink-muted truncate">
                Active Session
              </span>
              <span className="font-mono text-xs text-ink font-semibold truncate tabular-nums mt-0.5">
                {sessionId}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Container */}
      <main className="flex-1 relative overflow-y-auto overflow-x-hidden bg-transparent transition-colors flex flex-col min-w-0">
        {/* Mobile Header */}
        <div className="md:hidden sticky top-0 z-30 px-3 pt-2.5 pb-1.5 bg-gradient-to-b from-canvas via-canvas/85 to-transparent shrink-0 pointer-events-none">
          <header className="pointer-events-auto grid grid-cols-[1fr_auto_1fr] items-center px-2.5 py-2 rounded-2xl bg-accent backdrop-blur-sm border border-accent-border shadow-[0_3px_0_0_#3e271b] dark:shadow-[0_3px_0_0_#0a0a0b,0_4px_0_0_#52525b]">
            <button
              className="justify-self-start inline-flex items-center justify-center w-9 h-9 text-accent-fg/95 hover:text-accent-fg hover:bg-accent-hover dark:hover:bg-black/10 rounded-xl transition-colors"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={21} strokeWidth={2} />
            </button>
            <div className="justify-self-center flex items-center gap-2">
              <Brain size={19} className="text-accent-fg" />
              <span className="font-semibold font-mono text-accent-fg tracking-[0.12em] text-sm">ALOS</span>
            </div>
            <div className="justify-self-end flex items-center gap-1.5 dark:[&_a]:border-[#181614] dark:[&_button]:border-[#181614]">
              <GitHubLink />
              <ThemeToggle />
            </div>
          </header>
        </div>

        {/* Desktop utility bar */}
        <div className="hidden md:flex items-center justify-end gap-2.5 px-6 lg:px-10 pt-5 pb-1 max-w-7xl mx-auto w-full shrink-0">
          <GitHubLink />
          <ThemeToggle />
        </div>

        <div className="px-3.5 pt-3 pb-6 sm:px-6 md:px-6 lg:px-10 md:pt-2 md:pb-8 max-w-7xl mx-auto flex-1 w-full min-w-0">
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
