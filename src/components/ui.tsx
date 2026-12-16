"use client";

// 共通UI部品。見た目のルール（色・大きさ・余白）はここと globals.css に集約する。

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, Ellipsis, X, Check, Pencil, LoaderCircle } from "lucide-react";
import { sessionState, SESSION_STATE_LABEL, QUESTION_STATUS_LABEL, type SessionLike } from "@/lib/status";
import { formatAcademicYear } from "@/lib/academic-year";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

// ─── チップ ─────────────────────────────────────────────

export type Tone = "brand" | "success" | "warning" | "violet" | "info" | "neutral" | "danger";
const TONE: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200",
  success: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200",
  violet: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200",
  info: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200",
  neutral: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
  danger: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200",
};

export function Chip({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx("chip", TONE[tone], className)}>
      {dot && <span className={cx("h-1.5 w-1.5 rounded-full", tone === "success" ? "bg-emerald-500 animate-pulse" : "bg-current opacity-60")} />}
      {children}
    </span>
  );
}

export function SessionStateChip({ session }: { session: SessionLike }) {
  const st = sessionState(session);
  const tone: Tone = st === "open" ? "success" : st === "scheduled" ? "info" : "neutral";
  return (
    <Chip tone={tone} dot={st === "open"}>
      {SESSION_STATE_LABEL[st]}
    </Chip>
  );
}

export function QuestionStatusChip({ status }: { status: string }) {
  const tone: Tone = status === "answered" ? "success" : status === "pending" ? "warning" : status === "later" ? "violet" : "neutral";
  return <Chip tone={tone}>{QUESTION_STATUS_LABEL[status] ?? status}</Chip>;
}

export function YearChip({ year }: { year: number | null | undefined }) {
  return <Chip tone="brand">{formatAcademicYear(year)}</Chip>;
}

// ─── ページヘッダー ─────────────────────────────────────

