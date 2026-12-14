import { Outlet, createFileRoute } from '@tanstack/react-router'
import { ProjectHeaderView } from '#/components/ProjectHeaderView'
import { NotFoundView, Pending, RouteError } from '#/components/RouteStatus'
import { parseId } from '#/lib/params'
import { getProject } from '#/server/projects'

// プロジェクトの画面の共通部分（名前・説明・メンバー）。子のルート（タスクの一覧・詳細）は <Outlet /> に入る。
// 親と子の loader は並んで動く（親を待ってから子、にはならない）
export const Route = createFileRoute('/_authed/projects/$projectId')({
  // URL の文字列を number にする。この下のルートの params.projectId も、Link の params も number になる
  params: {
    parse: ({ projectId }) => {
      const id = parseId(projectId)
      return id === false ? false : { projectId: id }
    },
    stringify: ({ projectId }) => ({ projectId: String(projectId) }),
  },
  loader: ({ params }) => getProject({ data: { projectId: params.projectId } }),
  pendingComponent: () => <Pending what="プロジェクト" />,
  errorComponent: RouteError,
  notFoundComponent: () => <NotFoundView what="プロジェクト" />,
  component: ProjectLayout,
})

function ProjectLayout() {
  const project = Route.useLoaderData()
  return (
    <>
      <ProjectHeaderView project={project} />
      <Outlet />
    </>
  )
}
