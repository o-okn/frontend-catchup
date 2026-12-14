import type { Client, InferResponseType } from "api/client";

export const apiUrl = () => process.env.API_URL ?? "http://localhost:8787";

type Projects = Client["api"]["projects"];
type Tasks = Client["api"]["tasks"];

export type Project = InferResponseType<Projects["$get"], 200>["items"][number];
export type ProjectDetail = InferResponseType<
  Projects[":projectId"]["$get"],
  200
>;
export type TaskPage = InferResponseType<
  Projects[":projectId"]["tasks"]["$get"],
  200
>;
export type Task = InferResponseType<Tasks[":taskId"]["$get"], 200>;
export type Comment = InferResponseType<
  Tasks[":taskId"]["comments"]["$get"],
  200
>["items"][number];
