import React, { useEffect, useId, useRef } from 'react';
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

// Global stack of active sheet close callbacks so Android Back / popstate always closes the topmost sheet first
const activeSheetCloseStack: Array<() => void> = [];

export function closeTopmostBottomSheet(): boolean {
  const top = activeSheetCloseStack[activeSheetCloseStack.length - 1];
  if (top) {
    top();
    return true;
  }
  return false;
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
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Register on topmost-sheet stack, push history sentinel for Android Back, lock background scroll, and restore focus
  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const closeHandler = () => onCloseRef.current();
    activeSheetCloseStack.push(closeHandler);

    // Push a lightweight history entry so Android gesture Back closes this sheet instead of exiting the app
    let pushedHistory = false;
    try {
      window.history.pushState({ pet411Sheet: true }, '');
      pushedHistory = true;
    } catch {
      // ignore restricted history environments
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    // Move screen-reader / keyboard focus smoothly into the sheet container
    requestAnimationFrame(() => {
      dialogRef.current?.focus({ preventScroll: true });
    });

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      const idx = activeSheetCloseStack.lastIndexOf(closeHandler);
      if (idx !== -1) {
        activeSheetCloseStack.splice(idx, 1);
      }
      if (pushedHistory && window.history.state?.pet411Sheet) {
        // Keep history clean if closed via button rather than Back gesture
        try {
          window.history.replaceState({}, '');
        } catch {
          // ignore
        }
      }
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/75 backdrop-blur-xs p-0 lg:p-6 px-safe"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`pet411-dark-sheet w-full ${maxWidthClass} max-h-[92dvh] bg-[#111111] text-white rounded-t-3xl lg:rounded-3xl shadow-2xl border-2 border-[#FACC15]/75 flex flex-col overflow-hidden focus:outline-none`}
      >
        {/* Mobile drag handle */}
        <div className="lg:hidden flex justify-center pt-3 pb-1 shrink-0" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full bg-[#FACC15]/60" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-4 px-5 pt-3 lg:pt-5 pb-4 border-b border-white/12 shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-extrabold text-white leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-white/75 mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-h-[48px] min-w-[48px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-white/80 hover:bg-white/12 hover:text-[#FACC15] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {children}
        </div>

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
