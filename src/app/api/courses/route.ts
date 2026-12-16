import { NextResponse } from "next/server";
import { db } from "@/db";
import { courses, sessions, questions } from "@/db/schema";
import { eq, and, sql, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { teacherGuard, generateCourseCode, NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";
import { currentAcademicYear } from "@/lib/academic-year";

export const dynamic = "force-dynamic";

// 教員: 授業一覧（アーカイブ含む全件。年度・アーカイブの絞り込みは画面側で行う）
export async function GET() {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const courseList = await db.select().from(courses).orderBy(courses.createdAt);
    if (courseList.length === 0) return NextResponse.json([], { headers: NO_CACHE });

    const courseIds = courseList.map((c) => c.id);

    const pendingRows = await db
      .select({
        courseId: questions.courseId,
        pendingCount: sql<number>`cast(count(${questions.id}) as int)`,
      })
      .from(questions)
      .where(
        and(
          eq(questions.status, "pending"),
          eq(questions.isDeleted, false),
          inArray(questions.courseId, courseIds)
        )
      )
      .groupBy(questions.courseId);
    const pendingMap = new Map<number, number>();
    pendingRows.forEach((p) => p.courseId != null && pendingMap.set(p.courseId, p.pendingCount));

    const sessionRows = await db
      .select({
        id: sessions.id,
        courseId: sessions.courseId,
        title: sessions.title,
        discussionOpen: sessions.discussionOpen,
        isVisible: sessions.isVisible,
        publishAt: sessions.publishAt,
        sortOrder: sessions.sortOrder,
      })
      .from(sessions)
      .where(and(eq(sessions.isDeleted, false), inArray(sessions.courseId, courseIds)))
      .orderBy(sessions.sortOrder, sessions.createdAt);

    const sessionMap = new Map<number, typeof sessionRows>();
    sessionRows.forEach((s) => {
      if (!sessionMap.has(s.courseId)) sessionMap.set(s.courseId, []);
      sessionMap.get(s.courseId)!.push(s);
    });

    return NextResponse.json(
      courseList.map((c) => {
        const ss = sessionMap.get(c.id) ?? [];
        const now = new Date();
        const live = ss.filter(
          (s) => s.isVisible && (!s.publishAt || new Date(s.publishAt) <= now) && s.discussionOpen
        );
        return {
          id: c.id,
          name: c.name,
          code: c.code,
          isVisible: c.isVisible,
          questionsOpen: c.questionsOpen,
          academicYear: c.academicYear,
          isArchived: c.isArchived,
          archivedAt: c.archivedAt,
          copiedFromId: c.copiedFromId,
          createdAt: c.createdAt,
          pendingCount: pendingMap.get(c.id) ?? 0,
          sessionCount: ss.length,
          liveSessions: live.map((s) => ({ id: s.id, title: s.title })),
        };
      }),
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}

// 授業作成
export async function POST(req: Request) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "授業名を入力してください" }, { status: 400 });
    if (name.length > 100) return NextResponse.json({ error: "授業名は100文字以内にしてください" }, { status: 400 });
    const academicYear =
      Number.isInteger(body.academicYear) && body.academicYear > 2000 && body.academicYear < 2100
        ? body.academicYear
        : currentAcademicYear();

    // コード衝突時は数回リトライ
    for (let i = 0; i < 5; i++) {
      try {
        const [course] = await db
          .insert(courses)
          .values({
            name,
            code: generateCourseCode(),
            password: "-",
            isVisible: true,
            questionsOpen: true,
            academicYear,
          })
          .returning();
        return NextResponse.json(course, { status: 201 });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes("unique") && !msg.includes("duplicate")) throw e;
      }
    }
    return NextResponse.json({ error: "授業コードの生成に失敗しました。もう一度お試しください" }, { status: 500 });
  } catch (e) {
    return handleApiError(e);
  }
}
