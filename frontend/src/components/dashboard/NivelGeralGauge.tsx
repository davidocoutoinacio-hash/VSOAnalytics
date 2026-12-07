"use client";

import { CoinIcon, TierIcon } from "@/components/icons";
import type { TierConfig } from "@/lib/types";
import { levelMessage, nextBetterTier, tierFromPct } from "@/lib/tiers";
import { useAnimatedNumber } from "@/lib/useAnimatedNumber";

/** Own geometry, not a copy of any reference UI: ring starts at 12 o'clock and sweeps clockwise by
 * the earned fraction, the current-tier badge rides the arc's leading edge, and a ghost marker
 * sits at the next tier's hit_min threshold position on the ring. The fill animates in on mount
 * (and whenever `pct` changes) instead of snapping straight to its final position. */
const VIEWBOX_SIZE = 220;
const CENTER = 110;
const RADIUS = 88;
const STROKE = 14;

function pointAtAngle(deg: number, radius = RADIUS): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: CENTER + radius * Math.sin(rad), y: CENTER - radius * Math.cos(rad) };
}

export interface NivelGeralGaugeProps {
  pct: number; // 0..1
  tiers: TierConfig[];
  initial?: string;
  avatarUrl?: string | null;
  totalEarned: number;
  totalMax: number;
}

export function NivelGeralGauge({ pct, tiers, initial, avatarUrl, totalEarned, totalMax }: NivelGeralGaugeProps) {
  // Tier lookup uses the real, unclamped pct -- tiers like Diamante can require hit >=150%, and
  // clamping here would make them unreachable. Only the ring's visual sweep clamps to a full lap.
  const pctPoints = Math.max(pct, 0) * 100;
  const fraction = Math.min(Math.max(pct, 0), 1);
  const currentTier = tierFromPct(pctPoints, tiers);
  const nextTier = currentTier ? nextBetterTier(currentTier, tiers) : null;
  const message = levelMessage(currentTier);
  const currentColor = currentTier?.color_hex ?? "#9ca3af";

  const animatedFraction = useAnimatedNumber(fraction, 900, 0);
  const animatedEarned = useAnimatedNumber(totalEarned, 900, 0);

  const sweepDeg = animatedFraction >= 0.9999 ? 359.99 : animatedFraction * 360;
  const arcEndPoint = pointAtAngle(sweepDeg);
  const largeArc = sweepDeg > 180 ? 1 : 0;

  const nextTierDeg = nextTier ? Math.min((nextTier.hit_min / 100) * 360, 359.99) : null;
  const nextTierPoint = nextTierDeg !== null ? pointAtAngle(nextTierDeg) : null;

  return (
    <div className="rounded-2xl border border-mist bg-surface p-8 flex flex-col items-center animate-fade-in">
      <span className="text-xs uppercase tracking-widest text-info font-medium self-start mb-4">Nível geral</span>

      <svg viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`} width={180} height={180}>
        <defs>
          <radialGradient id="badgeGloss" cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <clipPath id="avatarClip">
            <circle cx={CENTER} cy={CENTER} r={RADIUS - 24} />
          </clipPath>
        </defs>

        <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="#e6e6e4" strokeWidth={STROKE} />

        {animatedFraction > 0.001 && (
          <path
            d={`M ${CENTER} ${CENTER - RADIUS} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${arcEndPoint.x} ${arcEndPoint.y}`}
            fill="none"
            stroke={currentColor}
            strokeWidth={STROKE}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 5px ${currentColor}aa)` }}
          />
        )}

        <circle cx={CENTER} cy={CENTER} r={RADIUS - 24} fill="#f2f2f0" />
        {avatarUrl ? (
          <image
            href={avatarUrl}
            x={CENTER - (RADIUS - 24)}
            y={CENTER - (RADIUS - 24)}
            width={(RADIUS - 24) * 2}
            height={(RADIUS - 24) * 2}
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#avatarClip)"
          />
        ) : (
          <text
            x={CENTER}
            y={CENTER}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={32}
            fontWeight={500}
            fill="#9a9a97"
          >
            {initial ?? ""}
          </text>
        )}

        {nextTierPoint && nextTier && (
          <g transform={`translate(${nextTierPoint.x}, ${nextTierPoint.y})`}>
            <circle r={13} fill="#ffffff" stroke="#dcdcda" strokeWidth={1.5} />
            <g transform="translate(-6,-6)" color="#b8b8b5">
              <TierIcon shape={nextTier.label} />
            </g>
          </g>
        )}

        {currentTier && (
          <g transform={`translate(${arcEndPoint.x}, ${arcEndPoint.y})`}>
            <g className="gauge-badge-pulse" style={{ filter: `drop-shadow(0 2px 4px ${currentColor}cc)` }}>
              <circle r={16} fill={currentColor} />
              <circle r={16} fill="url(#badgeGloss)" />
              <g transform="translate(-7,-7)" color="white">
                <TierIcon shape={currentTier.label} />
              </g>
            </g>
          </g>
        )}
      </svg>

      <div className="flex items-center gap-1.5 text-ink mt-1">
        <CoinIcon className="text-brand" />
        <span className="text-2xl font-medium font-data">{Math.round(animatedEarned)}</span>
      </div>
      <p className="text-xs text-muted mt-0.5">Ganho máximo: {Math.round(totalMax)}</p>

      {currentTier && (
        <p className="font-display text-2xl font-bold mt-3" style={{ color: currentColor }}>
          Mandou bem!
        </p>
      )}
      {message && <p className="text-sm text-muted mt-0.5 text-center max-w-[220px]">{message}</p>}
    </div>
  );
}
