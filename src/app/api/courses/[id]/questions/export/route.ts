import { NextResponse } from "next/server";
import { db } from "@/db";
import { questions, likes, replies, sessions, courses } from "@/db/schema";
import { eq, and, or, sql, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { teacherGuard, toId, csvResponse } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";
import { formatAcademicYear } from "@/lib/academic-year";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { pending: "未対応", answered: "回答済", later: "後で扱う", hidden: "非表示" };

// 教員: 授業の質問をCSVで出力（?sort=time|likes）
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const sort = new URL(req.url).searchParams.get("sort") ?? "time";
    const [course] = await db.select().from(courses).where(eq(courses.id, courseId));
    if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const rows = await db
      .select({
        id: questions.id,
        content: questions.content,
        authorName: questions.authorName,
        status: questions.status,
        createdAt: questions.createdAt,
        likeCount: sql<number>`cast(count(distinct ${likes.id}) as int)`,
      })
      .from(questions)
      .leftJoin(sessions, eq(sessions.id, questions.sessionId))
      .leftJoin(likes, eq(likes.questionId, questions.id))
      .where(and(eq(questions.isDeleted, false), or(eq(questions.courseId, courseId), eq(sessions.courseId, courseId))))
      .groupBy(questions.id)
      .orderBy(
        sort === "likes"
          ? sql`count(distinct ${likes.id}) desc, ${questions.createdAt} asc`
          : sql`${questions.createdAt} asc`
      );

    const ids = rows.map((r) => r.id);
    const replyRows = ids.length ? await db.select().from(replies).where(inArray(replies.questionId, ids)).orderBy(replies.createdAt) : [];
    const replyMap = new Map<number, string[]>();
    replyRows.forEach((r) => {
      if (!replyMap.has(r.questionId)) replyMap.set(r.questionId, []);
      replyMap.get(r.questionId)!.push(r.content);
    });

    const out: (string | number)[][] = [["質問", "投稿日時", "投稿者", "ステータス", "いいね数", "返信"]];
    rows.forEach((q) =>
      out.push([
        q.content,
        new Date(q.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
        q.authorName ?? "匿名",
        STATUS[q.status] ?? q.status,
        q.likeCount,
        (replyMap.get(q.id) ?? []).join(" / "),
      ])
    );
    return csvResponse(out, `${course.name}_${formatAcademicYear(course.academicYear)}_質問.csv`);
  } catch (e) {
    return handleApiError(e);
  }
}
