"use client";

import { useEffect, useRef } from "react";

/**
 * 定期的にデータを取り直す。
 * - 画面が裏に回っている間は止め、戻ってきたらすぐ取り直す
 * - 戻る/進む・bfcache 復元時にも取り直す
 */
export function usePolling(fn: () => void | Promise<void>, intervalMs: number, enabled = true) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      stop();
      timer = setInterval(() => {
        if (document.visibilityState === "visible") fnRef.current();
      }, intervalMs);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        fnRef.current();
        start();
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) fnRef.current();
    };
    fnRef.current();
    start();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [intervalMs, enabled]);
}

// ─── 端末内の一時保存（下書き・班名など） ─────────────────

export function loadLocal(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function saveLocal(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // プライベートブラウズ等で保存できない場合は何もしない
  }
}
