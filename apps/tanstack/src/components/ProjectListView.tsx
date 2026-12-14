import { Link } from '@tanstack/react-router'
import type { Project } from '#/lib/api'

export function ProjectListView({ projects }: { projects: Array<Project> }) {
  if (projects.length === 0) {
    return <p>プロジェクトはまだありません</p>
  }
  return (
    <ul className="divide-y divide-zinc-200 rounded border border-zinc-200">
      {projects.map((project) => (
        <li key={project.id} className="p-4">
          {/* to はルートの ID。params の型（ここでは number）もルートの定義から決まる */}
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className="font-semibold underline"
          >
            {project.name}
          </Link>
          {project.description && (
            <p className="text-sm text-zinc-600">{project.description}</p>
          )}
        </li>
      ))}
    </ul>
  )
}
