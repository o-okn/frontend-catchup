import { createEffect, createMemo, createSignal, For, onMount } from "solid-js";
import { createStore } from "solid-js/store";

// リアクティビティの実験（docs/09-reactivity.md）。ページは src/routes/lab/reactivity.tsx
type LabTask = { id: number; title: string; done: boolean };

const initialTasks = (): LabTask[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    title: `タスク ${i + 1}`,
    done: (i + 1) % 3 === 0
  }));

// 直前の操作で何が何回動いたか。シグナルにすると数えること自体が更新を起こすので、ただのオブジェクトにする
const counts = { page: 0, rows: 0, derived: 0, effect: 0 };
type CountKey = keyof typeof counts;

const count = (key: CountKey) => {
  counts[key] += 1;
};

let op = 0;
// 更新が終わった後（次のフレームの後）に、数を DOM へ直接書く
const report = (label: string) => {
  requestAnimationFrame(() =>
    setTimeout(() => {
      op += 1;
      const output = document.getElementById("lab-counts");
      if (output) {
        output.textContent = `#${op} ${label}\n${Object.entries(counts)
          .map(([key, value]) => `${key}=${value}`)
          .join(" ")}`;
      }
    })
  );
};

const run = (label: string, action: () => void) => {
  for (const key of Object.keys(counts) as CountKey[]) counts[key] = 0;
  action();
  report(label);
};

function LabTaskRow(props: { task: LabTask; onToggle: (id: number) => void }) {
  // JSX の中の props.task.done は、コンパイラがこの属性だけを更新する小さな effect に変える。
  // done が変わったとき、この関数（LabTaskRow）ではなく、その effect だけがもう一度動く
  const checked = () => {
    count("rows");
    return props.task.done;
  };
  return (
    <li>
      <label>
        <input type="checkbox" checked={checked()} onChange={() => props.onToggle(props.task.id)} />{" "}
        {props.task.title}
      </label>
    </li>
  );
}

export default function ReactivityLab() {
  // コンポーネントの関数は最初に 1 回だけ動く。状態が変わってもこの関数は呼ばれない
  count("page");
  const [tasks, setTasks] = createStore(initialTasks());
  const [counter, setCounter] = createSignal(0);

  // ストアは各プロパティがシグナル。条件に合う要素の done だけを書き換え、それを読んでいる所にだけ知らせる
  const toggle = (id: number) => setTasks(task => task.id === id, "done", done => !done);

  // 読んだ値（各 task.done）が変わったときだけ計算し直す
  const completed = createMemo(() => {
    count("derived");
    return tasks.filter(task => task.done).length;
  });

  // ブラウザでだけ動く。completed が変わったときだけもう一度動く
  createEffect(() => {
    count("effect");
    document.title = `完了 ${completed()} 件 | リアクティビティ`;
  });

  onMount(() => report("最初の描画"));

  return (
    <main class="mx-auto w-full max-w-3xl p-8">
      <h1 class="mb-2 text-2xl font-bold">リアクティビティの実験（SolidStart）</h1>
      <p class="mb-2 text-sm text-gray-600">
        1 件を切り替えたとき、何が何回動いたかを数える。数は直前の操作のもの。page:
        ページのコンポーネント関数の実行、rows: 行のチェックボックスの checked の更新（effect）、derived:
        完了数の createMemo、effect: タイトルを書き換える createEffect。
      </p>
      <p data-testid="completed">
        完了 {completed()} / {tasks.length}
      </p>
      <p class="flex gap-2">
        <button
          type="button"
          id="toggle"
          class="rounded border px-2 py-1"
          onClick={() => run("タスク 1 の切り替え", () => toggle(1))}
        >
          タスク 1 を切り替える
        </button>
        <button
          type="button"
          id="increment"
          class="rounded border px-2 py-1"
          onClick={() => run("関係ないカウンター", () => setCounter(c => c + 1))}
        >
          関係ないカウンター: {counter()}
        </button>
      </p>
      <pre id="lab-counts" aria-live="polite" class="my-2 bg-gray-100 p-2" />
      <ul class="columns-4 text-sm">
        <For each={tasks}>
          {task => (
            <LabTaskRow
              task={task}
              onToggle={id => run(`タスク ${id} の切り替え`, () => toggle(id))}
            />
          )}
        </For>
      </ul>
    </main>
  );
}
