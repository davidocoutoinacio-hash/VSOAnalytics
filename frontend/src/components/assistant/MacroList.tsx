"use client";

import { useState } from "react";
import { Check, ChevronRight, Copy, Tag } from "lucide-react";

import { cn } from "@/lib/cn";

function uniqueMacros(macros: string[]): string[] {
  return Array.from(
    new Set(
      macros
        .flatMap((m) => m.split(/\s*,\s*/))
        .map((m) => m.trim())
        .filter(Boolean)
    )
  );
}

function MacroChip({ macro }: { macro: string }) {
  const [copied, setCopied] = useState(false);
  const parts = macro.split("::").map((p) => p.trim()).filter(Boolean);

  const copy = () => {
    navigator.clipboard.writeText(macro).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="flex items-start justify-between gap-2 bg-brand-primary-lighter border border-brand-primary-light rounded-xl px-3 py-2 group">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 flex-1 min-w-0">
        {parts.map((part, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="w-2.5 h-2.5 text-brand-primary-light shrink-0" />}
            <span className={cn("text-[11px] leading-snug", i === 0 ? "font-bold text-brand-primary-dark" : "font-medium text-brand")}>
              {part}
            </span>
          </span>
        ))}
      </div>

      <button
        onClick={copy}
        title="Copiar macro"
        className="shrink-0 mt-0.5 text-brand-primary-light hover:text-brand transition-colors opacity-0 group-hover:opacity-100"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

export function MacroList({ macros }: { macros: string[] }) {
  const list = uniqueMacros(macros);
  if (!list.length) return null;

  return (
    <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
        <Tag className="w-3 h-3" /> Macro{list.length > 1 ? "s" : ""} sugerida{list.length > 1 ? "s" : ""}
      </p>
      {list.map((macro) => (
        <MacroChip key={macro} macro={macro} />
      ))}
    </div>
  );
}
