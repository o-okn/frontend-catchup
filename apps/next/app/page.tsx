import { Suspense } from "react";
import { ProjectList } from "./project-list";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <h1 className="mb-4 text-2xl font-bold">プロジェクト</h1>
      <Suspense fallback={<p>読み込み中…</p>}>
        <ProjectList />
      </Suspense>
    </main>
  );
}
