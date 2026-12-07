"use client";

// Porte de outro serviço interno, SEM o branch de rede pro Kokoro TTS
// (infra própria da origem que o Vora não tem -- o fallback nativo speechSynthesis/
// SpeechRecognition, que já cobria "voz" de verdade, é tudo que fica). Sem toast (Vora não tem
// um componente de toast) -- erros de permissão de microfone só logam no console.

import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "vora-voice-enabled";
const VOICE_STORAGE_KEY = "vora-selected-voice-uri";

const FEMALE_PT_BR_VOICE_HINTS = [
  "francisca",
  "maria",
  "luciana",
  "heloisa",
  "leticia",
  "vitória",
  "vitoria",
  "camila",
  "female",
  "mulher",
];
const QUALITY_VOICE_HINTS = ["natural", "online", "google", "microsoft"];

function isAllowedBrowserVoice(voice: SpeechSynthesisVoice): boolean {
  return voice.lang.toLowerCase() === "pt-br" && !voice.name.toLowerCase().includes("google");
}

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  type: "browser";
}

export interface UseVoiceChatReturn {
  isListening: boolean;
  isSpeaking: boolean;
  voiceEnabled: boolean;
  voiceSupported: boolean;
  voices: VoiceOption[];
  selectedVoiceURI: string;
  startListening: () => void;
  stopListening: () => void;
  speak: (text: string) => void;
  stopSpeaking: () => void;
  toggleVoice: () => void;
  setSelectedVoiceURI: (voiceURI: string) => void;
}

function getVoiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (lang === "pt-br") score += 100;
  else if (lang.startsWith("pt")) score += 60;

  if (FEMALE_PT_BR_VOICE_HINTS.some((hint) => name.includes(hint))) score += 80;
  if (QUALITY_VOICE_HINTS.some((hint) => name.includes(hint))) score += 25;
  if (voice.default) score += 5;

  return score;
}

function getBestVoice(voices = window.speechSynthesis.getVoices()): SpeechSynthesisVoice | null {
  return voices.map((voice) => ({ voice, score: getVoiceScore(voice) })).sort((a, b) => b.score - a.score)[0]?.voice ?? null;
}

export function useVoiceChat({ onTranscript }: { onTranscript: (text: string) => void }): UseVoiceChatReturn {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  // Sempre começam com o valor "seguro" (igual ao que o servidor renderiza, já que window não
  // existe lá) e só assumem o valor real do navegador dentro de um useEffect (roda só depois
  // da hidratação) -- ler window/localStorage direto no useState inicial faz o primeiro render
  // do cliente já sair diferente do HTML vindo do servidor, e o React não conserta isso sozinho
  // (erro de "hydration mismatch").
  const [selectedVoiceURI, setSelectedVoiceURIState] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    setVoiceSupported("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    setSelectedVoiceURIState(localStorage.getItem(VOICE_STORAGE_KEY) ?? "");
    setVoiceEnabled(localStorage.getItem(STORAGE_KEY) === "true");
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const loadVoices = () => {
      const availableVoices = window.speechSynthesis
        .getVoices()
        .filter(isAllowedBrowserVoice)
        .sort((a, b) => {
          const scoreDiff = getVoiceScore(b) - getVoiceScore(a);
          return scoreDiff !== 0 ? scoreDiff : a.name.localeCompare(b.name);
        });

      setBrowserVoices(availableVoices);
      setVoices(
        availableVoices.map((voice) => ({
          voiceURI: voice.voiceURI,
          name: voice.name,
          lang: voice.lang,
          type: "browser" as const,
        }))
      );

      setSelectedVoiceURIState((current) => {
        if (current && availableVoices.some((voice) => voice.voiceURI === current)) {
          return current;
        }

        const bestVoiceURI = getBestVoice(availableVoices)?.voiceURI ?? "";
        if (bestVoiceURI) localStorage.setItem(VOICE_STORAGE_KEY, bestVoiceURI);
        return bestVoiceURI;
      });
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window === "undefined") return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !text.trim()) return;
      stopSpeaking();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "pt-BR";
      const availableVoices = browserVoices.length ? browserVoices : window.speechSynthesis.getVoices();
      const voice = availableVoices.find((item) => item.voiceURI === selectedVoiceURI) ?? getBestVoice(availableVoices);
      if (voice) utterance.voice = voice;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [browserVoices, selectedVoiceURI, stopSpeaking]
  );

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (!voiceSupported) return;
    stopSpeaking();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition: any = new SR();
    recognition.lang = "pt-BR";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (e: any) => {
      setIsListening(false);
      if (e.error === "not-allowed") {
        console.warn("[useVoiceChat] Permissão de microfone negada.");
      }
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (e: any) => {
      const transcript = e.results[0]?.[0]?.transcript ?? "";
      if (transcript.trim()) onTranscript(transcript.trim());
    };
    recognitionRef.current = recognition;
    recognition.start();
  }, [voiceSupported, stopSpeaking, onTranscript]);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const setSelectedVoiceURI = useCallback(
    (voiceURI: string) => {
      setSelectedVoiceURIState(voiceURI);
      localStorage.setItem(VOICE_STORAGE_KEY, voiceURI);
      stopSpeaking();
    },
    [stopSpeaking]
  );

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined") {
        stopSpeaking();
      }
    };
  }, [stopSpeaking]);

  return {
    isListening,
    isSpeaking,
    voiceEnabled,
    voiceSupported,
    voices,
    selectedVoiceURI,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    toggleVoice,
    setSelectedVoiceURI,
  };
}
