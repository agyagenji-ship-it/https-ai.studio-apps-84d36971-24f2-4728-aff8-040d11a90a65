import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while displaying OpenSpin.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) message = parsed.error;
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('OpenSpin boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B0D10] px-6 text-[#F4F5F7]">
          <div className="w-full max-w-md rounded-2xl border border-[#232830] bg-[#13161B] p-8">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F5F7]">
              Playback view interrupted
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#9BA4B2]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#F06449] px-4 py-2.5 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-[#F27860] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F06449]"
            >
              <RefreshCw className="h-4 w-4" />
              Reload OpenSpin
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
