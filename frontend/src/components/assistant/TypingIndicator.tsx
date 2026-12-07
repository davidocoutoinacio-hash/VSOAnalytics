"use client";

import { OttoAvatar } from "./OttoAvatar";

export function TypingIndicator() {
  return (
    <div className="flex items-end gap-2.5 animate-slide-in-left">
      <div className="w-9 h-9 rounded-full flex items-center justify-center overflow-hidden bg-gradient-brand shrink-0 mb-5 shadow-md">
        <OttoAvatar size={26} showOnline />
      </div>
      <div className="bg-white border border-slate-200 rounded-[20px] rounded-bl-md px-4 py-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.06)]">
        <div className="flex items-center gap-2 py-0.5 px-1">
          {[0, 160, 320].map((d) => (
            <span
              key={d}
              className="block w-2.5 h-2.5 rounded-full bg-brand"
              style={{
                animation: "dotBounce 1.4s ease-in-out infinite",
                animationDelay: `${d}ms`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
