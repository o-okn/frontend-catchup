// 8 つのアプリのビルド時間を測る（docs/13-build-and-performance.md）。
// turbo のキャッシュを外し（--force）、アプリを 1 つずつ（--only で packages/api のビルドは含めない）ビルドする。
//
// 使い方（リポジトリのルートで。pnpm install の後）:
//   node e2e/perf/measure-build.mjs                # 8 つ全部
//   node e2e/perf/measure-build.mjs next angular   # 指定したアプリだけ
//   RUNS=5 node e2e/perf/measure-build.mjs         # 回数（既定 3。中央値を出す）
//
// 1 回ごとに次の 2 つを測る。
// - 冷えた状態: ビルドの出力とフレームワークのキャッシュ（下の COLD_PATHS）を消してからビルド
// - 温まった状態: 続けてもう一度ビルド（turbo のキャッシュは使わないが、フレームワークのキャッシュは残っている）
// 最後に、8 つを turbo で並べてビルドした時間（冷えた状態）と、turbo のキャッシュに当たったときの時間も測る。
// 結果は表で出し、e2e/perf-results/build.json にも書く。
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apps } from '../apps.ts'

const root = path.resolve(import.meta.dirname, '../..')
const RUNS = Number(process.env.RUNS ?? 3)

// 冷えた状態にするために消すもの（アプリのディレクトリからの相対パス）。
// ビルドの出力と、ビルドが次の回に使い回すキャッシュ。どれもビルドが作り直す
const COLD_PATHS = {
  vanilla: ['dist', 'node_modules/.vite'],
  next: ['.next'], // .next/cache（Turbopack・画像などのキャッシュ）を含む
  tanstack: ['dist', 'node_modules/.vite'],
  'react-router': ['build', 'node_modules/.vite'],
  nuxt: ['.output', '.nuxt', 'node_modules/.cache', 'node_modules/.vite'],
  solid: ['.output', 'node_modules/.nitro', 'node_modules/.vite'],
  svelte: ['.svelte-kit', 'node_modules/.vite'],
  angular: ['dist', '.angular/cache'], // Angular CLI のディスクのキャッシュ
}

const selected = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const targets = apps.filter((a) => selected.length === 0 || selected.includes(a.name))
if (targets.length === 0) throw new Error(`アプリの名前: ${apps.map((a) => a.name).join(', ')}`)

const packageName = (app) => JSON.parse(readFileSync(path.join(root, 'apps', app.dir, 'package.json'), 'utf8')).name

const turbo = (args) => {
  const start = performance.now()
  const result = spawnSync('pnpm', ['exec', 'turbo', 'run', 'build', ...args], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, TURBO_TELEMETRY_DISABLED: '1' },
  })
  const ms = performance.now() - start
  if (result.status !== 0) {
    // ログは失敗したときだけ出す
    process.stderr.write(result.stdout + result.stderr)
    throw new Error(`turbo run build ${args.join(' ')} が失敗した`)
  }
  return ms
}

const clean = (app) => {
  for (const p of COLD_PATHS[app.name]) {
    const target = path.join(root, 'apps', app.dir, p)
    // 念のため、アプリのディレクトリの外を消さない
    if (!target.startsWith(path.join(root, 'apps', app.dir) + path.sep)) throw new Error(target)
    rmSync(target, { recursive: true, force: true })
  }
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const sec = (ms) => `${(ms / 1000).toFixed(1)} 秒`

// アプリが使う packages/api の型付きクライアントは先にビルドしておく（以下は --only でアプリだけ）
turbo(['--filter=api'])

const results = []
for (const app of targets) {
  const name = packageName(app)
  const cold = []
  const warm = []
  for (let i = 0; i < RUNS; i++) {
    clean(app)
    cold.push(turbo([`--filter=${name}`, '--force', '--only']))
    warm.push(turbo([`--filter=${name}`, '--force', '--only']))
    console.error(`${app.name} ${i + 1}/${RUNS}: 冷えた ${sec(cold.at(-1))} / 温まった ${sec(warm.at(-1))}`)
  }
  results.push({ app: app.name, package: name, cold, warm, coldMedian: median(cold), warmMedian: median(warm) })
}

// 8 つ全部を turbo に任せて並べてビルドする（冷えた状態）と、turbo のキャッシュに当たったとき
const all = { parallelCold: [], turboCacheHit: [] }
if (selected.length === 0) {
  for (let i = 0; i < RUNS; i++) {
    for (const app of apps) clean(app)
    // アプリごとの時間と同じく packages/api は含めない（--only）
    all.parallelCold.push(turbo(['--filter=./apps/*', '--force', '--only']))
    all.turboCacheHit.push(turbo(['--filter=./apps/*', '--only']))
    console.error(`全部 ${i + 1}/${RUNS}: 並べて ${sec(all.parallelCold.at(-1))} / turbo のキャッシュ ${sec(all.turboCacheHit.at(-1))}`)
  }
}

const machine = { cpu: os.cpus()[0]?.model, cores: os.cpus().length, node: process.version, runs: RUNS }
console.log(`\n${machine.cpu}（${machine.cores} コア）、Node ${machine.node}、${RUNS} 回の中央値\n`)
console.log('| アプリ | 冷えた状態 | 温まった状態 |')
console.log('| --- | --- | --- |')
for (const r of results) console.log(`| ${r.app} | ${sec(r.coldMedian)} | ${sec(r.warmMedian)} |`)
if (all.parallelCold.length) {
  console.log(`| 8 つ全部（turbo で並べて、冷えた状態） | ${sec(median(all.parallelCold))} | |`)
  console.log(`| 8 つ全部（turbo のキャッシュに当たる） | ${sec(median(all.turboCacheHit))} | |`)
}

const outDir = path.join(root, 'e2e', 'perf-results')
mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'build.json'), JSON.stringify({ machine, results, all }, null, 2))
