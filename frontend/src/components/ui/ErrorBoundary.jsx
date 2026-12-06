import { Component } from 'react';

/**
 * Catches render errors and failed lazy-page downloads so they don't blank the app.
 * Changing `resetKey` (e.g. the route) clears the error.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center gap-space-md px-space-lg py-24 text-center">
        <p className="font-headline-sm text-headline-sm text-on-surface">Something went wrong on this page.</p>
        <p className="max-w-md font-body-sm text-body-sm text-secondary">
          Reload to try again. If you were offline or the app was just updated, a reload fixes it.
        </p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary">
          Reload
        </button>
      </div>
    );
  }
}
