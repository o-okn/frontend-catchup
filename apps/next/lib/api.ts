import type { Client, InferResponseType } from "api/client";

export const apiUrl = () => process.env.API_URL ?? "http://localhost:8787";

export type Project = InferResponseType<
  Client["api"]["projects"]["$get"],
  200
>["items"][number];
