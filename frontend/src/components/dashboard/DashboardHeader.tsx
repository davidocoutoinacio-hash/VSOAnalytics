"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { BellIcon, ChatIcon, ChevronLeftIcon, CoinIcon } from "@/components/icons";
import { ChatPanel } from "./ChatPanel";
import { NotificationsPanel } from "./NotificationsPanel";
import { SaldoPanel } from "./SaldoPanel";

function Divider() {
  return <span className="w-px h-4 bg-mist" />;
}

function HeaderButton({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 text-brand hover:opacity-70 transition-opacity"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export function DashboardHeader({ userName, rightSlot }: { userName: string; rightSlot?: ReactNode }) {
  const [panel, setPanel] = useState<"saldo" | "notificacoes" | "chat" | null>(null);

  return (
    <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
          <ChevronLeftIcon />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-ink">{userName}</h1>
      </div>

      <div className="flex items-center gap-4 text-sm text-brand">
        {rightSlot}
        <Divider />
        <HeaderButton icon={<CoinIcon />} label="Saldo" onClick={() => setPanel("saldo")} />
        <Divider />
        <HeaderButton icon={<BellIcon />} label="Notificações" onClick={() => setPanel("notificacoes")} />
        <Divider />
        <HeaderButton icon={<ChatIcon />} label="Chat" onClick={() => setPanel("chat")} />
      </div>

      {panel === "saldo" && <SaldoPanel onClose={() => setPanel(null)} />}
      {panel === "notificacoes" && <NotificationsPanel onClose={() => setPanel(null)} />}
      {panel === "chat" && <ChatPanel onClose={() => setPanel(null)} />}
    </div>
  );
}
