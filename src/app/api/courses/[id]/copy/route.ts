import { NextResponse } from "next/server";
import { db } from "@/db";
import { courses, sessions, prompts } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { teacherGuard, toId, generateCourseCode } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

/**
 * 授業を別年度へコピー（年度の再編）
 *
 * body: {
 *   academicYear: number            // コピー先の年度（例: 2027）
 *   name?: string                   // 新しい授業名（省略時は元と同じ）
 *   sessionIds?: number[]           // コピーするセッション（省略時は全セッション）
 *   archiveSource?: boolean         // コピー元をアーカイブするか
 * }
 *
 * コピーされるもの: 授業名・質問受付設定・セッション（タイトル・順番・全体説明）・問題文
 * コピーされないもの: 学生の回答・質問・いいね・返信（＝新年度はまっさらな状態）
 * 新しい授業とコピーしたセッションはすべて「学生に非公開」で作成する（年度が始まったら授業を公開し、使う回から順に公開する）
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;

  let newCourseId: number | null = null;
  try {
    await ensureSchema();
    const srcId = toId((await params).id);
    if (!srcId) return NextResponse.json({ error: "授業が見つかりません" }, { status: 404 });
    const body = await req.json().catch(() => ({}));

    const [src] = await db.select().from(courses).where(eq(courses.id, srcId));
    if (!src) return NextResponse.json({ error: "授業が見つかりません" }, { status: 404 });

    const academicYear: number =
      Number.isInteger(body.academicYear) && body.academicYear > 2000 && body.academicYear < 2100
        ? body.academicYear
        : (src.academicYear ?? new Date().getFullYear()) + 1;
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 100) : src.name;

    // コピー対象セッション
    let srcSessions = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.courseId, srcId), eq(sessions.isDeleted, false)))
      .orderBy(sessions.sortOrder, sessions.createdAt);
    if (Array.isArray(body.sessionIds)) {
      const wanted = new Set<number>(body.sessionIds.filter((x: unknown) => Number.isInteger(x)));
      srcSessions = srcSessions.filter((s) => wanted.has(s.id));
    }

    // 1. 新しい授業
    let created: typeof courses.$inferSelect | undefined;
    for (let i = 0; i < 5 && !created; i++) {
      try {
        [created] = await db
          .insert(courses)
          .values({
            name,
            code: generateCourseCode(),
            password: "-",
            isVisible: false, // 新年度の授業は「学生に非公開」で作り、年度が始まったら公開する
            questionsOpen: src.questionsOpen,
            academicYear,
            copiedFromId: src.id,
          })
          .returning();
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes("unique") && !msg.includes("duplicate")) throw e;
      }
    }
    if (!created) throw new Error("course code generation failed");
    newCourseId = created.id;

    // 2. セッションと問題
    let promptTotal = 0;
    if (srcSessions.length > 0) {
      const srcPrompts = await db
        .select()
        .from(prompts)
        .where(and(inArray(prompts.sessionId, srcSessions.map((s) => s.id)), eq(prompts.isDeleted, false)))
        .orderBy(prompts.sortOrder, prompts.createdAt);

      for (let i = 0; i < srcSessions.length; i++) {
        const s = srcSessions[i];
        const [ns] = await db
          .insert(sessions)
          .values({
            courseId: created.id,
            title: s.title,
            promptDescription: s.promptDescription,
            sortOrder: i,
            isVisible: false, // 新年度は非公開から始める
            publishAt: null,
            discussionOpen: true,
            isOpen: true,
          })
          .returning();
        const ps = srcPrompts.filter((p) => p.sessionId === s.id);
        if (ps.length > 0) {
          await db.insert(prompts).values(
            ps.map((p, j) => ({ sessionId: ns.id, content: p.content, sortOrder: j, isResultsVisible: false }))
          );
          promptTotal += ps.length;
        }
      }
    }

    // 3. コピー元のアーカイブ（任意）
    if (body.archiveSource === true) {
      await db.update(courses).set({ isArchived: true, archivedAt: new Date() }).where(eq(courses.id, src.id));
    }

    return NextResponse.json(
      { course: created, sessionCount: srcSessions.length, promptCount: promptTotal },
      { status: 201 }
    );
  } catch (e) {
    // 途中で失敗した場合は作りかけの授業を消して、元の状態に戻す
    if (newCourseId) {
      await db.delete(courses).where(eq(courses.id, newCourseId)).catch(() => {});
    }
    return handleApiError(e);
  }
}
