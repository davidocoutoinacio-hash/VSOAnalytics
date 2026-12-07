// Proxy SSE dedicado: o /api/proxy/[...path] genérico faz arrayBuffer() no corpo da resposta
// inteira, o que não serve pra streaming -- este repassa o ReadableStream do FastAPI direto
// pro browser. tenant/assistant_name/persona_blurb nunca passam por aqui: o backend já deriva
// tudo isso do JWT (ver backend/routers/assistant.py), então não há nada pra forjar no body.

import { NextRequest } from "next/server";

import { auth } from "@/auth";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.accessToken) {
    return new Response(JSON.stringify({ error: "Não autorizado." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = await req.text();

  const upstream = await fetch(`${BACKEND_URL}/assistant/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.accessToken}`,
    },
    body,
  });

  if (!upstream.ok || !upstream.body) {
    const err = await upstream.text().catch(() => "Erro desconhecido");
    return new Response(err, { status: upstream.status });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    },
  });
}
