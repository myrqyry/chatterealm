export function isStaticPreviewMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.VITE_WS_URL || import.meta.env.VITE_BACKEND_URL) return false;
  return window.location.hostname.endsWith('.github.io');
}
