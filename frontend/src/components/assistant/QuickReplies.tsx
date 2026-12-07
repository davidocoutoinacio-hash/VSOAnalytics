"use client";

import { useRef, useState } from "react";

import type { QuickReplyOption } from "@/lib/parseQuickReplies";

export function QuickReplies({
  options,
  onSelect,
}: {
  options: QuickReplyOption[];
  onSelect: (text: string) => void;
}) {
  const [used, setUsed] = useState(false);
  const clickedRef = useRef(false);

  if (used || options.length === 0) return null;

  function handleClick(opt: QuickReplyOption) {
    if (clickedRef.current) return;
    clickedRef.current = true;
    setUsed(true);
    onSelect(`${opt.number} - ${opt.label}`);
  }

  return (
    <div className="flex flex-wrap gap-2 mt-1.5">
      {options.map((opt, index) => (
        <button
          type="button"
          key={`${opt.number}-${index}`}
          onClick={() => handleClick(opt)}
          className="px-3 py-1.5 rounded-full text-sm font-medium border border-brand-primary/30 text-brand-primary bg-brand-surface hover:bg-brand-primary-lighter hover:border-brand-primary/50 active:scale-95 transition-all"
        >
          {opt.number} - {opt.label}
        </button>
      ))}
    </div>
  );
}
