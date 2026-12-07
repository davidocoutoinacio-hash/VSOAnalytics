// Porte de outro serviço interno, apontado pros endpoints reais do Vora
// (/assistant/chat, /assistant/chat/stream via /api/proxy-assistant-stream) em vez do backend
// FastAPI próprio (agora órfão) do outro serviço interno. O shape de resposta é o mesmo -- já foi desenhado
// assim na Fase 4 espelhando este formato.

export interface AssistantChatPayload {
  mensagem: string;
  session_id?: string;
}

export interface AssistantChatResponse {
  session_id: string;
  message_id: string;
  resposta: string;
  resposta_texto: string;
  macros_sugeridas: string[];
  modo: string;
  tempo_ms: number;
}

export async function sendMessage(payload: AssistantChatPayload, signal?: AbortSignal): Promise<AssistantChatResponse> {
  const res = await fetch("/api/proxy/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => "Erro desconhecido");
    throw new Error(`Erro do assistente ${res.status}: ${err}`);
  }

  return res.json();
}

export async function streamMessage(
  payload: AssistantChatPayload,
  handlers: {
    onMeta?: (data: { session_id?: string }) => void;
    onToken?: (token: string) => void;
    onFinal?: (data: AssistantChatResponse) => void;
  },
  signal?: AbortSignal
): Promise<AssistantChatResponse> {
  const res = await fetch("/api/proxy-assistant-stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    const err = await res.text().catch(() => "Erro desconhecido");
    throw new Error(`Erro no streaming do assistente ${res.status}: ${err}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalData: AssistantChatResponse | null = null;

  const processEvent = (raw: string) => {
    const eventMatch = raw.match(/^event:\s*(.+)$/m);
    const dataMatch = raw.match(/^data:\s*(.+)$/m);
    if (!eventMatch || !dataMatch) return;

    const event = eventMatch[1].trim();
    const data = JSON.parse(dataMatch[1]);
    if (event === "meta") handlers.onMeta?.(data);
    if (event === "token") handlers.onToken?.(data.text ?? "");
    if (event === "final") {
      finalData = data;
      handlers.onFinal?.(data);
    }
    if (event === "error") throw new Error(data.detail ?? "Erro ao processar pergunta");
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const rawEvent = buffer.slice(0, boundary).trim();
      buffer = buffer.slice(boundary + 2);
      if (rawEvent) processEvent(rawEvent);
      boundary = buffer.indexOf("\n\n");
    }
  }

  if (!finalData) throw new Error("Stream encerrado sem resposta final.");
  return finalData;
}

export async function healthCheck(): Promise<boolean> {
  try {
    const res = await fetch("/api/proxy/health", { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}
