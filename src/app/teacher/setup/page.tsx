"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { api, Spinner } from "@/components/ui";

export default function TeacherSetupPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ configured: boolean }>("/api/teacher/setup").then((r) => {
      if (r.ok && r.data.configured) router.replace("/teacher/login");
      else setChecking(false);
    });
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 4) return setError("4文字以上で入力してください");
    if (password !== confirm) return setError("確認用のパスワードが一致しません");
    setLoading(true);
    setError("");
    const r = await api("/api/teacher/setup", { method: "POST", json: { password } });
    setLoading(false);
    if (r.ok) router.push("/teacher/dashboard");
    else setError(r.error ?? "設定できませんでした");
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-400">
        <Spinner size={24} />
      </main>
    );
  }

  return (
    <AuthCard title="はじめの設定" subtitle="教員用のパスワードを決めてください">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="pw" className="label">
            パスワード（4文字以上）
          </label>
          <input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input" autoFocus />
        </div>
        <div>
          <label htmlFor="pw2" className="label">
            確認のためもう一度
          </label>
          <input id="pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input" />
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button type="submit" disabled={loading} className="btn btn-primary w-full">
          {loading ? <Spinner /> : "設定して始める"}
        </button>
      </form>
    </AuthCard>
  );
}
