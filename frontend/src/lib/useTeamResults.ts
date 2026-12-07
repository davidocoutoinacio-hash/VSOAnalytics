"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { backendFetch } from "./api";
import { cycleByOffset, cycleRange, formatDateRangeLabel } from "./cycle";
import type { StatusResponse, TeamResultsResponse, TierConfig } from "./types";

export interface UseTeamResultsResult {
  loading: boolean;
  error: string | null;
  status: StatusResponse | null;
  data: TeamResultsResponse | null;
  tiersByIndicator: Record<number, TierConfig[]>;
  cycleLabel: string;
  refresh: () => void;
}

export function useTeamResults(offset: number): UseTeamResultsResult {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [data, setData] = useState<TeamResultsResponse | null>(null);
  const [tiersByIndicator, setTiersByIndicator] = useState<Record<number, TierConfig[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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

      const params = new URLSearchParams({ year: String(year), month: String(month) });
      const resultsData = await backendFetch<TeamResultsResponse>(`/team/results?${params.toString()}`);
      if (requestId !== latestRequestId.current) return;
      setData(resultsData);

      const tiersEntries = await Promise.all(
        resultsData.indicators.map(
          async (ind) => [ind.id, await backendFetch<TierConfig[]>(`/indicators/${ind.id}/tiers`)] as const
        )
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
    // refreshToken isn't read above -- it's a dependency purely to force `load`'s identity to
    // change (and thus the effect below to re-run) when `refresh()` is called.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offset, refreshToken]);

  useEffect(() => {
    load();
  }, [load]);

  return { loading, error, status, data, tiersByIndicator, cycleLabel, refresh: () => setRefreshToken((t) => t + 1) };
}
