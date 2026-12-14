import { randomUUID } from 'node:crypto'
import { expect, test } from './fixtures.ts'

// docs/11-testing.md の「E2E」。同じシナリオを 8 つのアプリに流す（アプリの差は ../apps.ts）
test('ログイン → プロジェクトを開く → 絞り込む → タスクを作る → ステータスを変える → コメントを書く → ログアウト', async ({
  page,
  app,
}) => {
  // 8 つのアプリが同じ API・同じ DB を使うので、作るものにはアプリ名を入れて見分ける。
  // リトライでも名前がぶつからないよう、短い乱数も付ける
  const suffix = randomUUID().slice(0, 8)
  const title = `E2E ${app.name} のタスク ${suffix}`
  const comment = `E2E ${app.name} のコメント ${suffix}`

  await test.step('ログイン', async () => {
    // ログインしていないので、守られたページを開くとログイン画面に送られる
    await page.goto('/projects/1')
    await expect(page.getByRole('heading', { name: 'ログイン', level: 1 })).toBeVisible()
    await page.goto('/login')
    await page.getByRole('textbox', { name: 'メールアドレス' }).fill('aoi@example.com')
    await page.getByRole('textbox', { name: 'パスワード' }).fill('password1234')
    await page.getByRole('button', { name: 'ログイン' }).click()
    await expect(page.getByRole('heading', { name: 'プロジェクト', level: 1 })).toBeVisible()
    await expect(page.getByRole('banner').getByText('佐藤 葵')).toBeVisible()
  })

  await test.step('プロジェクトを開く', async () => {
    await page.getByRole('link', { name: 'Web サイトのリニューアル' }).click()
    await expect(page.getByRole('heading', { name: 'Web サイトのリニューアル', level: 1 })).toBeVisible()
    // 件数は数えない（他のアプリのテストが同じプロジェクトにタスクを足していくため）
    await expect(page.getByRole('listitem').first()).toBeVisible()
  })

  await test.step('タスクを絞り込む', async () => {
    // シードのデータだけに当たる条件（他のアプリが作るタスクの名前には「ワイヤーフレーム」が入らない）
    await page.getByRole('searchbox', { name: app.filterLabels.keyword }).fill('ワイヤーフレーム')
    await page.getByRole('combobox', { name: app.filterLabels.status }).selectOption({ label: '完了' })
    if (app.filterButton) await page.getByRole('button', { name: '絞り込む' }).click()
    await expect(page).toHaveURL(/[?&]status=done(&|$)/)
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await expect(page.getByRole('listitem')).toContainText('トップページのワイヤーフレームを作る')
  })

  await test.step('タスクを作る', async () => {
    if (app.mutations === 'inline') {
      await page.getByRole('textbox', { name: 'タイトル', exact: true }).fill(title)
      await page.getByRole('button', { name: '作成', exact: true }).click()
      // 作ったタスクは今の絞り込み（完了・ワイヤーフレーム）には入らないので、名前で探し直す
      await expect(page.getByRole('textbox', { name: 'タイトル', exact: true })).toHaveValue('')
      await page.getByRole('combobox', { name: app.filterLabels.status }).selectOption({ label: 'すべて' })
      await page.getByRole('searchbox', { name: app.filterLabels.keyword }).fill(suffix)
      await expect(page.getByRole('listitem')).toHaveCount(1)
      await expect(page.getByRole('listitem')).toContainText(title)
      return
    }
    await page.getByRole('link', { name: 'タスクを作る' }).click()
    await expect(page.getByRole('heading', { name: 'タスクを作る' })).toBeVisible()
    await page.getByRole('textbox', { name: 'タイトル', exact: true }).fill(title)
    await page.getByRole('combobox', { name: '優先度' }).selectOption({ label: '高' })
    await page.getByRole('button', { name: '作成', exact: true }).click()
    // 作ると、そのタスクの詳細へ移る
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByRole('button', { name: '未着手にする' })).toHaveAttribute('aria-pressed', 'true')
  })

  if (app.mutations === 'pages') {
    await test.step('ステータスを変える', async () => {
      await page.getByRole('button', { name: '完了にする' }).click()
      await expect(page.getByRole('button', { name: '完了にする' })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('button', { name: '未着手にする' })).toHaveAttribute('aria-pressed', 'false')
    })

    await test.step('コメントを書く', async () => {
      await page.getByRole('textbox', { name: 'コメント', exact: true }).fill(comment)
      await page.getByRole('button', { name: '投稿', exact: true }).click()
      // 送信中のものが消え、確定した一覧に入るまで待つ
      await expect(page.getByLabel('送信中のコメント')).toHaveCount(0)
      await expect(page.getByRole('listitem').filter({ hasText: comment })).toBeVisible()
      await expect(page.getByRole('textbox', { name: 'コメント', exact: true })).toHaveValue('')
    })

    await test.step('読み込み直しても残っている', async () => {
      await page.reload()
      await expect(page.getByRole('heading', { name: title })).toBeVisible()
      await expect(page.getByRole('button', { name: '完了にする' })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('listitem').filter({ hasText: comment })).toBeVisible()
    })
  } else {
    test.info().annotations.push({
      type: 'skipped-steps',
      description: `${app.name} にはタスクの詳細の画面がないので、ステータスを変える・コメントを書くを飛ばす`,
    })
  }

  await test.step('ログアウト', async () => {
    await page.getByRole('button', { name: 'ログアウト' }).click()
    await expect(page.getByRole('heading', { name: 'ログイン', level: 1 })).toBeVisible()
    // セッションが消えているので、守られたページはまたログイン画面へ
    await page.goto('/projects/1')
    await expect(page.getByRole('heading', { name: 'ログイン', level: 1 })).toBeVisible()
  })
})
