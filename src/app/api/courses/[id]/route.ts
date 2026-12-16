import { NextResponse } from "next/server";
import { db } from "@/db";
import { courses, sessions, prompts, promptResponses, questions } from "@/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { teacherGuard, toId, NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// 教員: 授業詳細 + セッション一覧（問題数・回答数つき）
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
    if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const sessionList = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.courseId, courseId), eq(sessions.isDeleted, false)))
      .orderBy(sessions.sortOrder, sessions.createdAt);

    const sessionIds = sessionList.map((s) => s.id);
    const promptCounts = new Map<number, number>();
    const responseCounts = new Map<number, number>();
    if (sessionIds.length > 0) {
      const pRows = await db
        .select({ sessionId: prompts.sessionId, n: sql<number>`cast(count(*) as int)` })
        .from(prompts)
        .where(and(inArray(prompts.sessionId, sessionIds), eq(prompts.isDeleted, false)))
        .groupBy(prompts.sessionId);
      pRows.forEach((r) => promptCounts.set(r.sessionId, r.n));
      const rRows = await db
        .select({
          sessionId: prompts.sessionId,
          n: sql<number>`cast(count(distinct ${promptResponses.clientId}) as int)`,
        })
        .from(promptResponses)
        .innerJoin(prompts, eq(prompts.id, promptResponses.promptId))
        .where(and(inArray(prompts.sessionId, sessionIds), eq(prompts.isDeleted, false)))
        .groupBy(prompts.sessionId);
      rRows.forEach((r) => responseCounts.set(r.sessionId, r.n));
    }

    const [pending] = await db
      .select({ n: sql<number>`cast(count(*) as int)` })
      .from(questions)
      .where(and(eq(questions.courseId, courseId), eq(questions.isDeleted, false), eq(questions.status, "pending")));

    return NextResponse.json(
      {
        course: { ...course, pendingCount: pending?.n ?? 0 },
        sessions: sessionList.map((s) => ({
          ...s,
          promptCount: promptCounts.get(s.id) ?? 0,
          respondentCount: responseCounts.get(s.id) ?? 0,
        })),
      },
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}

// 授業更新（名前 / 公開 / 質問受付 / 年度 / アーカイブ）
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const body = await req.json().catch(() => ({}));
    const updateData: Partial<typeof courses.$inferInsert> = {};
    if (typeof body.isVisible === "boolean") updateData.isVisible = body.isVisible;
    if (typeof body.questionsOpen === "boolean") updateData.questionsOpen = body.questionsOpen;
    if (typeof body.name === "string" && body.name.trim()) updateData.name = body.name.trim().slice(0, 100);
    if (Number.isInteger(body.academicYear) && body.academicYear > 2000 && body.academicYear < 2100) {
      updateData.academicYear = body.academicYear;
    }
    if (typeof body.isArchived === "boolean") {
      updateData.isArchived = body.isArchived;
      updateData.archivedAt = body.isArchived ? new Date() : null;
    }
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: "更新データがありません" }, { status: 400 });
    }
    const [course] = await db.update(courses).set(updateData).where(eq(courses.id, courseId)).returning();
    if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(course);
  } catch (e) {
    return handleApiError(e);
  }
}

// 授業削除（セッション・問題・回答・質問もすべて削除）
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await db.delete(courses).where(eq(courses.id, courseId));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
