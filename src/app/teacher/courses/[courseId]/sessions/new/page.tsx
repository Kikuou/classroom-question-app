import { redirect } from "next/navigation";

// 回の作成は授業ページの「回を追加」から行う
export default function NewSessionPage({ params }: { params: { courseId: string } }) {
  redirect(`/teacher/courses/${params.courseId}`);
}
