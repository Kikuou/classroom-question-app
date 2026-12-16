"use client";

// 学生向け: 授業の質問ボード（Slido 型: 人気 / 新着 / 自分の質問・ピン留め・賛成票）

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronUp, Pin, Send, MessageCircleQuestion, UserRound, Trash2, Reply as ReplyIcon } from "lucide-react";
import { getClientId } from "@/lib/client-id";
import { usePolling, loadLocal, saveLocal } from "@/lib/hooks";
import { formatDateTime } from "@/lib/status";
import { Segmented, QuestionStatusChip, EmptyState, CardSkeleton, cx, toast, api, Spinner } from "@/components/ui";

interface Reply {
  id: number;
  content: string;
  createdAt: string;
}
export interface QuestionItem {
  id: number;
  content: string;
  authorName: string | null;
  status: string;
  likeCount: number;
  likedByClient: boolean;
  isOwner: boolean;
  isHighlighted: boolean;
  createdAt: string;
  replies: Reply[];
}

type View = "popular" | "recent" | "mine";

export function QuestionBoard({ courseId, questionsOpen }: { courseId: number; questionsOpen: boolean }) {
  const [view, setView] = useState<View>("popular");
  const [items, setItems] = useState<QuestionItem[] | null>(null);
  const pendingLikes = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    const r = await api<QuestionItem[]>(
      `/api/courses/${courseId}/questions?sort=${view === "popular" ? "likes" : "time"}&clientId=${encodeURIComponent(getClientId())}`
    );
    if (r.ok && Array.isArray(r.data)) {
      // 自分が操作中のいいねはサーバー値で上書きしない
      setItems((prev) => {
        if (!prev || pendingLikes.current.size === 0) return r.data;
        const prevMap = new Map(prev.map((q) => [q.id, q]));
        return r.data.map((q) => (pendingLikes.current.has(q.id) && prevMap.get(q.id) ? { ...q, likeCount: prevMap.get(q.id)!.likeCount, likedByClient: prevMap.get(q.id)!.likedByClient } : q));
      });
    }
  }, [courseId, view]);

  // 並び替えを切り替えたらすぐ取り直す
  useEffect(() => {
    setItems(null);
    load();
  }, [load]);
  usePolling(load, 5000);

  const toggleLike = async (q: QuestionItem) => {
    if (pendingLikes.current.has(q.id)) return;
    pendingLikes.current.add(q.id);
    const was = q.likedByClient;
    const patch = (liked: boolean, delta: number) =>
      setItems((prev) => prev?.map((x) => (x.id === q.id ? { ...x, likedByClient: liked, likeCount: x.likeCount + delta } : x)) ?? prev);
    patch(!was, was ? -1 : 1);
    const r = await api(`/api/questions/${q.id}/like`, { method: was ? "DELETE" : "POST", json: { clientId: getClientId() } });
    if (!r.ok) {
      patch(was, was ? 1 : -1);
      toast(r.error ?? "うまくいきませんでした", "error");
    }
    pendingLikes.current.delete(q.id);
  };

  const remove = async (q: QuestionItem) => {
    if (!confirm("この質問を取り消しますか？")) return;
    const r = await api(`/api/questions/${q.id}?clientId=${encodeURIComponent(getClientId())}`, { method: "DELETE" });
    if (r.ok) {
      setItems((prev) => prev?.filter((x) => x.id !== q.id) ?? prev);
      toast("質問を取り消しました");
    } else toast(r.error ?? "取り消せませんでした", "error");
  };

  const all = items ?? [];
  const pinned = all.find((q) => q.isHighlighted && q.status !== "hidden");
  const list = (view === "mine" ? all.filter((q) => q.isOwner) : all).filter((q) => q.id !== pinned?.id);

  return (
    <div className="pb-40">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Segmented
          value={view}
          onChange={setView}
          items={[
            { value: "popular", label: "人気" },
            { value: "recent", label: "新着" },
            { value: "mine", label: "自分の質問" },
          ]}
        />
        {items && <span className="text-[13px] text-slate-500">{all.length}件</span>}
      </div>

      {pinned && view !== "mine" && (
        <div className="mb-4 rounded-2xl border border-brand-200 bg-brand-50 p-4">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-brand-700">
            <Pin size={15} /> いま先生が回答中
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-[16px] leading-relaxed text-brand-900">{pinned.content}</p>
        </div>
      )}

      {!items ? (
        <CardSkeleton rows={3} />
      ) : list.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<MessageCircleQuestion size={24} />}
            title={view === "mine" ? "まだ質問していません" : "まだ質問はありません"}
            body={questionsOpen ? "わからなかったことを気軽に送ってください。名前を出さずに送れます。" : undefined}
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((q) => (
            <QuestionCard key={q.id} q={q} onLike={() => toggleLike(q)} onDelete={() => remove(q)} />
          ))}
        </ul>
      )}

      {questionsOpen ? (
        <Composer courseId={courseId} onSent={() => (view === "recent" ? load() : setView("recent"))} />
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm text-slate-500 backdrop-blur">
          この授業の質問受付は終了しています
        </div>
      )}
    </div>
  );
}

