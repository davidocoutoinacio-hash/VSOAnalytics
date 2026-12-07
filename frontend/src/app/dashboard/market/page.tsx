"use client";

import { useEffect, useState } from "react";

import { ChevronLeftIcon } from "@/components/icons";
import { CartPanel, type CartLine } from "@/components/market/CartPanel";
import { ProductCard } from "@/components/market/ProductCard";
import { backendFetch } from "@/lib/api";
import type { OrderData, Product } from "@/lib/types";
import Link from "next/link";

type Tab = "vitrine" | "favoritos" | "pedidos";
type ProductType = "" | "fisico" | "experiencia" | "rifa";

export default function MarketPage() {
  const [tab, setTab] = useState<Tab>("vitrine");
  const [productType, setProductType] = useState<ProductType>("");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  async function loadProducts() {
    const params = new URLSearchParams();
    if (productType) params.set("product_type", productType);
    if (search) params.set("search", search);
    const path = tab === "favoritos" ? "/market/favorites" : `/market/products?${params.toString()}`;
    setProducts(await backendFetch<Product[]>(path));
  }

  useEffect(() => {
    if (tab === "vitrine" || tab === "favoritos") loadProducts();
    if (tab === "pedidos") backendFetch<OrderData[]>("/market/orders").then(setOrders);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, productType, search]);

  async function toggleFavorite(product: Product) {
    if (product.is_favorite) {
      await backendFetch(`/market/favorites/${product.id}`, { method: "DELETE" });
    } else {
      await backendFetch(`/market/favorites/${product.id}`, { method: "POST" });
    }
    await loadProducts();
  }

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { product, quantity: 1 }];
    });
    setCartOpen(true);
  }

  function removeFromCart(productId: string) {
    setCart((prev) => prev.filter((l) => l.product.id !== productId));
  }

  async function checkout() {
    setCheckingOut(true);
    setCheckoutError(null);
    try {
      await backendFetch("/market/checkout", {
        method: "POST",
        body: JSON.stringify(cart.map((l) => ({ product_id: l.product.id, quantity: l.quantity }))),
      });
      setCart([]);
      setCartOpen(false);
      setTab("pedidos");
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingOut(false);
    }
  }

  const inProgress = orders.filter((o) => o.status === "em_andamento");
  const finished = orders.filter((o) => o.status !== "em_andamento");

  return (
    <div>
      <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
            <ChevronLeftIcon />
          </Link>
          <h1 className="font-display text-3xl font-semibold text-ink">Loja de Recompensas</h1>
        </div>
        <div className="flex items-center gap-5 text-sm">
          {(["vitrine", "favoritos", "pedidos"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`capitalize ${tab === t ? "text-brand font-semibold" : "text-muted hover:text-ink"}`}
            >
              {t === "pedidos" ? "Meus pedidos" : t}
            </button>
          ))}
          <button
            onClick={() => setCartOpen(true)}
            className="relative w-9 h-9 rounded-full border border-mist flex items-center justify-center hover:bg-mist"
            aria-label="Minha sacola"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
            </svg>
            {cart.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-brand text-white text-[10px] flex items-center justify-center">
                {cart.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {(tab === "vitrine" || tab === "favoritos") && (
        <div className="grid grid-cols-[200px_1fr] gap-8">
          {tab === "vitrine" && (
            <div>
              <p className="text-sm font-medium mb-3">Tipo de item</p>
              <div className="flex flex-col gap-2 text-sm">
                {[
                  { value: "", label: "Todos" },
                  { value: "experiencia", label: "Experiências" },
                  { value: "fisico", label: "Físicos" },
                  { value: "rifa", label: "Rifas" },
                ].map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={productType === opt.value}
                      onChange={() => setProductType(opt.value as ProductType)}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className={tab === "favoritos" ? "col-span-2" : ""}>
            {tab === "vitrine" && (
              <input
                placeholder="Pesquisar"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-mist rounded-full px-4 py-2.5 text-sm bg-surface mb-6"
              />
            )}
            {products.length === 0 && (
              <p className="text-sm text-muted">
                {tab === "favoritos" ? "Nenhum favorito ainda." : "Nenhum produto encontrado."}
              </p>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} onToggleFavorite={toggleFavorite} onAddToCart={addToCart} />
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "pedidos" && (
        <div className="flex flex-col gap-8">
          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">Pedidos em andamento</h2>
            {inProgress.length === 0 && (
              <p className="text-sm text-muted">Ainda não há pedidos em andamento. Quando houver, eles aparecerão aqui.</p>
            )}
          </div>
          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">Pedidos finalizados</h2>
            {finished.length === 0 && <p className="text-sm text-muted">Nenhum pedido finalizado ainda.</p>}
            <div className="rounded-2xl border border-mist bg-surface divide-y divide-mist">
              {finished.flatMap((o) =>
                o.items.map((item, i) => (
                  <div key={`${o.id}-${i}`} className="flex justify-between px-5 py-3 text-sm">
                    <span>{item.product_name}</span>
                    <span className="font-data">{item.price_coins}</span>
                    <span className="text-muted">{o.completed_at ? new Date(o.completed_at).toLocaleDateString("pt-BR") : ""}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {cartOpen && (
        <CartPanel
          lines={cart}
          onClose={() => setCartOpen(false)}
          onRemove={removeFromCart}
          onCheckout={checkout}
          checkingOut={checkingOut}
          error={checkoutError}
        />
      )}
    </div>
  );
}
