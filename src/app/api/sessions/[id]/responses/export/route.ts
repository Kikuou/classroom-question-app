import { NextResponse } from "next/server";
import { db } from "@/db";
import { prompts, promptResponses, sessions, courses } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { teacherGuard, toId, csvResponse } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// 教員: このセッションのGW回答をCSVで出力
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await teacherGuard();
  if (denied) return denied;
  try {
    await ensureSchema();
    const sessionId = toId((await params).id);
    if (!sessionId) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [sess] = await db
      .select({ title: sessions.title, courseName: courses.name })
      .from(sessions)
      .innerJoin(courses, eq(courses.id, sessions.courseId))
      .where(eq(sessions.id, sessionId));
    if (!sess) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const ps = await db
      .select({ id: prompts.id, content: prompts.content })
      .from(prompts)
      .where(and(eq(prompts.sessionId, sessionId), eq(prompts.isDeleted, false)))
      .orderBy(prompts.sortOrder, prompts.createdAt);
    const rows = ps.length
      ? await db
          .select()
          .from(promptResponses)
          .where(inArray(promptResponses.promptId, ps.map((p) => p.id)))
          .orderBy(promptResponses.createdAt)
      : [];

    const out: (string | number)[][] = [["問題番号", "問題", "班名", "回答", "送信日時"]];
    ps.forEach((p, i) => {
      rows
        .filter((r) => r.promptId === p.id)
        .forEach((r) =>
          out.push([
            `Q${i + 1}`,
            p.content,
            r.groupLabel ?? "",
            r.answer,
            new Date(r.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
          ])
        );
    });
    return csvResponse(out, `${sess.courseName}_${sess.title}_回答.csv`);
  } catch (e) {
    return handleApiError(e);
  }
}
