import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { auth } from "@/auth";
import { PageTransition } from "@/components/PageTransition";
import { Sidebar } from "@/components/dashboard/Sidebar";
import type { StatusResponse } from "@/lib/types";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

async function getStatus(token: string): Promise<StatusResponse | null> {
  const res = await fetch(`${BACKEND_URL}/results/status`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  return res.json();
}

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.accessToken) redirect("/login");

  const status = await getStatus(session.accessToken);

  return (
    <div className="flex min-h-screen">
      <Sidebar
        tenantName={status?.tenant_name ?? session.tenantName ?? ""}
        userName={status?.name ?? ""}
        avatarUrl={status?.avatar_url ?? null}
        isAdmin={session.role === "tenant_admin"}
        isManager={session.role === "manager" || session.role === "tenant_admin"}
      />
      <main className="flex-1 px-10 py-8 overflow-x-hidden bg-paper min-h-screen">
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
