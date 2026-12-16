"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Presentation,
  Eye,
  Copy,
  Download,
  Trash2,
  Pencil,
  ChevronUp,
  ChevronDown,
  Plus,
  Info,
  CalendarClock,
  Users,
  MessageSquareText,
  X,
} from "lucide-react";
import {
  PageHeader,
  InlineEdit,
  Switch,
  SessionStateChip,
  Menu,
  CardSkeleton,
  ErrorState,
  EmptyState,
  api,
  toast,
  cx,
  Spinner,
} from "@/components/ui";
import { SessionCopyDialog } from "@/components/teacher/SessionCopyDialog";
import { usePolling } from "@/lib/hooks";
import { formatAcademicYear } from "@/lib/academic-year";
import { sessionState, formatDateTime, toLocalInput } from "@/lib/status";

interface SessionInfo {
  id: number;
  title: string;
  discussionOpen: boolean;
  courseId: number;
  courseName: string;
  courseArchived: boolean;
  academicYear: number | null;
  promptDescription: string | null;
  isVisible: boolean;
  publishAt: string | null;
}
interface PromptItem {
  id: number;
  content: string;
  sortOrder: number;
  isDeleted: boolean;
  responseCount: number;
}
interface ResponseItem {
  id: number;
  answer: string;
  groupLabel: string | null;
  createdAt: string;
}

