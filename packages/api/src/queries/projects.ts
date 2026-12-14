import { and, asc, eq } from 'drizzle-orm'
import type { Db } from '../db/client.js'
import { projectMembers, projects, tags, users } from '../db/schema.js'

export const listProjectsForUser = async (db: Db, userId: string) => {
  const rows = await db
    .select({ project: projects })
    .from(projects)
    .innerJoin(projectMembers, eq(projectMembers.projectId, projects.id))
    .where(eq(projectMembers.userId, userId))
    .orderBy(asc(projects.id))
  return rows.map((row) => row.project)
}

export const findProject = async (db: Db, projectId: number) => {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
  if (!project) return undefined

  const members = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .innerJoin(users, eq(users.id, projectMembers.userId))
    .where(eq(projectMembers.projectId, projectId))
    .orderBy(asc(users.name))

  const projectTags = await db
    .select({ id: tags.id, name: tags.name })
    .from(tags)
    .where(eq(tags.projectId, projectId))
    .orderBy(asc(tags.name))

  return { ...project, members, tags: projectTags }
}

export const projectExists = async (db: Db, projectId: number) => {
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, projectId))
  return row !== undefined
}

/** プロジェクトがない・メンバーでない・メンバー の 3 通りを返す */
export const checkProjectAccess = async (
  db: Db,
  projectId: number,
  userId: string,
): Promise<'not_found' | 'forbidden' | 'ok'> => {
  if (!(await projectExists(db, projectId))) return 'not_found'
  return (await isProjectMember(db, projectId, userId)) ? 'ok' : 'forbidden'
}

export const isProjectMember = async (
  db: Db,
  projectId: number,
  userId: string,
) => {
  const [row] = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.userId, userId),
      ),
    )
  return row !== undefined
}
