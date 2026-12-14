import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { Pending, RouteError } from '#/components/RouteStatus'
import { TaskFilters } from '#/components/TaskFilters'
import { TaskListView } from '#/components/TaskListView'
import { validateTaskSearch } from '#/lib/task-search'
import { getTasks } from '#/server/projects'

const projectRoute = getRouteApi('/_authed/projects/$projectId')

export const Route = createFileRoute('/_authed/projects/$projectId/')({
  // URL の検索パラメータに型を付ける。Route.useSearch() も <Link search> もこの型になる
  validateSearch: validateTaskSearch,
  // loader が使う検索パラメータ。これがキャッシュのキーに入り、変わると loader が動き直す
  loaderDeps: ({ search }) => search,
  // params.projectId は親の params.parse で number になっている。
  // abortController は、この読み込みが要らなくなった（次の絞り込みに追い越された）ときに止まる
  loader: ({ params, deps, abortController }) =>
    getTasks({
      data: { projectId: params.projectId, search: deps },
      signal: abortController.signal,
    }),
  pendingComponent: () => <Pending what="タスク" />,
  errorComponent: RouteError,
  component: ProjectTasks,
})

function ProjectTasks() {
  // 担当者の選択肢は親（プロジェクトのレイアウト）の loader の結果から取る。並んで動いているので待ちは増えない
  const project = projectRoute.useLoaderData()
  const search = Route.useSearch()
  return (
    <TaskFilters members={project.members} search={search}>
      <TaskListView
        projectId={project.id}
        page={Route.useLoaderData()}
        search={search}
      />
    </TaskFilters>
  )
}
