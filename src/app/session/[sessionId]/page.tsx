"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, CloudCheck, Info, PartyPopper, Users, Eye, ChevronDown } from "lucide-react";
import { getClientId } from "@/lib/client-id";
import { usePolling, loadLocal, saveLocal } from "@/lib/hooks";
import { PageHeader, Chip, CardSkeleton, ErrorState, EmptyState, cx, toast, api, Spinner } from "@/components/ui";

interface SessionInfo {
  id: number;
  title: string;
  discussionOpen: boolean;
  courseName: string;
  courseId: number;
  promptDescription: string | null;
}
interface PromptItem {
  id: number;
  content: string;
  responseCount: number;
  myAnswer: string | null;
  myGroupLabel: string | null;
}
interface ResultResponse {
  id: number;
  answer: string;
  groupLabel: string | null;
  isMine: boolean;
}
interface ResultPrompt {
  id: number;
  content: string;
  responses: ResultResponse[];
}

const MAX_LEN = 1000;
const draftKey = (promptId: number) => `qapp_draft_${promptId}`;

function SessionPageInner() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const preview = useSearchParams().get("preview") === "true";
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [prompts, setPrompts] = useState<PromptItem[] | null>(null);
  const [error, setError] = useState("");

  const loadSession = useCallback(async () => {
    const r = await api<SessionInfo>(`/api/sessions/${sessionId}`);
    if (r.ok) {
      setSession(r.data);
      setError("");
    } else if (r.status === 404) setError("この回は見つからないか、非公開になっています");
    else if (!session) setError(r.error ?? "読み込みに失敗しました");
  }, [sessionId, session]);

  const loadPrompts = useCallback(async () => {
    const r = await api<PromptItem[]>(`/api/sessions/${sessionId}/prompts?clientId=${encodeURIComponent(getClientId())}`);
    if (r.ok && Array.isArray(r.data)) setPrompts(r.data);
  }, [sessionId]);

  usePolling(loadSession, 8000);
  usePolling(loadPrompts, 5000);

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10">
        <ErrorState message={error} />
        <div className="mt-4 text-center">
          <a href="/" className="text-sm text-brand-600 underline">ホームに戻る</a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen">
      {preview && (
        <div className="sticky top-0 z-30 flex items-center justify-center gap-1.5 bg-amber-400 px-4 py-1.5 text-[13px] font-medium text-amber-950">
          <Eye size={15} /> 学生からの見え方（プレビュー）— 回答は送信できません
        </div>
      )}
      {!session || !prompts ? (
        <>
          <PageHeader title="読み込み中…" />
          <div className="mx-auto max-w-2xl px-4 py-5">
            <CardSkeleton rows={2} />
          </div>
        </>
      ) : session.discussionOpen ? (
        <AnswerView session={session} prompts={prompts} setPrompts={setPrompts} preview={preview} />
      ) : (
        <ResultsView session={session} prompts={prompts} />
      )}
    </main>
  );
}

// ─── 回答画面（受付中） ─────────────────────────────────

