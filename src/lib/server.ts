import { NextResponse } from "next/server";
import { db } from "@/db";
import { courses, sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireTeacher } from "@/lib/auth";

export const NO_CACHE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

/** 教員でなければ 401 レスポンスを返す。教員なら null */
export async function teacherGuard(): Promise<NextResponse | null> {
  try {
    await requireTeacher();
    return null;
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

/** パスパラメータを整数に（不正なら null） */
export function toId(v: string | undefined | null): number | null {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** 学生に見せてよい授業か（公開中かつアーカイブされていない） */
export async function isCourseOpenToStudents(courseId: number): Promise<boolean> {
  const [c] = await db
    .select({ isVisible: courses.isVisible, isArchived: courses.isArchived })
    .from(courses)
    .where(eq(courses.id, courseId));
  return !!c && c.isVisible && !c.isArchived;
}

/** セッションの所属授業が学生に見せてよい状態か + セッション自体が公開済みか */
export async function isSessionOpenToStudents(sessionId: number): Promise<boolean> {
  const [row] = await db
    .select({
      isDeleted: sessions.isDeleted,
      isVisible: sessions.isVisible,
      publishAt: sessions.publishAt,
      courseVisible: courses.isVisible,
      courseArchived: courses.isArchived,
    })
    .from(sessions)
    .innerJoin(courses, eq(courses.id, sessions.courseId))
    .where(eq(sessions.id, sessionId));
  if (!row || row.isDeleted) return false;
  if (!row.courseVisible || row.courseArchived) return false;
  if (!row.isVisible) return false;
  if (row.publishAt && new Date(row.publishAt) > new Date()) return false;
  return true;
}

/** CSV用エスケープ */
export function csvCell(s: string | number | null | undefined): string {
  const v = s == null ? "" : String(s);
  return `"${v.replace(/"/g, '""')}"`;
}

export function csvResponse(rows: (string | number | null | undefined)[][], filename: string) {
  const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      ...NO_CACHE,
    },
  });
}

/** 6文字の授業コードを生成 */
export function generateCourseCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