export function PageHeader({
  back,
  backLabel,
  title,
  subtitle,
  right,
  children,
  wide,
}: {
  back?: string | (() => void);
  backLabel?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  wide?: boolean;
}) {
  const backEl =
    typeof back === "string" ? (
      <Link href={back} className="inline-flex items-center gap-0.5 text-sm text-slate-500 hover:text-slate-800 -ml-1 py-1 pr-2">
        <ChevronLeft size={18} />
        {backLabel ?? "戻る"}
      </Link>
    ) : back ? (
      <button onClick={back} className="inline-flex items-center gap-0.5 text-sm text-slate-500 hover:text-slate-800 -ml-1 py-1 pr-2">
        <ChevronLeft size={18} />
        {backLabel ?? "戻る"}
      </button>
    ) : null;
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <div className={cx("mx-auto px-4 pt-2.5", wide ? "max-w-5xl" : "max-w-2xl", children ? "pb-0" : "pb-3")}>
        {backEl}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold leading-snug text-slate-900 break-words">{title}</h1>
            {subtitle && <div className="mt-0.5 text-sm text-slate-500">{subtitle}</div>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}

// ─── タブ（下線） ───────────────────────────────────────

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode; badge?: number }[];
  className?: string;
}) {
  return (
    <div className={cx("flex gap-5 overflow-x-auto no-scrollbar", className)} role="tablist">
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cx(
              "relative -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-[15px] transition-colors",
              active ? "border-brand-600 font-semibold text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
            )}
          >
            {it.label}
            {!!it.badge && it.badge > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-800">{it.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ─── セグメント（小さな切替） ───────────────────────────

export function Segmented<T extends string>({
  value,
  onChange,
  items,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode }[];
  size?: "sm" | "md";
}) {
  return (
    <div className="inline-flex rounded-xl bg-slate-100 p-1">
      {items.map((it) => (
        <button
          key={it.value}
          onClick={() => onChange(it.value)}
          className={cx(
            "rounded-lg font-medium transition-all whitespace-nowrap",
            size === "sm" ? "px-2.5 py-1 text-[13px]" : "px-3.5 py-1.5 text-sm",
            it.value === value ? "bg-white text-slate-900 shadow-card" : "text-slate-500 hover:text-slate-800"
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

// ─── スイッチ ───────────────────────────────────────────

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={cx("flex items-center justify-between gap-4 py-2", disabled ? "opacity-50" : "cursor-pointer")}>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-slate-800">{label}</span>
        {description && <span className="block text-[13px] text-slate-500">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-brand-600" : "bg-slate-300"
        )}
      >
        <span className={cx("inline-block h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-6" : "translate-x-1")} />
      </button>
    </label>
  );
}

// ─── 空状態 / 読み込み ───────────────────────────────────

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">{icon}</div>}
      <p className="font-semibold text-slate-700">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-slate-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="読み込み中">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="card p-4">
          <div className="skeleton h-4 w-1/3" />
          <div className="skeleton mt-3 h-5 w-4/5" />
          <div className="skeleton mt-2 h-4 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <LoaderCircle size={size} className="animate-spin" />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card border-rose-200 bg-rose-50/60 px-5 py-6 text-center">
      <p className="font-medium text-rose-700">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn btn-secondary btn-sm mt-3">
          もう一度読み込む
        </button>
      )}
    </div>
  );
}

// ─── モーダル（スマホでは下からのシート） ─────────────────

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div
        className={cx(
          "relative flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-lift animate-fade-up sm:rounded-2xl",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg"
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} className="icon-btn -mr-2" aria-label="閉じる">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

// ─── 「…」メニュー ───────────────────────────────────────

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
  hidden?: boolean;
}

export function Menu({ items, label = "その他の操作", size = 20 }: { items: MenuItem[]; label?: string; size?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("touchstart", onDoc);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("touchstart", onDoc);
    };
  }, [open]);
  const visible = items.filter((i) => !i.hidden);
  return (
    <div className="relative" ref={ref}>
      <button className="icon-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Ellipsis size={size} />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 min-w-[200px] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lift animate-fade-up">
          {visible.map((it, i) => (
            <button
              key={i}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
              className={cx(
                "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[15px]",
                it.danger ? "text-rose-600 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-50"
              )}
            >
              {it.icon && <span className="shrink-0 opacity-80">{it.icon}</span>}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── その場で名前を編集 ─────────────────────────────────

export function InlineEdit({
  value,
  onSave,
  className,
  inputClassName,
  maxLength = 100,
}: {
  value: string;
  onSave: (v: string) => void | Promise<void>;
  className?: string;
  inputClassName?: string;
  maxLength?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  if (editing) {
    const commit = async () => {
      const v = draft.trim();
      if (v && v !== value) await onSave(v);
      setEditing(false);
    };
    return (
      <span className="flex items-center gap-1">
        <input
          autoFocus
          value={draft}
          maxLength={maxLength}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) commit();
            if (e.key === "Escape") {
              setDraft(value);
              setEditing(false);
            }
          }}
          className={cx("input py-1.5", inputClassName)}
        />
        <button onClick={commit} className="icon-btn text-emerald-600" aria-label="保存">
          <Check size={18} />
        </button>
        <button
          onClick={() => {
            setDraft(value);
            setEditing(false);
          }}
          className="icon-btn"
          aria-label="キャンセル"
        >
          <X size={18} />
        </button>
      </span>
    );
  }
  return (
    <button onClick={() => setEditing(true)} className={cx("group inline-flex items-center gap-1.5 text-left", className)} title="クリックして名前を変更">
      <span className="break-words">{value}</span>
      <Pencil size={14} className="shrink-0 text-slate-300 group-hover:text-slate-500" />
    </button>
  );
}

// ─── トースト ───────────────────────────────────────────

type ToastItem = { id: number; message: string; tone: "default" | "error" };
let listeners: ((t: ToastItem[]) => void)[] = [];
let toasts: ToastItem[] = [];
let seq = 0;

export function toast(message: string, tone: "default" | "error" = "default") {
  const item = { id: ++seq, message, tone };
  toasts = [...toasts, item];
  listeners.forEach((l) => l(toasts));
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== item.id);
    listeners.forEach((l) => l(toasts));
  }, 2600);
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    listeners.push(setItems);
    return () => {
      listeners = listeners.filter((l) => l !== setItems);
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            "animate-fade-up rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-lift",
            t.tone === "error" ? "bg-rose-600" : "bg-slate-900/90"
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ─── 通信ヘルパー ───────────────────────────────────────

export async function api<T = unknown>(
  url: string,
  init?: RequestInit & { json?: unknown }
): Promise<{ ok: boolean; status: number; data: T; error?: string }> {
  try {
    const { json, ...rest } = init ?? {};
    const res = await fetch(url, {
      cache: "no-store",
      ...rest,
      headers: json !== undefined ? { "Content-Type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok,
      status: res.status,
      data: data as T,
      error: res.ok ? undefined : (data as { error?: string })?.error ?? "うまくいきませんでした。もう一度お試しください",
    };
  } catch {
    return { ok: false, status: 0, data: {} as T, error: "通信できませんでした。電波の状態を確認してください" };
  }
}
