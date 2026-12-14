import { createFileRoute } from '@tanstack/react-router'
import { Pending, RouteError } from '#/components/RouteStatus'
import { TaskListView } from '#/components/TaskListView'
import { getTasks } from '#/server/projects'

export const Route = createFileRoute('/_authed/projects/$projectId/')({
  // params.projectId は親の params.parse で number になっている
  loader: ({ params }) => getTasks({ data: { projectId: params.projectId } }),
  pendingComponent: () => <Pending what="タスク" />,
  errorComponent: RouteError,
  component: ProjectTasks,
})

function ProjectTasks() {
  return <TaskListView page={Route.useLoaderData()} />
}
