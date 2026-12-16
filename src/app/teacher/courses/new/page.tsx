import { redirect } from "next/navigation";

// 授業の作成は「授業の管理」画面の「新しい授業」ボタンから行う
export default function NewCoursePage() {
  redirect("/teacher/dashboard");
}
