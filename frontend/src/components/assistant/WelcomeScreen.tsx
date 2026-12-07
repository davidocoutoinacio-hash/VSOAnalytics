"use client";

import { ChevronRight, FileText, HelpCircle, ListChecks, Sparkles } from "lucide-react";

import { useAssistantBranding } from "@/lib/branding/AssistantBrandingProvider";

const SUGGESTIONS = [
  { icon: HelpCircle, text: "Tire uma dúvida sobre um atendimento" },
  { icon: FileText, text: "Explique um procedimento da base de conhecimento" },
  { icon: ListChecks, text: "Quais os passos para um caso específico?" },
];

export function WelcomeScreen({ onSuggestion }: { onSuggestion: (text: string) => void }) {
  const branding = useAssistantBranding();
  return (
    <div className="welcome-container p-6 max-w-2xl mx-auto">
      <div className="avatar-elevated w-24 h-24 mb-8 mx-auto bg-gradient-brand">
        <img
          src={branding.logo_url || "/logo-sandrinho.png"}
          alt={`${branding.assistant_name} — Assistente`}
          className="w-full h-full object-cover scale-110"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
            (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
          }}
        />
        <svg viewBox="0 0 36 36" className="w-16 h-16 hidden fill-none absolute">
          <circle cx="18" cy="16" r="10" fill="white" />
          <circle cx="14.5" cy="14.5" r="2" fill="#CC785C" />
          <circle cx="21.5" cy="14.5" r="2" fill="#CC785C" />
          <circle cx="15.3" cy="13.8" r="0.6" fill="white" />
          <circle cx="22.3" cy="13.8" r="0.6" fill="white" />
          <path d="M14 19 Q18 23 22 19" stroke="#CC785C" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M8 14 Q10 6 18 6 Q26 6 28 14" fill="#CC785C" />
          <circle cx="8" cy="16" r="2" fill="white" stroke="#E0E0E0" strokeWidth="1" />
          <circle cx="28" cy="16" r="2" fill="white" stroke="#E0E0E0" strokeWidth="1" />
        </svg>
      </div>

      <h2 className="text-3xl font-bold text-brand-text mb-3 tracking-tight">Bem-vindo! 👋</h2>
      <p className="text-base text-brand-text-secondary mb-10 leading-relaxed max-w-md mx-auto">
        Sou o <span className="font-semibold text-brand-primary">{branding.assistant_name}</span>, seu assistente
        virtual. Estou aqui para ajudar com pedidos, devoluções, trocas e muito mais!
      </p>

      <div className="w-full max-w-md mx-auto mb-8">
        <p className="text-xs font-semibold text-brand-text-secondary uppercase tracking-widest mb-4 flex items-center justify-center gap-2">
          <Sparkles className="w-4 h-4 text-brand-primary" />
          Como posso ajudar?
        </p>
        <div className="space-y-2.5">
          {SUGGESTIONS.map(({ icon: Icon, text }) => (
            <button key={text} onClick={() => onSuggestion(text)} className="suggestion-card">
              <div className="icon-circular-bg">
                <Icon className="w-4 h-4 text-brand-primary" />
              </div>
              <span className="text-sm font-medium">{text}</span>
              <ChevronRight className="w-4 h-4 text-brand-text-secondary ml-auto opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
            </button>
          ))}
        </div>
      </div>

      <div className="trust-block max-w-md mx-auto">
        <svg className="trust-block-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
        <div>
          <p className="font-medium text-brand-text-secondary text-xs leading-relaxed">
            Seus dados estão 100% seguros conosco. Suas informações são protegidas e utilizadas apenas para melhorar
            sua experiência.
          </p>
        </div>
      </div>
    </div>
  );
}
