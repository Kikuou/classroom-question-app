// 年度（4月始まり）と和暦表示のヘルパー。サーバー・クライアント両方で使える。

/** 日本時間での現在の年度（例: 2026年4月〜2027年3月 → 2026） */
export function currentAcademicYear(date: Date = new Date()): number {
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const y = jst.getUTCFullYear();
  const m = jst.getUTCMonth() + 1;
  return m >= 4 ? y : y - 1;
}

/** 2026 → "令和8年度" */
export function formatAcademicYear(year: number | null | undefined): string {
  if (!year) return "年度未設定";
  const reiwa = year - 2018;
  if (reiwa >= 1) return `令和${reiwa === 1 ? "元" : reiwa}年度`;
  return `${year}年度`;
}

/** 2026 → "R8" */
export function shortAcademicYear(year: number | null | undefined): string {
  if (!year) return "-";
  const reiwa = year - 2018;
  return reiwa >= 1 ? `R${reiwa}` : String(year);
}

/** 選択肢用: 前後の年度リスト */
export function academicYearOptions(center: number = currentAcademicYear(), before = 2, after = 2): number[] {
  const list: number[] = [];
  for (let y = center - before; y <= center + after; y++) list.push(y);
  return list;
}
