import { NextResponse } from "next/server";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { teacherGuard } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

// セッション（授業の回）作成。問題を準備してから公開できるよう、既定は「学生に非公開」
export async function POST(req: Request) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const body = await req.json().catch(() => ({}));
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const courseId = Number.isInteger(body.courseId) ? body.courseId : parseInt(body.courseId, 10);
    if (!title || !courseId) {
      return NextResponse.json({ error: "回のタイトルを入力してください" }, { status: 400 });
    }
    const [maxRow] = await db
      .select({ max: sql<number>`coalesce(max(${sessions.sortOrder}), -1)` })
      .from(sessions)
      .where(and(eq(sessions.courseId, courseId), eq(sessions.isDeleted, false)));
    const [session] = await db
      .insert(sessions)
      .values({
        courseId,
        title: title.slice(0, 200),
        isVisible: body.isVisible === true,
        discussionOpen: true,
        isOpen: true,
        sortOrder: Number(maxRow?.max ?? -1) + 1,
      })
      .returning();
    return NextResponse.json(session, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}
