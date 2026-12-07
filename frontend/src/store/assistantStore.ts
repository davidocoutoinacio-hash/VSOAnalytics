// Porte quase verbatim de outro serviço interno -- só troca os tipos pros
// já existentes do Vora (AssistantSessionData/AssistantMessageData, snake_case, ver lib/types.ts).
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AssistantMessageData, AssistantSessionData } from "@/lib/types";

interface AssistantState {
  sessions: AssistantSessionData[];
  activeSessionId: string | null;
  messages: Record<string, AssistantMessageData[]>;
  isLoading: boolean;
  isSidebarOpen: boolean;
  isSidebarCollapsed: boolean;
  sidebarWidth: number;

  setSessions: (sessions: AssistantSessionData[]) => void;
  setActiveSession: (id: string | null) => void;
  addMessage: (sessionId: string, message: AssistantMessageData) => void;
  updateMessage: (sessionId: string, messageId: string, updates: Partial<AssistantMessageData>) => void;
  removeMessage: (sessionId: string, messageId: string) => void;
  replaceMessages: (sessionId: string, messages: AssistantMessageData[]) => void;
  setMessages: (sessionId: string, messages: AssistantMessageData[]) => void;
  addSession: (session: AssistantSessionData) => void;
  updateSessionTitle: (id: string, title: string) => void;
  removeSession: (id: string) => void;
  setLoading: (v: boolean) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (v: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setSidebarWidth: (width: number) => void;
}

export const useAssistantStore = create<AssistantState>()(
  persist(
    (set) => ({
      sessions: [],
      activeSessionId: null,
      messages: {},
      isLoading: false,
      isSidebarOpen: true,
      isSidebarCollapsed: false,
      sidebarWidth: 280,

      setSessions: (sessions) => set({ sessions }),

      setActiveSession: (id) => set({ activeSessionId: id }),

      addSession: (session) => set((s) => ({ sessions: [session, ...s.sessions] })),

      updateSessionTitle: (id, title) =>
        set((s) => ({
          sessions: s.sessions.map((sess) => (sess.id === id ? { ...sess, title } : sess)),
        })),

      removeSession: (id) =>
        set((s) => ({
          sessions: s.sessions.filter((sess) => sess.id !== id),
          activeSessionId: s.activeSessionId === id ? null : s.activeSessionId,
          messages: Object.fromEntries(Object.entries(s.messages).filter(([k]) => k !== id)),
        })),

      setMessages: (sessionId, messages) => set((s) => ({ messages: { ...s.messages, [sessionId]: messages } })),

      addMessage: (sessionId, message) =>
        set((s) => ({
          messages: { ...s.messages, [sessionId]: [...(s.messages[sessionId] ?? []), message] },
        })),

      updateMessage: (sessionId, messageId, updates) =>
        set((s) => ({
          messages: {
            ...s.messages,
            [sessionId]: (s.messages[sessionId] ?? []).map((m) => (m.id === messageId ? { ...m, ...updates } : m)),
          },
        })),

      removeMessage: (sessionId, messageId) =>
        set((s) => ({
          messages: {
            ...s.messages,
            [sessionId]: (s.messages[sessionId] ?? []).filter((m) => m.id !== messageId),
          },
        })),

      replaceMessages: (sessionId, messages) =>
        set((s) => ({ messages: { ...s.messages, [sessionId]: messages } })),

      setLoading: (isLoading) => set({ isLoading }),

      toggleSidebar: () => set((s) => ({ isSidebarOpen: !s.isSidebarOpen })),
      setSidebarOpen: (v) => set({ isSidebarOpen: v }),
      toggleSidebarCollapsed: () => set((s) => ({ isSidebarCollapsed: !s.isSidebarCollapsed })),
      setSidebarWidth: (width) => set({ sidebarWidth: Math.min(420, Math.max(240, width)) }),
    }),
    {
      name: "vora-assistant-store",
      partialize: (s) => ({
        sessions: s.sessions,
        activeSessionId: s.activeSessionId,
        isSidebarOpen: s.isSidebarOpen,
        isSidebarCollapsed: s.isSidebarCollapsed,
        sidebarWidth: s.sidebarWidth,
      }),
    }
  )
);
