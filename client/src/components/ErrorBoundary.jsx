import { Component } from 'react';

/**
 * ErrorBoundary — catches any JS runtime errors inside a page so the
 * whole app doesn't crash. Shows a friendly recovery card instead.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // In production you'd send this to an error tracker (Sentry, etc.)
    console.error('[DukanBook ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', minHeight: '60vh', padding: 'var(--space-6)',
        textAlign: 'center', gap: 'var(--space-4)',
      }}>
        {/* Error icon */}
        <div style={{
          width: 72, height: 72,
          background: 'var(--color-danger-ghost)',
          borderRadius: 'var(--radius-xl)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '2rem',
        }}>
          ⚠️
        </div>

        <div>
          <h2 style={{
            fontSize: 'var(--text-lg)', fontWeight: 'var(--fw-bold)',
            color: 'var(--color-text)', marginBottom: 'var(--space-2)',
          }}>
            Something went wrong
          </h2>
          <p style={{
            fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)',
            lineHeight: 1.6, maxWidth: 280,
          }}>
            This page ran into a problem. Your data is safe — tap below to try again.
          </p>
        </div>

        {/* Dev-only error message */}
        {import.meta.env.DEV && this.state.error && (
          <details style={{
            background: 'var(--color-bg-muted)', borderRadius: 'var(--radius-md)',
            padding: 'var(--space-3)', fontSize: 'var(--text-xs)',
            color: 'var(--color-danger)', textAlign: 'left', maxWidth: 320,
            width: '100%', cursor: 'pointer',
          }}>
            <summary style={{ fontWeight: 'var(--fw-semibold)', marginBottom: 'var(--space-2)' }}>
              Dev: Error details
            </summary>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>
              {this.state.error.toString()}
            </pre>
          </details>
        )}

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => this.setState({ hasError: false, error: null })}
        >
          Try Again
        </button>
      </div>
    );
  }
}
