import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

async function handler(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const session = await auth();
  const token = session?.accessToken;
  const { path } = await context.params;
  const url = `${BACKEND_URL}/${path.join("/")}${req.nextUrl.search}`;

  const headers: Record<string, string> = {};
  const contentType = req.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const init: RequestInit = { method: req.method, headers };
  if (!["GET", "HEAD"].includes(req.method)) {
    init.body = await req.arrayBuffer();
  }

  const res = await fetch(url, init);
  // 204/205/304 are defined as having no body -- the Response constructor throws if given one
  // (even an empty ArrayBuffer) alongside one of these statuses, so this must pass null.
  const noBody = [204, 205, 304].includes(res.status);
  const body = noBody ? null : await res.arrayBuffer();
  return new NextResponse(body, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as DELETE,
  handler as PATCH,
};
