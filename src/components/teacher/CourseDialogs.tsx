"use client";

// 教員用ダイアログ: 授業の新規作成 / 年度コピー / 年度変更

import { useEffect, useState } from "react";
import { CopyPlus, Info } from "lucide-react";
import { Modal, Spinner, api, toast, cx } from "@/components/ui";
import { academicYearOptions, currentAcademicYear, formatAcademicYear } from "@/lib/academic-year";

function YearSelect({ value, onChange, center }: { value: number; onChange: (y: number) => void; center?: number }) {
  const opts = academicYearOptions(center ?? currentAcademicYear(), 3, 3);
  if (!opts.includes(value)) opts.push(value);
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="input">
      {opts.sort((a, b) => a - b).map((y) => (
        <option key={y} value={y}>
          {formatAcademicYear(y)}（{y}年4月〜）
        </option>
      ))}
    </select>
  );
}

// ─── 新しい授業 ─────────────────────────────────────────

export function NewCourseDialog({
  open,
  onClose,
  onCreated,
  defaultYear,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: number) => void;
  defaultYear: number;
}) {
  const [name, setName] = useState("");
  const [year, setYear] = useState(defaultYear);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setYear(defaultYear);
    }
  }, [open, defaultYear]);
  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    const r = await api<{ id: number }>("/api/courses", { method: "POST", json: { name: name.trim(), academicYear: year } });
    setSaving(false);
    if (r.ok) {
      toast("授業を作成しました");
      onCreated(r.data.id);
    } else toast(r.error ?? "作成できませんでした", "error");
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="新しい授業"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn btn-primary" disabled={!name.trim() || saving} onClick={submit}>
            {saving ? <Spinner /> : "作成する"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="cname">
            授業名
          </label>
          <input
            id="cname"
            className="input"
            value={name}
            maxLength={100}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && submit()}
            placeholder="有機化学"
          />
        </div>
        <div>
          <label className="label">年度</label>
          <YearSelect value={year} onChange={setYear} />
        </div>
      </div>
    </Modal>
  );
}

// ─── 年度コピー（再編） ─────────────────────────────────

interface SrcCourse {
  id: number;
  name: string;
  academicYear: number | null;
}
interface SrcSession {
  id: number;
  title: string;
  promptCount: number;
}

export function CopyCourseDialog({
  course,
  onClose,
  onCopied,
}: {
  course: SrcCourse | null;
  onClose: () => void;
  onCopied: (newCourseId: number, year: number) => void;
}) {
  const [sessions, setSessions] = useState<SrcSession[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [year, setYear] = useState(currentAcademicYear() + 1);
  const [name, setName] = useState("");
  const [archiveSource, setArchiveSource] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!course) return;
    setSessions(null);
    setName(course.name);
    setYear((course.academicYear ?? currentAcademicYear()) + 1);
    setArchiveSource(false);
    api<{ sessions: SrcSession[] }>(`/api/courses/${course.id}`).then((r) => {
      const list = r.ok ? r.data.sessions ?? [] : [];
      setSessions(list);
      setSelected(new Set(list.map((s) => s.id)));
    });
  }, [course]);

  if (!course) return null;
  const allChecked = !!sessions && sessions.length > 0 && selected.size === sessions.length;
  const promptTotal = (sessions ?? []).filter((s) => selected.has(s.id)).reduce((a, s) => a + s.promptCount, 0);

  const submit = async () => {
    setSaving(true);
    const r = await api<{ course: { id: number }; sessionCount: number; promptCount: number }>(`/api/courses/${course.id}/copy`, {
      method: "POST",
      json: { academicYear: year, name: name.trim() || course.name, sessionIds: Array.from(selected), archiveSource },
    });
    setSaving(false);
    if (r.ok) {
      toast(`${formatAcademicYear(year)}にコピーしました（${r.data.sessionCount}回・${r.data.promptCount}問）`);
      onCopied(r.data.course.id, year);
    } else toast(r.error ?? "コピーできませんでした", "error");
  };

  return (
    <Modal
      open={!!course}
      onClose={onClose}
      wide
      title={
        <span className="flex items-center gap-2">
          <CopyPlus size={20} className="text-brand-600" /> 別の年度へコピー
        </span>
      }
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn btn-primary" disabled={saving || !sessions} onClick={submit}>
            {saving ? <Spinner /> : `${formatAcademicYear(year)}にコピー`}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">コピー先の年度</label>
            <YearSelect value={year} onChange={setYear} center={(course.academicYear ?? currentAcademicYear()) + 1} />
          </div>
          <div>
            <label className="label" htmlFor="newname">
              授業名
            </label>
            <input id="newname" className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">コピーする回</span>
            {sessions && sessions.length > 0 && (
              <button
                className="text-sm font-medium text-brand-600"
                onClick={() => setSelected(allChecked ? new Set() : new Set(sessions.map((s) => s.id)))}
              >
                {allChecked ? "すべて外す" : "すべて選ぶ"}
              </button>
            )}
          </div>
          {!sessions ? (
            <div className="flex justify-center py-6 text-slate-400">
              <Spinner />
            </div>
          ) : sessions.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">この授業にはまだ回がありません（授業だけコピーされます）</p>
          ) : (
            <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {sessions.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="h-5 w-5 rounded accent-brand-600"
                      checked={selected.has(s.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(s.id);
                        else next.delete(s.id);
                        setSelected(next);
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate text-[15px]">{s.title}</span>
                    <span className="shrink-0 text-[13px] text-slate-400">{s.promptCount}問</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {sessions && sessions.length > 0 && (
            <p className="mt-1.5 text-[13px] text-slate-500">
              {selected.size}回・{promptTotal}問をコピーします
            </p>
          )}
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-4 py-3">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-600" checked={archiveSource} onChange={(e) => setArchiveSource(e.target.checked)} />
          <span>
            <span className="block text-[15px] font-medium">コピー元（{formatAcademicYear(course.academicYear)}）をアーカイブする</span>
            <span className="block text-[13px] text-slate-500">学生の画面から消えます。データは残り、いつでも元に戻せます。</span>
          </span>
        </label>

        <div className="flex gap-2.5 rounded-xl bg-sky-50 px-4 py-3 text-[13px] leading-relaxed text-sky-900">
          <Info size={16} className="mt-0.5 shrink-0" />
          <div>
            コピーされるのは、回のタイトル・順番・全体説明・問題文です。学生の回答や質問はコピーされません。
            新しい授業とコピーした回は、すべて<b>「学生に非公開」</b>で作られます。年度が始まったら授業を公開し、使う回から順に公開してください。問題文は回ごとに自由に書き換えられます。
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── 年度の変更 ─────────────────────────────────────────

export function ChangeYearDialog({
  course,
  onClose,
  onSaved,
}: {
  course: SrcCourse | null;
  onClose: () => void;
  onSaved: (year: number) => void;
}) {
  const [year, setYear] = useState(currentAcademicYear());
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (course) setYear(course.academicYear ?? currentAcademicYear());
  }, [course]);
  if (!course) return null;
  const submit = async () => {
    setSaving(true);
    const r = await api(`/api/courses/${course.id}`, { method: "PATCH", json: { academicYear: year } });
    setSaving(false);
    if (r.ok) {
      toast("年度を変更しました");
      onSaved(year);
    } else toast(r.error ?? "変更できませんでした", "error");
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="年度を変更"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button className={cx("btn btn-primary")} disabled={saving} onClick={submit}>
            {saving ? <Spinner /> : "変更する"}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">「{course.name}」の年度</p>
      <YearSelect value={year} onChange={setYear} />
    </Modal>
  );
}
