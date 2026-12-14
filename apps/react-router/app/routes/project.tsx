import { Outlet, type ShouldRevalidateFunctionArgs } from "react-router";
import type { Route } from "./+types/project";
import { ProjectHeaderView } from "~/components/project-header-view";
import { RouteErrorView } from "~/components/route-error-view";
import { apiFailure, createServerClient, parseId } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.project.name ?? "プロジェクト"}（React Router）` }];
}

// プロジェクトの画面の共通部分。子のルート（タスクの一覧・詳細）の loader とは並んで動く
export async function loader({ request, params }: Route.LoaderArgs) {
  const projectId = parseId(params.projectId);
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects[":projectId"].$get({
    param: { projectId: String(projectId) },
  });
  if (res.status !== 200) apiFailure(request, res, "プロジェクト");
  return { project: await res.json() };
}

// SSR の framework mode では、既定で遷移のたびにすべての loader が動き直す。
// 同じプロジェクトの中の GET の遷移（絞り込みを変える、一覧 ↔ 詳細）ではプロジェクトは変わらないので、
// このルートの loader（API のプロジェクトの詳細）は動かさない。
// 同じ URL（「もう一度」の useRevalidator）と POST など（#12 の作成・編集）は既定に任せる
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  currentParams,
  nextParams,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (
    (formMethod === undefined || formMethod === "GET") &&
    currentUrl.href !== nextUrl.href &&
    currentParams.projectId === nextParams.projectId
  ) {
    return false;
  }
  return defaultShouldRevalidate;
}

export default function ProjectLayout({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <ProjectHeaderView project={loaderData.project} />
      <Outlet />
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
