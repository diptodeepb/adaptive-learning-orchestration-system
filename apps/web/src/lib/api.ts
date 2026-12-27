const RAW_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
const API_BASE =
  RAW_BASE && (RAW_BASE.startsWith('https://') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(RAW_BASE))
    ? RAW_BASE
    : '';

export function apiUrl(path: string): string {
  // Reject protocol-relative or absolute external URLs to prevent URL confusion
  const normalized = path.startsWith('/') && !path.startsWith('//')
    ? path
    : `/${path.replace(/^\/+/, '')}`;
  return `${API_BASE}${normalized}`;
}
