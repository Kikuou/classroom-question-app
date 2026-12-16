"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white">
            <MessagesSquare size={26} />
          </div>
          <h1 className="text-xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        <div className="card p-6">{children}</div>
        <p className="mt-6 text-center">
          <Link href="/" className="text-[13px] text-slate-400 hover:text-slate-600">
            学生用のページへ
          </Link>
        </p>
      </div>
    </main>
  );
}
