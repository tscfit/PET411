import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'lg:max-w-lg',
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/75 backdrop-blur-xs p-0 lg:p-6 px-safe"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`pet411-dark-sheet w-full ${maxWidthClass} max-h-[92dvh] bg-[#111111] text-white rounded-t-3xl lg:rounded-3xl shadow-2xl border-2 border-[#FACC15]/75 flex flex-col overflow-hidden`}
      >
        {/* Mobile drag handle */}
        <div className="lg:hidden flex justify-center pt-3 pb-1 shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#FACC15]/60" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-4 px-5 pt-3 lg:pt-5 pb-4 border-b border-white/12 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-white leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-white/70 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-white/75 hover:bg-white/12 hover:text-[#FACC15] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">{children}</div>

        {/* Sticky Footer */}
        {footer && (
          <div className="px-5 py-4 pb-safe border-t border-white/12 bg-[#111111] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
