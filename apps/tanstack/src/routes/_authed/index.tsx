import { createFileRoute } from '@tanstack/react-router'
import { ProjectListView } from '#/components/ProjectListView'
import { getProjects } from '#/server/projects'

export const Route = createFileRoute('/_authed/')({
  loader: () => getProjects(),
  pendingComponent: () => <p>読み込み中…</p>,
  component: Home,
})

function Home() {
  const result = Route.useLoaderData()
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <h1 className="mb-4 text-2xl font-bold">プロジェクト</h1>
      {result.ok ? (
        <ProjectListView projects={result.items} />
      ) : (
        <p role="alert">
          プロジェクトを読み込めませんでした（{result.status}）
        </p>
      )}
    </main>
  )
}
