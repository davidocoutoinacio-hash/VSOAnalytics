"use client";

import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, CheckCheck, RotateCcw, Trash2, Volume2 } from "lucide-react";

import { useAssistantBranding } from "@/lib/branding/AssistantBrandingProvider";
import { cn } from "@/lib/cn";
import type { AssistantMessageData } from "@/lib/types";
import { parseQuickReplies } from "@/lib/parseQuickReplies";
import { FeedbackButtons } from "./FeedbackButtons";
import { MacroList } from "./MacroList";
import { OttoAvatar } from "./OttoAvatar";
import { QuickReplies } from "./QuickReplies";
import { RagResponseRenderer } from "./RagResponseRenderer";

function formatTime(ts: string) {
  try {
    return format(new Date(ts), "HH:mm", { locale: ptBR });
  } catch {
    return "";
  }
}

export function MessageBubble({
  message,
  macros = [],
  isLast = false,
  onQuickReply,
  onRegenerate,
  onDelete,
  onSpeak,
}: {
  message: AssistantMessageData;
  macros?: string[];
  isLast?: boolean;
  onQuickReply?: (text: string) => void;
  onRegenerate?: () => void;
  onDelete?: () => void;
  onSpeak?: () => void;
}) {
  const branding = useAssistantBranding();
  const isUser = message.sender_type === "user";
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const deleteDialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!confirmDeleteOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!deleteDialogRef.current?.contains(event.target as Node)) {
        setConfirmDeleteOpen(false);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [confirmDeleteOpen]);

  const requestDelete = () => setConfirmDeleteOpen(true);
  const confirmDelete = () => {
    setConfirmDeleteOpen(false);
    onDelete?.();
  };

  const deleteDialog = (
    <div
      ref={deleteDialogRef}
      className={cn(
        "absolute z-20 w-72 rounded-2xl border border-red-100 bg-white p-3 text-left shadow-[0_18px_50px_rgba(15,23,42,0.22)]",
        isUser ? "right-0 top-full mt-2" : "left-0 top-full mt-2"
      )}
    >
      <div className="flex items-start gap-2">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-500">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Deletar mensagem?</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Esta ação não pode ser desfeita e não será possível recuperar esta mensagem.
          </p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setConfirmDeleteOpen(false)}
          className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={confirmDelete}
          className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
        >
          Deletar
        </button>
      </div>
    </div>
  );

  if (isUser) {
    return (
      <div className="flex justify-end items-end gap-2.5 animate-slide-in-right">
        <div className="relative flex flex-col items-end gap-1 max-w-[72%]">
          <div
            className="px-4 py-3 rounded-[20px] rounded-br-md text-white text-sm leading-relaxed shadow-md"
            style={{ background: "linear-gradient(135deg, #CC785C 0%, #A8503D 100%)" }}
          >
            <p>{message.content}</p>
          </div>
          <div className="flex items-center gap-1 pr-1">
            <span className="text-[10px] text-slate-400 font-medium">{formatTime(message.created_at)}</span>
            <CheckCheck className="w-3 h-3 text-brand" />
            {onDelete && (
              <button
                type="button"
                onClick={requestDelete}
                title="Excluir mensagem"
                className="ml-1 rounded-full p-1 text-slate-300 transition-colors hover:bg-red-50 hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {confirmDeleteOpen && deleteDialog}
        </div>
        <div
          className="w-9 h-9 rounded-[14px] flex items-center justify-center text-white text-xs font-bold shrink-0 mb-5 shadow-md"
          style={{ background: "linear-gradient(135deg, #CC785C 0%, #A8503D 100%)" }}
        >
          V
        </div>
      </div>
    );
  }

  const isEmpty = !message.content || message.content.trim() === "";
  const { options, cleanText } = isEmpty ? { options: [], cleanText: "" } : parseQuickReplies(message.content);

  const showQuickReplies = isLast && options.length >= 2 && !!onQuickReply;

  return (
    <div className="flex items-end gap-2.5 animate-slide-in-left">
      <div className="w-9 h-9 rounded-full flex items-center justify-center overflow-hidden bg-gradient-brand shrink-0 mb-5 shadow-md">
        <OttoAvatar size={26} showOnline />
      </div>

      <div className="relative flex flex-col gap-1 max-w-[82%]">
        <div className="bg-white border border-slate-200 rounded-[20px] rounded-bl-md px-4 py-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.06)]">
          {isEmpty ? (
            <div className="flex items-center gap-2 py-0.5 px-1">
              {[0, 160, 320].map((d) => (
                <span
                  key={d}
                  className="block w-2.5 h-2.5 rounded-full bg-brand"
                  style={{
                    animation: "dotBounce 1.4s ease-in-out infinite",
                    animationDelay: `${d}ms`,
                  }}
                />
              ))}
            </div>
          ) : (
            <RagResponseRenderer text={showQuickReplies ? cleanText : message.content} />
          )}

          <MacroList macros={macros} />
        </div>

        {showQuickReplies && <QuickReplies options={options} onSelect={onQuickReply} />}

        {!isEmpty && (
          <div className="mt-1 flex items-center gap-2">
            {isLast && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="flex w-fit items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 transition-all hover:border-brand-primary-light hover:bg-brand-primary-lighter hover:text-brand"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Responder novamente
              </button>
            )}
            {onSpeak && (
              <button
                type="button"
                onClick={onSpeak}
                title="Ouvir mensagem"
                className="flex w-fit items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 transition-all hover:border-brand-primary-light hover:bg-brand-primary-lighter hover:text-brand"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Ouvir
              </button>
            )}
          </div>
        )}

        {!isUser && !isEmpty && !message.id.startsWith("tmp-") && (
          <FeedbackButtons messageId={message.id} onDelete={requestDelete} />
        )}
        {confirmDeleteOpen && deleteDialog}

        <span className="text-[10px] text-slate-400 pl-1 font-medium">
          {branding.assistant_name} • {formatTime(message.created_at)}
        </span>
      </div>
    </div>
  );
}
