"use client";

import { CoinIcon } from "@/components/icons";
import { OverlayPanel } from "@/components/dashboard/OverlayPanel";
import type { Product } from "@/lib/types";

export interface CartLine {
  product: Product;
  quantity: number;
}

export function CartPanel({
  lines,
  onClose,
  onRemove,
  onCheckout,
  checkingOut,
  error,
}: {
  lines: CartLine[];
  onClose: () => void;
  onRemove: (productId: string) => void;
  onCheckout: () => void;
  checkingOut: boolean;
  error: string | null;
}) {
  const total = lines.reduce((sum, l) => sum + l.product.price_coins * l.quantity, 0);

  return (
    <OverlayPanel
      title="Minha sacola"
      onClose={onClose}
      footer={
        lines.length > 0 ? (
          <div className="flex flex-col gap-3">
            <div className="flex justify-between text-sm font-medium">
              <span>Total</span>
              <span className="flex items-center gap-1 font-data">
                <CoinIcon className="text-brand" />
                {total}
              </span>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button
              onClick={onCheckout}
              disabled={checkingOut}
              className="w-full py-2.5 rounded-lg bg-rail text-rail-ink font-medium text-sm uppercase tracking-wide disabled:opacity-50"
            >
              {checkingOut ? "Processando…" : "Finalizar pedido"}
            </button>
          </div>
        ) : undefined
      }
    >
      {lines.length === 0 && <p className="text-sm text-muted text-center py-8">Você ainda não possui itens na sacola</p>}
      <div className="flex flex-col gap-3">
        {lines.map(({ product, quantity }) => (
          <div key={product.id} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{product.name}</p>
              <p className="text-xs text-muted">
                {quantity}x <CoinIcon className="inline text-brand" /> {product.price_coins}
              </p>
            </div>
            <button onClick={() => onRemove(product.id)} className="text-xs text-red-600 shrink-0">
              Remover
            </button>
          </div>
        ))}
      </div>
    </OverlayPanel>
  );
}
