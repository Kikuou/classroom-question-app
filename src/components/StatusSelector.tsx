"use client";
// 旧コンポーネント名の互換用（現在の画面では未使用）
import { Segmented } from "@/components/ui";

export function StatusSelector({ status, onChange }: { status: string; onChange: (s: string) => void }) {
  return (
    <Segmented
      size="sm"
      value={status}
      onChange={onChange}
      items={[
        { value: "pending", label: "未回答" },
        { value: "answered", label: "回答済み" },
        { value: "later", label: "後で" },
        { value: "hidden", label: "非表示" },
      ]}
    />
  );
}
