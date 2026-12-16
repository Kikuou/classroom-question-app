import { NextResponse } from "next/server";
import { db } from "@/db";
import { prompts, promptResponses, sessions } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { isTeacher } from "@/lib/auth";
import { isRateLimited } from "@/lib/rate-limit";
import { teacherGuard, toId, isSessionOpenToStudents, NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// 回答一覧（教員: いつでも / 学生: 締切後のみ）。?clientId= で自分の回答に isMine を付ける
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const promptId = toId((await params).id);
    if (!promptId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
    const teacher = await isTeacher();

    if (!teacher) {
      const [row] = await db
        .select({ sessionId: sessions.id, discussionOpen: sessions.discussionOpen })
        .from(prompts)
        .innerJoin(sessions, eq(sessions.id, prompts.sessionId))
        .where(and(eq(prompts.id, promptId), eq(prompts.isDeleted, false)));
      if (!row || !(await isSessionOpenToStudents(row.sessionId))) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (row.discussionOpen) {
        return NextResponse.json({ error: "回答受付中は他の人の回答は見られません" }, { status: 403 });
      }
    }

    const rows = await db
      .select({
        id: promptResponses.id,
        answer: promptResponses.answer,
        groupLabel: promptResponses.groupLabel,
        clientId: promptResponses.clientId,
        createdAt: promptResponses.createdAt,
      })
      .from(promptResponses)
      .where(eq(promptResponses.promptId, promptId))
      .orderBy(promptResponses.createdAt);

    // clientId 自体は返さない（他人の端末IDを見せない）
    return NextResponse.json(
      rows.map(({ clientId: cid, ...r }) => ({ ...r, isMine: !!clientId && cid === clientId })),
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}

// 回答の送信（1人1回答・上書き可）。body: { answer, clientId, groupLabel? }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const promptId = toId((await params).id);
    if (!promptId) return NextResponse.json({ error: "問題が見つかりません" }, { status: 404 });
    const body = await req.json().catch(() => ({}));
    const answer = typeof body.answer === "string" ? body.answer.trim() : "";
    const clientId = typeof body.clientId === "string" ? body.clientId : "";
    const groupLabel = typeof body.groupLabel === "string" && body.groupLabel.trim() ? body.groupLabel.trim().slice(0, 30) : null;

    if (!answer) return NextResponse.json({ error: "回答を入力してください" }, { status: 400 });
    if (!clientId) return NextResponse.json({ error: "clientId is required" }, { status: 400 });
    if (answer.length > 1000) return NextResponse.json({ error: "回答は1000文字以内で入力してください" }, { status: 400 });
    if (isRateLimited(`response:${clientId}`, 20, 60_000)) {
      return NextResponse.json({ error: "送信が続いています。少し待ってからもう一度送ってください" }, { status: 429 });
    }

    const [prompt] = await db
      .select({ id: prompts.id, sessionId: prompts.sessionId })
      .from(prompts)
      .where(and(eq(prompts.id, promptId), eq(prompts.isDeleted, false)));
    if (!prompt) return NextResponse.json({ error: "問題が見つかりません" }, { status: 404 });

    if (!(await isTeacher())) {
      if (!(await isSessionOpenToStudents(prompt.sessionId))) {
        return NextResponse.json({ error: "この回は現在公開されていません" }, { status: 403 });
      }
      const [sess] = await db.select({ discussionOpen: sessions.discussionOpen }).from(sessions).where(eq(sessions.id, prompt.sessionId));
      if (sess && !sess.discussionOpen) {
        return NextResponse.json({ error: "回答受付は終了しました" }, { status: 403 });
      }
    }

    const [response] = await db
      .insert(promptResponses)
      .values({ promptId, clientId, answer, groupLabel })
      .onConflictDoUpdate({
        target: [promptResponses.promptId, promptResponses.clientId],
        set: { answer, groupLabel },
      })
      .returning({ id: promptResponses.id, answer: promptResponses.answer, groupLabel: promptResponses.groupLabel });
    return NextResponse.json(response, { status: 201 });
  } catch (e) {
    return handleApiError(e);
  }
}

// この問題の全回答を削除（教員のみ）
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const promptId = toId((await params).id);
    if (!promptId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const rows = await db.delete(promptResponses).where(eq(promptResponses.promptId, promptId)).returning({ id: promptResponses.id });
    return NextResponse.json({ ok: true, deleted: rows.length });
  } catch (e) {
    return handleApiError(e);
  }
}
