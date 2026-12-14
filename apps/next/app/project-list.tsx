import { createClient } from "api/client";
import { connection } from "next/server";
import { apiUrl } from "@/lib/api";
import { devSessionCookie } from "@/lib/dev-session";
import { ProjectListView } from "./project-list-view";

export async function ProjectList() {
  await connection();
  const client = createClient(apiUrl(), {
    headers: { cookie: await devSessionCookie() },
  });
  const res = await client.api.projects.$get();
  if (res.status !== 200) {
    return (
      <p role="alert">プロジェクトを読み込めませんでした（{res.status}）</p>
    );
  }
  const { items } = await res.json();
  return <ProjectListView projects={items} />;
}
