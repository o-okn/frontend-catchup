// /lab/reactivity（docs/09-reactivity.md）の数え役。
// 直前の操作で何が何回動いたか。ref にすると数えること自体が再描画を起こすので、ただのオブジェクトにする
export type LabTask = { id: number, title: string, done: boolean }

export const initialLabTasks = (): LabTask[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    title: `タスク ${i + 1}`,
    done: (i + 1) % 3 === 0,
  }))

const counts = { page: 0, rows: 0, derived: 0, effect: 0 }
type CountKey = keyof typeof counts

export const countLab = (key: CountKey) => {
  counts[key] += 1
}

let op = 0
// 描画が終わった後（次のフレームの後）に、数を DOM へ直接書く
export const reportLab = (label: string) => {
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

export const runLab = (label: string, action: () => void) => {
  for (const key of Object.keys(counts) as CountKey[]) counts[key] = 0
  action()
  reportLab(label)
}
