import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { auth } from "@/auth";
import { PageTransition } from "@/components/PageTransition";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.accessToken) redirect("/login");
  if (session.role !== "tenant_admin") redirect("/dashboard");

  return (
    <div className="flex min-h-screen">
      <AdminSidebar tenantName={session.tenantName ?? ""} />
      <main className="flex-1 p-8 overflow-x-hidden bg-paper min-h-screen">
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
