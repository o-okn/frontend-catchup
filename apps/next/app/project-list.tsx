import { createClient } from "api/client";
import { redirect } from "next/navigation";
import { apiUrl } from "@/lib/api";
import { requestCookie } from "@/lib/session";
import { ProjectListView } from "./project-list-view";

export async function ProjectList() {
  const client = createClient(apiUrl(), {
    headers: { cookie: await requestCookie() },
  });
  const res = await client.api.projects.$get();
  if (res.status === 401) {
    redirect("/login");
  }
  if (res.status !== 200) {
    return (
      <p role="alert">プロジェクトを読み込めませんでした（{res.status}）</p>
    );
  }
  const { items } = await res.json();
  return <ProjectListView projects={items} />;
}
