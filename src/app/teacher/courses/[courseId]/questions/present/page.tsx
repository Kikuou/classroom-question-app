"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ChevronUp, Maximize, Minimize, Pin } from "lucide-react";
import { QrCode } from "@/components/QrCode";
import { usePolling } from "@/lib/hooks";
import { api, cx, Spinner } from "@/components/ui";

interface Question {
  id: number;
  content: string;
  authorName: string | null;
  status: string;
  likeCount: number;
  isHighlighted: boolean;
}

// 質問を教室のスクリーンに映す（賛成の多い順。ピン留めした質問を大きく表示）
export default function PresentQuestionsPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [name, setName] = useState("");
  const [items, setItems] = useState<Question[] | null>(null);
  const [origin, setOrigin] = useState("");
  const [full, setFull] = useState(false);
  const [showAnswered, setShowAnswered] = useState(false);

  useEffect(() => setOrigin(window.location.origin), []);
  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const load = useCallback(async () => {
    if (!name) {
      const c = await api<{ course: { name: string } }>(`/api/courses/${courseId}`);
      if (c.ok) setName(c.data.course.name);
    }
    const r = await api<Question[]>(`/api/courses/${courseId}/questions?sort=likes`);
    if (r.ok && Array.isArray(r.data)) setItems(r.data.filter((q) => q.status !== "hidden"));
  }, [courseId, name]);
  usePolling(load, 3000);

  if (!items) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-400">
        <Spinner size={28} />
      </main>
    );
  }
  const pinned = items.find((q) => q.isHighlighted);
  const rest = items.filter((q) => q.id !== pinned?.id && (showAnswered || q.status !== "answered"));
  const joinUrl = `${origin}/courses/${courseId}?tab=questions`;

  return (
    <main className="flex min-h-screen flex-col bg-slate-50">
      <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-6 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500">{name}</p>
          <p className="text-xl font-bold">みんなの質問</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={showAnswered} onChange={(e) => setShowAnswered(e.target.checked)} />
          回答済みも表示
        </label>
        <button
          className="icon-btn"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}))}
          title="全画面"
        >
          {full ? <Minimize size={20} /> : <Maximize size={20} />}
        </button>
      </div>
      <div className="flex flex-1 gap-6 p-6">
        <aside className="hidden w-[260px] shrink-0 lg:block">
          <div className="card p-4 text-center">
            <p className="mb-3 text-base font-bold">スマホで質問</p>
            <div className="flex justify-center">
              <QrCode url={joinUrl} size={210} />
            </div>
            <p className="mt-3 text-[13px] text-slate-500">匿名で送れます。いいと思う質問には賛成を押してください。</p>
          </div>
        </aside>
        <section className="min-w-0 flex-1 space-y-4">
          {pinned && (
            <div className="rounded-3xl border-2 border-brand-300 bg-brand-50 p-7">
              <p className="flex items-center gap-2 text-lg font-bold text-brand-700">
                <Pin size={20} /> いま回答中
              </p>
              <p className="mt-2 whitespace-pre-wrap text-[32px] font-bold leading-snug text-brand-950">{pinned.content}</p>
            </div>
          )}
          {rest.length === 0 && !pinned ? (
            <div className="flex h-64 items-center justify-center text-2xl text-slate-400">質問を待っています</div>
          ) : (
            <ul className="space-y-3">
              {rest.map((q) => (
                <li key={q.id} className={cx("card flex items-center gap-5 px-6 py-4", q.status === "answered" && "opacity-50")}>
                  <div className="flex w-16 shrink-0 flex-col items-center rounded-2xl bg-brand-50 py-2 text-brand-700">
                    <ChevronUp size={24} strokeWidth={2.5} />
                    <span className="text-2xl font-bold leading-none">{q.likeCount}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-[24px] leading-snug text-slate-900">{q.content}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
