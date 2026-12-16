import { NextResponse } from "next/server";
import { db } from "@/db";
import { sessions, courses, prompts, promptResponses } from "@/db/schema";
import { eq, and, or, isNull, sql, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { NO_CACHE, toId } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * 学生向け: 授業の情報 + 公開中のGWセッション一覧（問題数・自分の回答数つき）
 * クエリ: ?clientId=...
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";

    const [course] = await db
      .select({
        id: courses.id,
        name: courses.name,
        questionsOpen: courses.questionsOpen,
        academicYear: courses.academicYear,
      })
      .from(courses)
      .where(and(eq(courses.id, courseId), eq(courses.isVisible, true), eq(courses.isArchived, false)));
    if (!course) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });

    const sessionList = await db
      .select({ id: sessions.id, title: sessions.title, discussionOpen: sessions.discussionOpen })
      .from(sessions)
      .where(
        and(
          eq(sessions.courseId, courseId),
          eq(sessions.isDeleted, false),
          eq(sessions.isVisible, true),
          or(isNull(sessions.publishAt), sql`${sessions.publishAt} <= now()`)
        )
      )
      .orderBy(sessions.sortOrder, sessions.createdAt);

    const ids = sessionList.map((s) => s.id);
    const promptCount = new Map<number, number>();
    const answered = new Map<number, number>();
    if (ids.length > 0) {
      const pRows = await db
        .select({ sessionId: prompts.sessionId, n: sql<number>`cast(count(*) as int)` })
        .from(prompts)
        .where(and(inArray(prompts.sessionId, ids), eq(prompts.isDeleted, false)))
        .groupBy(prompts.sessionId);
      pRows.forEach((r) => promptCount.set(r.sessionId, r.n));
      if (clientId) {
        const aRows = await db
          .select({ sessionId: prompts.sessionId, n: sql<number>`cast(count(*) as int)` })
          .from(promptResponses)
          .innerJoin(prompts, eq(prompts.id, promptResponses.promptId))
          .where(and(inArray(prompts.sessionId, ids), eq(prompts.isDeleted, false), eq(promptResponses.clientId, clientId)))
          .groupBy(prompts.sessionId);
        aRows.forEach((r) => answered.set(r.sessionId, r.n));
      }
    }

    return NextResponse.json(
      {
        course,
        sessions: sessionList.map((s) => ({
          ...s,
          promptCount: promptCount.get(s.id) ?? 0,
          answeredCount: answered.get(s.id) ?? 0,
        })),
      },
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}
