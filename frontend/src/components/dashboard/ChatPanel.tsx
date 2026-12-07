"use client";

import { useEffect, useRef, useState } from "react";

import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { ConversationData } from "@/lib/types";
import { OverlayPanel } from "./OverlayPanel";

export function ChatPanel({ onClose }: { onClose: () => void }) {
  const [conversation, setConversation] = useState<ConversationData | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    backendFetch<ConversationData>("/chat/conversation").then(setConversation);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [conversation?.messages.length]);

  async function send() {
    if (!draft.trim()) return;
    setSending(true);
    try {
      const message = await backendFetch<ConversationData["messages"][number]>("/chat/conversation/messages", {
        method: "POST",
        body: JSON.stringify({ body: draft }),
      });
      setConversation((prev) => (prev ? { ...prev, messages: [...prev.messages, message] } : prev));
      setDraft("");
    } finally {
      setSending(false);
    }
  }

  return (
    <OverlayPanel
      title="Chat"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Escreva uma mensagem…"
            className="flex-1 border border-mist rounded-full px-4 py-2 text-sm bg-surface"
          />
          <button
            onClick={send}
            disabled={sending || !draft.trim()}
            className="px-4 py-2 rounded-full bg-brand text-white text-sm disabled:opacity-40"
          >
            Enviar
          </button>
        </div>
      }
    >
      {!conversation && <SkeletonLines count={4} />}
      {conversation && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted uppercase tracking-wide">Conversa com {conversation.counterpart_name}</p>
          {conversation.messages.length === 0 && (
            <div className="flex items-start gap-2">
              <span className="w-8 h-8 rounded-full bg-rail flex items-center justify-center text-rail-ink text-xs font-medium shrink-0">
                {conversation.counterpart_name[0]}
              </span>
              <div className="bg-brand-tint rounded-2xl rounded-tl-sm px-4 py-2 text-sm max-w-[80%]">
                Como posso te ajudar?
              </div>
            </div>
          )}
          {conversation.messages.map((m) => (
            <div key={m.id} className={`flex ${m.is_mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`rounded-2xl px-4 py-2 text-sm max-w-[80%] ${
                  m.is_mine ? "bg-rail text-rail-ink rounded-tr-sm" : "bg-brand-tint text-ink rounded-tl-sm"
                }`}
              >
                {m.body}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}
    </OverlayPanel>
  );
}
