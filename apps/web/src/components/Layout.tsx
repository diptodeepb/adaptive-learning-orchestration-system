import { useState, useEffect } from 'react';
import { Brain, LayoutDashboard, Settings, Activity, FileCode2, Fingerprint, Menu, X } from 'lucide-react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';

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
        <header className="md:hidden sticky top-0 flex items-center justify-between px-4 py-3 bg-surface/95 backdrop-blur-sm border-b border-line-strong shadow-control z-30 shrink-0">
          <button
            className="p-2 -ml-2 text-ink-secondary rounded-lg hover:bg-hover hover:text-ink transition-colors"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={22} />
          </button>
          <div className="flex items-center gap-2">
            <Brain size={19} className="text-accent" />
            <span className="font-semibold font-mono text-ink tracking-wider">ALOS</span>
          </div>
          <ThemeToggle />
        </header>

        {/* Desktop utility bar */}
        <div className="hidden md:flex items-center justify-end px-6 lg:px-10 pt-5 pb-1 max-w-7xl mx-auto w-full shrink-0">
          <ThemeToggle />
        </div>

        <div className="px-3.5 py-5 sm:px-6 md:px-6 lg:px-10 md:pt-2 md:pb-10 max-w-7xl mx-auto flex-1 w-full min-w-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
