"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { NotificationData } from "@/lib/types";
import { OverlayPanel } from "./OverlayPanel";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR");
}

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<NotificationData[]>([]);

  useEffect(() => {
    backendFetch<NotificationData[]>("/notifications").then(setItems);
  }, []);

  async function markRead(id: string) {
    await backendFetch(`/notifications/${id}/read`, { method: "PUT" });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  return (
    <OverlayPanel title="Notificações" onClose={onClose}>
      {items.length === 0 && <p className="text-sm text-muted">Nenhuma notificação ainda.</p>}
      <div className="flex flex-col gap-2">
        {items.map((n) => (
          <button
            key={n.id}
            onClick={() => !n.read && markRead(n.id)}
            className={`text-left rounded-lg p-3 transition-colors ${n.read ? "bg-transparent" : "bg-brand-tint"}`}
          >
            <p className="font-medium text-sm">{n.title}</p>
            <p className="text-sm text-ink/80 mt-0.5">{n.message}</p>
            <p className="text-xs text-muted mt-1">{formatDate(n.created_at)}</p>
          </button>
        ))}
      </div>
    </OverlayPanel>
  );
}
