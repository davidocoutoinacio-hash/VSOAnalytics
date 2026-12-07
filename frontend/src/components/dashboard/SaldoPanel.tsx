"use client";

import { useEffect, useState } from "react";

import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { LedgerData } from "@/lib/types";
import { OverlayPanel } from "./OverlayPanel";

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function SaldoPanel({ onClose }: { onClose: () => void }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [data, setData] = useState<LedgerData | null>(null);

  useEffect(() => {
    backendFetch<LedgerData>(`/wallet/ledger?year=${year}&month=${month}`).then(setData);
  }, [year, month]);

  return (
    <OverlayPanel
      title="Saldo"
      onClose={onClose}
      headerExtra={
        <div className="flex flex-col gap-1 text-sm">
          <label className="text-xs text-muted uppercase tracking-wide">Mês</label>
          <select
            value={`${year}-${month}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split("-").map(Number);
              setYear(y);
              setMonth(m);
            }}
            className="border border-mist rounded-md px-3 py-2 bg-surface"
          >
            {Array.from({ length: 12 }, (_, i) => {
              const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
              return (
                <option key={i} value={`${d.getFullYear()}-${d.getMonth() + 1}`}>
                  {MONTH_NAMES[d.getMonth()]} {d.getFullYear()}
                </option>
              );
            })}
          </select>
        </div>
      }
      footer={
        data && (
          <div className="text-center">
            <p className="text-xs text-muted uppercase tracking-wide">Saldo disponível em Moedas</p>
            <p className="font-data text-2xl font-medium text-brand mt-1">{data.saldo_disponivel}</p>
          </div>
        )
      }
    >
      {!data && <SkeletonLines count={4} />}
      {data && (
        <div className="flex flex-col">
          <div className="flex justify-between text-sm py-2 border-b border-mist">
            <span>Saldo inicial</span>
            <span className="font-data">{data.saldo_inicial}</span>
          </div>
          {data.entries.length === 0 && <p className="text-sm text-muted py-4">Sem movimentações neste mês.</p>}
          {data.entries.map((e, i) => (
            <div key={i} className="flex justify-between text-sm py-2.5 border-b border-mist">
              <span className="text-ink">{e.description}</span>
              <span className={`font-data ${e.amount < 0 ? "text-red-600" : "text-brand"}`}>
                {e.amount > 0 ? "+" : ""}
                {e.amount}
              </span>
            </div>
          ))}
        </div>
      )}
    </OverlayPanel>
  );
}
