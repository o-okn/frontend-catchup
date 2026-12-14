import { createFileRoute } from '@tanstack/react-router'
import { ProjectListView } from '#/components/ProjectListView'
import { Pending, RouteError } from '#/components/RouteStatus'
import { getProjects } from '#/server/projects'

export const Route = createFileRoute('/_authed/')({
  loader: () => getProjects(),
  pendingComponent: () => <Pending what="プロジェクト" />,
  errorComponent: RouteError,
  component: Home,
})

function Home() {
  const projects = Route.useLoaderData()
  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">プロジェクト</h1>
      <ProjectListView projects={projects} />
    </main>
  )
}
