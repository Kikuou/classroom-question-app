"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  LogOut,
  KeyRound,
  BookOpen,
  Archive,
  ArchiveRestore,
  CopyPlus,
  CalendarClock,
  Trash2,
  MessageCircleQuestion,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { Chip, Menu, Modal, Tabs, CardSkeleton, EmptyState, ErrorState, Spinner, api, toast, cx } from "@/components/ui";
import { NewCourseDialog, CopyCourseDialog, ChangeYearDialog } from "@/components/teacher/CourseDialogs";
import { currentAcademicYear, formatAcademicYear, shortAcademicYear } from "@/lib/academic-year";

interface CourseItem {
  id: number;
  name: string;
  isVisible: boolean;
  questionsOpen: boolean;
  academicYear: number | null;
  isArchived: boolean;
  archivedAt: string | null;
  copiedFromId: number | null;
  pendingCount: number;
  sessionCount: number;
  liveSessions: { id: number; title: string }[];
}

const ARCHIVE = "archive";

export default function TeacherDashboardPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseItem[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<string>("");
  const [newOpen, setNewOpen] = useState(false);
  const [copyTarget, setCopyTarget] = useState<CourseItem | null>(null);
  const [yearTarget, setYearTarget] = useState<CourseItem | null>(null);
  const [pwOpen, setPwOpen] = useState(false);

  const load = useCallback(async () => {
    const r = await api<CourseItem[]>("/api/courses");
    if (r.status === 401) return router.replace("/teacher/login");
    if (r.ok) {
      setCourses(Array.isArray(r.data) ? r.data : []);
      setError("");
    } else setError(r.error ?? "授業一覧を読み込めませんでした");
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  // 年度タブ（アーカイブ以外にある年度、新しい順）
  const years = useMemo(() => {
    const s = new Set<number>();
    (courses ?? []).filter((c) => !c.isArchived).forEach((c) => s.add(c.academicYear ?? currentAcademicYear()));
    return Array.from(s).sort((a, b) => b - a);
  }, [courses]);
  const archivedCount = (courses ?? []).filter((c) => c.isArchived).length;

  // 初期タブ: 今年度があれば今年度、なければ最新の年度
  useEffect(() => {
    if (!courses || tab) return;
    const cur = currentAcademicYear();
    setTab(String(years.includes(cur) ? cur : years[0] ?? cur));
  }, [courses, years, tab]);

  const shown = (courses ?? []).filter((c) =>
    tab === ARCHIVE ? c.isArchived : !c.isArchived && String(c.academicYear ?? currentAcademicYear()) === tab
  );

  const patch = async (c: CourseItem, body: Partial<CourseItem>, msg?: string) => {
    const r = await api(`/api/courses/${c.id}`, { method: "PATCH", json: body });
    if (r.ok) {
      setCourses((prev) => prev?.map((x) => (x.id === c.id ? { ...x, ...body } : x)) ?? prev);
      if (msg) toast(msg);
    } else toast(r.error ?? "変更できませんでした", "error");
  };

  const remove = async (c: CourseItem) => {
    const ok = confirm(
      `「${c.name}」（${formatAcademicYear(c.academicYear)}）を完全に削除しますか？\n\nすべての回・問題・学生の回答・質問も削除され、元に戻せません。\n使わなくなった授業は「アーカイブ」にすると、データを残したまま隠せます。`
    );
    if (!ok) return;
    const r = await api(`/api/courses/${c.id}`, { method: "DELETE" });
    if (r.ok) {
      setCourses((prev) => prev?.filter((x) => x.id !== c.id) ?? prev);
      toast("削除しました");
    } else toast(r.error ?? "削除できませんでした", "error");
  };

  const logout = async () => {
    await api("/api/teacher/logout", { method: "POST" });
    router.push("/teacher/login");
  };

  const tabYear = tab && tab !== ARCHIVE ? Number(tab) : currentAcademicYear();

  return (
    <main className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-4xl px-4 pt-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold">授業の管理</h1>
              <p className="text-[13px] text-slate-500">GW・質問アプリ（教員）</p>
            </div>
            <div className="flex items-center gap-1">
              <button className="btn btn-primary btn-sm" onClick={() => setNewOpen(true)}>
                <Plus size={18} /> 新しい授業
              </button>
              <Menu
                items={[
                  { label: "学生の画面を見る", icon: <ExternalLink size={16} />, onClick: () => window.open("/", "_blank") },
                  { label: "パスワードを変更", icon: <KeyRound size={16} />, onClick: () => setPwOpen(true) },
                  { label: "ログアウト", icon: <LogOut size={16} />, onClick: logout },
                ]}
              />
            </div>
          </div>
          <Tabs
            className="mt-2"
            value={tab}
            onChange={setTab}
            items={[
              ...years.map((y) => ({ value: String(y), label: formatAcademicYear(y) + (y === currentAcademicYear() ? "（今年度）" : "") })),
              ...(years.length === 0 ? [{ value: String(currentAcademicYear()), label: formatAcademicYear(currentAcademicYear()) }] : []),
              { value: ARCHIVE, label: <span className="flex items-center gap-1"><Archive size={15} />アーカイブ{archivedCount ? `（${archivedCount}）` : ""}</span> },
            ]}
          />
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-5">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !courses ? (
          <CardSkeleton rows={3} />
        ) : shown.length === 0 ? (
          <div className="card">
            {tab === ARCHIVE ? (
              <EmptyState
                icon={<Archive size={24} />}
                title="アーカイブした授業はありません"
                body="使わなくなった授業は、各授業の「…」メニューからアーカイブできます。学生の画面から消えますが、データは残ります。"
              />
            ) : (
              <EmptyState
                icon={<BookOpen size={24} />}
                title={`${formatAcademicYear(tabYear)}の授業はまだありません`}
                body="新しく作るか、前の年度の授業を「別の年度へコピー」すると、問題をそのまま引き継げます。"
                action={
                  <button className="btn btn-primary" onClick={() => setNewOpen(true)}>
                    <Plus size={18} /> 新しい授業
                  </button>
                }
              />
            )}
          </div>
        ) : (
          <>
            {tab === ARCHIVE && (
              <p className="mb-4 rounded-xl bg-slate-100 px-4 py-3 text-[14px] text-slate-600">
                アーカイブした授業は学生の画面に表示されません。回・問題・回答・質問のデータはすべて残っています。
              </p>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {shown.map((c) => (
                <CourseCard
                  key={c.id}
                  c={c}
                  onCopy={() => setCopyTarget(c)}
                  onChangeYear={() => setYearTarget(c)}
                  onArchive={(v) =>
                    patch(c, { isArchived: v }, v ? "アーカイブしました（学生の画面から非表示）" : "アーカイブから戻しました")
                  }
                  onToggleVisible={() => patch(c, { isVisible: !c.isVisible }, !c.isVisible ? "学生に公開しました" : "学生に非公開にしました")}
                  onDelete={() => remove(c)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <NewCourseDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        defaultYear={tabYear}
        onCreated={(id) => {
          setNewOpen(false);
          router.push(`/teacher/courses/${id}`);
        }}
      />
      <CopyCourseDialog
        course={copyTarget}
        onClose={() => setCopyTarget(null)}
        onCopied={(_id, year) => {
          setCopyTarget(null);
          setTab(String(year));
          load();
        }}
      />
      <ChangeYearDialog
        course={yearTarget}
        onClose={() => setYearTarget(null)}
        onSaved={(year) => {
          const id = yearTarget?.id;
          setYearTarget(null);
          setCourses((prev) => prev?.map((x) => (x.id === id ? { ...x, academicYear: year } : x)) ?? prev);
        }}
      />
      <PasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
    </main>
  );
}

function CourseCard({
  c,
  onCopy,
  onChangeYear,
  onArchive,
  onToggleVisible,
  onDelete,
}: {
  c: CourseItem;
  onCopy: () => void;
  onChangeYear: () => void;
  onArchive: (v: boolean) => void;
  onToggleVisible: () => void;
  onDelete: () => void;
}) {
  return (
    <div className={cx("card flex flex-col p-4", c.isArchived && "bg-slate-50/80")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <Chip tone="brand">{shortAcademicYear(c.academicYear)}</Chip>
            {c.isArchived ? (
              <Chip tone="neutral">
                <Archive size={12} /> アーカイブ
              </Chip>
            ) : c.isVisible ? (
              <Chip tone="success">学生に公開</Chip>
            ) : (
              <Chip tone="neutral">学生に非公開</Chip>
            )}
            {!c.isArchived && !c.questionsOpen && <Chip tone="neutral">質問締切</Chip>}
          </div>
          <Link href={`/teacher/courses/${c.id}`} className="block text-[17px] font-bold leading-snug text-slate-900 hover:text-brand-700">
            {c.name}
          </Link>
          <p className="mt-0.5 text-[13px] text-slate-500">
            全{c.sessionCount}回{c.copiedFromId ? " · 前年度からコピー" : ""}
          </p>
        </div>
        <Menu
          items={[
            { label: "別の年度へコピー", icon: <CopyPlus size={16} />, onClick: onCopy },
            { label: "年度を変更", icon: <CalendarClock size={16} />, onClick: onChangeYear, hidden: c.isArchived },
            { label: c.isVisible ? "学生に非公開にする" : "学生に公開する", icon: <BookOpen size={16} />, onClick: onToggleVisible, hidden: c.isArchived },
            { label: "アーカイブする", icon: <Archive size={16} />, onClick: () => onArchive(true), hidden: c.isArchived },
            { label: "アーカイブから戻す", icon: <ArchiveRestore size={16} />, onClick: () => onArchive(false), hidden: !c.isArchived },
            { label: "完全に削除", icon: <Trash2 size={16} />, onClick: onDelete, danger: true },
          ]}
        />
      </div>

      {!c.isArchived && c.liveSessions.length > 0 && (
        <div className="mt-3 space-y-1">
          {c.liveSessions.slice(0, 2).map((s) => (
            <Link
              key={s.id}
              href={`/teacher/sessions/${s.id}`}
              className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-[14px] text-emerald-900 hover:bg-emerald-100"
            >
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
              <span className="min-w-0 flex-1 truncate">受付中：{s.title}</span>
              <ChevronRight size={16} className="shrink-0" />
            </Link>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center gap-2 pt-4">
        {c.isArchived ? (
          <>
            <button className="btn btn-secondary btn-sm flex-1" onClick={() => onArchive(false)}>
              <ArchiveRestore size={16} /> 元に戻す
            </button>
            <Link href={`/teacher/courses/${c.id}`} className="btn btn-ghost btn-sm flex-1">
              中を見る
            </Link>
          </>
        ) : (
          <>
            <Link href={`/teacher/courses/${c.id}`} className="btn btn-secondary btn-sm flex-1">
              回と問題を管理
            </Link>
            <Link href={`/teacher/courses/${c.id}/questions`} className="btn btn-secondary btn-sm flex-1">
              <MessageCircleQuestion size={16} />
              質問
              {c.pendingCount > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-xs font-bold text-amber-800">{c.pendingCount}</span>}
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function PasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setPw("");
  }, [open]);
  const submit = async () => {
    if (pw.length < 4) return toast("4文字以上で入力してください", "error");
    setSaving(true);
    const r = await api("/api/teacher/setup", { method: "PATCH", json: { password: pw } });
    setSaving(false);
    if (r.ok) {
      toast("パスワードを変更しました");
      onClose();
    } else toast(r.error ?? "変更できませんでした", "error");
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="パスワードを変更"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn btn-primary" disabled={saving} onClick={submit}>
            {saving ? <Spinner /> : "変更する"}
          </button>
        </>
      }
    >
      <label className="label" htmlFor="npw">
        新しいパスワード（4文字以上）
      </label>
      <input id="npw" type="password" autoComplete="new-password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
    </Modal>
  );
}
