import { CoinIcon } from "@/components/icons";
import type { Product } from "@/lib/types";

const TYPE_LABELS: Record<string, string> = {
  fisico: "Físico",
  experiencia: "Experiência",
  rifa: "Rifa",
};

export function ProductCard({
  product,
  onToggleFavorite,
  onAddToCart,
}: {
  product: Product;
  onToggleFavorite: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}) {
  return (
    <div className="hover-lift rounded-2xl border border-mist bg-surface overflow-hidden flex flex-col">
      <div className="aspect-square bg-mist flex items-center justify-center overflow-hidden">
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-300 hover:scale-110"
          />
        ) : (
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#b8b8b5" strokeWidth={1.5}>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
        )}
      </div>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wide text-info font-medium bg-info/10 px-2 py-0.5 rounded">
            {TYPE_LABELS[product.product_type] ?? product.product_type}
          </span>
          <button
            onClick={() => onToggleFavorite(product)}
            aria-label="Favoritar"
            className={
              product.is_favorite ? "text-brand animate-heart-pop" : "icon-hover text-muted hover:text-brand"
            }
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill={product.is_favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8}>
              <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.6Z" />
            </svg>
          </button>
        </div>
        <p className="font-medium text-sm flex-1">{product.name}</p>
        <div className="flex items-center justify-between mt-auto pt-2">
          <span className="flex items-center gap-1 font-data text-lg">
            <CoinIcon className="text-brand" />
            {product.price_coins}
          </span>
          <button
            onClick={() => onAddToCart(product)}
            aria-label="Adicionar à sacola"
            className="w-9 h-9 rounded-full bg-rail text-rail-ink flex items-center justify-center hover:opacity-90"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
              <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
