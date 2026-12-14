import { createAsync, revalidate, type RouteDefinition } from "@solidjs/router";
import { ErrorBoundary, Suspense } from "solid-js";
import ProjectList from "~/components/ProjectList";
import RouteError from "~/components/RouteError";
import { getProjects } from "~/lib/projects";

export const route = {
  preload: () => {
    void getProjects();
  }
} satisfies RouteDefinition;

export default function Home() {
  return (
    <main class="mx-auto max-w-2xl p-6">
      <h1 class="mb-4 text-2xl font-bold">プロジェクト</h1>
      <ErrorBoundary
        fallback={(error, reset) => (
          <RouteError
            error={error}
            what="プロジェクト"
            retry={() => {
              void revalidate(getProjects.key);
              reset();
            }}
          />
        )}
      >
        <Suspense fallback={<p>読み込み中…</p>}>
          <Projects />
        </Suspense>
      </ErrorBoundary>
    </main>
  );
}

// createAsync は境界の内側の部品で作る。境界の reset() で部品ごと作り直され、取り直しが始まる
// （外側で作ると、reset() しても同じ失敗した値をもう一度読むだけになる）
function Projects() {
  const projects = createAsync(() => getProjects());
  return <ProjectList projects={projects() ?? []} />;
}
