import { NextResponse } from "next/server";
import { db } from "@/db";
import { questions, likes, replies, sessions, courses } from "@/db/schema";
import { eq, and, ne, or, sql, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { isTeacher } from "@/lib/auth";
import { isRateLimited } from "@/lib/rate-limit";
import { NO_CACHE, toId } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * 授業の質問一覧
 *  学生: 公開中・非アーカイブの授業のみ、非表示の質問は除く
 *  教員: すべて（アーカイブ済み授業も閲覧可）
 * クエリ: ?sort=time|likes|manual &clientId=...
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    const url = new URL(req.url);
    const sort = url.searchParams.get("sort") ?? "time";
    const clientId = url.searchParams.get("clientId") ?? "";
    const teacher = await isTeacher();

    const [course] = await db
      .select({ id: courses.id, isVisible: courses.isVisible, isArchived: courses.isArchived })
      .from(courses)
      .where(eq(courses.id, courseId));
    if (!course || (!teacher && (!course.isVisible || course.isArchived))) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    }

    // 新形式（questions.course_id）と旧形式（session 経由）の両方を拾う
    const inCourse = or(eq(questions.courseId, courseId), eq(sessions.courseId, courseId));
    const where = teacher
      ? and(eq(questions.isDeleted, false), inCourse)
      : and(eq(questions.isDeleted, false), ne(questions.status, "hidden"), inCourse);

    const rows = await db
      .select({
        id: questions.id,
        content: questions.content,
        authorName: questions.authorName,
        status: questions.status,
        sortOrder: questions.sortOrder,
        isHighlighted: questions.isHighlighted,
        createdAt: questions.createdAt,
        sessionTitle: sessions.title,
        likeCount: sql<number>`cast(count(distinct ${likes.id}) as int)`,
      })
      .from(questions)
      .leftJoin(sessions, eq(sessions.id, questions.sessionId))
      .leftJoin(likes, eq(likes.questionId, questions.id))
      .where(where)
      .groupBy(questions.id, sessions.title)
      .orderBy(
        sort === "likes"
          ? sql`count(distinct ${likes.id}) desc, ${questions.createdAt} desc`
          : sort === "manual"
          ? sql`${questions.sortOrder} asc, ${questions.createdAt} asc`
          : sql`${questions.createdAt} desc`
      );

    if (rows.length === 0) return NextResponse.json([], { headers: NO_CACHE });
    const ids = rows.map((r) => r.id);

    const replyRows = await db.select().from(replies).where(inArray(replies.questionId, ids)).orderBy(replies.createdAt);
    const replyMap = new Map<number, typeof replyRows>();
    replyRows.forEach((r) => {
      if (!replyMap.has(r.questionId)) replyMap.set(r.questionId, []);
      replyMap.get(r.questionId)!.push(r);
    });

    const liked = new Set<number>();
    const owned = new Set<number>();
    if (clientId) {
      const [l, o] = await Promise.all([
        db.select({ id: likes.questionId }).from(likes).where(and(inArray(likes.questionId, ids), eq(likes.clientId, clientId))),
        db.select({ id: questions.id }).from(questions).where(and(inArray(questions.id, ids), eq(questions.clientId, clientId))),
      ]);
      l.forEach((x) => liked.add(x.id));
      o.forEach((x) => owned.add(x.id));
    }

    return NextResponse.json(
      rows.map((q) => ({
        ...q,
        likedByClient: liked.has(q.id),
        isOwner: owned.has(q.id),
        replies: replyMap.get(q.id) ?? [],
      })),
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}

// 授業への質問投稿
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const courseId = toId((await params).id);
    if (!courseId) return NextResponse.json({ error: "授業が見つかりません" }, { status: 404, headers: NO_CACHE });

    const [course] = await db
      .select({ isVisible: courses.isVisible, isArchived: courses.isArchived, questionsOpen: courses.questionsOpen })
      .from(courses)
      .where(eq(courses.id, courseId));
    if (!course || !course.isVisible || course.isArchived) {
      return NextResponse.json({ error: "授業が見つかりません" }, { status: 404, headers: NO_CACHE });
    }
    if (!course.questionsOpen) {
      return NextResponse.json({ error: "この授業の質問受付は終了しています" }, { status: 403, headers: NO_CACHE });
    }

    const body = await req.json().catch(() => ({}));
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const authorName = typeof body.authorName === "string" ? body.authorName.trim() : "";
    const clientId = typeof body.clientId === "string" ? body.clientId : "";
    if (!content || !clientId) {
      return NextResponse.json({ error: "質問を入力してください" }, { status: 400, headers: NO_CACHE });
    }
    if (content.length > 500) {
      return NextResponse.json({ error: "質問は500文字以内で入力してください" }, { status: 400, headers: NO_CACHE });
    }
    if (authorName.length > 50) {
      return NextResponse.json({ error: "名前は50文字以内で入力してください" }, { status: 400, headers: NO_CACHE });
    }
    if (isRateLimited(`question:${clientId}`, 5, 60_000)) {
      return NextResponse.json({ error: "送信が続いています。少し待ってからもう一度送ってください" }, { status: 429, headers: NO_CACHE });
    }

    const [question] = await db
      .insert(questions)
      .values({ courseId, sessionId: null, content, authorName: authorName || null, clientId })
      .returning();
    return NextResponse.json(question, { status: 201, headers: NO_CACHE });
  } catch (e) {
    return handleApiError(e);
  }
}
