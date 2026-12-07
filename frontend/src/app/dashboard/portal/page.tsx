import Link from "next/link";

import { ChevronLeftIcon } from "@/components/icons";

export default function PortalDashboardPage() {
  return (
    <div>
      <div className="flex items-center gap-3 mb-8">
        <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
          <ChevronLeftIcon />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-ink">Portal Dashboard</h1>
      </div>

      <div className="rounded-2xl border border-mist bg-surface p-10 text-center max-w-lg">
        <p className="font-medium mb-2">Opa!</p>
        <p className="text-sm text-muted">Não há dashboards disponíveis. Se houver dúvidas, verifique com sua liderança.</p>
      </div>
    </div>
  );
}
