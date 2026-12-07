"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  ChevronsLeft,
  ChevronsRight,
  GripVertical,
  LogOut,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";

import { useAssistantBranding } from "@/lib/branding/AssistantBrandingProvider";
import { cn } from "@/lib/cn";
import { formatRelativeTime, truncate } from "@/lib/assistantFormat";
import { backendFetch } from "@/lib/api";
import type { AssistantSessionData } from "@/lib/types";
import { useAssistantStore } from "@/store/assistantStore";

interface ProfileMe {
  name: string;
  email: string;
}

export function Sidebar({
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onOpenArticleSearch,
}: {
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenArticleSearch?: () => void;
}) {
  const [user, setUser] = useState<ProfileMe | null>(null);
  const branding = useAssistantBranding();
  const {
    sessions,
    activeSessionId,
    isSidebarOpen,
    isSidebarCollapsed,
    sidebarWidth,
    setSessions,
    setSidebarOpen,
    toggleSidebarCollapsed,
    setSidebarWidth,
  } = useAssistantStore();
  const [isResizing, setIsResizing] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const deleteDialogRef = useRef<HTMLDivElement>(null);
  const effectiveWidth = isSidebarCollapsed ? 76 : sidebarWidth;

  useEffect(() => {
    backendFetch<ProfileMe>("/profile/me").then(setUser).catch(() => {});
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const data = await backendFetch<AssistantSessionData[]>("/assistant/sessions");
      setSessions(data);
    } catch {
      /* silencioso -- lista fica vazia, sem toast */
    }
  }, [setSessions]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (!sessionToDelete) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!deleteDialogRef.current?.contains(event.target as Node)) {
        setSessionToDelete(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [sessionToDelete]);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (event: MouseEvent) => {
      setSidebarWidth(event.clientX);
    };
    const handleMouseUp = () => setIsResizing(false);

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing, setSidebarWidth]);

  return (
    <>
      {isSidebarOpen && <div className="fixed inset-0 bg-black/20 z-20 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside
        style={{ width: effectiveWidth }}
        className={cn(
          "fixed md:relative z-30 h-full flex flex-col",
          "sidebar-elegant",
          "transition-[transform,width] duration-300",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        <div className={cn("border-b border-brand-border", isSidebarCollapsed ? "p-3 pb-4" : "p-5 pb-6")}>
          <div className={cn("flex items-center gap-3", isSidebarCollapsed ? "mb-4 justify-center" : "mb-6")}>
            <div
              className={cn(
                "flex-shrink-0 rounded-full overflow-hidden flex items-center justify-center shadow-[0_2px_6px_rgba(204,120,92,0.15)]",
                isSidebarCollapsed ? "w-11 h-11" : "w-14 h-14"
              )}
            >
              <img
                src={branding.logo_url || "/logo-sandrinho.png"}
                alt={`Logo ${branding.assistant_name}`}
                className="brand-logo w-full h-full object-cover scale-110"
                style={{ imageRendering: "crisp-edges" }}
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                  (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
                }}
              />
              <div className="hidden w-full h-full gradient-brand rounded-full flex items-center justify-center">
                <Bot className="w-6 h-6 text-white" />
              </div>
            </div>
            <div className={cn("flex-1 min-w-0", isSidebarCollapsed && "hidden")}>
              <p className="text-xs font-semibold text-brand-primary leading-tight tracking-wider">
                SANDRINHO
                <br />
                ANALISTA
              </p>
              <p className="text-xs text-brand-text-secondary leading-tight mt-0.5">Assistente</p>
            </div>
            {!isSidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title="Minimizar painel"
                className="hidden md:flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-brand-text-secondary transition-all hover:bg-brand-primary-lighter hover:text-brand-primary"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {isSidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title="Voltar ao tamanho normal"
              className="hidden md:flex mb-3 h-9 w-full items-center justify-center rounded-xl border border-brand-primary-light bg-white text-brand-primary shadow-sm transition-all hover:bg-brand-primary-lighter"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={onNewChat}
            title="Nova conversa"
            className={cn(
              "w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-brand-primary text-white text-sm font-semibold transition-all duration-200 shadow-[0_2px_8px_rgba(204,120,92,0.3)] hover:shadow-[0_6px_16px_rgba(204,120,92,0.4)] hover:bg-brand-primary-dark active:scale-95 relative overflow-hidden group",
              isSidebarCollapsed && "h-11 px-0 rounded-xl"
            )}
          >
            <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 transition-all duration-200" />
            <Plus className="w-4 h-4 relative z-10" />
            <span className={cn("relative z-10", isSidebarCollapsed && "hidden")}>Nova conversa</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {onOpenArticleSearch && (
            <button
              type="button"
              onClick={onOpenArticleSearch}
              title="Base de conhecimento"
              className={cn("sidebar-item w-full mb-3", isSidebarCollapsed && "justify-center px-2")}
            >
              <BookOpen className="w-4 h-4 shrink-0 text-brand-text-secondary" />
              <span className={cn(isSidebarCollapsed && "hidden")}>Base de conhecimento</span>
            </button>
          )}

          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-2">
              <div className="w-14 h-14 bg-brand-primary-lighter rounded-3xl flex items-center justify-center mb-4 shadow-[0_2px_6px_rgba(204,120,92,0.1)]">
                <Sparkles className="w-7 h-7 text-brand-primary" />
              </div>
              <p className={cn("text-sm font-semibold text-brand-text leading-tight mb-1", isSidebarCollapsed && "hidden")}>
                Nenhuma conversa ainda
              </p>
              <p className={cn("text-xs text-brand-text-secondary leading-relaxed", isSidebarCollapsed && "hidden")}>
                Clique em &quot;Nova conversa&quot; para começar
              </p>
            </div>
          ) : (
            <>
              <p
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-widest text-brand-text-secondary px-2 mb-3",
                  isSidebarCollapsed && "sr-only"
                )}
              >
                Histórico de conversas
              </p>
              <div className="sessions-list">
                {sessions.map((sess: AssistantSessionData) => (
                  <div key={sess.id} className="relative">
                    <div
                      onClick={() => onSelectSession(sess.id)}
                      title={isSidebarCollapsed ? sess.title : undefined}
                      className={cn(
                        "sidebar-item group relative px-3 py-3",
                        isSidebarCollapsed && "justify-center px-2",
                        activeSessionId === sess.id && "active"
                      )}
                    >
                      <MessageSquare
                        className={cn(
                          "w-4 h-4 shrink-0 transition-colors",
                          activeSessionId === sess.id ? "text-brand-primary" : "text-brand-text-secondary"
                        )}
                      />
                      <div className={cn("flex-1 min-w-0", isSidebarCollapsed && "hidden")}>
                        <p className="truncate text-sm leading-tight font-medium">{truncate(sess.title, 28)}</p>
                        <p className="text-[10px] text-brand-text-secondary leading-tight mt-0.5">
                          {formatRelativeTime(sess.updated_at)}
                        </p>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSessionToDelete(sess.id);
                        }}
                        className={cn(
                          "opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-red-50/50 hover:text-red-500 text-brand-text-secondary transition-all duration-200",
                          isSidebarCollapsed && "hidden"
                        )}
                        title="Excluir conversa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {sessionToDelete === sess.id && (
                      <div
                        ref={deleteDialogRef}
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => event.stopPropagation()}
                        className="absolute right-2 top-full z-40 mt-2 w-72 rounded-2xl border border-red-100 bg-white p-3 text-left shadow-[0_18px_50px_rgba(15,23,42,0.22)]"
                      >
                        <div className="flex items-start gap-2">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-500">
                            <AlertTriangle className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">Deletar conversa?</p>
                            <p className="mt-1 text-xs leading-relaxed text-slate-500">
                              Esta ação não pode ser desfeita e não será possível recuperar esta conversa.
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSessionToDelete(null)}
                            className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSessionToDelete(null);
                              onDeleteSession(sess.id);
                            }}
                            className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                          >
                            Deletar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div
          className={cn(
            "border-t border-brand-border bg-gradient-to-t from-brand-primary-lighter/30 to-transparent",
            isSidebarCollapsed ? "p-3" : "p-4"
          )}
        >
          <div
            className={cn(
              "flex items-center gap-3 p-3 rounded-2xl hover:bg-white/50 cursor-pointer group transition-all duration-200",
              isSidebarCollapsed && "justify-center px-0"
            )}
          >
            <div className="w-9 h-9 bg-brand-primary rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-[0_2px_4px_rgba(204,120,92,0.2)]">
              {user?.name?.charAt(0)?.toUpperCase() ?? <User className="w-4 h-4" />}
            </div>
            <div className={cn("flex-1 min-w-0", isSidebarCollapsed && "hidden")}>
              <p className="text-sm font-semibold text-brand-text truncate leading-tight">{user?.name ?? "Usuário"}</p>
              <p className="text-[10px] text-brand-text-secondary truncate leading-tight mt-0.5">{user?.email ?? ""}</p>
            </div>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              title="Sair da conta"
              className={cn(
                "p-1.5 rounded-lg text-brand-text-secondary hover:text-red-500 hover:bg-red-50/50 transition-all duration-200",
                isSidebarCollapsed && "hidden"
              )}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!isSidebarCollapsed && (
          <button
            type="button"
            aria-label="Ajustar largura do painel lateral"
            onMouseDown={(event) => {
              event.preventDefault();
              setIsResizing(true);
            }}
            className="absolute right-0 top-0 hidden h-full w-2 translate-x-1/2 cursor-col-resize items-center justify-center text-slate-300 transition-colors hover:text-brand-primary md:flex"
          >
            <GripVertical className="h-5 w-5" />
          </button>
        )}
      </aside>
    </>
  );
}
