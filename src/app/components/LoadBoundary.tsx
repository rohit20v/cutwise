import { Component, type ErrorInfo, type ReactNode } from 'react';

// Retry reloads the page: browsers (Chromium, Safari) remember a failed dynamic import() of a URL for the
// life of the page, so re-importing in place cannot succeed; a reload also picks up a newer deploy.

interface Props {
  onHome: () => void;
  children: ReactNode;
}

/** Catches a lazy chunk that failed to load (offline, or a new deploy) instead of unmounting the whole app. */
export class LoadBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[cutwise] screen failed to load', error, info.componentStack);
  }
  retry = () => location.reload();
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="screen chunk-error" role="alert">
        <h1>Couldn’t load this screen</h1>
        <p>Check your connection.</p>
        <div className="chunk-error__row">
          <button className="btn btn-primary" onClick={this.retry}>
            Retry
          </button>
          <button className="btn btn-secondary" onClick={this.props.onHome}>
            Home
          </button>
        </div>
      </main>
    );
  }
}
