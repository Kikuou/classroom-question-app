import { NextResponse } from "next/server";
import { db } from "@/db";
import { questions, sessions } from "@/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { isTeacher } from "@/lib/auth";
import { teacherGuard, toId } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

const VALID_STATUS = ["pending", "answered", "later", "hidden"];

/**
 * 教員: ステータス変更 / 「いま回答中」ピン留め
 * body: { status?: string, isHighlighted?: boolean }
 * ピン留めは授業内で1件だけ（他の質問のピンは外す）。回答済・非表示にするとピンも外す。
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const id = toId((await params).id);
    if (!id) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const body = await req.json().catch(() => ({}));

    const [q] = await db
      .select({ id: questions.id, courseId: questions.courseId, sessionId: questions.sessionId })
      .from(questions)
      .where(eq(questions.id, id));
    if (!q) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const update: Partial<typeof questions.$inferInsert> = {};
    if (typeof body.status === "string") {
      if (!VALID_STATUS.includes(body.status)) {
        return NextResponse.json({ error: "無効なステータスです" }, { status: 400 });
      }
      update.status = body.status;
      if (body.status === "answered" || body.status === "hidden") update.isHighlighted = false;
    }
    if (typeof body.isHighlighted === "boolean") update.isHighlighted = body.isHighlighted;
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "更新データがありません" }, { status: 400 });
    }

    if (update.isHighlighted === true) {
      // 同じ授業の他のピンを外す
      let courseId = q.courseId;
      if (!courseId && q.sessionId) {
        const [s] = await db.select({ courseId: sessions.courseId }).from(sessions).where(eq(sessions.id, q.sessionId));
        courseId = s?.courseId ?? null;
      }
      if (courseId) {
        await db
          .update(questions)
          .set({ isHighlighted: false })
          .where(and(eq(questions.courseId, courseId), ne(questions.id, id), eq(questions.isHighlighted, true)));
      }
    }

    const [updated] = await db.update(questions).set(update).where(eq(questions.id, id)).returning();
    return NextResponse.json(updated);
  } catch (e) {
    return handleApiError(e);
  }
}

// 質問の取り消し（教員: いつでも / 学生: 自分の未対応の質問のみ）
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const id = toId((await params).id);
    if (!id) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (await isTeacher()) {
      await db.update(questions).set({ isDeleted: true, isHighlighted: false }).where(eq(questions.id, id));
      return NextResponse.json({ ok: true });
    }

    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
    if (!clientId) return NextResponse.json({ error: "clientIdが必要です" }, { status: 400 });
    const [q] = await db
      .select({ clientId: questions.clientId, status: questions.status })
      .from(questions)
      .where(and(eq(questions.id, id), eq(questions.isDeleted, false)));
    if (!q) return NextResponse.json({ error: "質問が見つかりません" }, { status: 404 });
    if (q.clientId !== clientId) return NextResponse.json({ error: "この質問は取り消せません" }, { status: 403 });
    if (q.status !== "pending") return NextResponse.json({ error: "先生が対応済みの質問は取り消せません" }, { status: 403 });
    await db.update(questions).set({ isDeleted: true }).where(eq(questions.id, id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError(e);
  }
}
