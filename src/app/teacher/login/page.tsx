"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { api, Spinner } from "@/components/ui";

export default function TeacherLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ configured: boolean }>("/api/teacher/setup").then((r) => {
      if (!r.ok || !r.data.configured) router.replace("/teacher/setup");
      else setChecking(false);
    });
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    setError("");
    const r = await api("/api/teacher/login", { method: "POST", json: { password } });
    setLoading(false);
    if (r.ok) router.push("/teacher/dashboard");
    else if (r.error === "setup_required") router.replace("/teacher/setup");
    else setError(r.error ?? "ログインできませんでした");
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-400">
        <Spinner size={24} />
      </main>
    );
  }

  return (
    <AuthCard title="教員ログイン" subtitle="授業・GW・質問の管理画面に入ります">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="pw" className="label">
            パスワード
          </label>
          <input
            id="pw"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
            autoFocus
          />
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button type="submit" disabled={loading || !password} className="btn btn-primary w-full">
          {loading ? <Spinner /> : "ログイン"}
        </button>
      </form>
    </AuthCard>
  );
}
