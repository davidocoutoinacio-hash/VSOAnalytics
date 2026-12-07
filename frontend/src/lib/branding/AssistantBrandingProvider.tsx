"use client";

// Porte de outro serviço interno -- busca
// GET /assistant/branding (aberta a qualquer usuário autenticado, não só admin) em vez de
// /api/me/company, e sobrescreve --assistant-primary-rgb/--assistant-accent-rgb (ver
// globals.css) em vez de --primary-rgb/--accent-rgb, escopado só à subárvore do assistente.

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { backendFetch } from "@/lib/api";
import type { AssistantBrandingData } from "@/lib/types";

const DEFAULT_BRANDING: AssistantBrandingData = {
  assistant_name: "Sandrinho o Analista",
  persona_blurb: null,
  logo_url: null,
  primary_color: "",
  accent_color: "",
};

const AssistantBrandingContext = createContext<AssistantBrandingData>(DEFAULT_BRANDING);

export function useAssistantBranding(): AssistantBrandingData {
  return useContext(AssistantBrandingContext);
}

// Tailwind lê a cor como rgb(var(--assistant-primary-rgb)) (ver globals.css) pra que
// utilitários com opacidade (ex: hover:bg-brand-primary/60) continuem funcionando -- por isso
// a sobrescrita precisa ser "R G B", não o hex cru.
function hexToRgbTriplet(hex: string): string | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return null;
  const int = parseInt(match[1], 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `${r} ${g} ${b}`;
}

export function AssistantBrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<AssistantBrandingData>(DEFAULT_BRANDING);

  useEffect(() => {
    let active = true;
    backendFetch<AssistantBrandingData>("/assistant/branding")
      .then((data) => {
        if (active && data) setBranding({ ...DEFAULT_BRANDING, ...data });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const primaryRgb = branding.primary_color ? hexToRgbTriplet(branding.primary_color) : null;
  const accentRgb = branding.accent_color ? hexToRgbTriplet(branding.accent_color) : null;
  const style: CSSProperties = {
    ...(primaryRgb ? { ["--assistant-primary-rgb" as string]: primaryRgb } : {}),
    ...(accentRgb ? { ["--assistant-accent-rgb" as string]: accentRgb } : {}),
  };

  return (
    <AssistantBrandingContext.Provider value={branding}>
      <div className="contents" style={style}>
        {children}
      </div>
    </AssistantBrandingContext.Provider>
  );
}
