"use client";

// 1回分（セッション）を、同じ授業または別の授業（別年度を含む）へ複製する

import { useEffect, useState } from "react";
import { Modal, Spinner, api, toast } from "@/components/ui";
import { formatAcademicYear } from "@/lib/academic-year";

interface CourseOpt {
  id: number;
  name: string;
  academicYear: number | null;
  isArchived: boolean;
}

export function SessionCopyDialog({
  session,
  currentCourseId,
  onClose,
  onCopied,
}: {
  session: { id: number; title: string } | null;
  currentCourseId: number;
  onClose: () => void;
  onCopied: (newSessionId: number, targetCourseId: number) => void;
}) {
  const [courses, setCourses] = useState<CourseOpt[] | null>(null);
  const [target, setTarget] = useState<number>(currentCourseId);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!session) return;
    setTarget(currentCourseId);
    api<CourseOpt[]>("/api/courses").then((r) => setCourses(r.ok && Array.isArray(r.data) ? r.data.filter((c) => !c.isArchived || c.id === currentCourseId) : []));
  }, [session, currentCourseId]);

  if (!session) return null;
  const submit = async () => {
    setSaving(true);
    const r = await api<{ session: { id: number } }>(`/api/sessions/${session.id}/duplicate`, { method: "POST", json: { targetCourseId: target } });
    setSaving(false);
    if (r.ok) {
      toast(target === currentCourseId ? "この授業内に複製しました" : "別の授業へコピーしました");
      onCopied(r.data.session.id, target);
    } else toast(r.error ?? "複製できませんでした", "error");
  };
  const sorted = (courses ?? []).slice().sort((a, b) => (b.academicYear ?? 0) - (a.academicYear ?? 0) || a.name.localeCompare(b.name, "ja"));
  return (
    <Modal
      open
      onClose={onClose}
      title="この回を複製"
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            キャンセル
          </button>
          <button className="btn btn-primary" disabled={saving || !courses} onClick={submit}>
            {saving ? <Spinner /> : "複製する"}
          </button>
        </>
      }
    >
      <p className="mb-3 text-[15px] font-medium">「{session.title}」</p>
      <label className="label">複製先の授業</label>
      {!courses ? (
        <div className="py-3 text-slate-400">
          <Spinner />
        </div>
      ) : (
        <select className="input" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
          {sorted.map((c) => (
            <option key={c.id} value={c.id}>
              {formatAcademicYear(c.academicYear)}　{c.name}
              {c.id === currentCourseId ? "（この授業）" : ""}
            </option>
          ))}
        </select>
      )}
      <p className="mt-3 text-[13px] text-slate-500">問題文と全体説明が複製されます。回答は複製されません。複製した回は「学生に非公開」で作られます。</p>
    </Modal>
  );
}
