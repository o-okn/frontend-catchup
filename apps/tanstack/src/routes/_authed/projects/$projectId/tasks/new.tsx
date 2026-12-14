import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { TaskForm } from '#/components/TaskForm'
import type { TaskValues } from '#/lib/task-form'
import { createTask } from '#/server/tasks'

const projectRoute = getRouteApi('/_authed/projects/$projectId')

// tasks/$taskId より tasks/new（固定の名前）が先に合う。loader はない（担当者の選択肢は親の loader の結果）
export const Route = createFileRoute('/_authed/projects/$projectId/tasks/new')({
  component: NewTaskPage,
})

function NewTaskPage() {
  const project = projectRoute.useLoaderData()
  const createTaskFn = useServerFn(createTask)
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">タスクを作る</h2>
      <TaskForm
        save={(values: TaskValues) =>
          createTaskFn({ data: { projectId: project.id, values } })
        }
        members={project.members}
        cancel={
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className="text-sm underline"
          >
            やめる
          </Link>
        }
      />
    </section>
  )
}
