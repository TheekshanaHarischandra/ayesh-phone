import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, ChevronDown, ChevronUp, ShieldAlert, ArrowLeft } from 'lucide-react';

interface Props {
  children: ReactNode;
  moduleName?: string;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    console.error(`[Ahesh POS ErrorBoundary] Error in module "${this.props.moduleName || 'Component'}":`, error, errorInfo);
  }

  handleRetry = () => {
    if (this.props.onReset) {
      this.props.onReset();
    }
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const moduleTitle = this.props.moduleName
        ? this.props.moduleName.charAt(0).toUpperCase() + this.props.moduleName.slice(1)
        : 'Module';

      return (
        <div className="flex-1 flex items-center justify-center p-6 bg-slate-100 min-h-0 select-none">
          <div className="max-w-xl w-full bg-white rounded-2xl border border-rose-200 shadow-xl p-6 text-slate-800 animate-in fade-in">
            {/* Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-rose-100">
              <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  {moduleTitle} Encountered an Issue
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  An error occurred in this section, but the rest of your POS system is running normally.
                </p>
              </div>
            </div>

            {/* Explanation box */}
            <div className="mt-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5 text-slate-800">
                <ShieldAlert className="w-4 h-4 text-brand-600 shrink-0" />
                <span>Isolated Error Protection Active</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600">
                Your database, customer data, inventory, and other shop tabs (Selling, Repairs, etc.) are safe and unaffected. You can try refreshing this section or navigate to another tab from the sidebar.
              </p>
            </div>

            {/* Actions */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="flex items-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-600/20 transition-all active:scale-95 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload {moduleTitle} Section</span>
              </button>

              <button
                type="button"
                onClick={() => this.setState({ showDetails: !this.state.showDetails })}
                className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 font-semibold transition-colors"
              >
                <span>Technical Info</span>
                {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Expandable Technical Details */}
            {this.state.showDetails && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <div className="text-[11px] font-mono text-rose-700 bg-rose-50/70 p-3 rounded-lg border border-rose-200 overflow-x-auto max-h-40 overflow-y-auto whitespace-pre-wrap">
                  <strong>Error:</strong> {this.state.error?.toString() || 'Unknown error'}
                  {this.state.errorInfo?.componentStack && (
                    <div className="mt-2 text-[10px] text-slate-600">
                      <strong>Component Stack:</strong>
                      {this.state.errorInfo.componentStack}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
