"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ChevronLeftIcon } from "@/components/icons";
import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { ProfileData } from "@/lib/types";

export default function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  useEffect(() => {
    backendFetch<ProfileData>("/profile/me").then(setProfile);
  }, []);

  async function uploadAvatar(file: File) {
    setAvatarUploading(true);
    setAvatarError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/proxy/profile/me/avatar", { method: "PUT", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Erro ao enviar imagem");
      setProfile(data);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : String(err));
    } finally {
      setAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  }

  async function removeAvatar() {
    setAvatarUploading(true);
    setAvatarError(null);
    try {
      setProfile(await backendFetch<ProfileData>("/profile/me/avatar", { method: "DELETE" }));
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : String(err));
    } finally {
      setAvatarUploading(false);
    }
  }

  async function save() {
    if (!profile) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await backendFetch<ProfileData>("/profile/me", {
        method: "PUT",
        body: JSON.stringify({
          nickname: profile.nickname,
          bio: profile.bio,
          angel_friend_opt_out: profile.angel_friend_opt_out,
        }),
      });
      setProfile(updated);
      setMessage("Salvo com sucesso.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword() {
    setPasswordMessage(null);
    try {
      await backendFetch("/profile/me/password", {
        method: "PUT",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMessage("Senha alterada com sucesso.");
    } catch (err) {
      setPasswordMessage(err instanceof Error ? err.message : String(err));
    }
  }

  if (!profile) return <SkeletonLines />;

  const inputClass = "border border-mist rounded-lg px-3.5 py-2.5 bg-surface text-sm w-full";

  return (
    <div>
      <div className="flex items-center gap-3 mb-8">
        <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
          <ChevronLeftIcon />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-ink">Perfil</h1>
      </div>

      <div className="grid grid-cols-[220px_1fr] gap-10 max-w-2xl">
        <div className="flex flex-col items-center gap-3">
          <div className="w-40 h-40 rounded-full bg-mist flex items-center justify-center overflow-hidden">
            {profile.avatar_url ? (
              <Image
                src={profile.avatar_url}
                alt={profile.name}
                width={160}
                height={160}
                unoptimized
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-5xl text-muted font-display">{profile.name[0]}</span>
            )}
          </div>

          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadAvatar(file);
            }}
          />
          <div className="flex items-center gap-3 text-xs">
            <button
              onClick={() => avatarInputRef.current?.click()}
              disabled={avatarUploading}
              className="underline disabled:opacity-50"
            >
              {avatarUploading ? "Enviando…" : "Alterar foto"}
            </button>
            {profile.avatar_url && (
              <button onClick={removeAvatar} disabled={avatarUploading} className="text-info underline disabled:opacity-50">
                Remover
              </button>
            )}
          </div>
          {avatarError && <p className="text-xs text-info text-center">{avatarError}</p>}
        </div>

        <div className="flex flex-col gap-8">
          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">Meus dados</h2>
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-xs text-muted mb-1">Nome</p>
                <p className="text-sm">{profile.name}</p>
              </div>

              <label className="flex flex-col gap-1 text-xs text-muted">
                Pode me chamar de
                <input
                  className={inputClass}
                  value={profile.nickname ?? ""}
                  onChange={(e) => setProfile({ ...profile, nickname: e.target.value })}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-muted">
                Um pouco sobre mim
                <textarea
                  className={inputClass}
                  rows={4}
                  placeholder="Conte um pouco de sua história"
                  value={profile.bio ?? ""}
                  onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                />
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={profile.angel_friend_opt_out}
                  onChange={(e) => setProfile({ ...profile, angel_friend_opt_out: e.target.checked })}
                />
                Não desejo receber convites para ser Anjo da Guarda
              </label>

              {message && <p className="text-sm">{message}</p>}
              <button
                onClick={save}
                disabled={saving}
                className="w-fit px-6 py-2 rounded-lg bg-rail text-rail-ink text-sm font-medium disabled:opacity-50"
              >
                {saving ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </div>

          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">Minha senha</h2>
            <div className="flex flex-col gap-3 max-w-sm">
              <label className="flex flex-col gap-1 text-xs text-muted">
                Senha atual
                <input
                  type="password"
                  className={inputClass}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted">
                Nova senha
                <input
                  type="password"
                  className={inputClass}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              {passwordMessage && <p className="text-sm">{passwordMessage}</p>}
              <button
                onClick={changePassword}
                disabled={!currentPassword || !newPassword}
                className="w-fit px-6 py-2 rounded-lg border border-mist text-sm font-medium disabled:opacity-50"
              >
                Alterar senha
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
