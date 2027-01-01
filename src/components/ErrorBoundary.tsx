import { Component, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn = typeof document === "undefined" || document.documentElement.dataset.lang !== "zh";

    return (
      <div className="error-boundary-shell" role="alert">
        <div className="error-boundary-card">
          <h1 className="error-boundary-title">
            {isEn ? "Something went wrong" : "页面出现了一点意外"}
          </h1>
          <p className="error-boundary-copy">
            {isEn
              ? "An unexpected error occurred while rendering Prompt Atlas. Reload the page to recover."
              : "渲染提示词图谱时遇到意外错误，请刷新页面恢复。"}
          </p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            {isEn ? "Reload" : "刷新页面"}
          </button>
        </div>
      </div>
    );
  }
}
