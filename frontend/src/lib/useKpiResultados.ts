"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { backendFetch } from "./api";
import { cycleByOffset, cycleRange, formatDateRangeLabel } from "./cycle";
import type { IndicatorFull, MonthlyResponse, StatusResponse, TierConfig } from "./types";

export interface UseKpiResultadosResult {
  loading: boolean;
  error: string | null;
  status: StatusResponse | null;
  results: IndicatorFull[];
  tiersByIndicator: Record<number, TierConfig[]>;
  cycleLabel: string;
  cached: boolean;
  refresh: () => void;
}

/** Shared fetch hook for the Atualizado/Month/Day views -- generalizes the sibling project's
 * useKpiResultados.ts, including its stale-response guard (here: a monotonically increasing
 * request id ref) so an out-of-order response from a slow request can't clobber a newer one. */
export function useKpiResultados(offset: number, attributeId?: string): UseKpiResultadosResult {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [results, setResults] = useState<IndicatorFull[]>([]);
  const [tiersByIndicator, setTiersByIndicator] = useState<Record<number, TierConfig[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const [cycleLabel, setCycleLabel] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  const latestRequestId = useRef(0);
  const statusRef = useRef<StatusResponse | null>(null);

  const load = useCallback(async () => {
    const requestId = ++latestRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const statusData = statusRef.current ?? (await backendFetch<StatusResponse>("/results/status"));
      if (requestId !== latestRequestId.current) return;
      statusRef.current = statusData;
      setStatus(statusData);

      const { year, month } = cycleByOffset(statusData.closing_day, offset);
      const { start, end } = cycleRange(statusData.closing_day, year, month);
      setCycleLabel(formatDateRangeLabel(start, end));

      const params = new URLSearchParams({ year: String(year), month: String(month), show_days: "true" });
      if (attributeId && attributeId !== "-1") params.set("attribute_id", attributeId);
      if (refreshToken > 0) params.set("refresh", "true");

      const monthly = await backendFetch<MonthlyResponse>(`/results/monthly?${params.toString()}`);
      if (requestId !== latestRequestId.current) return;

      setResults(monthly.data.results);
      setCached(monthly._cached);

      const uniqueIndicatorIds = Array.from(new Set(monthly.data.results.map((r) => r.indicator._id)));
      const coinsId = statusData.coins_indicator_id;
      const idsToFetch = coinsId ? Array.from(new Set([...uniqueIndicatorIds, coinsId])) : uniqueIndicatorIds;

      const tiersEntries = await Promise.all(
        idsToFetch.map(async (id) => [id, await backendFetch<TierConfig[]>(`/indicators/${id}/tiers`)] as const)
      );
      if (requestId !== latestRequestId.current) return;
      setTiersByIndicator(Object.fromEntries(tiersEntries));
    } catch (err) {
      if (requestId === latestRequestId.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (requestId === latestRequestId.current) setLoading(false);
    }
  }, [offset, attributeId, refreshToken]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    loading,
    error,
    status,
    results,
    tiersByIndicator,
    cycleLabel,
    cached,
    refresh: () => setRefreshToken((t) => t + 1),
  };
}
