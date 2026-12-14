import { For } from "solid-js";
import type { Project } from "~/lib/projects";

export default function ProjectList(props: { projects: Project[] }) {
  return (
    <ul class="space-y-2">
      <For each={props.projects}>
        {project => (
          <li class="rounded border p-3">
            <p class="font-semibold">{project.name}</p>
            <p class="text-sm text-gray-600">{project.description}</p>
          </li>
        )}
      </For>
    </ul>
  );
}
