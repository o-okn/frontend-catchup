import { query } from "@solidjs/router";
import { createClient } from "api/client";
import { getRequestEvent } from "solid-js/web";
import { devSessionCookie } from "./dev-session";

export const getProjects = query(async () => {
  "use server";
  const apiUrl = process.env.API_URL ?? "http://localhost:8787";
  const origin = new URL(getRequestEvent()!.request.url).origin;
  const client = createClient(apiUrl, {
    headers: { cookie: await devSessionCookie(apiUrl, origin) }
  });
  const res = await client.api.projects.$get();
  if (res.status !== 200) {
    const body = await res.json();
    throw new Error(body.error.message);
  }
  const { items } = await res.json();
  return items;
}, "projects");

export type Project = Awaited<ReturnType<typeof getProjects>>[number];
