"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CycleNavigator } from "@/components/dashboard/CycleNavigator";
import { IndicatorRow } from "@/components/dashboard/IndicatorRow";
import { NivelGeralGauge } from "@/components/dashboard/NivelGeralGauge";
import { SortIcon } from "@/components/icons";
import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import { useKpiResultados } from "@/lib/useKpiResultados";
import type { Product, TipData } from "@/lib/types";

function TeaserCard({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="hover-lift rounded-2xl border border-mist bg-surface p-5 flex flex-col hover:border-brand/40 transition-colors"
    >
      <span className="text-xs uppercase tracking-widest text-info font-semibold mb-3">{title}</span>
      {children}
    </Link>
  );
}

export default function AtualizadoPage() {
  const [offset, setOffset] = useState(0);
  const { loading, error, status, results, tiersByIndicator, cycleLabel } = useKpiResultados(offset);
  const [featuredProduct, setFeaturedProduct] = useState<Product | null>(null);
  const [latestTip, setLatestTip] = useState<TipData | null>(null);

  useEffect(() => {
    backendFetch<Product[]>("/market/products").then((products) => setFeaturedProduct(products[0] ?? null));
    backendFetch<TipData[]>("/tips").then((tips) => setLatestTip(tips[0] ?? null));
  }, []);

  const totalEarned = results.reduce((sum, r) => sum + r.earned, 0);
  const totalMax = results.reduce((sum, r) => sum + r.maxToEarn, 0);
  const pct = totalMax > 0 ? totalEarned / totalMax : 0;
  const coinsTiers = status?.coins_indicator_id ? tiersByIndicator[status.coins_indicator_id] ?? [] : [];

  return (
    <div>
      <DashboardHeader
        userName={status?.name ?? ""}
        rightSlot={<CycleNavigator label={cycleLabel} offset={offset} onOffsetChange={setOffset} />}
      />

      {error && <p className="text-red-600 text-sm">{error}</p>}
      {loading && <SkeletonLines />}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start mb-8">
            <div className="rounded-2xl border border-mist bg-surface px-6 py-2">
              <div className="grid grid-cols-[auto_1fr_auto_auto] gap-4 py-3 border-b border-mist text-xs uppercase tracking-widest text-info font-semibold">
                <span className="w-9" />
                <span className="flex items-center gap-1">
                  Indicador <SortIcon />
                </span>
                <span />
                <span className="text-right pr-1">Resultado&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Moedas</span>
              </div>

              {results.length === 0 && <p className="text-sm text-muted py-6">Sem dados para este ciclo.</p>}
              {results.map((r, i) => (
                <div key={r.indicator._id} className="stagger-in" style={{ "--stagger-index": i } as React.CSSProperties}>
                  <IndicatorRow item={r} tiers={tiersByIndicator[r.indicator._id] ?? []} />
                </div>
              ))}

              {results.length > 0 && (
                <Link href="/dashboard/month" className="inline-block py-4 text-sm text-brand underline underline-offset-2">
                  Todos os resultados
                </Link>
              )}
            </div>

            {coinsTiers.length > 0 && (
              <NivelGeralGauge
                pct={pct}
                tiers={coinsTiers}
                initial={status?.name?.[0]}
                avatarUrl={status?.avatar_url}
                totalEarned={totalEarned}
                totalMax={totalMax}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <TeaserCard title="Recompensas" href="/dashboard/market">
              {featuredProduct ? (
                <p className="text-sm">{featuredProduct.name}</p>
              ) : (
                <p className="text-sm text-muted">Nenhum produto em destaque no momento.</p>
              )}
            </TeaserCard>

            <TeaserCard title="Campanhas" href="/dashboard/market">
              <p className="text-sm text-muted">Não há campanhas ativas no momento</p>
            </TeaserCard>

            <TeaserCard title="Dicas" href="/dashboard/tips">
              {latestTip ? (
                <p className="text-sm">{latestTip.title}</p>
              ) : (
                <p className="text-sm text-muted">
                  Não temos nenhuma dica para você, seja o primeiro a compartilhar uma dica com seus colegas.
                </p>
              )}
            </TeaserCard>

            <TeaserCard title="Anjo da Guarda" href="/dashboard/angel-friend">
              <p className="text-sm text-muted">Você já ouviu falar sobre o Anjo da Guarda? Descubra o que é:</p>
            </TeaserCard>
          </div>
        </>
      )}
    </div>
  );
}
