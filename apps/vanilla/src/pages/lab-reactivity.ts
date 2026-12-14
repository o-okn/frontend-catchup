import { h } from '../lib/dom.ts'
import { reconcileList, setText } from '../lib/list.ts'
import type { Page } from '../lib/router.ts'
import { createStore } from '../lib/store.ts'

type LabTask = { id: number; title: string; done: boolean }

type State = { tasks: readonly LabTask[]; count: number }

const initialTasks = (): LabTask[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    title: `タスク ${i + 1}`,
    done: (i + 1) % 3 === 0,
  }))

/** 直前の操作で何が何回動いたか。画面の状態ではないので store には入れない */
const counts = { page: 0, rows: 0, derived: 0, effect: 0 }
type CountKey = keyof typeof counts

const resetCounts = () => {
  for (const key of Object.keys(counts) as CountKey[]) counts[key] = 0
}

/**
 * リアクティビティの実験（docs/09-reactivity.md）。
 * 状態は store に 1 つ。変わったら render が 1 回呼ばれ、「何が変わったか」は前の状態と比べて自分で判断する。
 */
export const labReactivityPage: Page = ({ root, signal }) => {
  const store = createStore<State>({ tasks: initialTasks(), count: 0 })

  const toggle = (id: number) =>
    store.set((s) => ({
      tasks: s.tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    }))

  const createRow = (task: LabTask) => {
    counts.rows += 1
    const checkbox = h('input', {
      type: 'checkbox',
      checked: task.done,
      on: { change: () => run(`タスク ${task.id} の切り替え`, () => toggle(task.id)) },
    })
    return h('li', null, h('label', null, checkbox, ` ${task.title}`))
  }

  const updateRow = (li: HTMLElement, task: LabTask) => {
    counts.rows += 1
    const checkbox = li.querySelector('input')
    if (checkbox) checkbox.checked = task.done
  }

  const completedText = h('p', { attrs: { 'data-testid': 'completed' } })
  const countButton = h('button', {
    type: 'button',
    id: 'increment',
    on: {
      click: () => run('関係ないカウンター', () => store.set((s) => ({ count: s.count + 1 }))),
    },
  })
  const output = h('pre', { id: 'lab-counts', attrs: { 'aria-live': 'polite' } })
  const list = h('ul', { className: 'lab-tasks' })

  let op = 0
  const show = (label: string) => {
    op += 1
    output.textContent = `#${op} ${label}\n${Object.entries(counts)
      .map(([key, value]) => `${key}=${value}`)
      .join(' ')}`
  }
  const run = (label: string, action: () => void) => {
    resetCounts()
    action()
    show(label)
  }

  // 派生した値（完了数）と副作用（タイトル）。どちらも「前と変わったか」を自分で比べる
  let completed = -1
  const render = (state: State, prev: State | null) => {
    counts.page += 1
    if (state.tasks !== prev?.tasks) {
      counts.derived += 1
      const next = state.tasks.filter((task) => task.done).length
      if (next !== completed) {
        completed = next
        setText(completedText, `完了 ${completed} / ${state.tasks.length}`)
        counts.effect += 1
        document.title = `完了 ${completed} 件 | リアクティビティ`
      }
      reconcileList(list, state.tasks, {
        key: (task) => task.id,
        create: createRow,
        update: updateRow,
      })
    }
    setText(countButton, `関係ないカウンター: ${state.count}`)
  }

  root.replaceChildren(
    h(
      'main',
      null,
      h('h1', { textContent: 'リアクティビティの実験（vanilla）' }),
      h('p', {
        textContent:
          '1 件を切り替えたとき、何が何回動いたかを数える。数は直前の操作のもの。page: render の呼び出し、rows: 行の要素を作った・直した数、derived: 完了数の計算、effect: タイトルの書き換え。',
      }),
      completedText,
      h(
        'p',
        null,
        h('button', {
          type: 'button',
          id: 'toggle',
          textContent: 'タスク 1 を切り替える',
          on: { click: () => run('タスク 1 の切り替え', () => toggle(1)) },
        }),
        ' ',
        countButton,
      ),
      output,
      list,
    ),
  )

  resetCounts()
  render(store.get(), null)
  show('最初の描画')
  const unsubscribe = store.subscribe(render)
  signal.addEventListener('abort', unsubscribe)
}
