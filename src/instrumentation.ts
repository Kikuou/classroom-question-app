// サーバー起動時に一度だけ呼ばれる（Next.js instrumentation）。
// DBに新機能用の列が無ければ追加する。失敗してもアプリは起動し、各APIで再試行される。
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) return;
  try {
    const { ensureSchema } = await import("./db/ensure-schema");
    await ensureSchema();
    console.log("[startup] DB schema check OK");
  } catch (e) {
    console.error("[startup] DB schema check failed (will retry on first request)", e);
  }
}
