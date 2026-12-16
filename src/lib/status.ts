// セッション（授業の回）の状態を1つにまとめる
export type SessionState = "hidden" | "scheduled" | "open" | "closed";

export interface SessionLike {
  isVisible: boolean;
  publishAt: string | Date | null;
  discussionOpen: boolean;
}

export function sessionState(s: SessionLike, now: Date = new Date()): SessionState {
  if (!s.isVisible) return "hidden";
  if (s.publishAt && new Date(s.publishAt) > now) return "scheduled";
  return s.discussionOpen ? "open" : "closed";
}

export const SESSION_STATE_LABEL: Record<SessionState, string> = {
  hidden: "非公開",
  scheduled: "公開予定",
  open: "回答受付中",
  closed: "締切",
};

export const QUESTION_STATUS_LABEL: Record<string, string> = {
  pending: "未回答",
  answered: "回答済み",
  later: "後で扱う",
  hidden: "非表示",
};

export function formatDateTime(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatTime(v: string | Date): string {
  const d = new Date(v);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** datetime-local 入力用の文字列 */
export function toLocalInput(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
