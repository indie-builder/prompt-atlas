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
          <h1 className="error-boundary-title">{isEn ? "Something went wrong" : "页面渲染出错"}</h1>
          <p className="error-boundary-copy">
            {isEn ? "Could not render this page." : "无法正常显示当前页面。"}
          </p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            {isEn ? "Reload" : "刷新页面"}
          </button>
        </div>
      </div>
    );
  }
}
