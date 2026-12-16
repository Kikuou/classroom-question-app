import { NextResponse } from "next/server";
import { db } from "@/db";
import { prompts, promptResponses, sessions } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { isTeacher } from "@/lib/auth";
import { toId, isSessionOpenToStudents, NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/**
 * セッションの全問題 + 全回答をまとめて返す（振り返り・投影モード用）
 * 教員: いつでも / 学生: 締切後のみ
 * ?clientId= で自分の回答に isMine
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
    const teacher = await isTeacher();

    const [sess] = await db
      .select({ id: sessions.id, discussionOpen: sessions.discussionOpen })
      .from(sessions)
      .where(and(eq(sessions.id, sessionId), eq(sessions.isDeleted, false)));
    if (!sess) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
    if (!teacher) {
      if (!(await isSessionOpenToStudents(sessionId))) {
        return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_CACHE });
      }
      if (sess.discussionOpen) {
        return NextResponse.json({ error: "回答受付中は他の人の回答は見られません" }, { status: 403, headers: NO_CACHE });
      }
    }

    const promptList = await db
      .select({ id: prompts.id, content: prompts.content, sortOrder: prompts.sortOrder })
      .from(prompts)
      .where(and(eq(prompts.sessionId, sessionId), eq(prompts.isDeleted, false)))
      .orderBy(prompts.sortOrder, prompts.createdAt);
    const ids = promptList.map((p) => p.id);
    const rows = ids.length
      ? await db
          .select({
            id: promptResponses.id,
            promptId: promptResponses.promptId,
            answer: promptResponses.answer,
            groupLabel: promptResponses.groupLabel,
            clientId: promptResponses.clientId,
            createdAt: promptResponses.createdAt,
          })
          .from(promptResponses)
          .where(inArray(promptResponses.promptId, ids))
          .orderBy(promptResponses.createdAt)
      : [];

    return NextResponse.json(
      {
        discussionOpen: sess.discussionOpen,
        prompts: promptList.map((p) => ({
          ...p,
          responses: rows
            .filter((r) => r.promptId === p.id)
            .map(({ clientId: cid, promptId: _p, ...r }) => ({ ...r, isMine: !!clientId && cid === clientId })),
        })),
      },
      { headers: NO_CACHE }
    );
  } catch (e) {
    return handleApiError(e);
  }
}
