"use client";

// Porte de outro serviço interno, simplificado: lá o frontend gerenciava sua
// própria persistência via /api/chat/sessions|messages (Prisma, separado da chamada ao RAG). No
// Vora, POST /assistant/chat(/stream) já cria a sessão (se precisar) e persiste as duas
// mensagens numa tacada só -- não existe createSession/persistMessage/updatePersistedMessage
// separados aqui, só precisa reagir ao que a resposta/stream devolve.

import { useCallback, useEffect, useRef, useState } from "react";

import { ArticleSearchModal } from "@/components/assistant/ArticleSearchModal";
import { MessageBubble } from "@/components/assistant/MessageBubble";
import { MessageInput } from "@/components/assistant/MessageInput";
import { Sidebar } from "@/components/assistant/Sidebar";
import { TypingIndicator } from "@/components/assistant/TypingIndicator";
import { WelcomeScreen } from "@/components/assistant/WelcomeScreen";
import { useVoiceChat } from "@/hooks/useVoiceChat";
import { backendFetch } from "@/lib/api";
import { sendMessage, streamMessage, type AssistantChatResponse } from "@/lib/assistantApi";
import { AssistantBrandingProvider } from "@/lib/branding/AssistantBrandingProvider";
import type { AssistantMessageData, AssistantSessionData } from "@/lib/types";
import { useAssistantStore } from "@/store/assistantStore";

const PENDING_KEY = "__new__";

function isAbortError(err: unknown) {
  return err instanceof DOMException && err.name === "AbortError";
}

function markInterrupted(text: string) {
  const trimmed = text.trim();
  return trimmed ? `${trimmed}\n\n_Resposta interrompida._` : "_Resposta interrompida._";
}

