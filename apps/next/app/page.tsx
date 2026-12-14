import { Suspense } from "react";
import { CurrentUser } from "./current-user";
import { ProjectList } from "./project-list";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">プロジェクト</h1>
        <Suspense>
          <CurrentUser />
        </Suspense>
      </header>
      <Suspense fallback={<p>読み込み中…</p>}>
        <ProjectList />
      </Suspense>
    </main>
  );
}
