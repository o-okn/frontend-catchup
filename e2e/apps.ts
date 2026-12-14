/** E2E のアプリごとの差。テストはここだけを見て分岐する */
export type AppConfig = {
  /** Playwright のプロジェクト名。作るタスクの名前にも入れて、アプリ間でデータが混ざらないようにする */
  name: string
  /** apps/ の下のディレクトリ */
  dir: string
  port: number
  /** 本番のビルドを立てるコマンド（先に pnpm build が要る）。PORT は env で渡す */
  start: string
  env?: Record<string, string>
  /**
   * タスクを作る・ステータスを変える・コメントを書く画面の形。
   * - `pages`: 一覧の「タスクを作る」リンクから作成の画面へ、作ると詳細の画面へ（7 つのフレームワーク）
   * - `inline`: 一覧の下のフォームで作るだけ。詳細・ステータスの変更・コメントの画面はない（vanilla。#3 の範囲）
   */
  mutations: 'pages' | 'inline'
  /** 絞り込みの入力欄のラベル */
  filterLabels: { keyword: string; status: string }
  /** 「絞り込む」ボタンがあるか（ない vanilla は入力のたびに絞り込む） */
  filterButton: boolean
}

const filterLabels = { keyword: 'キーワード', status: 'ステータス' }

export const apiPort = 8787

export const apps: AppConfig[] = [
  { name: 'vanilla', dir: 'vanilla', port: 3000, start: 'pnpm exec vite preview', mutations: 'inline', filterLabels: { keyword: '検索', status: '状態' }, filterButton: false },
  { name: 'next', dir: 'next', port: 3001, start: 'pnpm exec next start', mutations: 'pages', filterLabels, filterButton: true },
  { name: 'tanstack', dir: 'tanstack', port: 3002, start: 'pnpm exec vite preview --port 3002 --strictPort', mutations: 'pages', filterLabels, filterButton: true },
  { name: 'react-router', dir: 'react-router', port: 3003, start: 'pnpm exec react-router-serve ./build/server/index.js', mutations: 'pages', filterLabels, filterButton: true },
  { name: 'nuxt', dir: 'nuxt', port: 3004, start: 'node .output/server/index.mjs', mutations: 'pages', filterLabels, filterButton: true },
  { name: 'solid', dir: 'solid', port: 3005, start: 'node .output/server/index.mjs', mutations: 'pages', filterLabels, filterButton: true },
  { name: 'svelte', dir: 'svelte', port: 3006, start: 'pnpm exec vite preview --port 3006 --strictPort', mutations: 'pages', filterLabels, filterButton: true },
  {
    name: 'angular',
    dir: 'angular',
    port: 3007,
    start: 'node dist/angular/server/server.mjs',
    // Angular の SSR のサーバーは、許したホストでないと 400 を返す（docs/09）
    env: { NG_ALLOWED_HOSTS: 'localhost' },
    mutations: 'pages',
    filterLabels,
    filterButton: true,
  },
]
