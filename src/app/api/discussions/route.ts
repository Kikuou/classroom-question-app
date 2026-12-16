import { NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";
import { db } from "@/db";
import { courses, sessions, prompts, questions, promptResponses } from "@/db/schema";
import { eq, and, inArray, asc, sql, or, isNull } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { NO_CACHE } from "@/lib/server";

// Next.js のキャッシュを無効化（削除・非公開の即時反映のため）
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

/**
 * 学生トップページ用:
 *  - active: いま回答を受け付けているGW（自分の回答数つき）
 *  - courses: 公開中の授業（アーカイブ済みは除外）
 * クエリ: ?clientId=...（自分の回答数を数えるため。省略可）
 */
export async function GET(req: Request) {
  noStore();
  const empty = { active: [], courses: [] };
  try {
    await ensureSchema();
    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";

    const visibleCourses = await db
      .select({
        id: courses.id,
        name: courses.name,
        academicYear: courses.academicYear,
        questionsOpen: courses.questionsOpen,
      })
      .from(courses)
      .where(and(eq(courses.isVisible, true), eq(courses.isArchived, false)))
      .orderBy(asc(courses.createdAt));
    if (visibleCourses.length === 0) return NextResponse.json(empty, { headers: NO_CACHE });

    const courseIds = visibleCourses.map((c) => c.id);
    const courseName = new Map(visibleCourses.map((c) => [c.id, c.name]));

    // 質問件数
    const qRows = await db
      .select({ courseId: questions.courseId, status: questions.status, n: sql<number>`cast(count(*) as int)` })
      .from(questions)
      .where(and(eq(questions.isDeleted, false), inArray(questions.courseId, courseIds)))
      .groupBy(questions.courseId, questions.status);
    const qMap = new Map<number, { pending: number; answered: number }>();
    qRows.forEach((r) => {
      if (r.courseId == null) return;
      const cur = qMap.get(r.courseId) ?? { pending: 0, answered: 0 };
      if (r.status === "pending") cur.pending = r.n;
      if (r.status === "answered") cur.answered = r.n;
      qMap.set(r.courseId, cur);
    });

    // 公開中セッション
    const sessionRows = await db
      .select({
        id: sessions.id,
        courseId: sessions.courseId,
        title: sessions.title,
        discussionOpen: sessions.discussionOpen,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.isDeleted, false),
          eq(sessions.isVisible, true),
          inArray(sessions.courseId, courseIds),
          or(isNull(sessions.publishAt), sql`${sessions.publishAt} <= now()`)
        )
      )
      .orderBy(asc(sessions.sortOrder), asc(sessions.createdAt));

    const sessionCount = new Map<number, number>();
    sessionRows.forEach((s) => sessionCount.set(s.courseId, (sessionCount.get(s.courseId) ?? 0) + 1));

    const activeSessions = sessionRows.filter((s) => s.discussionOpen);
    const promptCount = new Map<number, number>();
    const answered = new Map<number, number>();
    if (activeSessions.length > 0) {
      const ids = activeSessions.map((s) => s.id);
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
          .where(
            and(
              inArray(prompts.sessionId, ids),
              eq(prompts.isDeleted, false),
              eq(promptResponses.clientId, clientId)
            )
          )
          .groupBy(prompts.sessionId);
        aRows.forEach((r) => answered.set(r.sessionId, r.n));
      }
    }

    return NextResponse.json(
      {
        active: activeSessions.map((s) => ({
          sessionId: s.id,
          sessionTitle: s.title,
          courseId: s.courseId,
          courseName: courseName.get(s.courseId) ?? "",
          promptCount: promptCount.get(s.id) ?? 0,
          answeredCount: answered.get(s.id) ?? 0,
        })),
        courses: visibleCourses.map((c) => ({
          ...c,
          pendingCount: qMap.get(c.id)?.pending ?? 0,
          answeredCount: qMap.get(c.id)?.answered ?? 0,
          sessionCount: sessionCount.get(c.id) ?? 0,
        })),
      },
      { headers: NO_CACHE }
    );
  } catch (e) {
    console.error("[GET /api/discussions]", e);
    return NextResponse.json({ ...empty, error: "読み込みに失敗しました" }, { status: 500, headers: NO_CACHE });
  }
}
