import {
  Link,
  createFileRoute,
  getRouteApi,
  notFound,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { NotFoundView, Pending, RouteError } from '#/components/RouteStatus'
import { TaskForm } from '#/components/TaskForm'
import { parseId } from '#/lib/params'
import type { TaskValues } from '#/lib/task-form'
import { getTask } from '#/server/projects'
import { updateTask } from '#/server/tasks'

const projectRoute = getRouteApi('/_authed/projects/$projectId')

// `$taskId_` の `_` で、タスクの詳細（$taskId.tsx）の中に入れ子にしない。URL は /projects/1/tasks/2/edit
export const Route = createFileRoute(
  '/_authed/projects/$projectId/tasks/$taskId_/edit',
)({
  params: {
    parse: ({ taskId }) => {
      const id = parseId(taskId)
      return id === false ? false : { taskId: id }
    },
    stringify: ({ taskId }) => ({ taskId: String(taskId) }),
  },
  loader: async ({ params }) => {
    const task = await getTask({ data: { taskId: params.taskId } })
    // 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
    if (task.projectId !== params.projectId) throw notFound()
    return task
  },
  pendingComponent: () => <Pending what="タスク" />,
  errorComponent: RouteError,
  notFoundComponent: () => <NotFoundView what="タスク" />,
  component: EditTaskPage,
})

function EditTaskPage() {
  const project = projectRoute.useLoaderData()
  const task = Route.useLoaderData()
  const updateTaskFn = useServerFn(updateTask)
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">タスクを編集する</h2>
      <TaskForm
        save={(values: TaskValues) =>
          updateTaskFn({ data: { taskId: task.id, values } })
        }
        members={project.members}
        task={task}
        cancel={
          <Link
            to="/projects/$projectId/tasks/$taskId"
            params={{ projectId: task.projectId, taskId: task.id }}
            className="text-sm underline"
          >
            やめる
          </Link>
        }
      />
    </section>
  )
}
