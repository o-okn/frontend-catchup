import Link from "next/link";
import { Suspense } from "react";
import { CurrentUser } from "./current-user";

// ログイン後の画面の共通部分。`(authed)` は URL に出ないフォルダ（ルートグループ）
export default function AuthedLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto w-full max-w-2xl p-8">
      <header className="mb-6 flex items-center justify-between text-sm">
        <Link href="/" className="font-bold">
          タスク管理
        </Link>
        <Suspense>
          <CurrentUser />
        </Suspense>
      </header>
      {children}
    </div>
  );
}
