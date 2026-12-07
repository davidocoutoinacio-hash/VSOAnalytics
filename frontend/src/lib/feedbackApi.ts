// Porte simplificado de outro serviço interno -- o backend do Vora já guarda
// content/macros na própria mensagem (models/assistant.py::AssistantMessage), então o payload de
// feedback não precisa duplicar isso, só o rating em PATCH /assistant/messages/{id}/feedback.

export async function submitFeedback(messageId: string, rating: "positive" | "negative"): Promise<void> {
  const res = await fetch(`/api/proxy/assistant/messages/${messageId}/feedback`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rating }),
  });
  if (!res.ok) {
    throw new Error(`Feedback falhou: ${res.status}`);
  }
}
