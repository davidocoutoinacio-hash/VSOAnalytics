"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

function IconButton({
  href,
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  href?: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const className = `w-11 h-11 flex items-center justify-center rounded-xl transition-all ${
    active ? "bg-rail-hover text-rail-ink" : "text-rail-ink/70 hover:bg-rail-hover/60 hover:text-rail-ink hover:scale-110"
  } ${disabled ? "opacity-40 cursor-default" : "active:scale-95"}`;

  if (href && !disabled) {
    return (
      <Link href={href} title={label} aria-label={label} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      title={disabled ? `${label} (em breve)` : label}
      aria-label={label}
      onClick={disabled ? undefined : onClick}
      className={className}
    >
      {children}
    </button>
  );
}

export function Sidebar({
  tenantName,
  userName,
  avatarUrl,
  isAdmin,
  isManager,
}: {
  tenantName: string;
  userName: string;
  avatarUrl?: string | null;
  isAdmin?: boolean;
  isManager?: boolean;
}) {
  const pathname = usePathname();
  const initial = (userName || tenantName || "?").charAt(0).toUpperCase();

  return (
    <aside className="w-[76px] shrink-0 bg-rail flex flex-col items-center py-4 gap-3">
      <Link
        href="/dashboard"
        aria-label="VSO Analytics"
        className="logo-neon-glow w-14 h-14 mb-1 flex items-center justify-center shrink-0 rounded-full overflow-hidden bg-white"
      >
        <Image src="/logo-vso.png" alt="" width={56} height={56} unoptimized className="object-cover w-full h-full" />
      </Link>

      <IconButton label="Configurações" disabled>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </IconButton>

      <Link
        href="/dashboard/profile"
        title="Meu perfil"
        className="w-9 h-9 rounded-full bg-rail-hover text-rail-ink flex items-center justify-center font-display font-semibold text-sm mb-1 overflow-hidden shrink-0"
      >
        {avatarUrl ? (
          <Image src={avatarUrl} alt="" width={36} height={36} unoptimized className="w-full h-full object-cover" />
        ) : (
          initial
        )}
      </Link>

      <div className="w-8 h-px bg-rail-ink/15 mb-1" />

      <IconButton href="/dashboard" label="Resultados" active={pathname.startsWith("/dashboard")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M3 3v18h18" />
          <path d="M7 15l4-6 3 3 5-8" />
        </svg>
      </IconButton>

      <IconButton href="/dashboard/market" label="Loja de Recompensas" active={pathname.startsWith("/dashboard/market")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
      </IconButton>

      <IconButton href="/dashboard/tips" label="Dicas" active={pathname.startsWith("/dashboard/tips")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M9 18h6" />
          <path d="M10 22h4" />
          <path d="M12 2a7 7 0 0 0-4 12.75V17h8v-2.25A7 7 0 0 0 12 2Z" />
        </svg>
      </IconButton>

      <IconButton href="/dashboard/guide" label="Guia" active={pathname.startsWith("/dashboard/guide")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <circle cx="12" cy="12" r="10" />
          <path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12Z" />
        </svg>
      </IconButton>

      <IconButton href="/dashboard/assistant" label="Assistente" active={pathname.startsWith("/dashboard/assistant")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M12 3v3M12 18v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M3 12h3M18 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
          <circle cx="12" cy="12" r="3.5" />
        </svg>
      </IconButton>

      <IconButton href="/dashboard/profile" label="Perfil" active={pathname.startsWith("/dashboard/profile")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
        </svg>
      </IconButton>

      <IconButton href="/dashboard/portal" label="Portal Dashboard" active={pathname.startsWith("/dashboard/portal")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3" y="4" width="18" height="12" rx="1.5" />
          <path d="M8 20h8M12 16v4" />
        </svg>
      </IconButton>

      {isManager && (
        <IconButton href="/dashboard/team" label="Minha Equipe" active={pathname.startsWith("/dashboard/team")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
            <circle cx="12" cy="5" r="2.2" />
            <circle cx="5" cy="19" r="2.2" />
            <circle cx="19" cy="19" r="2.2" />
            <path d="M12 7.2V12M12 12 6.3 17.2M12 12l5.7 5.2" />
          </svg>
        </IconButton>
      )}

      {isAdmin && (
        <IconButton href="/admin/company" label="Painel admin" active={pathname.startsWith("/admin")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
            <rect x="3" y="4" width="18" height="14" rx="2" />
            <path d="M3 9h18" />
          </svg>
        </IconButton>
      )}

      <div className="flex-1" />

      <IconButton label="Sair" onClick={() => signOut({ callbackUrl: "/login" })}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      </IconButton>
    </aside>
  );
}
