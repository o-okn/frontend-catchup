import { A } from "@solidjs/router";
import { For } from "solid-js";
import type { Project } from "~/lib/projects";

export default function ProjectList(props: { projects: Project[] }) {
  return (
    <ul class="space-y-2">
      <For each={props.projects}>
        {project => (
          <li class="rounded border p-3">
            <A href={`/projects/${project.id}`} class="font-semibold underline">
              {project.name}
            </A>
            <p class="text-sm text-gray-600">{project.description}</p>
          </li>
        )}
      </For>
    </ul>
  );
}
