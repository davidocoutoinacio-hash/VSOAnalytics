"use client";

import { useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Loader2, ListMusic, Mic, MicOff, Send, Square, Volume1, Volume2, VolumeX } from "lucide-react";

import { cn } from "@/lib/cn";
import type { VoiceOption } from "@/hooks/useVoiceChat";

export function MessageInput({
  onSend,
  isLoading,
  disabled = false,
  placeholder = "Digite sua mensagem…",
  isListening = false,
  isSpeaking = false,
  voiceEnabled = false,
  voiceSupported = false,
  voices = [],
  selectedVoiceURI = "",
  onMicClick,
  onStopSpeaking,
  onToggleVoice,
  onVoiceChange,
  onStopGeneration,
}: {
  onSend: (text: string) => void;
  isLoading: boolean;
  disabled?: boolean;
  placeholder?: string;
  isListening?: boolean;
  isSpeaking?: boolean;
  voiceEnabled?: boolean;
  voiceSupported?: boolean;
  voices?: VoiceOption[];
  selectedVoiceURI?: string;
  onMicClick?: () => void;
  onStopSpeaking?: () => void;
  onToggleVoice?: () => void;
  onVoiceChange?: (voiceURI: string) => void;
  onStopGeneration?: () => void;
}) {
  const [value, setValue] = useState("");
  const [voiceSelectorOpen, setVoiceSelectorOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    const trimmed = value.trim();
    if (!trimmed || isLoading || disabled) return;
    onSend(trimmed);
    setValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  };

  const canSend = value.trim().length > 0 && !isLoading && !disabled;

  return (
    <div className="shrink-0 px-5 py-4 bg-white border-t border-slate-100">
      <div
        className={cn(
          "flex items-end gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3",
          "transition-all duration-200",
          "focus-within:border-brand focus-within:bg-white",
          "focus-within:shadow-[0_0_0_3px_rgba(204,120,92,0.12)]"
        )}
      >
        {onToggleVoice && (
          <button
            type="button"
            onClick={onToggleVoice}
            title={voiceEnabled ? "Desativar resposta por voz" : "Ativar resposta por voz"}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all duration-200"
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4 text-brand" /> : <Volume1 className="w-4 h-4" />}
          </button>
        )}

        {onMicClick && (
          <button
            type="button"
            onClick={onMicClick}
            disabled={!voiceSupported}
            title={!voiceSupported ? "Disponível apenas no Chrome/Edge" : isListening ? "Parar de ouvir" : "Falar"}
            className={cn(
              "w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all duration-200",
              isListening
                ? "bg-red-500 text-white animate-pulse"
                : voiceSupported
                  ? "text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                  : "text-slate-300 cursor-not-allowed"
            )}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}

        {voiceEnabled && voices.length > 0 && onVoiceChange && (
          <>
            <button
              type="button"
              onClick={() => setVoiceSelectorOpen((open) => !open)}
              title={voiceSelectorOpen ? "Ocultar seletor de voz" : "Escolher voz"}
              className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all duration-200",
                voiceSelectorOpen ? "bg-brand-primary-lighter text-brand" : "text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              )}
            >
              <ListMusic className="w-4 h-4" />
            </button>

            {voiceSelectorOpen && (
              <select
                value={selectedVoiceURI}
                onChange={(event) => onVoiceChange(event.target.value)}
                title="Escolher voz"
                className="h-9 max-w-[180px] shrink-0 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 outline-none transition-all hover:border-brand-primary-light focus:border-brand focus:ring-2 focus:ring-brand-primary-light"
              >
                {voices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name.replace(/\s*-\s*Portuguese.*$/i, "")} ({voice.lang})
                  </option>
                ))}
              </select>
            )}
          </>
        )}

        {isSpeaking && onStopSpeaking && (
          <button
            type="button"
            onClick={onStopSpeaking}
            title="Parar fala"
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-orange-500 hover:text-orange-700 hover:bg-orange-50 transition-all duration-200"
          >
            <VolumeX className="w-4 h-4" />
          </button>
        )}

        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || isLoading}
          rows={1}
          className={cn(
            "flex-1 bg-transparent resize-none outline-none border-none",
            "text-sm text-slate-800 placeholder:text-slate-400",
            "py-1 leading-relaxed max-h-[160px] overflow-y-auto",
            "disabled:opacity-40 disabled:cursor-not-allowed",
            "font-normal"
          )}
        />

        <button
          onClick={isLoading && onStopGeneration ? onStopGeneration : handleSend}
          disabled={isLoading ? !onStopGeneration : !canSend}
          className={cn(
            "w-9 h-9 rounded-full flex items-center justify-center shrink-0",
            "transition-all duration-200 active:scale-90",
            isLoading && onStopGeneration
              ? "bg-red-500 hover:bg-red-600 text-white shadow-[0_2px_8px_rgba(239,68,68,0.35)]"
              : canSend
                ? "bg-brand hover:bg-brand-primary-dark text-white shadow-[0_2px_8px_rgba(204,120,92,0.35)] hover:shadow-[0_4px_14px_rgba(204,120,92,0.45)]"
                : "bg-slate-200 text-slate-400 cursor-not-allowed"
          )}
          title={isLoading && onStopGeneration ? "Interromper resposta" : "Enviar (Enter)"}
        >
          {isLoading && onStopGeneration ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4 translate-x-px" />
          )}
        </button>
      </div>

      <p className="text-[10px] text-center text-slate-400 mt-2 select-none">
        <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[9px] font-semibold">Enter</kbd> para
        enviar <span className="mx-1 opacity-50">·</span>
        <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[9px] font-semibold">
          Shift+Enter
        </kbd>{" "}
        para nova linha
      </p>
    </div>
  );
}
