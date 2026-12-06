import React from 'react';
import { isStaleChunkError, reloadForStaleChunk, hardRefresh } from '@/lib/staleChunkReload';
import { goBack } from '@/lib/navigation';
import { queryClient } from '@/lib/queryClient';

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error | null;
  retried: boolean;
}

/** Sends a short crash note to the server so recurring problems can be found (never blocks). */
function reportClientError(error: unknown) {
  try {
    const body = JSON.stringify({
      message: String((error as any)?.message || error || '').slice(0, 300),
      stack: String((error as any)?.stack || '').slice(0, 1500),
      path: window.location.pathname,
      width: window.innerWidth,
    });
    void fetch('/api/client-errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
  } catch { /* ignore */ }
}

const buttonStyle: React.CSSProperties = { height: 44, padding: '0 22px', borderRadius: 999, border: 0, background: '#00796B', color: '#fff', fontWeight: 700, cursor: 'pointer' };
const ghostStyle: React.CSSProperties = { height: 44, padding: '0 20px', borderRadius: 999, border: '1px solid #ccc', background: 'transparent', color: 'inherit', fontWeight: 600, cursor: 'pointer' };

export default class ErrorBoundary extends React.Component<React.PropsWithChildren<{}>, ErrorBoundaryState> {
  private retryTimer: number | null = null;

  constructor(props: React.PropsWithChildren<{}>) {
    super(props);
    this.state = { hasError: false, error: null, retried: false };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: any) {
    if (isStaleChunkError(error)) {
      // A page opened on an older version asked for a replaced file: offer the
      // update (pop-up + card below). Never reload by ourselves.
      reloadForStaleChunk();
      return;
    }
    console.error('Uncaught error in React tree:', error, info);
    reportClientError(error);
    // Many first-render errors are momentary (data still arriving). Try once more,
    // quietly, before showing anything to the shopper.
    if (!this.state.retried) {
      // A wrongly shaped cached answer keeps crashing the same page, so drop
      // cached server data (not the signed-in user) and load it fresh.
      try {
        queryClient.removeQueries({ predicate: (q) => !String(q.queryKey?.[0] ?? '').startsWith('/api/auth') });
      } catch { /* ignore */ }
      this.retryTimer = window.setTimeout(() => this.setState({ hasError: false, error: null, retried: true }), 400);
    }
  }

  componentWillUnmount() {
    if (this.retryTimer) window.clearTimeout(this.retryTimer);
  }

  render() {
    if (this.state.hasError && isStaleChunkError(this.state.error)) {
      return (
        <div data-testid="app-updated" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 32, textAlign: 'center', fontFamily: 'inherit' }}>
          <div style={{ maxWidth: 320 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>KiyuMart has been updated</h1>
            <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 16 }}>Update to open this page.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button type="button" onClick={hardRefresh} style={buttonStyle}>Update now</button>
              <button type="button" onClick={() => { this.setState({ hasError: false, error: null }); goBack(); }} style={ghostStyle}>Go back</button>
            </div>
          </div>
        </div>
      );
    }
    if (this.state.hasError) {
      // First error: the quiet retry above is pending; show nothing for that moment.
      if (!this.state.retried) return null;
      return (
        <div data-testid="app-error" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 32, textAlign: 'center' }}>
          <div style={{ maxWidth: 360 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>This page didn't load</h1>
            <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 16 }}>Please try again. If it keeps happening, go back to the home page.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button type="button" onClick={() => { try { queryClient.removeQueries({ predicate: (q) => !String(q.queryKey?.[0] ?? '').startsWith('/api/auth') }); } catch { /* ignore */ } this.setState({ hasError: false, error: null }); }} style={buttonStyle}>Try again</button>
              <button type="button" onClick={() => { window.location.href = '/'; }} style={ghostStyle}>Home</button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
