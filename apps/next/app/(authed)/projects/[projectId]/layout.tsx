import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProject, parseId } from "@/lib/projects";
import { ProjectHeaderView } from "./project-header-view";

// プロジェクトの画面の共通部分（名前・説明・メンバー）。タスクの一覧と詳細で共有し、
// その間を行き来しても描き直さない。
// params は Promise。レイアウトで await すると殻（static shell）を先に出せないので、
// <Suspense> の中の部品に渡して、そこで待つ（Cache Components のガイドの形）
export default function ProjectLayout({
  children,
  params,
}: LayoutProps<"/projects/[projectId]">) {
  return (
    <>
      <Suspense fallback={<p>プロジェクトを読み込み中…</p>}>
        {params.then(({ projectId }) => (
          <ProjectHeader projectId={projectId} />
        ))}
      </Suspense>
      {children}
    </>
  );
}

async function ProjectHeader({ projectId }: { projectId: string }) {
  const id = parseId(projectId);
  if (id === null) notFound();
  const project = await getProject(id);
  return <ProjectHeaderView project={project} />;
}
