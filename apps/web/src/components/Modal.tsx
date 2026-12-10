'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * A panel that slides in from the right edge, full height, over a dimmed backdrop (full width on
 * phones). It is mounted on the page body, so no parent layout can move it. Escape or a click
 * outside closes it.
 */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (!mounted) return null;
  return createPortal(
    <div className="modal-backdrop fixed inset-0 z-[100] flex justify-end bg-slate-900/50" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className="modal-card h-full w-full overflow-y-auto bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-l-2xl sm:p-6"
      >
        <div className="sticky -top-5 z-10 -mx-5 -mt-5 mb-4 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
