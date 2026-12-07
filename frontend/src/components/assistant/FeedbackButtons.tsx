"use client";

import { useState } from "react";
import { Check, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";

import { cn } from "@/lib/cn";
import { submitFeedback } from "@/lib/feedbackApi";

export function FeedbackButtons({ messageId, onDelete }: { messageId: string; onDelete?: () => void }) {
  const [sent, setSent] = useState<"positive" | "negative" | null>(null);

  if (sent) {
    return (
      <div className="flex items-center gap-1 pl-1 mt-1">
        <Check className="w-3 h-3 text-green-500" />
        <span className="text-[10px] text-slate-400">Obrigado pelo feedback</span>
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="ml-1 p-1 rounded transition-colors text-slate-400 hover:text-red-500 hover:bg-red-50"
            title="Excluir mensagem"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  const handleClick = async (rating: "positive" | "negative") => {
    setSent(rating);
    try {
      await submitFeedback(messageId, rating);
    } catch (e) {
      console.warn("[FeedbackButtons] Feedback não registrado:", e);
    }
  };

  return (
    <div className="flex items-center gap-1.5 pl-1 mt-1">
      <span className="text-[10px] text-slate-400 select-none">Útil?</span>
      <button
        type="button"
        onClick={() => handleClick("positive")}
        className={cn("p-1 rounded transition-colors", "text-slate-400 hover:text-green-600 hover:bg-green-50")}
        title="Resposta útil"
      >
        <ThumbsUp className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleClick("negative")}
        className={cn("p-1 rounded transition-colors", "text-slate-400 hover:text-red-500 hover:bg-red-50")}
        title="Resposta incorreta"
      >
        <ThumbsDown className="w-3.5 h-3.5" />
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className={cn("p-1 rounded transition-colors", "text-slate-400 hover:text-red-500 hover:bg-red-50")}
          title="Excluir mensagem"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