function AnswerView({
  session,
  prompts,
  setPrompts,
  preview,
}: {
  session: SessionInfo;
  prompts: PromptItem[];
  setPrompts: React.Dispatch<React.SetStateAction<PromptItem[] | null>>;
  preview: boolean;
}) {
  const groupKey = `qapp_group_${session.courseId}`;
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [group, setGroup] = useState("");
  const [index, setIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [finished, setFinished] = useState(false);
  const [descOpen, setDescOpen] = useState(true);
  const initialized = useRef<Set<number>>(new Set());
  const positioned = useRef(false);

  // 下書きの初期値: 端末に保存した下書き → 送信済みの回答 の順
  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev };
      prompts.forEach((p) => {
        if (initialized.current.has(p.id)) return;
        initialized.current.add(p.id);
        next[p.id] = loadLocal(draftKey(p.id)) || p.myAnswer || "";
      });
      return next;
    });
    if (!positioned.current && prompts.length > 0) {
      positioned.current = true;
      const firstOpen = prompts.findIndex((p) => !p.myAnswer);
      setIndex(firstOpen >= 0 ? firstOpen : 0);
    }
  }, [prompts]);

  useEffect(() => {
    const saved = loadLocal(groupKey) || prompts.find((p) => p.myGroupLabel)?.myGroupLabel || "";
    setGroup(saved);
    setDescOpen(loadLocal(`qapp_desc_closed_${session.id}`) !== "1");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupKey, session.id]);

  const answeredCount = prompts.filter((p) => !!p.myAnswer).length;
  const total = prompts.length;
  const pct = total ? Math.round((answeredCount / total) * 100) : 0;

  if (total === 0) {
    return (
      <>
        <Header session={session} />
        <div className="mx-auto max-w-2xl px-4 py-5">
          <div className="card">
            <EmptyState icon={<Spinner size={24} />} title="先生が問題を準備しています" body="このまま待つと、問題が出たら自動で表示されます。" />
          </div>
        </div>
      </>
    );
  }

  const i = Math.min(index, total - 1);
  const p = prompts[i];
  const draft = drafts[p.id] ?? "";
  const isAnswered = !!p.myAnswer;
  const changed = draft.trim() !== (p.myAnswer ?? "").trim();
  const isLast = i === total - 1;

  const setDraft = (v: string) => {
    setDrafts((d) => ({ ...d, [p.id]: v }));
    saveLocal(draftKey(p.id), v);
  };

  const goNextUnanswered = (justAnsweredId: number) => {
    const after = prompts.findIndex((q, k) => k > i && !q.myAnswer && q.id !== justAnsweredId);
    const before = prompts.findIndex((q) => !q.myAnswer && q.id !== justAnsweredId);
    const target = after >= 0 ? after : before;
    if (target >= 0) setIndex(target);
    else setFinished(true);
  };

  const submit = async () => {
    if (preview || sending) return;
    const text = draft.trim();
    if (!text) {
      toast("回答を入力してください", "error");
      return;
    }
    if (!changed && isAnswered) {
      goNextUnanswered(p.id);
      return;
    }
    setSending(true);
    const r = await api<{ answer: string; groupLabel: string | null }>(`/api/prompts/${p.id}/responses`, {
      method: "POST",
      json: { answer: text, clientId: getClientId(), groupLabel: group.trim() || null },
    });
    setSending(false);
    if (r.ok) {
      saveLocal(draftKey(p.id), "");
      saveLocal(groupKey, group.trim());
      setPrompts((prev) => prev?.map((q) => (q.id === p.id ? { ...q, myAnswer: text, myGroupLabel: group.trim() || null } : q)) ?? prev);
      toast(isAnswered ? "回答を更新しました" : "回答を送信しました");
      goNextUnanswered(p.id);
    } else {
      toast(r.error ?? "送信できませんでした", "error");
    }
  };

  const primaryLabel = preview
    ? "プレビュー中"
    : isAnswered && !changed
    ? isLast
      ? "完了"
      : "次へ"
    : isAnswered
    ? "更新する"
    : isLast
    ? "送信する"
    : "送信して次へ";

  return (
    <>
      <Header session={session}>
        <div className="flex items-center gap-3 pb-3 pt-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className={cx("h-full rounded-full transition-all duration-500", pct === 100 ? "bg-emerald-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-[13px] font-medium text-slate-600">
            {answeredCount} / {total} 回答済み
          </span>
        </div>
      </Header>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pb-36 pt-4">
        {session.promptDescription && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50">
            <button
              onClick={() => {
                setDescOpen((v) => !v);
                saveLocal(`qapp_desc_closed_${session.id}`, descOpen ? "1" : "");
              }}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
            >
              <span className="flex items-center gap-1.5 text-[14px] font-semibold text-amber-800">
                <Info size={16} /> 先生からの説明
              </span>
              <ChevronDown size={18} className={cx("text-amber-700 transition-transform", descOpen && "rotate-180")} />
            </button>
            {descOpen && <p className="whitespace-pre-wrap px-4 pb-4 text-[15px] leading-relaxed text-amber-950">{session.promptDescription}</p>}
          </div>
        )}

        {finished ? (
          <div className="card animate-fade-up p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <PartyPopper size={28} />
            </div>
            <p className="mt-3 text-lg font-bold">全問に回答しました</p>
            <p className="mt-1 text-sm text-slate-500">締め切られるまでは何度でも書き直せます。締切後に、みんなの回答が見られるようになります。</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setFinished(false);
                  setIndex(0);
                }}
              >
                回答を見直す
              </button>
              <Link href={`/courses/${session.courseId}`} className="btn btn-primary">
                授業ページへ
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* 班名 */}
            <div className="card flex items-center gap-3 px-4 py-2.5">
              <label htmlFor="group" className="flex shrink-0 items-center gap-1.5 text-[14px] font-medium text-slate-600">
                <Users size={16} /> 班名
              </label>
              <input
                id="group"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                onBlur={() => saveLocal(groupKey, group.trim())}
                maxLength={30}
                disabled={preview}
                placeholder="例：3班（任意）"
                className="min-w-0 flex-1 border-0 bg-transparent py-1.5 text-base outline-none placeholder:text-slate-400"
              />
            </div>

            {/* 問題チップ */}
            <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar" aria-label="問題一覧">
              {prompts.map((q, k) => {
                const done = !!q.myAnswer;
                const active = k === i;
                return (
                  <button
                    key={q.id}
                    onClick={() => setIndex(k)}
                    aria-current={active}
                    className={cx(
                      "flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-brand-600 text-white"
                        : done
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                        : "bg-white text-slate-500 ring-1 ring-inset ring-slate-200"
                    )}
                  >
                    {done && !active && <Check size={14} strokeWidth={3} />}Q{k + 1}
                  </button>
                );
              })}
            </nav>

            {/* 問題と回答 */}
            <section key={p.id} className="card animate-fade-up p-5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-brand-600">
                  Q{i + 1} <span className="font-medium text-slate-400">/ {total}</span>
                </span>
                {isAnswered && (
                  <Chip tone="success">
                    <Check size={12} strokeWidth={3} /> 送信済み
                  </Chip>
                )}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-[17px] font-medium leading-relaxed text-slate-900">{p.content}</p>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={preview}
                maxLength={MAX_LEN}
                rows={6}
                placeholder={group.trim() ? `${group.trim()}の意見を入力` : "意見を入力"}
                className="input mt-4 min-h-[150px] resize-y leading-relaxed"
              />
              <div className="mt-2 flex items-center justify-between text-[12px] text-slate-500">
                <span className="flex items-center gap-1">
                  {changed && draft.trim() ? (
                    <>
                      <CloudCheck size={14} /> この端末に下書き保存中（まだ送信していません）
                    </>
                  ) : isAnswered ? (
                    <>
                      <Check size={14} /> 送信済みの内容です
                    </>
                  ) : null}
                </span>
                <span>
                  {draft.length} / {MAX_LEN}
                </span>
              </div>
            </section>
            <p className="text-center text-[12px] text-slate-400">回答受付中は、ほかの人の回答は表示されません</p>
          </>
        )}
      </div>

      {!finished && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button className="btn btn-secondary btn-lg px-4" disabled={i === 0} onClick={() => setIndex(i - 1)} aria-label="前の問題">
              <ChevronLeft size={20} />
            </button>
            <button className="btn btn-primary btn-lg flex-1" disabled={preview || sending || (!draft.trim() && !isAnswered)} onClick={submit}>
              {sending ? <Spinner /> : primaryLabel}
              {!sending && !preview && primaryLabel.includes("次へ") && <ChevronRight size={20} />}
            </button>
            <button className="btn btn-secondary btn-lg px-4" disabled={isLast} onClick={() => setIndex(i + 1)} aria-label="次の問題">
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Header({ session, children }: { session: SessionInfo; children?: React.ReactNode }) {
  return (
    <PageHeader
      back={`/courses/${session.courseId}`}
      backLabel={session.courseName}
      title={session.title}
      right={
        session.discussionOpen ? (
          <Chip tone="success" dot>
            受付中
          </Chip>
        ) : (
          <Chip tone="neutral">締切</Chip>
        )
      }
    >
      {children}
    </PageHeader>
  );
}

// ─── 振り返り画面（締切後） ─────────────────────────────

function ResultsView({ session, prompts }: { session: SessionInfo; prompts: PromptItem[] }) {
  const [results, setResults] = useState<ResultPrompt[] | null>(null);
  const [error, setError] = useState("");
  const [onlyGroup, setOnlyGroup] = useState<string>("");

  const load = useCallback(async () => {
    const r = await api<{ prompts: ResultPrompt[] }>(`/api/sessions/${session.id}/results?clientId=${encodeURIComponent(getClientId())}`);
    if (r.ok) setResults(r.data.prompts ?? []);
    else setError(r.error ?? "回答を読み込めませんでした");
  }, [session.id]);
  usePolling(load, 20_000);

  const groups = useMemo(() => {
    const s = new Set<string>();
    results?.forEach((p) => p.responses.forEach((r) => r.groupLabel && s.add(r.groupLabel)));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "ja", { numeric: true }));
  }, [results]);

  const myCount = prompts.filter((p) => p.myAnswer).length;

  return (
    <>
      <Header session={session} />
      <div className="mx-auto max-w-3xl space-y-5 px-4 pb-16 pt-5">
        <div className="rounded-2xl bg-slate-100 px-4 py-3 text-[14px] text-slate-600">
          回答の受付は終了しました。みんなの考えと自分の回答を見比べてみましょう。
          <span className="ml-1 font-medium text-slate-800">
            （あなたの回答 {myCount} / {prompts.length} 問）
          </span>
        </div>

        {groups.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar">
            {["", ...groups].map((g) => (
              <button
                key={g || "all"}
                onClick={() => setOnlyGroup(g)}
                className={cx(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium",
                  onlyGroup === g ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200"
                )}
              >
                {g || "すべての班"}
              </button>
            ))}
          </div>
        )}

        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !results ? (
          <CardSkeleton rows={2} />
        ) : results.length === 0 ? (
          <div className="card">
            <EmptyState title="この回には問題がありません" />
          </div>
        ) : (
          results.map((p, k) => {
            const list = p.responses.filter((r) => !r.isMine && (!onlyGroup || r.groupLabel === onlyGroup));
            const mine = p.responses.find((r) => r.isMine);
            return (
              <section key={p.id} className="space-y-3">
                <div className="card p-5">
                  <p className="text-[13px] font-bold text-brand-600">Q{k + 1}</p>
                  <p className="mt-1 whitespace-pre-wrap text-[17px] font-medium leading-relaxed">{p.content}</p>
                  {mine ? (
                    <div className="mt-4 rounded-xl border-2 border-brand-200 bg-brand-50/60 px-4 py-3">
                      <p className="mb-1 text-[12px] font-semibold text-brand-700">あなたの回答{mine.groupLabel ? `（${mine.groupLabel}）` : ""}</p>
                      <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-900">{mine.answer}</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-[13px] text-slate-400">この問題には回答していません</p>
                  )}
                </div>
                <p className="px-1 text-[13px] font-semibold text-slate-500">{mine ? "ほかの人の回答" : "みんなの回答"}（{list.length}件）</p>
                {list.length === 0 ? (
                  <p className="px-1 text-sm text-slate-400">回答はありません</p>
                ) : (
                  <div className="columns-1 gap-3 sm:columns-2">
                    {list.map((r) => (
                      <div
                        key={r.id}
                        className={cx(
                          "mb-3 break-inside-avoid rounded-2xl border px-4 py-3",
                          r.isMine ? "border-brand-200 bg-brand-50" : "border-slate-200 bg-white"
                        )}
                      >
                        {(r.groupLabel || r.isMine) && (
                          <p className="mb-1 flex gap-1.5 text-[12px] font-semibold">
                            {r.groupLabel && <span className="text-slate-500">{r.groupLabel}</span>}
                            {r.isMine && <span className="text-brand-600">あなた</span>}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{r.answer}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 py-6"><CardSkeleton /></div>}>
      <SessionPageInner />
    </Suspense>
  );
}
