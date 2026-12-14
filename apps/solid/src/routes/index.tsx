import { createAsync, type RouteDefinition } from "@solidjs/router";
import { ErrorBoundary, Suspense } from "solid-js";
import ProjectList from "~/components/ProjectList";
import { getProjects } from "~/lib/projects";

export const route = {
  preload: () => getProjects()
} satisfies RouteDefinition;

export default function Home() {
  const projects = createAsync(() => getProjects());

  return (
    <main class="mx-auto max-w-2xl p-6">
      <h1 class="mb-4 text-2xl font-bold">プロジェクト</h1>
      <ErrorBoundary
        fallback={error => (
          <p role="alert" class="text-red-600">
            読み込めませんでした: {error instanceof Error ? error.message : String(error)}
          </p>
        )}
      >
        <Suspense fallback={<p>読み込み中…</p>}>
          <ProjectList projects={projects() ?? []} />
        </Suspense>
      </ErrorBoundary>
    </main>
  );
}
