"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Plus,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Copy,
  Trash2,
  Presentation,
  CopyPlus,
  MessageCircleQuestion,
  Archive,
  ArchiveRestore,
  ExternalLink,
  ChevronRight,
  ListChecks,
} from "lucide-react";
import {
  PageHeader,
  InlineEdit,
  Switch,
  SessionStateChip,
  Menu,
  CardSkeleton,
  EmptyState,
  ErrorState,
  Chip,
  api,
  toast,
  cx,
  Spinner,
} from "@/components/ui";
import { CopyCourseDialog } from "@/components/teacher/CourseDialogs";
import { SessionCopyDialog } from "@/components/teacher/SessionCopyDialog";
import { formatAcademicYear } from "@/lib/academic-year";
import { sessionState, formatDateTime } from "@/lib/status";

interface Course {
  id: number;
  name: string;
  code: string;
  isVisible: boolean;
  questionsOpen: boolean;
  academicYear: number | null;
  isArchived: boolean;
  pendingCount: number;
}
interface SessionItem {
  id: number;
  title: string;
  discussionOpen: boolean;
  isVisible: boolean;
  publishAt: string | null;
  sortOrder: number;
  promptCount: number;
  respondentCount: number;
}

export default function TeacherCoursePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [error, setError] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [dupTarget, setDupTarget] = useState<SessionItem | null>(null);
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ course: Course; sessions: SessionItem[] }>(`/api/courses/${courseId}`);
    if (r.status === 401) return router.replace("/teacher/login");
    if (r.ok) {
      setCourse(r.data.course);
      setSessions(r.data.sessions ?? []);
      setError("");
    } else setError(r.status === 404 ? "授業が見つかりません" : r.error ?? "読み込めませんでした");
  }, [courseId, router]);
  useEffect(() => {
    load();
  }, [load]);

  const patchCourse = async (body: Partial<Course>, msg?: string) => {
    if (!course) return;
    const r = await api(`/api/courses/${course.id}`, { method: "PATCH", json: body });
    if (r.ok) {
      setCourse({ ...course, ...body });
      if (msg) toast(msg);
    } else toast(r.error ?? "変更できませんでした", "error");
  };

  const patchSession = async (s: SessionItem, body: Partial<SessionItem>, msg?: string) => {
    const r = await api(`/api/sessions/${s.id}`, { method: "PATCH", json: body });
    if (r.ok) {
      setSessions((prev) => prev?.map((x) => (x.id === s.id ? { ...x, ...body } : x)) ?? prev);
      if (msg) toast(msg);
    } else toast(r.error ?? "変更できませんでした", "error");
  };

  const createSession = async () => {
    if (!newTitle.trim() || !course) return;
    setCreating(true);
    const r = await api<SessionItem>("/api/sessions", { method: "POST", json: { title: newTitle.trim(), courseId: course.id } });
    setCreating(false);
    if (r.ok) {
      setNewTitle("");
      router.push(`/teacher/sessions/${r.data.id}`);
    } else toast(r.error ?? "作成できませんでした", "error");
  };

  const removeSession = async (s: SessionItem) => {
    if (!confirm(`「${s.title}」を削除しますか？\n学生の画面からも消えます。`)) return;
    const r = await api(`/api/sessions/${s.id}`, { method: "DELETE" });
    if (r.ok) {
      setSessions((prev) => prev?.filter((x) => x.id !== s.id) ?? prev);
      toast("削除しました");
    } else toast(r.error ?? "削除できませんでした", "error");
  };

  const reorder = async (from: number, to: number) => {
    if (!sessions || from === to || to < 0 || to >= sessions.length) return;
    const next = [...sessions];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    setSessions(next);
    const r = await api("/api/sessions/sort", { method: "PATCH", json: { orderedIds: next.map((s) => s.id) } });
    if (!r.ok) {
      toast("並び替えを保存できませんでした", "error");
      load();
    }
  };

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <ErrorState message={error} onRetry={load} />
        <p className="mt-4 text-center">
          <Link href="/teacher/dashboard" className="text-sm text-brand-600 underline">
            授業の管理へ戻る
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-16">
      <PageHeader
        wide
        back="/teacher/dashboard"
        backLabel="授業の管理"
        title={course ? <InlineEdit value={course.name} onSave={(v) => patchCourse({ name: v }, "授業名を変更しました")} /> : "読み込み中…"}
        subtitle={course && formatAcademicYear(course.academicYear)}
        right={
          course && (
            <Menu
              items={[
                { label: "別の年度へコピー", icon: <CopyPlus size={16} />, onClick: () => setCopyOpen(true) },
                { label: "学生の画面を見る", icon: <ExternalLink size={16} />, onClick: () => window.open(`/courses/${course.id}`, "_blank") },
                {
                  label: course.isArchived ? "アーカイブから戻す" : "アーカイブする",
                  icon: course.isArchived ? <ArchiveRestore size={16} /> : <Archive size={16} />,
                  onClick: () => patchCourse({ isArchived: !course.isArchived }, course.isArchived ? "アーカイブから戻しました" : "アーカイブしました"),
                },
              ]}
            />
          )
        }
      />

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-5">
        {!course || !sessions ? (
          <CardSkeleton rows={3} />
        ) : (
          <>
            {course.isArchived && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-slate-100 px-4 py-3">
                <p className="flex items-center gap-2 text-[15px] text-slate-700">
                  <Archive size={18} /> この授業はアーカイブされています（学生には表示されません）
                </p>
                <button className="btn btn-secondary btn-sm" onClick={() => patchCourse({ isArchived: false }, "アーカイブから戻しました")}>
                  <ArchiveRestore size={16} /> 元に戻す
                </button>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              {/* 回の一覧 */}
              <section className="order-2 lg:order-1">
                <div className="mb-3 flex items-end justify-between">
                  <h2 className="text-base font-bold">回の一覧</h2>
                  <span className="text-[13px] text-slate-500">全{sessions.length}回</span>
                </div>

                <div className="card mb-3 flex gap-2 p-2">
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && createSession()}
                    placeholder={`第${sessions.length + 1}回 〇〇について`}
                    maxLength={200}
                    className="min-w-0 flex-1 rounded-xl px-3 py-2 text-base outline-none placeholder:text-slate-400"
                  />
                  <button className="btn btn-primary btn-sm shrink-0" disabled={!newTitle.trim() || creating} onClick={createSession}>
                    {creating ? <Spinner /> : <><Plus size={18} />回を追加</>}
                  </button>
                </div>

                {sessions.length === 0 ? (
                  <div className="card">
                    <EmptyState icon={<ListChecks size={24} />} title="まだ回がありません" body="上の欄に回のタイトルを入れて追加してください。" />
                  </div>
                ) : (
                  <ul className="card divide-y divide-slate-100 overflow-visible">
                    {sessions.map((s, idx) => {
                      const st = sessionState(s);
                      return (
                        <li
                          key={s.id}
                          draggable
                          onDragStart={() => (dragFrom.current = idx)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOver(idx);
                          }}
                          onDragEnd={() => setDragOver(null)}
                          onDrop={() => {
                            if (dragFrom.current !== null) reorder(dragFrom.current, idx);
                            dragFrom.current = null;
                            setDragOver(null);
                          }}
                          className={cx("group flex items-center gap-2 px-2 py-3 sm:px-3", dragOver === idx && "bg-brand-50")}
                        >
                          <div className="hidden cursor-grab text-slate-300 active:cursor-grabbing sm:block" title="ドラッグで並び替え">
                            <GripVertical size={18} />
                          </div>
                          <div className="flex flex-col sm:hidden">
                            <button className="text-slate-400 disabled:opacity-30" disabled={idx === 0} onClick={() => reorder(idx, idx - 1)} aria-label="上へ">
                              <ChevronUp size={18} />
                            </button>
                            <button className="text-slate-400 disabled:opacity-30" disabled={idx === sessions.length - 1} onClick={() => reorder(idx, idx + 1)} aria-label="下へ">
                              <ChevronDown size={18} />
                            </button>
                          </div>
                          <Link href={`/teacher/sessions/${s.id}`} className="min-w-0 flex-1 rounded-lg px-1 py-0.5 hover:bg-slate-50">
                            <p className="truncate font-semibold text-slate-900">{s.title}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-500">
                              <SessionStateChip session={s} />
                              {st === "scheduled" && <span>{formatDateTime(s.publishAt)} 公開</span>}
                              <span>{s.promptCount}問</span>
                              <span>{s.respondentCount}人が回答</span>
                            </p>
                          </Link>
                          <div className="hidden shrink-0 sm:block">
                            {st === "hidden" ? (
                              <button className="btn btn-secondary btn-sm" onClick={() => patchSession(s, { isVisible: true, publishAt: null }, "学生に公開しました")}>
                                <Eye size={16} /> 公開
                              </button>
                            ) : st === "open" ? (
                              <button className="btn btn-secondary btn-sm" onClick={() => patchSession(s, { discussionOpen: false }, "回答を締め切りました")}>
                                <Lock size={16} /> 締切
                              </button>
                            ) : st === "closed" ? (
                              <button className="btn btn-ghost btn-sm" onClick={() => patchSession(s, { discussionOpen: true }, "回答受付を再開しました")}>
                                <LockOpen size={16} /> 再開
                              </button>
                            ) : null}
                          </div>
                          <Menu
                            items={[
                              { label: "開いて編集", icon: <ChevronRight size={16} />, onClick: () => router.push(`/teacher/sessions/${s.id}`) },
                              { label: "投影モード", icon: <Presentation size={16} />, onClick: () => window.open(`/teacher/sessions/${s.id}/present`, "_blank") },
                              {
                                label: s.isVisible ? "学生に非公開にする" : "学生に公開する",
                                icon: s.isVisible ? <EyeOff size={16} /> : <Eye size={16} />,
                                onClick: () => patchSession(s, { isVisible: !s.isVisible, publishAt: null }, s.isVisible ? "非公開にしました" : "公開しました"),
                              },
                              {
                                label: s.discussionOpen ? "回答を締め切る" : "回答受付を再開",
                                icon: s.discussionOpen ? <Lock size={16} /> : <LockOpen size={16} />,
                                onClick: () => patchSession(s, { discussionOpen: !s.discussionOpen }, s.discussionOpen ? "締め切りました" : "再開しました"),
                              },
                              { label: "複製（別の授業へも可）", icon: <Copy size={16} />, onClick: () => setDupTarget(s) },
                              { label: "削除", icon: <Trash2 size={16} />, onClick: () => removeSession(s), danger: true },
                            ]}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* 授業の設定 */}
              <aside className="order-1 space-y-4 lg:order-2">
                <div className="card px-4 py-2">
                  <Switch
                    checked={course.isVisible}
                    onChange={(v) => patchCourse({ isVisible: v }, v ? "学生に公開しました" : "学生に非公開にしました")}
                    label="学生に公開"
                    description="オフにすると授業ごと学生の画面から隠れます"
                    disabled={course.isArchived}
                  />
                  <div className="border-t border-slate-100" />
                  <Switch
                    checked={course.questionsOpen}
                    onChange={(v) => patchCourse({ questionsOpen: v }, v ? "質問受付を始めました" : "質問受付を締め切りました")}
                    label="質問を受け付ける"
                    disabled={course.isArchived}
                  />
                </div>
                <Link href={`/teacher/courses/${course.id}/questions`} className="card flex items-center gap-3 px-4 py-3.5 hover:shadow-lift">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <MessageCircleQuestion size={20} />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">学生からの質問</p>
                    <p className="text-[13px] text-slate-500">返信・ピン留め・CSV出力</p>
                  </div>
                  {course.pendingCount > 0 && <Chip tone="warning">未対応 {course.pendingCount}</Chip>}
                  <ChevronRight size={18} className="text-slate-300" />
                </Link>
                <button onClick={() => setCopyOpen(true)} className="card flex w-full items-center gap-3 px-4 py-3.5 text-left hover:shadow-lift">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <CopyPlus size={20} />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">別の年度へコピー</p>
                    <p className="text-[13px] text-slate-500">回と問題を引き継いで来年度の授業を作る</p>
                  </div>
                </button>
              </aside>
            </div>
          </>
        )}
      </div>

      <CopyCourseDialog
        course={copyOpen && course ? course : null}
        onClose={() => setCopyOpen(false)}
        onCopied={(id) => {
          setCopyOpen(false);
          router.push(`/teacher/courses/${id}`);
        }}
      />
      {dupTarget && course && (
        <SessionCopyDialog
          session={dupTarget}
          currentCourseId={course.id}
          onClose={() => setDupTarget(null)}
          onCopied={(_sid, target) => {
            setDupTarget(null);
            if (target === course.id) load();
          }}
        />
      )}
    </main>
  );
}
