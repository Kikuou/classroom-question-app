import { sql } from "drizzle-orm";
import { getDb } from "./index";

/**
 * 既存DB（本番 Neon）に、新機能で使う列を「追加だけ」する。
 *
 * - すべて ADD COLUMN IF NOT EXISTS なので、何度実行しても安全（冪等）。
 * - 既存の行・列は一切変更・削除しない。
 * - academic_year が空の授業は、作成日から年度（4月始まり）を推定して埋める。
 *
 * サーバー起動時（instrumentation.ts）と各APIの先頭で呼ぶ。
 * 一度成功したら以後は即座に返る。失敗した場合は次のリクエストで再試行する。
 */
const STATEMENTS = [
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS academic_year integer`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS archived_at timestamp`,
  `ALTER TABLE courses ADD COLUMN IF NOT EXISTS copied_from_id integer`,
  `ALTER TABLE questions ADD COLUMN IF NOT EXISTS is_highlighted boolean NOT NULL DEFAULT false`,
  `ALTER TABLE prompt_responses ADD COLUMN IF NOT EXISTS group_label text`,
  // 既存授業の年度を作成日（日本時間）から推定: 4月〜翌3月を同じ年度とする
  `UPDATE courses
     SET academic_year = CASE
       WHEN EXTRACT(MONTH FROM (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tokyo')) >= 4
         THEN EXTRACT(YEAR FROM (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tokyo'))::int
       ELSE EXTRACT(YEAR FROM (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tokyo'))::int - 1
     END
   WHERE academic_year IS NULL`,
];

let pending: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!pending) {
    pending = (async () => {
      const db = getDb();
      for (const stmt of STATEMENTS) {
        await db.execute(sql.raw(stmt));
      }
    })().catch((e) => {
      pending = null; // 次回のリクエストで再試行
      throw e;
    });
  }
  return pending;
}
