import { GiCrown, GiCutDiamond, GiMetalBar, GiOre, GiShield } from "react-icons/gi";

export function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

export function CoinIcon({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 15.5c.5.7 1.4 1 2.5 1 1.7 0 2.8-.8 2.8-2s-1-1.6-2.8-1.9c-1.7-.3-2.5-.8-2.5-1.9 0-1.1 1-1.8 2.5-1.8 1 0 1.9.3 2.4 1" />
      <path d="M12 7v10" />
    </svg>
  );
}

export function BellIcon({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
      <path d="M6 8a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function ChatIcon({ className }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
    </svg>
  );
}

export function ChevronLeftIcon({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className}>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

export function SortIcon({ className }: { className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className}>
      <path d="M8 3v18M4 7l4-4 4 4M16 21V3M12 17l4 4 4-4" />
    </svg>
  );
}

export function TargetIcon({ className }: { className?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.5" fill="currentColor" />
    </svg>
  );
}

/** Tier badge glyphs, sourced from react-icons' Game Icons set (react-icons/gi) instead of
 * hand-drawn paths -- one distinct, professionally-drawn icon per metal, rising in "prestige"
 * from Bronze to Diamante: GiOre (raw rock/mineral) -> GiMetalBar (ingot) -> GiCrown -> GiCutDiamond.
 * Matched by tier label; `tiers` are tenant-configurable, so an unrecognized label (a tenant using
 * its own naming) falls back to GiShield. */
export function TierIcon({ shape, className }: { shape: string; className?: string }) {
  const s = shape.toLowerCase();
  if (s.includes("bronze") || s.includes("rock") || s.includes("rocha")) {
    return <GiOre size={14} className={className} />;
  }
  if (s.includes("prata") || s.includes("silver")) {
    return <GiMetalBar size={14} className={className} />;
  }
  if (s.includes("ouro") || s.includes("dourado") || s.includes("gold")) {
    return <GiCrown size={14} className={className} />;
  }
  if (s.includes("diamante") || s.includes("diamond")) {
    return <GiCutDiamond size={14} className={className} />;
  }
  return <GiShield size={14} className={className} />;
}
