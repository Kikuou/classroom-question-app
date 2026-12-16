"use client";

import { Suspense, useCallback, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Users, CircleCheck } from "lucide-react";
import { getClientId } from "@/lib/client-id";
import { usePolling } from "@/lib/hooks";
import { PageHeader, Tabs, CardSkeleton, EmptyState, ErrorState, Chip, cx, api } from "@/components/ui";
import { QuestionBoard } from "@/components/QuestionBoard";

interface CourseInfo {
  id: number;
  name: string;
  questionsOpen: boolean;
  academicYear: number | null;
}
interface SessionItem {
  id: number;
  title: string;
  discussionOpen: boolean;
  promptCount: number;
  answeredCount: number;
}
type Tab = "gw" | "questions";

function CoursePageInner() {
  const { courseId } = useParams<{ courseId: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const tab: Tab = sp.get("tab") === "questions" ? "questions" : "gw";
  const [course, setCourse] = useState<CourseInfo | null>(null);
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await api<{ course: CourseInfo; sessions: SessionItem[] }>(
      `/api/courses/${courseId}/sessions?clientId=${encodeURIComponent(getClientId())}`
    );
    if (r.ok) {
      setCourse(r.data.course);
      setSessions(r.data.sessions ?? []);
      setError("");
    } else if (r.status === 404) setError("この授業は公開されていません");
    else setError(r.error ?? "読み込みに失敗しました");
  }, [courseId]);
  usePolling(load, 10_000);

  const setTab = (t: Tab) => router.replace(`/courses/${courseId}?tab=${t === "questions" ? "questions" : "gw"}`, { scroll: false });

  const open = (sessions ?? []).filter((s) => s.discussionOpen);
  const closed = (sessions ?? []).filter((s) => !s.discussionOpen);

  return (
    <main className="min-h-screen">
      <PageHeader back="/" backLabel="ホーム" title={course?.name ?? (error ? "授業" : "読み込み中…")}>
        <Tabs
          className="mt-1"
          value={tab}
          onChange={setTab}
          items={[
            { value: "gw", label: "グループワーク" },
            { value: "questions", label: "質問" },
          ]}
        />
      </PageHeader>

      <div className="mx-auto max-w-2xl px-4 py-5">
        {error ? (
          <ErrorState message={error} onRetry={error.includes("公開") ? undefined : load} />
        ) : !course || !sessions ? (
          <CardSkeleton rows={3} />
        ) : tab === "questions" ? (
          <QuestionBoard courseId={course.id} questionsOpen={course.questionsOpen} />
        ) : sessions.length === 0 ? (
          <div className="card">
            <EmptyState icon={<Users size={24} />} title="まだGWはありません" body="先生がGWを公開すると、ここに表示されます。" />
          </div>
        ) : (
          <div className="space-y-7">
            {open.length > 0 && (
              <section>
                <h2 className="section-title mb-3">回答受付中</h2>
                <ul className="space-y-3">
                  {open.map((s) => (
                    <SessionRow key={s.id} s={s} courseId={course.id} />
                  ))}
                </ul>
              </section>
            )}
            {closed.length > 0 && (
              <section>
                <h2 className="section-title mb-1">終わったGW</h2>
                <p className="mb-3 text-[13px] text-slate-500">みんなの回答と自分の回答を見比べられます</p>
                <ul className="card divide-y divide-slate-100 overflow-hidden">
                  {closed.map((s) => (
                    <SessionRow key={s.id} s={s} courseId={course.id} compact />
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function SessionRow({ s, compact }: { s: SessionItem; courseId: number; compact?: boolean }) {
  const done = s.promptCount > 0 && s.answeredCount >= s.promptCount;
  if (compact) {
    return (
      <li>
        <Link href={`/session/${s.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 active:bg-slate-100">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-slate-900">{s.title}</p>
            <p className="text-[13px] text-slate-500">
              {s.promptCount}問 · 自分の回答 {s.answeredCount}問
            </p>
          </div>
          <span className="shrink-0 text-[13px] font-medium text-brand-600">見返す</span>
          <ChevronRight size={18} className="shrink-0 text-slate-300" />
        </Link>
      </li>
    );
  }
  return (
    <li>
      <Link href={`/session/${s.id}`} className="card block p-4 transition-shadow hover:shadow-lift">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[17px] font-bold leading-snug text-slate-900">{s.title}</p>
          <Chip tone="success" dot>
            受付中
          </Chip>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className={cx("h-full rounded-full", done ? "bg-emerald-500" : "bg-brand-500")}
              style={{ width: `${s.promptCount ? Math.round((s.answeredCount / s.promptCount) * 100) : 0}%` }}
            />
          </div>
          <span className="flex items-center gap-1 text-[13px] text-slate-500">
            {done && <CircleCheck size={14} className="text-emerald-600" />}
            {s.answeredCount} / {s.promptCount} 問
          </span>
        </div>
      </Link>
    </li>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 py-6"><CardSkeleton /></div>}>
      <CoursePageInner />
    </Suspense>
  );
}
