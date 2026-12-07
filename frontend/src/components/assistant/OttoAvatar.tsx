"use client";

import { useAssistantBranding } from "@/lib/branding/AssistantBrandingProvider";

export function OttoAvatar({ size = 28, showOnline = false }: { size?: number; showOnline?: boolean }) {
  const branding = useAssistantBranding();
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <img
        src={branding.logo_url || "/logo-sandrinho.png"}
        alt={`${branding.assistant_name} — Assistente`}
        style={{ width: size, height: size }}
        className="object-cover scale-110 rounded-full"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = "none";
          (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
        }}
      />
      <svg viewBox="0 0 36 36" width={size} height={size} fill="none" className="shrink-0 hidden absolute">
        <circle cx="18" cy="16" r="10" fill="white" />
        <circle cx="14.5" cy="14.5" r="2" fill="#CC785C" />
        <circle cx="21.5" cy="14.5" r="2" fill="#CC785C" />
        <circle cx="15.3" cy="13.8" r="0.6" fill="white" />
        <circle cx="22.3" cy="13.8" r="0.6" fill="white" />
        <path d="M14 19 Q18 23 22 19" stroke="#CC785C" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <path d="M8 14 Q10 6 18 6 Q26 6 28 14" fill="#CC785C" />
        <circle cx="8" cy="16" r="2" fill="white" stroke="#E0E0E0" strokeWidth="1" />
        <circle cx="28" cy="16" r="2" fill="white" stroke="#E0E0E0" strokeWidth="1" />
      </svg>
      {showOnline && (
        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-white shadow-sm" />
      )}
    </div>
  );
}
