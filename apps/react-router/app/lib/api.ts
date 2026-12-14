import type { Client, InferResponseType } from "api/client";

export type Project = InferResponseType<
  Client["api"]["projects"]["$get"],
  200
>["items"][number];
