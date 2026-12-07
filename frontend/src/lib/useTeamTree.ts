"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { backendFetch } from "./api";
import { cycleByOffset, cycleRange, formatDateRangeLabel } from "./cycle";
import type { AttributeOption, IndicatorConfig, StatusResponse, TeamTreeResponse, TierConfig } from "./types";

export interface UseTeamTreeResult {
  loading: boolean;
  error: string | null;
  status: StatusResponse | null;
  indicators: IndicatorConfig[];
  attributes: AttributeOption[];
  indicatorId: number | null;
  setIndicatorId: (id: number) => void;
  attributeId: string;
  setAttributeId: (id: string) => void;
  tree: TeamTreeResponse | null;
  tiers: TierConfig[];
  cycleLabel: string;
  refresh: () => void;
}

/** Fetch hook for the "Minha Equipe" tree view. Mirrors useKpiResultados.ts's stale-response
 * guard (monotonic request id) so a slow out-of-order response can't clobber a newer one. */
export function useTeamTree(offset: number): UseTeamTreeResult {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [indicators, setIndicators] = useState<IndicatorConfig[]>([]);
  const [attributes, setAttributes] = useState<AttributeOption[]>([]);
  const [indicatorId, setIndicatorIdState] = useState<number | null>(null);
  const [attributeId, setAttributeId] = useState("-1");
  const [tree, setTree] = useState<TeamTreeResponse | null>(null);
  const [tiers, setTiers] = useState<TierConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cycleLabel, setCycleLabel] = useState("");
  const [refreshToken, setRefreshToken] = useState(0);

  const latestRequestId = useRef(0);
  const statusRef = useRef<StatusResponse | null>(null);
  const indicatorsRef = useRef<IndicatorConfig[] | null>(null);
  const attributesRef = useRef<AttributeOption[] | null>(null);

  const load = useCallback(async () => {
    const requestId = ++latestRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const statusData = statusRef.current ?? (await backendFetch<StatusResponse>("/results/status"));
      if (requestId !== latestRequestId.current) return;
      statusRef.current = statusData;
      setStatus(statusData);

      const indicatorsData = indicatorsRef.current ?? (await backendFetch<IndicatorConfig[]>("/indicators"));
      if (requestId !== latestRequestId.current) return;
      indicatorsRef.current = indicatorsData;
      setIndicators(indicatorsData);

      const attributesData =
        attributesRef.current ?? (await backendFetch<{ primaryAttributes: AttributeOption[] }>("/results/attributes")).primaryAttributes;
      if (requestId !== latestRequestId.current) return;
      attributesRef.current = attributesData;
      setAttributes(attributesData);

      const { year, month } = cycleByOffset(statusData.closing_day, offset);
      const { start, end } = cycleRange(statusData.closing_day, year, month);
      setCycleLabel(formatDateRangeLabel(start, end));

      const params = new URLSearchParams({ year: String(year), month: String(month) });
      if (indicatorId != null) params.set("indicator_id", String(indicatorId));
      if (attributeId !== "-1") params.set("attribute_id", attributeId);

      const treeData = await backendFetch<TeamTreeResponse>(`/team/tree?${params.toString()}`);
      if (requestId !== latestRequestId.current) return;
      setTree(treeData);
      if (indicatorId == null && treeData.indicator_id != null) setIndicatorIdState(treeData.indicator_id);

      const effectiveIndicatorId = indicatorId ?? treeData.indicator_id;
      if (effectiveIndicatorId != null) {
        const tiersData = await backendFetch<TierConfig[]>(`/indicators/${effectiveIndicatorId}/tiers`);
        if (requestId !== latestRequestId.current) return;
        setTiers(tiersData);
      } else {
        setTiers([]);
      }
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
  }, [offset, indicatorId, attributeId, refreshToken]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    loading,
    error,
    status,
    indicators,
    attributes,
    indicatorId,
    setIndicatorId: setIndicatorIdState,
    attributeId,
    setAttributeId,
    tree,
    tiers,
    cycleLabel,
    refresh: () => setRefreshToken((t) => t + 1),
  };
}
