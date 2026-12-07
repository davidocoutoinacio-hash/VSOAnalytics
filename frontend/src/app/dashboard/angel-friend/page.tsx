import Link from "next/link";

import { ChevronLeftIcon } from "@/components/icons";

export default function AngelFriendPage() {
  return (
    <div>
      <div className="flex items-center gap-3 mb-8">
        <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
          <ChevronLeftIcon />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-ink">Anjo da Guarda</h1>
      </div>

      <div className="rounded-2xl border border-mist bg-surface p-10 text-center max-w-lg">
        <p className="font-medium mb-2">Você já ouviu falar sobre o Anjo da Guarda?</p>
        <p className="text-sm text-muted">
          Descubra o que é e como participar assim que essa funcionalidade estiver disponível para sua empresa.
        </p>
      </div>
    </div>
  );
}
