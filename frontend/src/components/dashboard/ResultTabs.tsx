"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/dashboard/month", label: "Resultado do mês" },
  { href: "/dashboard/week", label: "Resultado da semana" },
  { href: "/dashboard/day", label: "Resultado do dia" },
];

export function ResultTabs() {
  const pathname = usePathname();
  return (
    <div className="flex gap-10 border-b border-mist mb-8">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`relative pb-3 text-xs uppercase tracking-widest font-semibold -mb-px transition-colors ${
              active ? "text-brand" : "text-muted hover:text-ink"
            }`}
          >
            {tab.label}
            <span
              className={`absolute left-0 right-0 -bottom-px h-0.5 bg-brand origin-left transition-transform duration-300 ease-out ${
                active ? "scale-x-100" : "scale-x-0"
              }`}
            />
          </Link>
        );
      })}
    </div>
  );
}
