import { NextResponse } from "next/server";
import { db } from "@/db";
import { prompts, promptResponses, sessions } from "@/db/schema";
import { eq, and, sql, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { isTeacher } from "@/lib/auth";
import { teacherGuard, toId, isSessionOpenToStudents, NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// 問題一覧（教員: 削除済みも含む全件 / 学生: 公開セッションの未削除問題 + 自分の回答）
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json([], { headers: NO_CACHE });
    const teacher = await isTeacher();
    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";

    const [sessionRow] = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(eq(sessions.id, sessionId), eq(sessions.isDeleted, false)));
    if (!sessionRow) return NextResponse.json([], { headers: NO_CACHE });
    if (!teacher && !(await isSessionOpenToStudents(sessionId))) {
      return NextResponse.json([], { status: 403, headers: NO_CACHE });
    }

    const promptList = await db
      .select()
      .from(prompts)
      .where(teacher ? eq(prompts.sessionId, sessionId) : and(eq(prompts.sessionId, sessionId), eq(prompts.isDeleted, false)))
      .orderBy(prompts.sortOrder, prompts.createdAt);
    if (promptList.length === 0) return NextResponse.json([], { headers: NO_CACHE });

    const ids = promptList.map((p) => p.id);
    const counts = await db
      .select({ promptId: promptResponses.promptId, n: sql<number>`cast(count(*) as int)` })
      .from(promptResponses)
      .where(inArray(promptResponses.promptId, ids))
      .groupBy(promptResponses.promptId);
    const countMap = new Map(counts.map((c) => [c.promptId, c.n]));

    const mine = new Map<number, { answer: string; groupLabel: string | null }>();
    if (!teacher && clientId) {
      const rows = await db
        .select({ promptId: promptResponses.promptId, answer: promptResponses.answer, groupLabel: promptResponses.groupLabel })
        .from(promptResponses)
        .where(and(eq(promptResponses.clientId, clientId), inArray(promptResponses.promptId, ids)));
      rows.forEach((r) => mine.set(r.promptId, { answer: r.answer, groupLabel: r.groupLabel }));
    }

    return NextResponse.json(
      promptList.map((p) => ({
        ...p,
        responseCount: countMap.get(p.id) ?? 0,
        myAnswer: mine.get(p.id)?.answer ?? null,
        myGroupLabel: mine.get(p.id)?.groupLabel ?? null,
      })),
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}

// 問題作成（教員のみ）
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const body = await req.json().catch(() => ({}));
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content) return NextResponse.json({ error: "問題文を入力してください" }, { status: 400 });
    const [maxRow] = await db
      .select({ max: sql<number>`coalesce(max(${prompts.sortOrder}), -1)` })
      .from(prompts)
      .where(eq(prompts.sessionId, sessionId));
    const [prompt] = await db
      .insert(prompts)
      .values({ sessionId, content: content.slice(0, 2000), sortOrder: Number(maxRow?.max ?? -1) + 1 })
      .returning();
    return NextResponse.json(prompt, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}