export default function TeacherSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [prompts, setPrompts] = useState<PromptItem[] | null>(null);
  const [error, setError] = useState("");
  const [descDraft, setDescDraft] = useState<string | null>(null);
  const [newPrompt, setNewPrompt] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  const [openResponses, setOpenResponses] = useState<Record<number, ResponseItem[] | null>>({});
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleInput, setScheduleInput] = useState("");
  const [dupOpen, setDupOpen] = useState(false);

  const loadSession = useCallback(async () => {
    const r = await api<SessionInfo>(`/api/sessions/${sessionId}`);
    if (r.status === 401) return router.replace("/teacher/login");
    if (r.ok) setSession(r.data);
    else setError(r.status === 404 ? "この回は見つかりません（削除された可能性があります）" : r.error ?? "読み込めませんでした");
  }, [sessionId, router]);

  const loadPrompts = useCallback(async () => {
    const r = await api<PromptItem[]>(`/api/sessions/${sessionId}/prompts`);
    if (r.ok && Array.isArray(r.data)) setPrompts(r.data.filter((p) => !p.isDeleted));
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);
  usePolling(loadPrompts, 5000, !editing);

  const patch = async (body: Partial<SessionInfo>, msg?: string) => {
    if (!session) return false;
    const r = await api(`/api/sessions/${session.id}`, { method: "PATCH", json: body });
    if (r.ok) {
      setSession({ ...session, ...body });
      if (msg) toast(msg);
      return true;
    }
    toast(r.error ?? "変更できませんでした", "error");
    return false;
  };

  const loadResponses = async (pid: number) => {
    const r = await api<ResponseItem[]>(`/api/prompts/${pid}/responses`);
    setOpenResponses((o) => ({ ...o, [pid]: r.ok && Array.isArray(r.data) ? r.data : [] }));
  };
  const toggleResponses = (pid: number) => {
    if (pid in openResponses) {
      setOpenResponses((o) => {
        const n = { ...o };
        delete n[pid];
        return n;
      });
    } else {
      setOpenResponses((o) => ({ ...o, [pid]: null }));
      loadResponses(pid);
    }
  };

  const addPrompt = async () => {
    if (!newPrompt.trim()) return;
    setAdding(true);
    const r = await api(`/api/sessions/${sessionId}/prompts`, { method: "POST", json: { content: newPrompt.trim() } });
    setAdding(false);
    if (r.ok) {
      setNewPrompt("");
      toast("問題を追加しました");
      loadPrompts();
    } else toast(r.error ?? "追加できませんでした", "error");
  };

  const savePrompt = async () => {
    if (!editing || !editing.text.trim()) return;
    const r = await api(`/api/prompts/${editing.id}`, { method: "PATCH", json: { content: editing.text.trim() } });
    if (r.ok) {
      setPrompts((ps) => ps?.map((p) => (p.id === editing.id ? { ...p, content: editing.text.trim() } : p)) ?? ps);
      setEditing(null);
      toast("問題文を保存しました");
    } else toast(r.error ?? "保存できませんでした", "error");
  };

  const movePrompt = async (from: number, to: number) => {
    if (!prompts || to < 0 || to >= prompts.length) return;
    const next = [...prompts];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    setPrompts(next);
    const r = await api("/api/prompts/sort", { method: "PATCH", json: { orderedIds: next.map((p) => p.id) } });
    if (!r.ok) {
      toast("並び替えを保存できませんでした", "error");
      loadPrompts();
    }
  };

  const duplicatePrompt = async (p: PromptItem) => {
    const r = await api(`/api/prompts/${p.id}/duplicate`, { method: "POST" });
    if (r.ok) {
      toast("問題を複製しました");
      loadPrompts();
    } else toast(r.error ?? "複製できませんでした", "error");
  };

  const deletePrompt = async (p: PromptItem) => {
    if (!confirm(`この問題を削除しますか？${p.responseCount > 0 ? `\n（回答 ${p.responseCount}件があります）` : ""}`)) return;
    const r = await api(`/api/prompts/${p.id}`, { method: "DELETE" });
    if (r.ok) {
      setPrompts((ps) => ps?.filter((x) => x.id !== p.id) ?? ps);
      toast("削除しました");
    } else toast(r.error ?? "削除できませんでした", "error");
  };

  const deleteResponse = async (pid: number, rid: number) => {
    if (!confirm("この回答を削除しますか？")) return;
    const r = await api(`/api/prompts/${pid}/responses/${rid}`, { method: "DELETE" });
    if (r.ok) {
      setOpenResponses((o) => ({ ...o, [pid]: (o[pid] ?? []).filter((x) => x.id !== rid) }));
      loadPrompts();
    }
  };

  const clearPromptResponses = async (p: PromptItem) => {
    if (!confirm(`Q${(prompts?.indexOf(p) ?? 0) + 1} の回答 ${p.responseCount}件をすべて削除しますか？元に戻せません。`)) return;
    const r = await api(`/api/prompts/${p.id}/responses`, { method: "DELETE" });
    if (r.ok) {
      toast("回答を削除しました");
      setOpenResponses((o) => ({ ...o, [p.id]: [] }));
      loadPrompts();
    }
  };

  const clearAllResponses = async () => {
    if (!confirm("この回のすべての問題の回答を削除しますか？元に戻せません。")) return;
    const r = await api(`/api/sessions/${sessionId}/responses`, { method: "DELETE" });
    if (r.ok) {
      toast("すべての回答を削除しました");
      setOpenResponses({});
      loadPrompts();
    }
  };

  const deleteSession = async () => {
    if (!session || !confirm(`「${session.title}」を削除しますか？`)) return;
    const r = await api(`/api/sessions/${session.id}`, { method: "DELETE" });
    if (r.ok) {
      toast("削除しました");
      router.push(`/teacher/courses/${session.courseId}`);
    }
  };

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <ErrorState message={error} />
        <p className="mt-4 text-center">
          <Link href="/teacher/dashboard" className="text-sm text-brand-600 underline">
            授業の管理へ戻る
          </Link>
        </p>
      </main>
    );
  }

  const st = session ? sessionState(session) : "hidden";
  const totalResponses = (prompts ?? []).reduce((a, p) => a + p.responseCount, 0);

  return (
    <main className="min-h-screen pb-20">
      <PageHeader
        wide
        back={session ? `/teacher/courses/${session.courseId}` : "/teacher/dashboard"}
        backLabel={session ? `${session.courseName}（${formatAcademicYear(session.academicYear)}）` : "戻る"}
        title={session ? <InlineEdit value={session.title} maxLength={200} onSave={(v) => { patch({ title: v }, "タイトルを変更しました"); }} /> : "読み込み中…"}
        right={
          session && (
            <>
              <a href={`/teacher/sessions/${session.id}/present`} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
                <Presentation size={17} /> <span className="hidden sm:inline">投影モード</span>
              </a>
              <Menu
                items={[
                  { label: "学生の画面で確認", icon: <Eye size={16} />, onClick: () => window.open(`/session/${session.id}?preview=true`, "_blank") },
                  { label: "この回を複製", icon: <Copy size={16} />, onClick: () => setDupOpen(true) },
                  { label: "回答をCSVで保存", icon: <Download size={16} />, onClick: () => (window.location.href = `/api/sessions/${session.id}/responses/export`) },
                  { label: "すべての回答を削除", icon: <Trash2 size={16} />, onClick: clearAllResponses, danger: true, hidden: totalResponses === 0 },
                  { label: "この回を削除", icon: <Trash2 size={16} />, onClick: deleteSession, danger: true },
                ]}
              />
            </>
          )
        }
      />

      <div className="mx-auto grid max-w-5xl gap-5 px-4 py-5 lg:grid-cols-[1fr_320px]">
        {!session || !prompts ? (
          <div className="lg:col-span-2">
            <CardSkeleton rows={3} />
          </div>
        ) : (
          <>
            {/* 状態パネル */}
            <aside className="space-y-4 lg:order-2">
              <div className="card p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-[15px] font-bold">いまの状態</h2>
                  <SessionStateChip session={session} />
                </div>
                <StateSteps state={st} />
                {session.courseArchived && (
                  <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-[13px] text-slate-600">授業がアーカイブ中のため、学生には表示されません</p>
                )}
                <div className="mt-3 border-t border-slate-100 pt-1">
                  <Switch
                    checked={session.isVisible && !(session.publishAt && new Date(session.publishAt) > new Date())}
                    onChange={(v) => patch({ isVisible: v, publishAt: null }, v ? "学生に公開しました" : "非公開にしました")}
                    label="学生に公開"
                    description={st === "scheduled" ? `${formatDateTime(session.publishAt)} に自動で公開` : "公開すると学生のホームに表示されます"}
                  />
                  {st !== "open" && st !== "closed" && (
                    <div className="pb-2">
                      {!scheduleOpen ? (
                        <button
                          className="flex items-center gap-1 text-[13px] font-medium text-brand-600"
                          onClick={() => {
                            setScheduleOpen(true);
                            setScheduleInput(toLocalInput(session.publishAt));
                          }}
                        >
                          <CalendarClock size={15} />
                          {st === "scheduled" ? "予約を変更・解除" : "公開日時を予約する"}
                        </button>
                      ) : (
                        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                          <input type="datetime-local" className="input py-2" value={scheduleInput} onChange={(e) => setScheduleInput(e.target.value)} />
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="btn btn-primary btn-sm"
                              disabled={!scheduleInput}
                              onClick={async () => {
                                if (await patch({ isVisible: true, publishAt: new Date(scheduleInput).toISOString() }, "公開日時を予約しました")) setScheduleOpen(false);
                              }}
                            >
                              予約する
                            </button>
                            {st === "scheduled" && (
                              <button
                                className="btn btn-ghost btn-sm text-rose-600"
                                onClick={async () => {
                                  if (await patch({ isVisible: false, publishAt: null }, "予約を解除しました")) setScheduleOpen(false);
                                }}
                              >
                                予約を解除
                              </button>
                            )}
                            <button className="btn btn-ghost btn-sm" onClick={() => setScheduleOpen(false)}>
                              閉じる
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="border-t border-slate-100" />
                  <Switch
                    checked={session.discussionOpen}
                    onChange={(v) => patch({ discussionOpen: v }, v ? "回答受付を再開しました" : "回答を締め切りました（学生はみんなの回答を見られます）")}
                    label="回答を受け付ける"
                    description={session.discussionOpen ? "締め切ると、学生がみんなの回答を見られるようになります" : "締切中：学生はみんなの回答を見られます"}
                  />
                </div>
              </div>
              <div className="card grid grid-cols-2 divide-x divide-slate-100 text-center">
                <div className="py-3">
                  <p className="text-2xl font-bold">{prompts.length}</p>
                  <p className="text-[12px] text-slate-500">問題</p>
                </div>
                <div className="py-3">
                  <p className="text-2xl font-bold">{totalResponses}</p>
                  <p className="text-[12px] text-slate-500">回答（合計）</p>
                </div>
              </div>
            </aside>

            {/* 説明と問題 */}
            <section className="space-y-4 lg:order-1">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-amber-900">
                    <Info size={17} /> 全体の説明（学生の画面の上部に表示）
                  </h2>
                  {descDraft === null && (
                    <button className="btn btn-ghost btn-sm text-amber-800 hover:bg-amber-100" onClick={() => setDescDraft(session.promptDescription ?? "")}>
                      <Pencil size={15} /> {session.promptDescription ? "編集" : "追加"}
                    </button>
                  )}
                </div>
                {descDraft !== null ? (
                  <div className="mt-2 space-y-2">
                    <textarea
                      className="input min-h-[110px] border-amber-300"
                      value={descDraft}
                      maxLength={2000}
                      autoFocus
                      onChange={(e) => setDescDraft(e.target.value)}
                      placeholder="今日は〇〇について班で話し合います。各問いに、班の意見をまとめて入力してください。"
                    />
                    <div className="flex justify-end gap-2">
                      <button className="btn btn-ghost btn-sm" onClick={() => setDescDraft(null)}>
                        キャンセル
                      </button>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={async () => {
                          if (await patch({ promptDescription: descDraft.trim() || null }, "説明を保存しました")) setDescDraft(null);
                        }}
                      >
                        保存
                      </button>
                    </div>
                  </div>
                ) : session.promptDescription ? (
                  <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-amber-950">{session.promptDescription}</p>
                ) : (
                  <p className="mt-1 text-[14px] text-amber-700">まだありません。GWの進め方などを書いておくと、学生の画面の上部に表示されます。</p>
                )}
              </div>

              <div className="flex items-end justify-between">
                <h2 className="text-base font-bold">問題</h2>
                <span className="text-[13px] text-slate-500">回答は5秒ごとに更新</span>
              </div>

              {prompts.length === 0 && (
                <div className="card">
                  <EmptyState icon={<MessageSquareText size={24} />} title="まだ問題がありません" body="下の欄から問題を追加してください。" />
                </div>
              )}

              {prompts.map((p, idx) => {
                const isEditing = editing?.id === p.id;
                const resp = openResponses[p.id];
                const shown = p.id in openResponses;
                return (
                  <div key={p.id} className="card p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex shrink-0 flex-col items-center">
                        <span className="rounded-lg bg-brand-50 px-2 py-0.5 text-[13px] font-bold text-brand-700">Q{idx + 1}</span>
                        <button className="mt-1 text-slate-400 disabled:opacity-25" disabled={idx === 0} onClick={() => movePrompt(idx, idx - 1)} aria-label="上へ">
                          <ChevronUp size={18} />
                        </button>
                        <button className="text-slate-400 disabled:opacity-25" disabled={idx === prompts.length - 1} onClick={() => movePrompt(idx, idx + 1)} aria-label="下へ">
                          <ChevronDown size={18} />
                        </button>
                      </div>
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              className="input min-h-[100px]"
                              value={editing.text}
                              autoFocus
                              maxLength={2000}
                              onChange={(e) => setEditing({ id: p.id, text: e.target.value })}
                            />
                            <div className="flex justify-end gap-2">
                              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
                                キャンセル
                              </button>
                              <button className="btn btn-primary btn-sm" onClick={savePrompt}>
                                保存
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap text-[16px] leading-relaxed text-slate-900">{p.content}</p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => toggleResponses(p.id)}
                            className={cx("btn btn-sm", shown ? "btn-secondary" : "btn-ghost", "-ml-2")}
                          >
                            <Users size={16} /> 回答 {p.responseCount}件 {shown ? "を閉じる" : "を見る"}
                          </button>
                          <div className="ml-auto flex items-center">
                            {!isEditing && (
                              <button className="icon-btn" onClick={() => setEditing({ id: p.id, text: p.content })} aria-label="編集" title="編集">
                                <Pencil size={17} />
                              </button>
                            )}
                            <Menu
                              size={18}
                              items={[
                                { label: "問題を複製", icon: <Copy size={16} />, onClick: () => duplicatePrompt(p) },
                                { label: "この問題の回答をすべて削除", icon: <X size={16} />, onClick: () => clearPromptResponses(p), danger: true, hidden: p.responseCount === 0 },
                                { label: "問題を削除", icon: <Trash2 size={16} />, onClick: () => deletePrompt(p), danger: true },
                              ]}
                            />
                          </div>
                        </div>
                        {shown && (
                          <div className="mt-2">
                            {resp === null ? (
                              <div className="py-3 text-slate-400">
                                <Spinner />
                              </div>
                            ) : resp.length === 0 ? (
                              <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-500">まだ回答がありません</p>
                            ) : (
                              <div className="columns-1 gap-2 sm:columns-2">
                                {resp.map((r) => (
                                  <div key={r.id} className="group mb-2 break-inside-avoid rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="text-[12px] font-semibold text-slate-500">{r.groupLabel ?? "班名なし"}</span>
                                      <button className="text-slate-300 hover:text-rose-500" onClick={() => deleteResponse(p.id, r.id)} aria-label="回答を削除">
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{r.answer}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                            {resp && resp.length > 0 && (
                              <button className="mt-1 text-[13px] font-medium text-brand-600" onClick={() => loadResponses(p.id)}>
                                最新に更新
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="card p-4">
                <label className="label" htmlFor="newp">
                  問題を追加
                </label>
                <textarea
                  id="newp"
                  className="input min-h-[90px]"
                  value={newPrompt}
                  maxLength={2000}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addPrompt();
                  }}
                  placeholder="例：エタノールとジメチルエーテルの性質の違いを、構造式から説明してください。"
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[12px] text-slate-400">⌘ + Enter でも追加できます</span>
                  <button className="btn btn-primary btn-sm" disabled={!newPrompt.trim() || adding} onClick={addPrompt}>
                    {adding ? <Spinner /> : <><Plus size={17} />追加</>}
                  </button>
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      {dupOpen && session && (
        <SessionCopyDialog
          session={session}
          currentCourseId={session.courseId}
          onClose={() => setDupOpen(false)}
          onCopied={(sid) => {
            setDupOpen(false);
            router.push(`/teacher/sessions/${sid}`);
          }}
        />
      )}
    </main>
  );
}

function StateSteps({ state }: { state: ReturnType<typeof sessionState> }) {
  const steps = [
    { key: "hidden", label: "準備中" },
    { key: "open", label: "受付中" },
    { key: "closed", label: "締切後" },
  ];
  const activeIdx = state === "hidden" || state === "scheduled" ? 0 : state === "open" ? 1 : 2;
  return (
    <ol className="flex items-center gap-1">
      {steps.map((s, i) => (
        <li key={s.key} className="flex flex-1 items-center gap-1">
          <div className={cx("flex-1 rounded-lg px-2 py-1.5 text-center text-[12px] font-semibold", i === activeIdx ? "bg-brand-600 text-white" : i < activeIdx ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-400")}>
            {s.label}
          </div>
        </li>
      ))}
    </ol>
  );
}
