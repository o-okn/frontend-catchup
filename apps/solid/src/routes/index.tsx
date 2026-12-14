import { createAsync, useLocation, type RouteDefinition } from "@solidjs/router";
import { ErrorBoundary, Suspense } from "solid-js";
import ProjectList from "~/components/ProjectList";
import UserMenu from "~/components/UserMenu";
import { getUser } from "~/lib/auth";
import { getProjects } from "~/lib/projects";

const here = (location: { pathname: string; search: string }) =>
  location.pathname + location.search;

export const route = {
  preload: ({ location }) => {
    void getUser(here(location));
    void getProjects(here(location));
  }
} satisfies RouteDefinition;

export default function Home() {
  const location = useLocation();
  // deferStream: ログインを確かめ終わるまで HTML を流し始めない（未ログインなら 302 で返せる）
  const user = createAsync(() => getUser(here(location)), { deferStream: true });
  const projects = createAsync(() => getProjects(here(location)));

  return (
    <>
      <UserMenu user={user()} />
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
    </>
  );
}
