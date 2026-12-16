import { NextResponse } from "next/server";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { eq, ilike, and } from "drizzle-orm";
import { ensureSchema } from "@/db/ensure-schema";
import { NO_CACHE } from "@/lib/server";
import { handleApiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

// 学生向け: 公開授業一覧（公開中かつアーカイブされていないもの）
export async function GET(req: Request) {
  try {
    await ensureSchema();
    const q = new URL(req.url).searchParams.get("q") ?? "";
    const base = and(eq(courses.isVisible, true), eq(courses.isArchived, false));
    const result = await db
      .select({
        id: courses.id,
        name: courses.name,
        code: courses.code,
        questionsOpen: courses.questionsOpen,
        academicYear: courses.academicYear,
      })
      .from(courses)
      .where(q.trim() ? and(base, ilike(courses.name, `%${q.trim()}%`)) : base)
      .orderBy(courses.name);
    return NextResponse.json(result, { headers: NO_CACHE });
  } catch (e) {
    return handleApiError(e);
  }
}
