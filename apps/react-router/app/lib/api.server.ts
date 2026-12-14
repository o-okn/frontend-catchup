import { createClient } from "api/client";

export const apiUrl = () => process.env.API_URL ?? "http://localhost:8787";

export const createServerClient = (cookie: string) =>
  createClient(apiUrl(), { headers: { cookie } });
