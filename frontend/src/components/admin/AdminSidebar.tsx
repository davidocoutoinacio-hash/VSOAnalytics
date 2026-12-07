"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const NAV = [
  { href: "/admin/company", label: "Empresa" },
  { href: "/admin/knowledge-base", label: "Base de Conhecimento" },
  { href: "/admin/indicators", label: "Indicadores" },
  { href: "/admin/hierarchy", label: "Hierarquia" },
  { href: "/admin/attributes", label: "Atributos" },
  { href: "/admin/employees", label: "Funcionários" },
  { href: "/admin/market", label: "Loja de Recompensas" },
  { href: "/admin/ingestion/manual", label: "Lançamento manual" },
  { href: "/admin/ingestion/csv", label: "Importar CSV" },
  { href: "/admin/ingestion/api-keys", label: "API de Ingestão" },
  { href: "/admin/audit", label: "Auditoria" },
];

export function AdminSidebar({ tenantName }: { tenantName: string }) {
  const pathname = usePathname();

  return (
    <aside className="w-60 shrink-0 bg-rail text-rail-ink flex flex-col">
      <div className="p-5 border-b border-rail-mist flex items-center gap-3">
        <div className="logo-neon-glow w-[52px] h-[52px] shrink-0 rounded-full overflow-hidden bg-white">
          <Image
            src="/logo-vso.png"
            alt="VSO Analytics"
            width={52}
            height={52}
            unoptimized
            className="w-full h-full object-cover"
          />
        </div>
        <div className="min-w-0">
          <div className="font-display font-semibold tracking-tight truncate">{tenantName}</div>
          <div className="text-xs text-white/70 uppercase tracking-wide mt-0.5">Admin</div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto">
        {NAV.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative px-3 py-2 rounded-md text-sm transition-all ${
                active
                  ? "bg-white/5 text-rail-ink"
                  : "text-rail-ink/60 hover:text-rail-ink hover:bg-white/5 hover:translate-x-1"
              }`}
            >
              {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-brand" />}
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 border-t border-rail-mist flex flex-col gap-0.5">
        <Link
          href="/dashboard"
          className="w-full text-left px-3 py-2 rounded-md text-sm text-rail-ink/60 hover:text-rail-ink hover:bg-white/5"
        >
          Ver dashboard
        </Link>
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="w-full text-left px-3 py-2 rounded-md text-sm text-rail-ink/60 hover:text-rail-ink hover:bg-white/5"
        >
          Sair
        </button>
      </div>
    </aside>
  );
}
