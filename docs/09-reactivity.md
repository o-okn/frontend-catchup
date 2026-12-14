# 09. リアクティビティ: 再レンダリング・Proxy・シグナル・コンパイラ

素の TS と 7 つのフレームワークの 8 つのアプリに、同じ小さな実験のページ `/lab/reactivity` を足し、「1 つの値を変えたとき、何がもう一度動くか」を数えて比べる。[01 章](01-what-frameworks-solve.md#困ったこと-1-状態と画面の同期)で「全部描き直すように書けて、実際には変わったところだけ直る」のがフレームワークの中心の仕事だと書いた。この章は、その「変わったところ」をどうやって見つけているかの章。

## やりたいこと

画面はどのアプリでも同じ。API は呼ばず、状態はページの中だけに持つ（ログインは要らない）。

- 100 件のタスクのリスト（各行にチェックボックス。3 の倍数の 33 件が最初から完了）
- 「タスク 1 を切り替える」ボタン（1 件の `done` を反転する）
- 「関係ないカウンター」ボタン（リストと関係のない数を 1 増やす）
- **派生した値**: 完了数（「完了 33 / 100」）
- **副作用**: 完了数が変わったら `document.title` を「完了 34 件 | リアクティビティ」に書き換える

操作のたびに、次の 4 つが何回動いたかを数えて `<pre id="lab-counts">` に出す。数は直前の操作の分だけ。

| 数 | 何を数えるか |
| --- | --- |
| `page` | ページの部品がもう一度動いた回数（React はコンポーネント関数、Vue は描画関数、Angular はテンプレート、Solid・Svelte はコンポーネントの関数・`<script>`） |
| `rows` | 行の部品・行の更新がもう一度動いた回数（React は行のコンポーネント関数、Vue は行の描画関数、Angular は行のテンプレート、Solid・Svelte はチェックボックスの `checked` を当てる effect、vanilla は行の要素を作った・直した回数） |
| `derived` | 完了数を計算した回数 |
| `effect` | タイトルを書き換えた回数 |

数はどのアプリでも「ただの変数」に持ち、描画が終わった後（`requestAnimationFrame` の次の `setTimeout`）に `textContent` で直接書く。状態（`useState`・`ref`・signal など）に入れると、数を出すこと自体がもう一度の描画を起こしてしまうため。フレームワークの外から DOM を書くので、`<pre>` には中身をフレームワークに描かせていない。

## 素の TS ならこう

[apps/vanilla/src/pages/lab-reactivity.ts](../apps/vanilla/src/pages/lab-reactivity.ts)。[01 章](01-what-frameworks-solve.md)の第 2 版と同じ道具（[`createStore`](../apps/vanilla/src/lib/store.ts)・[`reconcileList`](../apps/vanilla/src/lib/list.ts)・`setText`）で書いた。

```ts
const render = (state: State, prev: State | null) => {
  counts.page += 1
  if (state.tasks !== prev?.tasks) {               // tasks が変わったときだけ
    counts.derived += 1
    const next = state.tasks.filter((task) => task.done).length
    if (next !== completed) {                       // 完了数が変わったときだけ
      completed = next
      setText(completedText, `完了 ${completed} / ${state.tasks.length}`)
      counts.effect += 1
      document.title = `完了 ${completed} 件 | リアクティビティ`
    }
    reconcileList(list, state.tasks, { key: (task) => task.id, create: createRow, update: updateRow })
  }
  setText(countButton, `関係ないカウンター: ${state.count}`)
}
store.subscribe(render)
```

- store は 1 つの入れ物で、何が変わっても購読者（`render`）が 1 回呼ばれる。**何が変わったかは、前の状態と `!==` で比べて自分で判断する**
- タスクは置き換えて更新する（`{ ...task, done: !task.done }`）。だから「`tasks` の参照が変わった」「この行の `task` の参照が変わった」で変化を見分けられる。`reconcileList` は、前回と参照が違う行だけ `update` を呼ぶ
- 派生した値（完了数）を計算し直すかどうか、副作用（タイトル）を走らせるかどうかも、`if` で手で決める。書き忘れれば古いまま、足しすぎれば無駄に動く

数は少なく済む（下の表）。その代わり、どの状態がどこに効くかの対応表（`if` の並び）を自分で持ち続ける。フレームワークは、この対応表を **実行時に** か **コンパイル時に** 自動で作る。そのやり方が 4 つある。

## 4 つの方式

### 1. 仮想 DOM の再レンダリング（React）

状態が変わったコンポーネントの関数を **丸ごともう一度呼び**、返ってきた要素の木（仮想 DOM）を前回と比べ、違うところだけを本物の DOM に当てる。子のコンポーネントも、既定では親と一緒にもう一度呼ばれる。

```mermaid
flowchart LR
  S["setTasks(...)"] --> P["Page() をもう一度呼ぶ"]
  P --> R["TaskRow() を 100 回もう一度呼ぶ"]
  P --> D["完了数をもう一度計算"]
  R --> V["新しい仮想 DOM"]
  V --> C{"前回の仮想 DOM と比べる"}
  C -->|"違うのは 1 か所"| DOM["checkbox の checked だけ書き換える"]
```

「何が変わったか」を追跡しない。代わりに「全部もう一度計算して、結果を比べる」。書く人は第 1 版（`view(state)`）のように書ける。無駄を減らすには、**前回と同じ入力なら呼ぶのを飛ばす** 印（`memo`・`useMemo`・`useCallback`）を手で付ける。その印を自動で付けるのが React Compiler。

### 2. Proxy による依存の追跡（Vue）

状態を `Proxy` で包み、**読まれたとき** に「誰が読んだか」を記録し、**書かれたとき** にそれを読んだ effect（描画関数・`computed`・`watch`）にだけ知らせる。知らされた描画関数は、仮想 DOM を作り直して前回と比べる。

```mermaid
flowchart LR
  W["task.done = true"] --> PX["Proxy の set"]
  PX --> DEP{"task.done を読んだのは誰か<br/>（get のときに記録済み）"}
  DEP --> ROW["行 1 の描画関数だけ"]
  DEP --> CMP["completed（computed）"]
  CMP --> PAGE["ページの描画関数（completed を読んでいる）"]
  CMP --> EFF["タイトルの watchPostEffect"]
  ROW --> VD["行 1 の仮想 DOM を比べて当てる"]
```

追跡の単位は「コンポーネント（の描画関数）」。行を別の部品にしておけば、`task.done` を読んでいるのはその行の部品だけなので、ページは描き直されても行の 99 件は描き直されない（props が前回と同じ。Vue が自動で比べる）。React と違い `memo` を書かなくてよい。

### 3. シグナル（Solid・Angular）

値を **シグナル**（読むと購読され、書くと購読者に知らせる箱）に入れる。Solid は JSX をコンパイルして、**DOM の 1 か所ごとに小さな effect** を作る。値が変わると、その値を読んでいる effect だけが動き、DOM を直接書き換える。コンポーネントの関数は最初に 1 回呼ばれるだけで、仮想 DOM はない。

```mermaid
flowchart LR
  W["setTasks(t => t.id === 1, 'done', d => !d)"] --> SIG["task 1 の done のシグナル"]
  SIG --> E1["行 1 の checked を当てる effect<br/>input.checked = ..."]
  SIG --> MEMO["completed（createMemo）"]
  MEMO --> E2["「完了 34」の文字の effect"]
  MEMO --> E3["タイトルの createEffect"]
```

Angular の signals も、値の箱としては同じ（`signal`・`computed`・`effect`）。違うのは DOM への当て方で、Angular はテンプレートをコンポーネントの単位で「確かめ直す」（変更検知）。signal が変わると、**それをテンプレートで読んでいるコンポーネントだけ** を確かめ直す。zone.js の時代は「何か非同期のことが起きたら木全体を確かめ直す」だった（下の Angular の節）。

### 4. コンパイラ（Svelte 5）

Svelte はコンパイル時にテンプレートを解析し、「最初に DOM を作るコード」と「この値が変わったらこの DOM を直すコード」を **生成** する。01 章の第 2 版で手で書いた 2 つのコードを、コンパイラが書く。Svelte 5 の runes（`$state`・`$derived`・`$effect`）は、実行時にはシグナルとして動く（`$state` の配列やオブジェクトは深い `Proxy` になり、プロパティごとにシグナルを持つ）。

```mermaid
flowchart LR
  SRC["LabTaskRow.svelte<br/>checked={checked()}"] -->|"コンパイル時"| GEN["生成されたコード<br/>template_effect(() => set_checked(input, checked()))"]
  W["task.done = true"] -->|"実行時"| SIG["$state の Proxy の中のシグナル"]
  SIG --> GEN
  SIG --> DER["completed（$derived）"]
  DER --> EFF["タイトルの $effect"]
```

「コンパイラ」と「シグナル」は対立するものではない。Svelte 5 は「どこに effect を置くか」をコンパイラが決め、「何が変わったか」はシグナルが追う。Solid も JSX をコンパイルして effect を置くので、仕組みは Svelte 5 にかなり近い。React Compiler もコンパイラだが、やることは「`memo` の印を自動で付ける」ことで、再レンダリングの仕組みそのものは変えない。

## 確かめた数字

8 つのアプリをそれぞれ本番のビルド（`pnpm build` の後に各アプリの本番のサーバー）で立て、ヘッドレスの Chromium で `/lab/reactivity` を開いて、操作ごとの数を読んだ（2026-12-14、未ログインのブラウザ。どのアプリも 200 で開けた）。完了数とタイトルはどのアプリも同じ（最初 33、タスク 1 を切り替えて 34）。

**タスク 1 を切り替えたとき**

| アプリ | `page` | `rows` | `derived` | `effect` |
| --- | --- | --- | --- | --- |
| vanilla | 1 | 1 | 1 | 1 |
| Next.js（memo なし） | 1 | 100 | 1 | 1 |
| Next.js（memo あり） | 1 | 1 | 1 | 1 |
| TanStack Start（memo なし） | 1 | 100 | 1 | 1 |
| TanStack Start（memo あり） | 1 | 1 | 1 | 1 |
| React Router（memo なし） | 1 | 100 | 1 | 1 |
| React Router（memo あり） | 1 | 1 | 1 | 1 |
| Nuxt | 1 | 1 | 1 | 1 |
| SolidStart | **0** | 1 | 1 | 1 |
| SvelteKit | **0** | 1 | 1 | 1 |
| Angular | 1 | 1 | 1 | 1 |

**関係ないカウンターを押したとき**

| アプリ | `page` | `rows` | `derived` | `effect` |
| --- | --- | --- | --- | --- |
| vanilla | 1 | 0 | 0 | 0 |
| Next.js（memo なし） | 1 | **100** | **1** | 0 |
| Next.js（memo あり） | 1 | 0 | 0 | 0 |
| TanStack Start（memo なし） | 1 | **100** | **1** | 0 |
| TanStack Start（memo あり） | 1 | 0 | 0 | 0 |
| React Router（memo なし） | 1 | **100** | **1** | 0 |
| React Router（memo あり） | 1 | 0 | 0 | 0 |
| Nuxt | 1 | 0 | 0 | 0 |
| SolidStart | **0** | 0 | 0 | 0 |
| SvelteKit | **0** | 0 | 0 | 0 |
| Angular | 1 | 0 | 0 | 0 |

最初の描画（ハイドレーションを含む）は、どのアプリも `page=1 rows=100 derived=1 effect=1`。行のチェックボックスを直接押したとき（タスク 2）も、「タスク 1 を切り替える」と同じ数になった。

読み方:

- **React（memo なし）** は、関係ないカウンターでも 100 行の関数と完了数の計算がもう一度動く。DOM に当たるのはボタンの文字 1 か所だけだが、そこに至るまでに全部を計算し直して比べている。`effect` が 0 なのは、`useEffect` の依存（`[completed]`）が前回と同じなので飛ばされたから
- **React（memo あり）** は vanilla と同じ数になる。vanilla で手で書いた `!==` の比較を、`memo`（props の比較）・`useMemo`（依存の比較）・`useCallback`（関数の参照を保つ）でやっている
- **Nuxt・Angular** は `page` が 1。ページの描画関数・テンプレートは確かめ直すが、行は入力（props・input）が変わった 1 行だけ。`memo` を書かずにこうなる
- **Solid・Svelte** は `page` が 0。ページの関数・`<script>` は最初の 1 回しか動かない。動くのは値を読んでいる effect（行 1 の `checked`、完了数、タイトル、カウンターの文字）だけ

開発のサーバー（`pnpm dev`）で同じことをすると、React の 2 つ（Next.js・React Router で確かめた）は描画の中で数えるもの（`page`・`rows`・`derived`）が全部 **2 倍** になった（memo なしの切り替えで `page=2 rows=200 derived=2 effect=1`、最初の描画は `effect=2` も）。開発時の `<StrictMode>` が、描画が純粋か（2 回呼んでも同じか）を確かめるために、コンポーネント関数と `useMemo` の計算を 2 回呼び、最初の effect も付け外しをもう 1 回するため。Nuxt と Angular の開発のサーバーでは、本番と同じ数だった。

## 各フレームワークではこう

### React（Next.js・TanStack Start・React Router）

3 つとも同じコンポーネントを置いた（[apps/next/app/lab/reactivity/reactivity-lab.tsx](../apps/next/app/lab/reactivity/reactivity-lab.tsx)・[apps/tanstack/src/components/ReactivityLab.tsx](../apps/tanstack/src/components/ReactivityLab.tsx)・[apps/react-router/app/components/reactivity-lab.tsx](../apps/react-router/app/components/reactivity-lab.tsx)）。リアクティビティは React そのものの仕組みで、メタフレームワークは関係しないため。違うのはページの置き方とログインの外し方だけ（下の「ログインの外し方」）。Next.js は `"use client"` が要る（`useState` を使うのでクライアントのコンポーネント）。

「memo・useMemo・useCallback を使う」のチェックで、2 つの版を切り替える。

```tsx
// 何もしない版: 状態が変わるたびに、この関数も 100 行の TaskRow も全部呼ばれる
function PlainLab() {
  count("page");
  const [tasks, setTasks] = useState(initialTasks);
  const [counter, setCounter] = useState(0);
  const completed = countCompleted(tasks);         // 描画のたびに計算する
  useTitle(completed);                             // useEffect(..., [completed])
  return <LabView /* ... */ Row={TaskRow} onToggle={(id) => setTasks((ts) => toggled(ts, id))} />;
}

const MemoTaskRow = memo(TaskRow);                 // props が前回と同じ（Object.is）なら呼ばない

function MemoLab() {
  count("page");
  const [tasks, setTasks] = useState(initialTasks);
  const [counter, setCounter] = useState(0);
  const completed = useMemo(() => countCompleted(tasks), [tasks]);       // tasks が同じなら前回の値
  useTitle(completed);
  const onToggle = useCallback((id: number) => setTasks((ts) => toggled(ts, id)), []);
  return <LabView /* ... */ Row={MemoTaskRow} onToggle={onToggle} />;
}
```

- `memo` だけでは足りない。`onToggle` を描画のたびに新しく作ると（`(id) => ...`）、行の props が毎回変わるので `memo` が効かない。`useCallback` で同じ関数を使い回して、初めて行が飛ばされる。**3 つを揃えないと効かない** のが手で書くときの難しさ
- 状態は置き換えて更新する（`{ ...task, done: !task.done }`）。React は「前と同じか」を参照（`Object.is`）でしか見ないので、`task.done = true` と書き換えると、変わったことに気づけない。vanilla と同じ約束
- Solid と見た目は同じ JSX だが、意味が違う。React の JSX は「呼ばれるたびに作り直す値」、Solid の JSX は「最初に 1 回作り、effect で直し続ける DOM」

**React Compiler**: 3 つのアプリとも入っていない。create コマンドで入れていないため（Next.js 16.5 の `create-next-app` は `--react-compiler` で入れられるが、`--yes` の既定は「No React Compiler」。TanStack と React Router の create コマンドは入れない）。この章では比べていない。React Compiler はビルドのときにコンポーネントを解析し、MemoLab で手で付けた `memo`・`useMemo`・`useCallback` に当たるものを自動で入れる（React のドキュメント「React Compiler: Introduction」: 「再レンダリングが要るときだけ起きるよう、最適なメモ化を自動で当てる」）。入れれば、PlainLab の書き方のまま MemoLab の数になるはず（確かめていない）。Next.js なら `babel-plugin-react-compiler` を入れ、`next.config.ts` に `reactCompiler: true`（同梱の docs `node_modules/next/dist/docs/app/api-reference/config/next-config-js/reactCompiler.md`）。コンパイラが入っても「関数をもう一度呼んで比べる」という仕組みは同じで、呼ぶのを飛ばす範囲が広がるだけ。

描画の途中で数を数える（`count("page")`）のは、本来は描画を純粋に保つという React の約束に反する。実験のためにわざとそうしている（開発時に 2 倍になるのはその表れ）。

### Nuxt（Vue）

[apps/nuxt/app/pages/lab/reactivity.vue](../apps/nuxt/app/pages/lab/reactivity.vue)・[app/components/LabTaskRow.vue](../apps/nuxt/app/components/LabTaskRow.vue)・[app/utils/reactivity-lab.ts](../apps/nuxt/app/utils/reactivity-lab.ts)。

```vue
<script setup lang="ts">
const tasks = ref(initialLabTasks())      // 中の配列とオブジェクトは Proxy になる
const counter = ref(0)

const toggle = (id: number) => {
  const task = tasks.value.find(t => t.id === id)
  if (task) task.done = !task.done       // 書き換えてよい。Proxy が set を拾う
}

const completed = computed(() => {
  countLab('derived')
  return tasks.value.filter(task => task.done).length
})

watchPostEffect(() => {
  countLab('effect')
  document.title = `完了 ${completed.value} 件 | リアクティビティ`
})
</script>
```

- `<script setup>` は 1 回しか動かない（Solid の関数と同じ）。もう一度動くのはテンプレートから作られた **描画関数** のほうで、`page` はそれを `onMounted` と `onUpdated` で数えた
- 状態は **書き換える**（`task.done = !task.done`）。React と逆。Proxy が「どのプロパティが書かれたか」を知っているので、置き換えて参照を変える必要がない
- 行（[LabTaskRow.vue](../apps/nuxt/app/components/LabTaskRow.vue)）は props の `task`（親の Proxy そのもの）の `done` を読む。`done` を読んでいるのはこの部品の描画関数だけなので、切り替えると行 1 だけが描き直される。ページが描き直されるのは、ページのテンプレートが `completed` を読んでいるから
- 行のイベントは `@toggle="onRowToggle"`（`<script setup>` の関数）を渡している。行のイベントの関数が描画のたびに新しくなると、行の props が変わったとみなされうる（React の `useCallback` と同じ問題）ので、ここでは `<script setup>` の関数を名前で渡した
- **`watchEffect` ではなく `watchPostEffect`**: `watchEffect` は SSR のときにサーバーでも 1 回動き、サーバーには `document` がないので落ちる（`@vue/runtime-core` の `doWatch` は、SSR 中は `flush: 'post'` 以外の effect をすぐ動かす）。`watchPostEffect`（`flush: 'post'`）はサーバーでは動かず、ブラウザでは DOM の更新の後に動く。Nuxt で本来タイトルを変えるなら `useHead` を使うが、ここでは effect の回数を数えるために直接書いた
- Vue は「Proxy で追跡」と「仮想 DOM で比べる」の両方を使う。追跡の単位がコンポーネントなので、1 つの部品の中では仮想 DOM を作り直して比べる。Vue は仮想 DOM を使わない Vapor Mode（Solid に近い方式）を 3.6 で入れようとしている（2026-12 の時点で npm の `latest` は 3.5.47、3.6 は RC。このアプリは 3.5）

### SolidStart（Solid）

[apps/solid/src/components/ReactivityLab.tsx](../apps/solid/src/components/ReactivityLab.tsx)（ページは [src/routes/lab/reactivity.tsx](../apps/solid/src/routes/lab/reactivity.tsx)。`src/routes/` の下に置いたファイルはすべてルートになるので、テストを隣に置ける `components/` に本体を置いた）。

```tsx
export default function ReactivityLab() {
  count("page");                                    // 最初の 1 回だけ
  const [tasks, setTasks] = createStore(initialTasks());
  const [counter, setCounter] = createSignal(0);
  const toggle = (id: number) => setTasks(task => task.id === id, "done", done => !done);
  const completed = createMemo(() => {
    count("derived");
    return tasks.filter(task => task.done).length;
  });
  createEffect(() => {
    count("effect");
    document.title = `完了 ${completed()} 件 | リアクティビティ`;
  });
  // ...
}

function LabTaskRow(props: { task: LabTask; onToggle: (id: number) => void }) {
  const checked = () => {
    count("rows");
    return props.task.done;
  };
  return <input type="checkbox" checked={checked()} /* ... */ />;
}
```

- **コンポーネントは 1 回しか実行されない。** `page` は切り替えでもカウンターでも 0。React の感覚で「関数の中で計算した値」を書くと、二度と更新されない。値を読むのは JSX の中か `createMemo`・`createEffect` の中、と覚える
- `checked={checked()}` は、コンパイラが「`input.checked = checked()` をする effect」に変える。`rows` はこの effect が動いた回数で、切り替えた 1 行だけ
- `createStore` はプロパティごとにシグナルを持つ。`setTasks(条件, "done", 関数)` は条件に合う要素の `done` だけを書き換える。`<For>` は配列そのものが変わっていないので何もしない
- `props.task.done` のように **props を分割代入せずに読む**。`const { task } = props` と取り出すと、その時点の値で固まり、追跡が切れる（Solid の一番の落とし穴）
- `createEffect` はサーバーでは動かない

### SvelteKit（Svelte 5）

[apps/svelte/src/routes/lab/reactivity/+page.svelte](../apps/svelte/src/routes/lab/reactivity/+page.svelte)・[LabTaskRow.svelte](../apps/svelte/src/routes/lab/reactivity/LabTaskRow.svelte)・[lab.ts](../apps/svelte/src/routes/lab/reactivity/lab.ts)。

```svelte
<script lang="ts">
  count('page');                                   // 最初の 1 回だけ
  let tasks = $state(initialTasks());              // 深い Proxy
  let counter = $state(0);
  const toggle = (id: number) => {
    const task = tasks.find((t) => t.id === id);
    if (task) task.done = !task.done;              // 書き換えてよい
  };
  const completed = $derived.by(() => {
    count('derived');
    return tasks.filter((task) => task.done).length;
  });
  $effect(() => {
    count('effect');
    document.title = `完了 ${completed} 件 | リアクティビティ`;
  });
</script>
```

- 見た目はただの変数（`counter++` と書ける）。コンパイラが `$state` の変数の読み書きをシグナルの読み書きに書き換える。runes はその印
- 数は Solid と同じ（`page` は 0）。中身も近い。違いは、Solid は JSX と関数で書き、Svelte はテンプレートと runes で書くこと、Svelte は状態を書き換えて（Proxy）、Solid のストアは `setTasks` を通すこと
- 行の `checked={checked()}` は、コンパイラが `template_effect` に変える。同じ要素の他の動的な式（`{task.title}` など）と 1 つの effect にまとめられることがある（コンパイラの都合）。この実験では `checked()` が数える
- `$effect` はブラウザでだけ、DOM の更新の後に動く。Svelte 4 の `$:` や `export let` の書き方は使っていない
- 行の部品に `task` を渡し、切り替えは親の関数（`ontoggle`）で行う。子が props のオブジェクトを直接書き換えると、開発時に「持ち主でない状態を書き換えた」という警告が出る

### Angular

[apps/angular/src/app/lab/reactivity-lab.ts](../apps/angular/src/app/lab/reactivity-lab.ts)・[reactivity-lab.html](../apps/angular/src/app/lab/reactivity-lab.html)・[lab-task-row.ts](../apps/angular/src/app/lab/lab-task-row.ts)・[lab-counts.ts](../apps/angular/src/app/lab/lab-counts.ts)。

```ts
export class ReactivityLab {
  protected readonly tasks = signal(initialTasks());
  protected readonly counter = signal(0);
  protected readonly completed = computed(() => {
    count('derived');
    return this.tasks().filter((task) => task.done).length;
  });

  constructor() {
    const title = inject(Title);
    effect(() => {
      count('effect');
      title.setTitle(`完了 ${this.completed()} 件 | リアクティビティ`);
    });
  }

  protected toggle(id: number): void {
    this.tasks.update((tasks) =>
      tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    );
  }
}
```

```html
@for (task of tasks(); track task.id) {
  <li app-lab-task-row [task]="task" (toggled)="..."></li>
}
```

- signal は値が変わったかを `===` で見るので、配列は **置き換える**（React と同じ約束）。`@for` は `track task.id` で行を使い回し、参照が変わった `task` 1 件だけを行の `input()` に渡し直す
- `page` と `rows` は、テンプレートの式から数える関数を呼んで数えた（`[attr.data-lab]="count('page')"`・`[checked]="checked()"`）。テンプレートを確かめ直すたびに式が評価される
- **Angular 22 は zoneless と OnPush が既定。** `app.config.ts` に zone.js の設定はなく、`ChangeDetectionStrategy` の型定義には「OnPush is enabled by default」とある。zoneless では、Angular は次の通知を受けたときだけ変更検知を走らせる（Angular のドキュメント「Zoneless」）: テンプレートが読んでいる signal が変わった、テンプレートのイベントのリスナーが動いた、`markForCheck`、`setInput` など。OnPush のコンポーネントは、input が変わったか、自分のテンプレートが読む signal が変わったか、自分の中でイベントが起きたときだけ確かめ直す。だから行は 1 件だけ
- **zone.js の時代**: zone.js は `setTimeout`・`fetch`・DOM のイベントなどブラウザの非同期の API を全部包み、「何か起きたら、状態が変わったかもしれないので木全体を確かめる」をしていた。何が変わったかは知らない（ドキュメントの言葉では「状態が本当に変わったかを知る手がかりがない」）。既定の `Default`（今の名前は `Eager`）のコンポーネントは毎回全部確かめられ、無駄を減らすには OnPush を自分で付けた。signals はその「何が変わったか」を Angular に教える仕組みで、zone.js を外せるようになった
- Angular の変更検知は、Vue と同じく「コンポーネントの単位」で確かめ直す（`page` が 1）。ただし仮想 DOM は作らず、テンプレートをコンパイルした命令がバインディングごとに前回の値と比べる
- `effect` のタイトルは `document` ではなく `Title` サービスで書く（サーバーでも動く）。ルートに `title` を付けると、遷移の後にルーターがタイトルを書き換えるので、このルートには付けていない

## 違いと理由

| | 何が変わったかを知る方法 | もう一度動く単位 | 状態の更新 | 派生した値 | 副作用 | 無駄を減らすのは |
| --- | --- | --- | --- | --- | --- | --- |
| vanilla | 前の状態と `!==` で比べる（手で） | 自分で決める | 置き換える | `if` で手で | `if` で手で | 自分 |
| React | 知らない。関数を呼び直して仮想 DOM を比べる | コンポーネント（子も） | 置き換える | `useMemo`（任意） | `useEffect` の依存の配列 | `memo` などを手で（または React Compiler） |
| Vue | Proxy の get / set | コンポーネントの描画関数 | 書き換える | `computed` | `watchEffect` など | 自動（props の比較も自動） |
| Solid | シグナル（ストアはプロパティごと） | DOM の 1 か所ごとの effect | `setX` / `setStore` | `createMemo` | `createEffect` | 自動 |
| Svelte 5 | シグナル（`$state` は深い Proxy） | DOM の 1 か所ごとの effect（コンパイラが置く） | 書き換える | `$derived` | `$effect` | 自動 |
| Angular | signal（zoneless の通知） | コンポーネントのテンプレート | 置き換える（`set` / `update`） | `computed` | `effect` | 自動（OnPush が既定） |

### なぜ React だけが違うのか

React の考えは「UI は状態の関数」で、毎回全部を計算し直すのが **正しさの基準**。何が何に依存するかを追跡しないので、追跡が漏れて古い画面が残る、という種類の不具合が起きない。その代わり、無駄な再計算を減らすのは後から足す最適化（`memo`・React Compiler）になる。React Compiler も「追跡する」方向ではなく「呼び直しを賢く飛ばす」方向で、仕組みは変えていない。

他の 5 つは「値を読んだ人を記録しておき、変わったらその人だけに知らせる」を中心に置く。依存を書かなくてよく（`useEffect` の依存の配列がない）、初めから無駄が少ない。代わりに「追跡が切れる」落とし穴がある（Solid の props の分割代入、Vue の `reactive` の分割代入、Svelte の `$state` を関数の外に取り出したとき）。

### どのフレームワークもシグナルに寄ってきている

- **Solid** はシグナルの代表で、仮想 DOM なしの細かい更新を示した
- **Vue** は初めから Proxy で依存を追跡していて、`ref` は事実上シグナル。仮想 DOM を使わない Vapor Mode も 3.6 で入れようとしている
- **Svelte** は Svelte 4 まで「コンパイラが `$:` の依存を静的に解析する」方式だったが、Svelte 5 の runes で実行時のシグナルに乗り換えた（関数やファイルをまたいでも追跡が切れないように）
- **Angular** は zone.js（何が変わったか知らずに全部確かめる）から signals と zoneless に乗り換え、v21 から zoneless が既定、v22 で OnPush も既定になった
- **React** だけは乗り換えず、コンパイラで再レンダリングの無駄を減らす道を選んでいる

JavaScript そのものにシグナルを入れる提案（TC39 の [proposal-signals](https://github.com/tc39/proposal-signals)、Stage 1）もあり、Angular・Solid・Svelte・Vue などの作者が加わっている。「値を読んだ人を記録して、変わったら知らせる」は、フレームワークをまたいだ共通の部品になりつつある。

vanilla との対応で言えば、01 章の第 2 版で手で書いた「どの状態がどの要素に効くか」の `if` の並びを、Vue・Solid・Svelte・Angular は **実行時に読んだ記録から** 作り、Svelte はさらに **コンパイル時に** effect の置き場所を決める。React は対応表を作らず、毎回全部を比べる。

## ログインの外し方

デモは API を呼ばないので、ログインなしで開けるようにした。各アプリの今の守り方に合わせた。

| アプリ | 守り方（05・06 章） | `/lab/reactivity` の外し方 |
| --- | --- | --- |
| vanilla | ルートの表で `authed(api, page)` で包む | 包まずに登録（[src/app.ts](../apps/vanilla/src/app.ts)） |
| Next.js | `proxy.ts` が Cookie を見て `/login` へ | `pathname.startsWith("/lab/")` も通す（[proxy.ts](../apps/next/proxy.ts)）。ページは `(authed)` の外 |
| TanStack Start | `_authed` のレイアウトの `beforeLoad` | `_authed` の外に置く（`src/routes/lab/reactivity.tsx`） |
| React Router | `authed.tsx` のレイアウトの `middleware` | `routes.ts` で `layout("routes/authed.tsx", …)` の外に置く |
| Nuxt | ページごとに `definePageMeta({ middleware: 'auth' })` | 付けない |
| SolidStart | `(authed)` のレイアウト | `(authed)` の外に置く |
| SvelteKit | 各ページの `load` で `requireUser` | `load` を書かない |
| Angular | `''` の枠のルートの `canActivate: [authGuard]` | 枠の外のルートにする（[app.routes.ts](../apps/angular/src/app/app.routes.ts)） |

## 動かして確かめる

```sh
pnpm --filter next-app dev      # http://localhost:3001/lab/reactivity（他のアプリも同じパス、ポートは README）
```

ボタンを押すと、`<pre>` に `#2 タスク 1 の切り替え` と `page=… rows=… derived=… effect=…` が出る。React の 3 つは開発のサーバーでは数が 2 倍になる（上の「確かめた数字」）。本番のビルドで確かめるなら、`pnpm build` の後に各アプリの本番のサーバーを立てる（Angular の SSR のサーバーは、`NG_ALLOWED_HOSTS=localhost` を付けないと `Host` を拒んで 400 を返す）。

## テスト

各アプリに、100 件を描くこと、切り替えで完了数とタイトルが変わること、カウンターが増えることのテストを足した。数そのもの（`page` や `rows`）はテストの環境（jsdom・happy-dom、開発ビルドの React）で変わるので、vanilla 以外は確かめていない。数は上の表の通りブラウザで測った。

- [apps/vanilla/src/pages/lab-reactivity.test.ts](../apps/vanilla/src/pages/lab-reactivity.test.ts)（数も確かめる）
- [apps/next/app/lab/reactivity/reactivity-lab.test.tsx](../apps/next/app/lab/reactivity/reactivity-lab.test.tsx)・[apps/next/proxy.test.ts](../apps/next/proxy.test.ts)（`/lab/` を通す）
- [apps/tanstack/src/components/ReactivityLab.test.tsx](../apps/tanstack/src/components/ReactivityLab.test.tsx)・[apps/react-router/app/components/reactivity-lab.test.tsx](../apps/react-router/app/components/reactivity-lab.test.tsx)
- [apps/nuxt/test/nuxt/lab-reactivity.test.ts](../apps/nuxt/test/nuxt/lab-reactivity.test.ts)
- [apps/solid/src/components/ReactivityLab.test.tsx](../apps/solid/src/components/ReactivityLab.test.tsx)
- [apps/svelte/src/routes/lab/reactivity/page.svelte.test.ts](../apps/svelte/src/routes/lab/reactivity/page.svelte.test.ts)
- [apps/angular/src/app/lab/reactivity-lab.spec.ts](../apps/angular/src/app/lab/reactivity-lab.spec.ts)

## 読むファイル

- [apps/vanilla/src/pages/lab-reactivity.ts](../apps/vanilla/src/pages/lab-reactivity.ts) — 何が変わったかを `!==` で自分で比べる
- [apps/next/app/lab/reactivity/reactivity-lab.tsx](../apps/next/app/lab/reactivity/reactivity-lab.tsx) — PlainLab と MemoLab
- [apps/nuxt/app/pages/lab/reactivity.vue](../apps/nuxt/app/pages/lab/reactivity.vue)・[LabTaskRow.vue](../apps/nuxt/app/components/LabTaskRow.vue)
- [apps/solid/src/components/ReactivityLab.tsx](../apps/solid/src/components/ReactivityLab.tsx)
- [apps/svelte/src/routes/lab/reactivity/+page.svelte](../apps/svelte/src/routes/lab/reactivity/+page.svelte)・[LabTaskRow.svelte](../apps/svelte/src/routes/lab/reactivity/LabTaskRow.svelte)
- [apps/angular/src/app/lab/reactivity-lab.ts](../apps/angular/src/app/lab/reactivity-lab.ts)・[lab-task-row.ts](../apps/angular/src/app/lab/lab-task-row.ts)