export default function AssistantPage() {
  const [articleSearchOpen, setArticleSearchOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const {
    messages,
    isLoading,
    setMessages,
    addMessage,
    updateMessage,
    removeMessage,
    setLoading,
    removeSession,
    setSessions,
  } = useAssistantStore();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const responseAbortRef = useRef<AbortController | null>(null);
  const handleSendRef = useRef<(text: string) => void>(() => {});
  const speakRef = useRef<(text: string) => void>(() => {});
  const stopSpeakingRef = useRef<() => void>(() => {});

  const activeKey = sessionId ?? PENDING_KEY;
  const currentMessages = messages[activeKey] ?? [];

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await backendFetch<AssistantSessionData[]>("/assistant/sessions"));
    } catch {
      /* silencioso */
    }
  }, [setSessions]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [currentMessages.length, isLoading]);

  const loadMessages = useCallback(
    async (id: string) => {
      if (messages[id]) return;
      try {
        const data = await backendFetch<AssistantMessageData[]>(`/assistant/sessions/${id}/messages`);
        setMessages(id, data);
      } catch {
        /* silencioso */
      }
    },
    [messages, setMessages]
  );

  const handleNewChat = useCallback(() => {
    setSessionId(null);
    setMessages(PENDING_KEY, []);
  }, [setMessages]);

  const handleSelectSession = useCallback(
    async (id: string) => {
      setSessionId(id);
      await loadMessages(id);
    },
    [loadMessages]
  );

  const handleDeleteSession = useCallback(
    async (id: string) => {
      try {
        await backendFetch(`/assistant/sessions/${id}`, { method: "DELETE" });
        removeSession(id);
        if (sessionId === id) setSessionId(null);
      } catch {
        /* silencioso */
      }
    },
    [removeSession, sessionId]
  );

  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      const previous = currentMessages;
      removeMessage(activeKey, messageId);
      if (messageId.startsWith("tmp-")) return;
      try {
        await backendFetch(`/assistant/messages/${messageId}`, { method: "DELETE" });
      } catch {
        setMessages(activeKey, previous);
      }
    },
    [activeKey, currentMessages, removeMessage, setMessages]
  );

  const handleSend = useCallback(
    async (text: string) => {
      if (!text.trim() || isLoading) return;
      stopSpeakingRef.current();
      setLoading(true);

      const isNewConversation = !sessionId;
      const workingKey = sessionId ?? PENDING_KEY;

      const userMsg: AssistantMessageData = {
        id: `tmp-user-${Date.now()}`,
        sender_type: "user",
        content: text,
        macros: [],
        rating: null,
        created_at: new Date().toISOString(),
      };
      addMessage(workingKey, userMsg);

      const aiMsgId = `tmp-ai-${Date.now()}`;
      const aiMsg: AssistantMessageData = {
        id: aiMsgId,
        sender_type: "ai",
        content: "",
        macros: [],
        rating: null,
        created_at: new Date().toISOString(),
      };
      addMessage(workingKey, aiMsg);

      let realSessionId: string | null = sessionId;
      let streamedText = "";
      const controller = new AbortController();
      responseAbortRef.current = controller;

      const migratePendingToReal = (realId: string) => {
        if (realSessionId) return;
        const pending = useAssistantStore.getState().messages[PENDING_KEY] ?? [];
        setMessages(realId, pending);
        realSessionId = realId;
        setSessionId(realId);
      };

      try {
        let result: AssistantChatResponse;
        try {
          result = await streamMessage(
            { mensagem: text, session_id: sessionId ?? undefined },
            {
              onMeta: (data) => {
                if (data.session_id) migratePendingToReal(data.session_id);
              },
              onToken: (token) => {
                streamedText += token;
                updateMessage(realSessionId ?? workingKey, aiMsgId, { content: streamedText });
              },
              onFinal: (data) => {
                migratePendingToReal(data.session_id);
                updateMessage(data.session_id, aiMsgId, {
                  id: data.message_id,
                  content: data.resposta_texto,
                  macros: data.macros_sugeridas,
                });
              },
            },
            controller.signal
          );
        } catch (err) {
          if (isAbortError(err)) {
            updateMessage(realSessionId ?? workingKey, aiMsgId, { content: markInterrupted(streamedText) });
            setLoading(false);
            responseAbortRef.current = null;
            return;
          }

          result = await sendMessage({ mensagem: text, session_id: sessionId ?? undefined }, controller.signal);
          migratePendingToReal(result.session_id);
          updateMessage(result.session_id, aiMsgId, {
            id: result.message_id,
            content: result.resposta_texto,
            macros: result.macros_sugeridas,
          });
        }
        responseAbortRef.current = null;
        setLoading(false);

        if (result.resposta_texto) speakRef.current(result.resposta_texto);
        if (isNewConversation) await loadSessions();
      } catch (err) {
        if (isAbortError(err)) {
          setLoading(false);
          responseAbortRef.current = null;
          return;
        }
        updateMessage(realSessionId ?? workingKey, aiMsgId, {
          content: "Desculpe, algo deu errado. Tente novamente.",
        });
        setLoading(false);
        responseAbortRef.current = null;
      }
    },
    [isLoading, sessionId, addMessage, updateMessage, setMessages, setLoading, loadSessions]
  );

  const handleStopGeneration = useCallback(() => {
    responseAbortRef.current?.abort();
    stopSpeakingRef.current();
  }, []);

  const handleRegenerate = useCallback(
    async (lastQuery: string, messageId: string) => {
      if (!lastQuery.trim() || isLoading || !sessionId) return;
      stopSpeakingRef.current();
      setLoading(true);

      updateMessage(sessionId, messageId, { content: "" });
      const prompt = `${lastQuery.trim()}\n\nResponda novamente com uma formulação diferente da resposta anterior, mantendo precisão, regras e macros aplicáveis.`;

      let streamedText = "";
      const controller = new AbortController();
      responseAbortRef.current = controller;

      try {
        let result: AssistantChatResponse;
        try {
          result = await streamMessage(
            { mensagem: prompt.slice(0, 1000), session_id: sessionId },
            {
              onToken: (token) => {
                streamedText += token;
                updateMessage(sessionId, messageId, { content: streamedText });
              },
              onFinal: (data) => {
                updateMessage(sessionId, messageId, {
                  id: data.message_id,
                  content: data.resposta_texto,
                  macros: data.macros_sugeridas,
                });
              },
            },
            controller.signal
          );
        } catch (err) {
          if (isAbortError(err)) {
            updateMessage(sessionId, messageId, { content: markInterrupted(streamedText) });
            setLoading(false);
            responseAbortRef.current = null;
            return;
          }
          result = await sendMessage({ mensagem: prompt.slice(0, 1000), session_id: sessionId }, controller.signal);
          updateMessage(sessionId, messageId, {
            id: result.message_id,
            content: result.resposta_texto,
            macros: result.macros_sugeridas,
          });
        }
        responseAbortRef.current = null;
        setLoading(false);
        if (result.resposta_texto) speakRef.current(result.resposta_texto);
      } catch (err) {
        if (isAbortError(err)) {
          setLoading(false);
          responseAbortRef.current = null;
          return;
        }
        updateMessage(sessionId, messageId, { content: "Desculpe, algo deu errado. Tente novamente." });
        setLoading(false);
        responseAbortRef.current = null;
      }
    },
    [isLoading, sessionId, updateMessage, setLoading]
  );

  const {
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
  } = useVoiceChat({ onTranscript: (text) => handleSendRef.current(text) });

  useEffect(() => {
    handleSendRef.current = handleSend;
  }, [handleSend]);

  useEffect(() => {
    speakRef.current = voiceEnabled ? speak : () => {};
    stopSpeakingRef.current = stopSpeaking;
  }, [speak, stopSpeaking, voiceEnabled]);

  return (
    <AssistantBrandingProvider>
      <div className="flex h-screen bg-brand-bg overflow-hidden">
        <Sidebar
          onNewChat={handleNewChat}
          onSelectSession={handleSelectSession}
          onDeleteSession={handleDeleteSession}
          onOpenArticleSearch={() => setArticleSearchOpen(true)}
        />

        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            {currentMessages.length === 0 ? (
              <WelcomeScreen onSuggestion={handleSend} />
            ) : (
              <div className="p-4 space-y-4 max-w-3xl mx-auto w-full">
                {currentMessages.map((msg, idx) => {
                  const isLastAI = msg.sender_type === "ai" && idx === currentMessages.length - 1 && !isLoading;
                  const lastQuery =
                    msg.sender_type === "ai"
                      ? (currentMessages
                          .slice(0, idx)
                          .reverse()
                          .find((m) => m.sender_type === "user")?.content ?? "")
                      : undefined;
                  return (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      macros={msg.macros}
                      isLast={isLastAI}
                      onQuickReply={isLastAI ? handleSend : undefined}
                      onRegenerate={isLastAI ? () => void handleRegenerate(lastQuery ?? "", msg.id) : undefined}
                      onDelete={() => void handleDeleteMessage(msg.id)}
                      onSpeak={
                        msg.sender_type === "ai" && msg.content?.trim()
                          ? () => speak(msg.content.replace(/[*_`#>~[\]()]/g, "").trim())
                          : undefined
                      }
                    />
                  );
                })}
                {isLoading && currentMessages[currentMessages.length - 1]?.sender_type !== "ai" && <TypingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <MessageInput
            onSend={handleSend}
            isLoading={isLoading}
            placeholder="Pergunte sobre pedidos, devoluções, entregas…"
            isListening={isListening}
            isSpeaking={isSpeaking}
            voiceEnabled={voiceEnabled}
            voiceSupported={voiceSupported}
            voices={voices}
            selectedVoiceURI={selectedVoiceURI}
            onMicClick={() => (isListening ? stopListening() : startListening())}
            onStopSpeaking={stopSpeaking}
            onToggleVoice={toggleVoice}
            onVoiceChange={setSelectedVoiceURI}
            onStopGeneration={handleStopGeneration}
          />
        </div>

        <ArticleSearchModal open={articleSearchOpen} onClose={() => setArticleSearchOpen(false)} />
      </div>
    </AssistantBrandingProvider>
  );
}
