import { NextResponse } from "next/server";
import { db } from "@/db";
import { sessions, courses } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { isTeacher } from "@/lib/auth";
import { teacherGuard, toId, NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// セッション詳細（学生も使用。学生には公開中・非アーカイブ授業のもののみ返す）
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    const teacher = await isTeacher();
    const [session] = await db
      .select({
        id: sessions.id,
        title: sessions.title,
        isOpen: sessions.isOpen,
        discussionOpen: sessions.discussionOpen,
        courseId: sessions.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        courseVisible: courses.isVisible,
        courseArchived: courses.isArchived,
        academicYear: courses.academicYear,
        promptDescription: sessions.promptDescription,
        isVisible: sessions.isVisible,
        publishAt: sessions.publishAt,
        sortOrder: sessions.sortOrder,
        createdAt: sessions.createdAt,
      })
      .from(sessions)
      .innerJoin(courses, eq(sessions.courseId, courses.id))
      .where(and(eq(sessions.id, sessionId), eq(sessions.isDeleted, false)));
    if (!session) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    if (!teacher) {
      const scheduled = session.publishAt && new Date(session.publishAt) > new Date();
      if (!session.isVisible || scheduled || !session.courseVisible || session.courseArchived) {
        return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
      }
    }
    return NextResponse.json(session, { headers: NO_CACHE });
  } catch (e) {
    return handleApiError(e);
  }
}

// セッション更新（回答受付 / タイトル / 全体説明 / 公開 / 公開予約）
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const body = await req.json().catch(() => ({}));
    const update: Partial<typeof sessions.$inferInsert> = {};
    if (typeof body.isOpen === "boolean") update.isOpen = body.isOpen;
    if (typeof body.discussionOpen === "boolean") update.discussionOpen = body.discussionOpen;
    if (typeof body.title === "string" && body.title.trim()) update.title = body.title.trim().slice(0, 200);
    if ("promptDescription" in body) {
      update.promptDescription =
        typeof body.promptDescription === "string" && body.promptDescription.trim()
          ? body.promptDescription.trim().slice(0, 2000)
          : null;
    }
    if (typeof body.isVisible === "boolean") update.isVisible = body.isVisible;
    if ("publishAt" in body) {
      const d = body.publishAt ? new Date(body.publishAt) : null;
      update.publishAt = d && !isNaN(d.getTime()) ? d : null;
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "更新データがありません" }, { status: 400 });
    }
    const [session] = await db.update(sessions).set(update).where(eq(sessions.id, sessionId)).returning();
    if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(session);
  } catch (e) {
    return handleApiError(e);
  }
}

// セッション削除（論理削除。問題・回答はDBに残る）
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await db.update(sessions).set({ isDeleted: true }).where(eq(sessions.id, sessionId));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
