import type { Route } from "./+types/home";
import { ProjectListView } from "~/components/project-list-view";
import { RouteErrorView } from "~/components/route-error-view";
import { apiFailure, createServerClient } from "~/lib/api.server";
import { requestCookie } from "~/lib/session.server";

export function meta({}: Route.MetaArgs) {
  return [{ title: "タスク管理（React Router）" }];
}

// ログインの確かめは親のレイアウト（routes/authed.tsx）の middleware が済ませている
export async function loader({ request }: Route.LoaderArgs) {
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects.$get();
  if (res.status !== 200) apiFailure(request, res, "プロジェクト");
  const { items } = await res.json();
  return { projects: items };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">プロジェクト</h1>
      <ProjectListView projects={loaderData.projects} />
    </main>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <RouteErrorView error={error} />;
}
