import { createFileRoute, notFound } from '@tanstack/react-router'
import { NotFoundView, Pending, RouteError } from '#/components/RouteStatus'
import { CommentListView, TaskDetailView } from '#/components/TaskDetailView'
import { parseId } from '#/lib/params'
import { getComments, getTask } from '#/server/projects'

export const Route = createFileRoute(
  '/_authed/projects/$projectId/tasks/$taskId',
)({
  params: {
    parse: ({ taskId }) => {
      const id = parseId(taskId)
      return id === false ? false : { taskId: id }
    },
    stringify: ({ taskId }) => ({ taskId: String(taskId) }),
  },
  loader: async ({ params }) => {
    // タスクとコメントは互いに依存しないので、同時に取る
    const [task, comments] = await Promise.all([
      getTask({ data: { taskId: params.taskId } }),
      getComments({ data: { taskId: params.taskId } }),
    ])
    // 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
    if (task.projectId !== params.projectId) throw notFound()
    return { task, comments }
  },
  pendingComponent: () => <Pending what="タスク" />,
  errorComponent: RouteError,
  notFoundComponent: () => <NotFoundView what="タスク" />,
  component: TaskPage,
})

function TaskPage() {
  const { task, comments } = Route.useLoaderData()
  return (
    <>
      <TaskDetailView task={task} />
      <CommentListView comments={comments} />
    </>
  )
}
