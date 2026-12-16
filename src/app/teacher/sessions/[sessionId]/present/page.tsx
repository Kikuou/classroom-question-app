"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Maximize, Minimize, Lock, LockOpen, LayoutGrid, Square, ChevronLeft, ChevronRight, Eye, EyeOff, QrCode as QrIcon, Users } from "lucide-react";
import { QrCode } from "@/components/QrCode";
import { usePolling } from "@/lib/hooks";
import { api, toast, cx, Spinner } from "@/components/ui";

interface SessionInfo {
  id: number;
  title: string;
  courseName: string;
  discussionOpen: boolean;
}
interface Resp {
  id: number;
  answer: string;
  groupLabel: string | null;
}
interface ResultPrompt {
  id: number;
  content: string;
  responses: Resp[];
}

export default function PresentSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [prompts, setPrompts] = useState<ResultPrompt[] | null>(null);
  const [qi, setQi] = useState(0);
  const [mode, setMode] = useState<"wall" | "spot">("wall");
  const [spot, setSpot] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [showQr, setShowQr] = useState(true);
  const [group, setGroup] = useState("");
  const [full, setFull] = useState(false);
  const [origin, setOrigin] = useState("");
  const [denied, setDenied] = useState(false);

  useEffect(() => setOrigin(window.location.origin), []);

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([
      api<SessionInfo>(`/api/sessions/${sessionId}`),
      api<{ prompts: ResultPrompt[]; discussionOpen: boolean }>(`/api/sessions/${sessionId}/results`),
    ]);
    if (s.status === 401 || r.status === 401 || r.status === 403) return setDenied(true);
    if (s.ok) setSession(s.data);
    if (r.ok) setPrompts(r.data.prompts ?? []);
  }, [sessionId]);
  usePolling(load, 3000);

  // 締切後は回答を最初から表示
  useEffect(() => {
    if (session && !session.discussionOpen) setReveal(true);
  }, [session?.discussionOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = prompts?.[Math.min(qi, (prompts?.length ?? 1) - 1)];
  const groups = useMemo(() => {
    const s = new Set<string>();
    p?.responses.forEach((r) => r.groupLabel && s.add(r.groupLabel));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
  }, [p]);
  const list = (p?.responses ?? []).filter((r) => !group || r.groupLabel === group);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") mode === "spot" ? setSpot((v) => Math.min(v + 1, list.length - 1)) : setQi((v) => Math.min(v + 1, (prompts?.length ?? 1) - 1));
      if (e.key === "ArrowLeft") mode === "spot" ? setSpot((v) => Math.max(v - 1, 0)) : setQi((v) => Math.max(v - 1, 0));
      if (/^[1-9]$/.test(e.key)) setQi(Math.min(Number(e.key) - 1, (prompts?.length ?? 1) - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, list.length, prompts?.length]);

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleOpen = async () => {
    if (!session) return;
    const next = !session.discussionOpen;
    const r = await api(`/api/sessions/${session.id}`, { method: "PATCH", json: { discussionOpen: next } });
    if (r.ok) {
      setSession({ ...session, discussionOpen: next });
      toast(next ? "回答受付を再開しました" : "締め切りました");
    }
  };

  if (denied) {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">教員としてログインしてから開いてください</main>;
  }
  if (!session || !prompts) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-400">
        <Spinner size={28} />
      </main>
    );
  }

  const joinUrl = `${origin}/session/${session.id}`;
  const spotIdx = Math.min(spot, Math.max(list.length - 1, 0));

  return (
    <main className="flex min-h-screen flex-col bg-slate-50">
      {/* 上部バー */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-6 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-500">{session.courseName}</p>
          <p className="truncate text-xl font-bold">{session.title}</p>
        </div>
        <span className={cx("chip px-3 py-1 text-sm", session.discussionOpen ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>
          {session.discussionOpen ? "回答受付中" : "締切"}
        </span>
        <button className="btn btn-secondary btn-sm" onClick={toggleOpen}>
          {session.discussionOpen ? <><Lock size={16} />締め切る</> : <><LockOpen size={16} />再開</>}
        </button>
        <button className="icon-btn" onClick={() => setShowQr((v) => !v)} title="QRコードの表示切替">
          <QrIcon size={20} />
        </button>
        <button
          className="icon-btn"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}))}
          title="全画面"
        >
          {full ? <Minimize size={20} /> : <Maximize size={20} />}
        </button>
      </div>

      <div className="flex flex-1 gap-6 p-6">
        {showQr && (
          <aside className="hidden w-[260px] shrink-0 flex-col items-center gap-3 lg:flex">
            <div className="card w-full p-4 text-center">
              <p className="mb-3 text-base font-bold">スマホで参加</p>
              <div className="flex justify-center">
                <QrCode url={joinUrl} size={210} />
              </div>
              <p className="mt-3 break-all text-[13px] text-slate-500">{joinUrl}</p>
            </div>
          </aside>
        )}

        <section className="flex min-w-0 flex-1 flex-col">
          {prompts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-2xl text-slate-400">まだ問題がありません</div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {prompts.map((x, k) => (
                  <button
                    key={x.id}
                    onClick={() => {
                      setQi(k);
                      setSpot(0);
                      setGroup("");
                    }}
                    className={cx(
                      "rounded-full px-4 py-1.5 text-base font-semibold",
                      k === qi ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200"
                    )}
                  >
                    Q{k + 1}
                    <span className={cx("ml-1.5 text-sm font-medium", k === qi ? "text-brand-100" : "text-slate-400")}>{x.responses.length}</span>
                  </button>
                ))}
                <div className="ml-auto flex items-center gap-1">
                  <button className={cx("icon-btn", mode === "wall" && "bg-slate-200 text-slate-900")} onClick={() => setMode("wall")} title="カードで一覧">
                    <LayoutGrid size={20} />
                  </button>
                  <button className={cx("icon-btn", mode === "spot" && "bg-slate-200 text-slate-900")} onClick={() => setMode("spot")} title="1件ずつ大きく">
                    <Square size={20} />
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setReveal((v) => !v)}>
                    {reveal ? <><EyeOff size={17} />回答を隠す</> : <><Eye size={17} />回答を表示</>}
                  </button>
                </div>
              </div>

              <div className="card mb-5 p-6">
                <p className="text-sm font-bold text-brand-600">Q{qi + 1}</p>
                <p className="mt-1 whitespace-pre-wrap text-[28px] font-bold leading-snug text-slate-900">{p?.content}</p>
              </div>

              {!reveal ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-500">
                  <Users size={48} className="text-slate-300" />
                  <p className="text-[64px] font-bold leading-none text-slate-900">{p?.responses.length ?? 0}</p>
                  <p className="text-xl">件の回答が届いています</p>
                  <button className="btn btn-secondary mt-4" onClick={() => setReveal(true)}>
                    <Eye size={18} /> 回答を表示する
                  </button>
                </div>
              ) : (
                <>
                  {groups.length > 1 && (
                    <div className="mb-4 flex flex-wrap gap-2">
                      {["", ...groups].map((g) => (
                        <button
                          key={g || "all"}
                          onClick={() => {
                            setGroup(g);
                            setSpot(0);
                          }}
                          className={cx("rounded-full px-3.5 py-1 text-base", group === g ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200")}
                        >
                          {g || "すべての班"}
                        </button>
                      ))}
                    </div>
                  )}
                  {list.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center text-2xl text-slate-400">まだ回答がありません</div>
                  ) : mode === "wall" ? (
                    <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
                      {list.map((r) => (
                        <div key={r.id} className="mb-4 break-inside-avoid rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-card animate-fade-up">
                          {r.groupLabel && <p className="mb-1 text-base font-bold text-brand-700">{r.groupLabel}</p>}
                          <p className="whitespace-pre-wrap text-[21px] leading-relaxed text-slate-900">{r.answer}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col">
                      <div className="card flex flex-1 flex-col justify-center px-10 py-10">
                        {list[spotIdx]?.groupLabel && <p className="mb-3 text-2xl font-bold text-brand-700">{list[spotIdx].groupLabel}</p>}
                        <p className="whitespace-pre-wrap text-[34px] font-medium leading-relaxed text-slate-900">{list[spotIdx]?.answer}</p>
                      </div>
                      <div className="mt-4 flex items-center justify-center gap-4">
                        <button className="btn btn-secondary" disabled={spotIdx === 0} onClick={() => setSpot(spotIdx - 1)}>
                          <ChevronLeft size={20} /> 前へ
                        </button>
                        <span className="text-lg text-slate-500">
                          {spotIdx + 1} / {list.length}
                        </span>
                        <button className="btn btn-secondary" disabled={spotIdx >= list.length - 1} onClick={() => setSpot(spotIdx + 1)}>
                          次へ <ChevronRight size={20} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
