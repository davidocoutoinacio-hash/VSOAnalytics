"use client";

import Image from "next/image";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

/** Layout/structure Reused pattern
 * (card-on-gradient-background, header bar, input styling), adapted to VSO Analytics' 3-field
 * login (empresa/e-mail/senha instead of just usuário) and its own signIn() call. Brand identity
 * (logo-vso, VSO terracotta) replaces the ported design's original blue. The reference
 * design's top/bottom gradient bars became two fixed vertical bars (both VSO terracotta), now
 * rendered app-wide in layout.tsx so they're visible on every screen, not just this one.
 * "Esqueceu senha" / "criar conta" links were dropped since those flows don't exist in
 * VSO Analytics yet (no forgot-password or self-serve register page). */
export default function LoginPage() {
  const router = useRouter();
  const [tenantSlug, setTenantSlug] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await signIn("credentials", { tenantSlug, email, password, redirect: false });
    setLoading(false);
    if (res?.error) {
      setError("Empresa, e-mail ou senha incorretos.");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  const inputClass =
    "w-full px-4 py-2.5 rounded-lg border border-gray-300 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#CC785C]/30 focus:border-[#CC785C] transition-all";

  return (
    <div className="auth-bg min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          <div className="bg-white border-b border-gray-200 px-6 py-6 flex items-center gap-4">
            <div className="logo-neon-glow h-20 w-20 flex items-center justify-center flex-shrink-0 rounded-xl overflow-hidden bg-white">
              <Image src="/logo-vso.png" alt="VSO" width={96} height={96} unoptimized className="object-cover w-full h-full" />
            </div>
            <div>
              <p className="text-xs text-gray-600 font-medium">PLATAFORMA DE MÉTRICAS</p>
              <p className="text-sm font-bold text-[#CC785C]">VSO ANALYTICS</p>
            </div>
          </div>

          <div className="px-6 py-8 animate-fade-in">
            <div className="mb-8">
              <p className="text-sm text-gray-500 mb-1">Acesse sua conta para continuar</p>
              <h1 className="text-2xl font-bold text-[#CC785C]">Bem-vindo de volta</h1>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <input
                  value={tenantSlug}
                  onChange={(e) => setTenantSlug(e.target.value)}
                  type="text"
                  placeholder="Empresa (slug)"
                  autoComplete="organization"
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="Seu e-mail"
                  autoComplete="username"
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  placeholder="Sua senha"
                  autoComplete="current-password"
                  className={inputClass}
                  required
                />
              </div>

              {error && <p className="text-xs text-red-500">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className={`w-full flex items-center justify-center gap-2 mt-2 font-semibold px-6 py-2.5 rounded-lg transition-all duration-200 ${
                  loading
                    ? "bg-gray-300 text-white cursor-not-allowed"
                    : "bg-[#CC785C] text-white hover:bg-[#A8503D] active:scale-95"
                }`}
              >
                {loading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.4 0 0 5.4 0 12h4z" />
                    </svg>
                    Entrando…
                  </>
                ) : (
                  "Entrar"
                )}
              </button>
            </form>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          © {new Date().getFullYear()} VSO Analytics. Todos os direitos reservados.
        </p>
      </div>
    </div>
  );
}
