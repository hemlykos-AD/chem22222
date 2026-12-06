import { AlertTriangle, RotateCcw } from "lucide-react";
import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="surface permission-denied-card" role="alert">
          <span className="feature-icon amber">
            <AlertTriangle size={22} />
          </span>
          <div>
            <h1>{this.props.fallbackTitle || "Something went wrong"}</h1>
            <p>
              An unexpected error interrupted this view. Your academic data is safe — try reloading
              the section or returning to the dashboard.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="button primary" onClick={this.handleReset}>
              <RotateCcw size={15} />
              <span>Try again</span>
            </button>
            <a href="/" className="button secondary">
              Return to dashboard
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
