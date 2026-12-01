import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        error instanceof Error
          ? error.message
          : 'An unexpected rendering error occurred.',
    };
  }

  override componentDidCatch(_error: unknown) {
    // Captured cleanly by boundary state so UI never blanks out
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 p-6 text-center"
        >
          <AlertTriangle className="mb-2 h-6 w-6 text-rose-600" />
          <h3 className="text-sm font-bold text-slate-900">
            {this.props.title || 'View encountered an error'}
          </h3>
          <p className="mt-1 max-w-md font-mono text-xs text-rose-700">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Recover View
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
