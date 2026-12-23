import { Component } from "react";

/**
 * FIX: Global React Error Boundary.
 * Catches unhandled render errors in the component tree and shows a
 * friendly fallback UI instead of crashing the entire app.
 *
 * Usage: Wrap <App /> or any subtree inside <ErrorBoundary>
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // In production wire this to a logging service (Sentry, etc.)
    console.error("[ErrorBoundary] Uncaught error:", error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="iq-centered-page"
          role="alert"
          aria-live="assertive"
        >
          <div className="iq-empty-box text-center p-5">
            <div className="iq-empty-code mb-3" style={{ fontSize: "3rem" }}>
              ⚠️
            </div>
            <h1 className="h3 mb-2">Something went wrong</h1>
            <p className="text-secondary small mb-4">
              An unexpected error occurred. Please try refreshing the page.
            </p>
            <div className="d-flex gap-2 justify-content-center">
              <button
                className="iq-btn iq-btn-primary"
                onClick={this.handleReset}
              >
                Try Again
              </button>
              <button
                className="iq-btn iq-btn-outline"
                onClick={() => window.location.reload()}
              >
                Refresh Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
