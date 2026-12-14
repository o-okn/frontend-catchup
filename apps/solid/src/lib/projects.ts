import { query, redirect } from "@solidjs/router";
import { createClient } from "api/client";
import { apiUrl, loginUrl, requestCookie } from "./server/session";

export const getProjects = query(async (path: string) => {
  "use server";
  const client = createClient(apiUrl(), {
    headers: { cookie: requestCookie() }
  });
  const res = await client.api.projects.$get();
  if (res.status === 401) throw redirect(loginUrl(path));
  if (res.status !== 200) {
    const body = await res.json();
    throw new Error(body.error.message);
  }
  const { items } = await res.json();
  return items;
}, "projects");

export type Project = Awaited<ReturnType<typeof getProjects>>[number];