function QuestionCard({ q, onLike, onDelete }: { q: QuestionItem; onLike: () => void; onDelete: () => void }) {
  return (
    <li className="card flex gap-3 p-3.5">
      <button
        onClick={onLike}
        aria-pressed={q.likedByClient}
        aria-label={q.likedByClient ? "賛成を取り消す" : "この質問に賛成する"}
        className={cx(
          "flex w-12 shrink-0 flex-col items-center justify-center rounded-xl py-2 transition-colors",
          q.likedByClient ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-brand-50 hover:text-brand-600"
        )}
      >
        <ChevronUp size={20} strokeWidth={2.5} />
        <span className="text-sm font-semibold leading-none">{q.likeCount}</span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words text-[16px] leading-relaxed text-slate-900">{q.content}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <UserRound size={13} />
            {q.authorName ?? "匿名"}
          </span>
          <span>·</span>
          <span>{formatDateTime(q.createdAt)}</span>
          {q.isOwner && <span className="font-medium text-brand-600">あなた</span>}
          <span className="ml-auto flex items-center gap-1">
            {q.isOwner && q.status === "pending" && (
              <button onClick={onDelete} className="icon-btn h-8 min-h-0 w-8 min-w-0 text-slate-400" aria-label="質問を取り消す">
                <Trash2 size={15} />
              </button>
            )}
            <QuestionStatusChip status={q.status} />
          </span>
        </div>
        {q.replies.length > 0 && (
          <div className="mt-3 space-y-2">
            {q.replies.map((r) => (
              <div key={r.id} className="rounded-xl bg-emerald-50 px-3.5 py-2.5">
                <p className="mb-0.5 flex items-center gap-1 text-[12px] font-semibold text-emerald-700">
                  <ReplyIcon size={13} /> 先生の返信
                </p>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-emerald-950">{r.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

function Composer({ courseId, onSent }: { courseId: number; onSent: () => void }) {
  const draftKey = `qapp_qdraft_${courseId}`;
  const [content, setContent] = useState("");
  const [showName, setShowName] = useState(false);
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setContent(loadLocal(draftKey));
    const n = loadLocal("qapp_author_name");
    setName(n);
  }, [draftKey]);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
    }
  }, [content]);

  const send = async () => {
    const text = content.trim();
    if (!text || sending) return;
    setSending(true);
    const r = await api(`/api/courses/${courseId}/questions`, {
      method: "POST",
      json: { content: text, authorName: showName && name.trim() ? name.trim() : null, clientId: getClientId() },
    });
    setSending(false);
    if (r.ok) {
      setContent("");
      saveLocal(draftKey, "");
      if (showName) saveLocal("qapp_author_name", name.trim());
      toast("質問を送りました");
      onSent();
    } else toast(r.error ?? "送れませんでした", "error");
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-2xl px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {showName && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
            placeholder="表示する名前"
            className="input mb-2 py-2"
          />
        )}
        <div className="flex items-end gap-2">
          <textarea
            ref={taRef}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              saveLocal(draftKey, e.target.value);
            }}
            rows={1}
            maxLength={500}
            placeholder="先生に質問する"
            className="input max-h-36 min-h-[46px] flex-1 resize-none rounded-3xl py-2.5"
          />
          <button
            onClick={send}
            disabled={!content.trim() || sending}
            aria-label="送信"
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:bg-slate-300"
          >
            {sending ? <Spinner /> : <Send size={20} />}
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[12px] text-slate-500">
          <button onClick={() => setShowName((v) => !v)} className="py-1 hover:text-slate-800">
            {showName ? "匿名で送る" : "匿名で送ります（名前を付ける）"}
          </button>
          <span>{content.length} / 500</span>
        </div>
      </div>
    </div>
  );
}
