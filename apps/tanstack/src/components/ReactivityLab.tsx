import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentType } from 'react'

type LabTask = { id: number; title: string; done: boolean }

const initialTasks = (): LabTask[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    title: `タスク ${i + 1}`,
    done: (i + 1) % 3 === 0,
  }))

// 直前の操作で何が何回動いたか。React の状態に入れると、数えること自体が再レンダリングを起こすので、ただの変数にする
const counts = { page: 0, rows: 0, derived: 0, effect: 0 }
type CountKey = keyof typeof counts

// 描画の途中で呼ぶ。開発時の StrictMode は描画を 2 回呼ぶので、数も 2 倍になる（docs/09-reactivity.md）
const count = (key: CountKey) => {
  counts[key] += 1
}

const countCompleted = (tasks: readonly LabTask[]) => {
  count('derived')
  return tasks.filter((task) => task.done).length
}

let op = 0
// 描画が終わった後（次のフレームの後）に、数を DOM へ直接書く
const report = (label: string) => {
  requestAnimationFrame(() =>
    setTimeout(() => {
      op += 1
      const output = document.getElementById('lab-counts')
      if (output) {
        output.textContent = `#${op} ${label}\n${Object.entries(counts)
          .map(([key, value]) => `${key}=${value}`)
          .join(' ')}`
      }
    }),
  )
}

const run = (label: string, action: () => void) => {
  for (const key of Object.keys(counts) as CountKey[]) counts[key] = 0
  action()
  report(label)
}

type RowProps = { task: LabTask; onToggle: (id: number) => void }

function TaskRow({ task, onToggle }: RowProps) {
  count('rows')
  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={task.done}
          onChange={() =>
            run(`タスク ${task.id} の切り替え`, () => onToggle(task.id))
          }
        />{' '}
        {task.title}
      </label>
    </li>
  )
}

// props（task と onToggle）が前回と同じ（Object.is）なら、関数を呼ばずに前回の結果を使う
const MemoTaskRow = memo(TaskRow)

const toggled = (tasks: LabTask[], id: number) =>
  tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task))

function useTitle(completed: number) {
  useEffect(() => {
    count('effect')
    document.title = `完了 ${completed} 件 | リアクティビティ`
  }, [completed])
}

type ViewProps = {
  tasks: LabTask[]
  completed: number
  counter: number
  Row: ComponentType<RowProps>
  onToggle: (id: number) => void
  onIncrement: () => void
}

function LabView({
  tasks,
  completed,
  counter,
  Row,
  onToggle,
  onIncrement,
}: ViewProps) {
  return (
    <>
      <p data-testid="completed">
        完了 {completed} / {tasks.length}
      </p>
      <p className="flex gap-2">
        <button
          type="button"
          id="toggle"
          className="rounded border px-2 py-1"
          onClick={() => run('タスク 1 の切り替え', () => onToggle(1))}
        >
          タスク 1 を切り替える
        </button>
        <button
          type="button"
          id="increment"
          className="rounded border px-2 py-1"
          onClick={() => run('関係ないカウンター', onIncrement)}
        >
          関係ないカウンター: {counter}
        </button>
      </p>
      <pre
        id="lab-counts"
        aria-live="polite"
        className="my-2 bg-zinc-100 p-2"
      />
      <ul className="columns-4 text-sm">
        {tasks.map((task) => (
          <Row key={task.id} task={task} onToggle={onToggle} />
        ))}
      </ul>
    </>
  )
}

// 何もしない版: 状態が変わるたびに、この関数も 100 行の TaskRow も全部呼ばれる
function PlainLab() {
  count('page')
  const [tasks, setTasks] = useState(initialTasks)
  const [counter, setCounter] = useState(0)
  const completed = countCompleted(tasks)
  useTitle(completed)
  return (
    <LabView
      tasks={tasks}
      completed={completed}
      counter={counter}
      Row={TaskRow}
      onToggle={(id) => setTasks((ts) => toggled(ts, id))}
      onIncrement={() => setCounter((c) => c + 1)}
    />
  )
}

// memo・useMemo・useCallback で、変わっていないものの再計算を飛ばす版（React Compiler が自動で入れるもの）
function MemoLab() {
  count('page')
  const [tasks, setTasks] = useState(initialTasks)
  const [counter, setCounter] = useState(0)
  const completed = useMemo(() => countCompleted(tasks), [tasks])
  useTitle(completed)
  const onToggle = useCallback(
    (id: number) => setTasks((ts) => toggled(ts, id)),
    [],
  )
  const onIncrement = useCallback(() => setCounter((c) => c + 1), [])
  return (
    <LabView
      tasks={tasks}
      completed={completed}
      counter={counter}
      Row={MemoTaskRow}
      onToggle={onToggle}
      onIncrement={onIncrement}
    />
  )
}

export function ReactivityLab() {
  const [optimized, setOptimized] = useState(false)
  useEffect(() => {
    report(optimized ? 'memo ありで最初の描画' : '最初の描画')
  }, [optimized])
  return (
    <main className="mx-auto w-full max-w-3xl p-8">
      <h1 className="mb-2 text-2xl font-bold">
        リアクティビティの実験（TanStack Start）
      </h1>
      <p className="mb-2 text-sm text-zinc-600">
        1
        件を切り替えたとき、何が何回動いたかを数える。数は直前の操作のもの。page:
        ページのコンポーネント関数の呼び出し、rows: 行の TaskRow
        の呼び出し、derived: 完了数の計算、effect: タイトルを書き換える
        useEffect。
      </p>
      <label className="mb-2 block">
        <input
          type="checkbox"
          id="use-memo"
          checked={optimized}
          onChange={(event) => {
            for (const key of Object.keys(counts) as CountKey[]) counts[key] = 0
            setOptimized(event.target.checked)
          }}
        />{' '}
        memo・useMemo・useCallback を使う（切り替えると最初から）
      </label>
      {optimized ? <MemoLab /> : <PlainLab />}
    </main>
  )
}
