import { hashPassword } from 'better-auth/crypto'
import { sql } from 'drizzle-orm'
import type { Db } from './client.js'
import {
  accounts,
  comments,
  projectMembers,
  projects,
  sessions,
  tags,
  tasks,
  taskTags,
  users,
  verifications,
} from './schema.js'
import type { TaskPriority, TaskStatus } from '../lib/constants.js'

export const seedUsers = [
  { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' },
  { id: 'user-ren', name: '鈴木 蓮', email: 'ren@example.com' },
  { id: 'user-yui', name: '高橋 結衣', email: 'yui@example.com' },
] as const

/** シードのユーザーは全員このパスワードでログインできる（開発用） */
export const seedPassword = 'password1234'

// scrypt は意図的に遅いので、同じプロセスでは 1 回だけハッシュする（テストで何度もシードするため）
let passwordHash: Promise<string> | undefined
const getPasswordHash = () => (passwordHash ??= hashPassword(seedPassword))

const [aoi, ren, yui] = seedUsers

const baseTime = Date.UTC(2026, 10, 1, 0, 0, 0)
const at = (hours: number) => new Date(baseTime + hours * 60 * 60 * 1000)

type SeedTask = {
  title: string
  body?: string
  status: TaskStatus
  priority: TaskPriority
  dueAt?: string
  assigneeId?: string
  tags?: string[]
}

const webTasks: SeedTask[] = [
  { title: 'トップページのワイヤーフレームを作る', status: 'done', priority: 'high', dueAt: '2026-11-10', assigneeId: yui.id, tags: ['デザイン'] },
  { title: 'デザインシステムの色とフォントを決める', status: 'done', priority: 'medium', dueAt: '2026-11-14', assigneeId: yui.id, tags: ['デザイン'] },
  { title: 'ヘッダーとフッターを実装する', status: 'done', priority: 'medium', dueAt: '2026-11-20', assigneeId: aoi.id, tags: ['フロント'] },
  { title: 'お知らせ一覧の API を作る', body: 'ページネーションと公開日の並べ替えを入れる。', status: 'doing', priority: 'high', dueAt: '2026-12-18', assigneeId: ren.id, tags: ['API'] },
  { title: 'お知らせ一覧の画面を作る', status: 'doing', priority: 'high', dueAt: '2026-12-20', assigneeId: aoi.id, tags: ['フロント'] },
  { title: '問い合わせフォームのバリデーション', body: '必須項目とメールアドレスの形式をサーバーとブラウザの両方で確かめる。', status: 'todo', priority: 'medium', dueAt: '2026-12-25', assigneeId: aoi.id, tags: ['フロント', 'API'] },
  { title: '画像を WebP に変換する', status: 'todo', priority: 'low', assigneeId: ren.id, tags: ['パフォーマンス'] },
  { title: 'Lighthouse のスコアを測る', status: 'todo', priority: 'low', dueAt: '2027-01-10', tags: ['パフォーマンス'] },
  { title: 'OGP 画像を用意する', status: 'todo', priority: 'medium', dueAt: '2026-12-28', assigneeId: yui.id, tags: ['デザイン'] },
  { title: '404 ページを作る', status: 'done', priority: 'low', dueAt: '2026-11-25', assigneeId: aoi.id, tags: ['フロント'] },
  { title: 'サイトマップを生成する', status: 'todo', priority: 'low', assigneeId: ren.id },
  { title: 'アクセシビリティの確認（キーボード操作）', body: 'Tab で全部のリンクとボタンに届くか確かめる。', status: 'doing', priority: 'medium', dueAt: '2026-12-22', assigneeId: yui.id, tags: ['フロント'] },
  { title: '本番環境の DNS を切り替える', status: 'todo', priority: 'high', dueAt: '2027-01-15', assigneeId: ren.id },
  { title: '旧サイトからのリダイレクトを設定する', status: 'todo', priority: 'medium', dueAt: '2027-01-12', tags: ['API'] },
  { title: 'CMS の入稿マニュアルを書く', status: 'todo', priority: 'low', dueAt: '2027-01-20', assigneeId: yui.id },
  { title: 'フォント読み込みのちらつきを直す', status: 'doing', priority: 'medium', assigneeId: aoi.id, tags: ['フロント', 'パフォーマンス'] },
]

const mobileTasks: SeedTask[] = [
  { title: 'ログイン画面のモック', status: 'done', priority: 'high', dueAt: '2026-11-12', assigneeId: yui.id, tags: ['UI'] },
  { title: 'プッシュ通知の仕組みを調べる', body: 'FCM と APNs の違いをまとめる。', status: 'done', priority: 'medium', dueAt: '2026-11-18', assigneeId: aoi.id, tags: ['調査'] },
  { title: 'オフライン時の表示を決める', status: 'doing', priority: 'high', dueAt: '2026-12-19', assigneeId: aoi.id, tags: ['UI'] },
  { title: 'タスク一覧の無限スクロール', status: 'doing', priority: 'medium', dueAt: '2026-12-23', assigneeId: aoi.id, tags: ['UI'] },
  { title: 'ダークモード対応', status: 'todo', priority: 'low', assigneeId: yui.id, tags: ['UI'] },
  { title: 'クラッシュレポートを入れる', status: 'todo', priority: 'high', dueAt: '2026-12-27', tags: ['品質'] },
  { title: 'ストアの説明文を書く', status: 'todo', priority: 'medium', dueAt: '2027-01-08', assigneeId: yui.id },
  { title: 'ベータ版の配布', body: 'TestFlight と内部テストトラックで配る。', status: 'todo', priority: 'high', dueAt: '2027-01-05', assigneeId: aoi.id, tags: ['品質'] },
  { title: 'アプリアイコンを作る', status: 'done', priority: 'medium', dueAt: '2026-11-28', assigneeId: yui.id, tags: ['UI'] },
  { title: '端末ごとの表示崩れを確かめる', status: 'todo', priority: 'medium', dueAt: '2027-01-06', tags: ['品質'] },
  { title: '利用規約の画面を追加する', status: 'todo', priority: 'low', assigneeId: yui.id },
  { title: 'ディープリンクの調査', status: 'doing', priority: 'low', assigneeId: aoi.id, tags: ['調査'] },
  { title: 'ログアウト時にキャッシュを消す', status: 'todo', priority: 'high', dueAt: '2026-12-30', assigneeId: aoi.id, tags: ['品質'] },
  { title: '起動時間を測る', status: 'todo', priority: 'low', tags: ['調査'] },
]

export const seed = async (db: Db) => {
  const password = await getPasswordHash()
  await db.transaction(async (tx) => {
    await tx.delete(sessions)
    await tx.delete(verifications)
    await tx.delete(accounts)
    await tx.delete(comments)
    await tx.delete(taskTags)
    await tx.delete(tags)
    await tx.delete(tasks)
    await tx.delete(projectMembers)
    await tx.delete(projects)
    await tx.delete(users)
    await tx.run(sql`delete from sqlite_sequence`)

    await tx.insert(users).values(
      seedUsers.map((user, i) => ({
        ...user,
        emailVerified: true,
        createdAt: at(i),
        updatedAt: at(i),
      })),
    )
    // Better Auth はメールアドレスとパスワードのログインを providerId が credential の
    // アカウントとして持つ。accountId にはユーザーの id を入れる
    await tx.insert(accounts).values(
      seedUsers.map((user, i) => ({
        id: `account-${user.id}`,
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password,
        createdAt: at(i),
        updatedAt: at(i),
      })),
    )

    const projectDefs = [
      {
        name: 'Web サイトのリニューアル',
        description: 'コーポレートサイトを作り直す。',
        members: [
          { userId: aoi.id, role: 'owner' as const },
          { userId: ren.id, role: 'member' as const },
          { userId: yui.id, role: 'member' as const },
        ],
        tagNames: ['API', 'デザイン', 'パフォーマンス', 'フロント'],
        tasks: webTasks,
      },
      {
        name: 'モバイルアプリ',
        description: 'タスク管理のモバイルアプリを出す。',
        members: [
          { userId: yui.id, role: 'owner' as const },
          { userId: aoi.id, role: 'member' as const },
        ],
        tagNames: ['UI', '品質', '調査'],
        tasks: mobileTasks,
      },
    ]

    let hour = 24
    for (const def of projectDefs) {
      const [project] = await tx
        .insert(projects)
        .values({
          name: def.name,
          description: def.description,
          createdAt: at(hour),
          updatedAt: at(hour),
        })
        .returning({ id: projects.id })
      if (!project) throw new Error('プロジェクトを作成できませんでした')

      await tx.insert(projectMembers).values(
        def.members.map((member) => ({
          projectId: project.id,
          ...member,
          createdAt: at(hour),
        })),
      )

      const tagRows = await tx
        .insert(tags)
        .values(def.tagNames.map((name) => ({ projectId: project.id, name })))
        .returning({ id: tags.id, name: tags.name })
      const tagIdByName = new Map(tagRows.map((tag) => [tag.name, tag.id]))

      for (const task of def.tasks) {
        hour += 5
        const [created] = await tx
          .insert(tasks)
          .values({
            projectId: project.id,
            title: task.title,
            body: task.body ?? '',
            status: task.status,
            priority: task.priority,
            dueAt: task.dueAt ?? null,
            assigneeId: task.assigneeId ?? null,
            createdAt: at(hour),
            updatedAt: at(hour + (task.status === 'todo' ? 0 : 48)),
          })
          .returning({ id: tasks.id })
        if (!created) throw new Error('タスクを作成できませんでした')

        const taskTagValues = (task.tags ?? []).map((name) => {
          const tagId = tagIdByName.get(name)
          if (tagId === undefined) throw new Error(`タグ ${name} がありません`)
          return { taskId: created.id, tagId }
        })
        if (taskTagValues.length > 0) {
          await tx.insert(taskTags).values(taskTagValues)
        }

        if (task.status !== 'todo' && task.assigneeId) {
          const reviewer = def.members.find((m) => m.userId !== task.assigneeId)
          await tx.insert(comments).values([
            {
              taskId: created.id,
              authorId: task.assigneeId,
              body: '着手しました。',
              createdAt: at(hour + 1),
            },
            ...(reviewer
              ? [
                  {
                    taskId: created.id,
                    authorId: reviewer.userId,
                    body: '確認します。',
                    createdAt: at(hour + 2),
                  },
                ]
              : []),
          ])
        }
      }
    }
  })
}
