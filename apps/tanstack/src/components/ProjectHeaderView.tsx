import { Link } from '@tanstack/react-router'
import type { ProjectDetail } from '#/lib/api'

export function ProjectHeaderView({ project }: { project: ProjectDetail }) {
  return (
    <header className="mb-6 border-b border-zinc-200 pb-4">
      <h1 className="text-2xl font-bold">
        <Link to="/projects/$projectId" params={{ projectId: project.id }}>
          {project.name}
        </Link>
      </h1>
      {project.description && (
        <p className="text-sm text-zinc-600">{project.description}</p>
      )}
      <p className="mt-1 text-sm text-zinc-600">
        メンバー: {project.members.map((member) => member.name).join('、')}
      </p>
    </header>
  )
}
