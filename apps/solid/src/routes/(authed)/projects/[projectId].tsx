import {
  createAsync,
  revalidate,
  type RouteDefinition,
  type RouteSectionProps
} from "@solidjs/router";
import { ErrorBoundary, Show, Suspense, type JSX } from "solid-js";
import NotFound from "~/components/NotFound";
import ProjectHeader from "~/components/ProjectHeader";
import RouteError from "~/components/RouteError";
import { getProject } from "~/lib/projects";

// プロジェクトの画面の共通部分。[projectId].tsx と同じ名前のフォルダ [projectId]/ の中のページが props.children に入る。
// 子の間を行き来しても、このコンポーネントは作り直されず、getProject(1) も呼び直さない
export const route = {
  // 正の整数でなければ、このルートに合わない（→ [...404].tsx）
  matchFilters: { projectId: /^[1-9]\d*$/ },
  // 子の preload と同時に動く（ヘッダーとタスクの一覧を並べて取る）
  preload: ({ params }) => {
    void getProject(Number(params.projectId));
  }
} satisfies RouteDefinition<"/projects/:projectId">;

export default function ProjectLayout(props: RouteSectionProps) {
  const projectId = () => Number(props.params.projectId);

  return (
    <div class="mx-auto max-w-2xl p-6">
      <ErrorBoundary
        fallback={(error, reset) => (
          <RouteError
            error={error}
            what="プロジェクト"
            retry={() => {
              void revalidate(getProject.keyFor(projectId()));
              reset();
            }}
          />
        )}
      >
        <Suspense fallback={<p>プロジェクトを読み込み中…</p>}>
          <ProjectSection projectId={projectId()}>{props.children}</ProjectSection>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

// createAsync は境界の内側で作る（[(authed)/index.tsx] のコメント）
function ProjectSection(props: { projectId: number; children: JSX.Element }) {
  // deferStream: 404 のとき、HTML を流し始める前に HttpStatusCode を描けるように待つ
  const project = createAsync(() => getProject(props.projectId), { deferStream: true });

  return (
    <>
      <Show when={project() === null}>
        <NotFound what="プロジェクト" />
      </Show>
      <Show when={project()}>
        {project => (
          <>
            <ProjectHeader project={project()} />
            {props.children}
          </>
        )}
      </Show>
    </>
  );
}
