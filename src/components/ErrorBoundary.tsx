import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  isQuota: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuota: false };
  }

  static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'An unexpected error occurred.';
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed?.error) {
        friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'op'} ${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }
    const isQuota = friendly.toLowerCase().includes('quota exceeded');
    return { hasError: true, message: friendly, isQuota };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F8F5] text-[#131F19]">
          <div className="w-full max-w-md bg-white border border-black/10 rounded-3xl p-6 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-800 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold tracking-tight mb-2">
              {this.state.isQuota ? 'Daily Cloud Limit Reached' : 'Something Interrupted PET411'}
            </h1>
            <p className="text-sm text-[#4E5F56] leading-relaxed mb-4">
              {this.state.isQuota
                ? 'Your Firebase free-tier daily quota was reached. Quotas reset at midnight Pacific time.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#2D6A4F] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#21513C] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload PET411
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
