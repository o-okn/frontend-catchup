import { Form, data, isRouteErrorResponse } from "react-router";
import type { Route } from "./+types/home";
import { ProjectListView } from "~/components/project-list-view";
import { createServerClient } from "~/lib/api.server";
import {
  redirectToLogin,
  requestCookie,
  requireUser,
} from "~/lib/session.server";

export function meta({}: Route.MetaArgs) {
  return [{ title: "タスク管理（React Router）" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects.$get();
  if (res.status === 401) {
    throw redirectToLogin(request);
  }
  if (res.status !== 200) {
    throw data("プロジェクトを読み込めませんでした", { status: res.status });
  }
  const { items } = await res.json();
  return { user, projects: items };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">プロジェクト</h1>
        <Form
          method="post"
          action="/logout"
          className="flex items-center gap-3 text-sm"
        >
          <span>{loaderData.user.name}</span>
          <button type="submit" className="underline">
            ログアウト
          </button>
        </Form>
      </header>
      <ProjectListView projects={loaderData.projects} />
    </main>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <h1 className="mb-4 text-2xl font-bold">プロジェクト</h1>
      <p role="alert">
        {isRouteErrorResponse(error)
          ? `${error.data}（${error.status}）`
          : "プロジェクトを読み込めませんでした"}
      </p>
    </main>
  );
}
