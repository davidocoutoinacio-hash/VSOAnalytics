"use client";

import type { ReactNode } from "react";

export function OverlayPanel({
  title,
  onClose,
  children,
  footer,
  headerExtra,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  headerExtra?: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="drawer-backdrop absolute inset-0 bg-ink/20" onClick={onClose} />
      <div className="drawer-panel relative w-full max-w-sm bg-surface h-full shadow-xl flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-mist">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="icon-hover text-muted hover:text-ink text-lg leading-none"
          >
            ✕
          </button>
        </div>
        {headerExtra && <div className="px-5 pt-4">{headerExtra}</div>}
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="p-5 border-t border-mist">{footer}</div>}
      </div>
    </div>
  );
}
