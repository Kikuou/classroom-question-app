"use client";

import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronUp, Download, Pin, PinOff, Trash2, Send, UserRound, Presentation, MessageCircleQuestion } from "lucide-react";
import { PageHeader, Tabs, Segmented, Menu, CardSkeleton, EmptyState, api, toast, cx } from "@/components/ui";
import { usePolling } from "@/lib/hooks";
import { formatDateTime } from "@/lib/status";
import { formatAcademicYear } from "@/lib/academic-year";

interface Reply {
  id: number;
  content: string;
  createdAt: string;
}
interface Question {
  id: number;
  content: string;
  authorName: string | null;
  status: string;
  likeCount: number;
  isHighlighted: boolean;
  createdAt: string;
  sessionTitle: string | null;
  replies: Reply[];
}
interface CourseInfo {
  id: number;
  name: string;
  academicYear: number | null;
}
type Filter = "all" | "pending" | "answered" | "later" | "hidden";

const STATUS_OPTS = [
  { value: "pending", label: "未回答" },
  { value: "answered", label: "回答済み" },
  { value: "later", label: "後で" },
  { value: "hidden", label: "非表示" },
];

export default function TeacherQuestionsPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const router = useRouter();
  const [course, setCourse] = useState<CourseInfo | null>(null);
  const [items, setItems] = useState<Question[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"time" | "likes">("time");
  const [replyInputs, setReplyInputs] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    if (!course) {
      const c = await api<{ course: CourseInfo }>(`/api/courses/${courseId}`);
      if (c.status === 401) return router.replace("/teacher/login");
      if (c.ok) setCourse(c.data.course);
    }
    const r = await api<Question[]>(`/api/courses/${courseId}/questions?sort=${sort}`);
    if (r.ok && Array.isArray(r.data)) setItems(r.data);
  }, [courseId, sort, course, router]);
  usePolling(load, 4000);

  const update = async (q: Question, body: Partial<Question>, msg?: string) => {
    const r = await api<Question>(`/api/questions/${q.id}`, { method: "PATCH", json: body });
    if (r.ok) {
      setItems((prev) =>
        prev?.map((x) => {
          if (x.id === q.id) return { ...x, ...r.data, replies: x.replies, likeCount: x.likeCount, sessionTitle: x.sessionTitle };
          if (body.isHighlighted) return { ...x, isHighlighted: false };
          return x;
        }) ?? prev
      );
      if (msg) toast(msg);
    } else toast(r.error ?? "変更できませんでした", "error");
  };

  const sendReply = async (q: Question) => {
    const text = (replyInputs[q.id] ?? "").trim();
    if (!text) return;
    const r = await api<Reply>(`/api/questions/${q.id}/reply`, { method: "POST", json: { content: text } });
    if (r.ok) {
      setReplyInputs((s) => ({ ...s, [q.id]: "" }));
      setItems((prev) => prev?.map((x) => (x.id === q.id ? { ...x, replies: [...x.replies, r.data] } : x)) ?? prev);
      if (q.status === "pending") await update(q, { status: "answered" });
      toast("返信しました");
    } else toast(r.error ?? "返信できませんでした", "error");
  };

  const remove = async (q: Question) => {
    if (!confirm("この質問を削除しますか？")) return;
    const r = await api(`/api/questions/${q.id}`, { method: "DELETE" });
    if (r.ok) setItems((prev) => prev?.filter((x) => x.id !== q.id) ?? prev);
  };

  const all = items ?? [];
  const count = (s: string) => all.filter((q) => q.status === s).length;
  const list = filter === "all" ? all : all.filter((q) => q.status === filter);
  const pinned = all.find((q) => q.isHighlighted);

  return (
    <main className="min-h-screen pb-16">
      <PageHeader
        wide
        back={`/teacher/courses/${courseId}`}
        backLabel={course ? `${course.name}（${formatAcademicYear(course.academicYear)}）` : "授業へ"}
        title="学生からの質問"
        right={
          <>
            <a href={`/teacher/courses/${courseId}/questions/present`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
              <Presentation size={16} /> <span className="hidden sm:inline">投影</span>
            </a>
            <a href={`/api/courses/${courseId}/questions/export?sort=${sort}`} className="btn btn-secondary btn-sm">
              <Download size={16} /> <span className="hidden sm:inline">CSV</span>
            </a>
          </>
        }
      >
        <Tabs
          value={filter}
          onChange={setFilter}
          items={[
            { value: "all", label: `すべて ${all.length}` },
            { value: "pending", label: "未回答", badge: count("pending") },
            { value: "answered", label: `回答済み ${count("answered")}` },
            { value: "later", label: `後で ${count("later")}` },
            { value: "hidden", label: `非表示 ${count("hidden")}` },
          ]}
        />
      </PageHeader>

      <div className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            value={sort}
            onChange={setSort}
            items={[
              { value: "time", label: "新しい順" },
              { value: "likes", label: "賛成が多い順" },
            ]}
          />
          {pinned && (
            <p className="flex items-center gap-1 text-[13px] text-brand-700">
              <Pin size={14} /> ピン留め中：{pinned.content.slice(0, 24)}
              {pinned.content.length > 24 ? "…" : ""}
            </p>
          )}
        </div>

        {!items ? (
          <CardSkeleton rows={3} />
        ) : list.length === 0 ? (
          <div className="card">
            <EmptyState icon={<MessageCircleQuestion size={24} />} title={filter === "pending" ? "未回答の質問はありません" : "質問はありません"} />
          </div>
        ) : (
          <ul className="space-y-3">
            {list.map((q) => (
              <li key={q.id} className={cx("card p-4", q.isHighlighted && "ring-2 ring-brand-400", q.status === "hidden" && "opacity-60")}>
                <div className="flex gap-3">
                  <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-100 py-2 text-slate-600">
                    <ChevronUp size={18} strokeWidth={2.5} />
                    <span className="text-sm font-bold leading-none">{q.likeCount}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    {q.isHighlighted && (
                      <p className="mb-1 flex items-center gap-1 text-[12px] font-semibold text-brand-700">
                        <Pin size={13} /> 学生の画面の一番上に「いま回答中」として表示中
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words text-[16px] leading-relaxed">{q.content}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <UserRound size={13} /> {q.authorName ?? "匿名"}
                      </span>
                      <span>{formatDateTime(q.createdAt)}</span>
                      {q.sessionTitle && <span>· {q.sessionTitle}</span>}
                    </p>
                  </div>
                  <Menu
                    size={18}
                    items={[
                      {
                        label: q.isHighlighted ? "ピン留めを外す" : "「いま回答中」にピン留め",
                        icon: q.isHighlighted ? <PinOff size={16} /> : <Pin size={16} />,
                        onClick: () => update(q, { isHighlighted: !q.isHighlighted }, q.isHighlighted ? "ピン留めを外しました" : "学生の画面の一番上に表示しました"),
                      },
                      { label: "削除", icon: <Trash2 size={16} />, onClick: () => remove(q), danger: true },
                    ]}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-[60px]">
                  <Segmented size="sm" value={q.status} onChange={(v) => update(q, { status: v })} items={STATUS_OPTS} />
                  {!q.isHighlighted && q.status !== "hidden" && q.status !== "answered" && (
                    <button className="btn btn-ghost btn-sm text-brand-700" onClick={() => update(q, { isHighlighted: true }, "学生の画面の一番上に表示しました")}>
                      <Pin size={15} /> いま回答中にする
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-2 sm:pl-[60px]">
                  {q.replies.map((r) => (
                    <div key={r.id} className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[15px] text-emerald-950">
                      <span className="mr-1 text-[12px] font-semibold text-emerald-700">返信</span>
                      {r.content}
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      className="input py-2"
                      placeholder="返信を書く（送ると「回答済み」になります）"
                      value={replyInputs[q.id] ?? ""}
                      onChange={(e) => setReplyInputs((s) => ({ ...s, [q.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && sendReply(q)}
                    />
                    <button className="btn btn-secondary btn-sm shrink-0" disabled={!(replyInputs[q.id] ?? "").trim()} onClick={() => sendReply(q)} aria-label="返信を送る">
                      <Send size={16} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
