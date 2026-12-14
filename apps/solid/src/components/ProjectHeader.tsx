import { A } from "@solidjs/router";
import type { ProjectDetail } from "~/lib/projects";

export default function ProjectHeader(props: { project: ProjectDetail }) {
  return (
    <header class="mb-6 border-b pb-4">
      <A href="/" class="text-sm underline">
        プロジェクトの一覧へ
      </A>
      <h1 class="mt-2 text-2xl font-bold">{props.project.name}</h1>
      <p class="text-gray-600">{props.project.description}</p>
      <p class="mt-1 text-sm text-gray-600">
        メンバー: {props.project.members.map(member => member.name).join("、")}
      </p>
    </header>
  );
}
