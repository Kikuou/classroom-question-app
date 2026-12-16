"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ChevronRight, BookOpen, MessagesSquare, Users, CircleCheck } from "lucide-react";
import { getClientId } from "@/lib/client-id";
import { usePolling } from "@/lib/hooks";
import { CardSkeleton, EmptyState, ErrorState, Chip, cx, api } from "@/components/ui";
import { formatAcademicYear } from "@/lib/academic-year";

interface ActiveItem {
  sessionId: number;
  sessionTitle: string;
  courseId: number;
  courseName: string;
  promptCount: number;
  answeredCount: number;
}
interface CourseItem {
  id: number;
  name: string;
  academicYear: number | null;
  questionsOpen: boolean;
  pendingCount: number;
  answeredCount: number;
  sessionCount: number;
}
interface HomeData {
  active: ActiveItem[];
  courses: CourseItem[];
}

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await api<HomeData>(`/api/discussions?clientId=${encodeURIComponent(getClientId())}&_t=${Date.now()}`);
    if (r.ok) {
      setData({ active: r.data.active ?? [], courses: r.data.courses ?? [] });
      setError("");
    } else if (!data) {
      setError(r.error ?? "読み込みに失敗しました");
    }
  }, [data]);

  usePolling(load, 10_000);

  return (
    <main className="min-h-screen pb-16">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
            <MessagesSquare size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight">授業GW・質問</h1>
            <p className="text-[13px] text-slate-500">グループワークの回答と、先生への質問</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-8 px-4 py-6">
        {error ? (
          <ErrorState message={error} onRetry={() => location.reload()} />
        ) : !data ? (
          <CardSkeleton rows={3} />
        ) : (
          <>
            {/* いま参加できるGW */}
            <section>
              <h2 className="section-title mb-3">いま参加できるGW</h2>
              {data.active.length === 0 ? (
                <div className="card">
                  <EmptyState
                    icon={<Users size={24} />}
                    title="受付中のGWはありません"
                    body="先生がGWを始めると、ここに表示されます。"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {data.active.map((a) => (
                    <ActiveCard key={a.sessionId} item={a} />
                  ))}
                </div>
              )}
            </section>

            {/* 授業一覧 */}
            <section>
              <h2 className="section-title mb-3">授業</h2>
              {data.courses.length === 0 ? (
                <div className="card">
                  <EmptyState icon={<BookOpen size={24} />} title="公開中の授業はまだありません" />
                </div>
              ) : (
                <ul className="card divide-y divide-slate-100 overflow-hidden">
                  {data.courses.map((c) => (
                    <li key={c.id}>
                      <Link href={`/courses/${c.id}`} className="flex items-center gap-3 px-4 py-4 transition-colors hover:bg-slate-50 active:bg-slate-100">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <BookOpen size={20} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">
                            {c.name}
                            {/* 同じ名前の授業が複数年度あるときだけ年度を表示 */}
                            {data.courses.filter((x) => x.name === c.name).length > 1 && (
                              <span className="ml-1.5 text-[13px] font-normal text-slate-500">{formatAcademicYear(c.academicYear)}</span>
                            )}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px] text-slate-500">
                            <span>GW {c.sessionCount}回</span>
                            <span>質問 {c.pendingCount + c.answeredCount}件</span>
                          </p>
                        </div>
                        <ChevronRight size={20} className="shrink-0 text-slate-300" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <footer className="mx-auto max-w-2xl px-4 text-center">
        <Link href="/teacher/login" className="text-[13px] text-slate-400 hover:text-slate-600">
          教員の方はこちら
        </Link>
      </footer>
    </main>
  );
}

function ActiveCard({ item }: { item: ActiveItem }) {
  const done = item.promptCount > 0 && item.answeredCount >= item.promptCount;
  const started = item.answeredCount > 0;
  const pct = item.promptCount > 0 ? Math.round((item.answeredCount / item.promptCount) * 100) : 0;
  return (
    <Link
      href={`/session/${item.sessionId}`}
      className="card block p-4 transition-shadow hover:shadow-lift active:scale-[0.995]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[13px] font-medium text-brand-700">{item.courseName}</p>
        <Chip tone="success" dot>
          受付中
        </Chip>
      </div>
      <p className="mt-1 text-lg font-bold leading-snug text-slate-900">{item.sessionTitle}</p>
      {item.promptCount > 0 ? (
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className={cx("h-full rounded-full transition-all", done ? "bg-emerald-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-[13px] text-slate-500">
            {item.answeredCount} / {item.promptCount} 問
          </span>
        </div>
      ) : (
        <p className="mt-2 text-[13px] text-slate-500">先生が問題を準備しています</p>
      )}
      <div
        className={cx(
          "btn mt-4 w-full",
          done ? "btn-secondary" : "btn-primary"
        )}
      >
        {done ? (
          <>
            <CircleCheck size={18} className="text-emerald-600" />
            回答済み・見直す
          </>
        ) : started ? (
          "続きを回答する"
        ) : (
          "参加する"
        )}
      </div>
    </Link>
  );
}
