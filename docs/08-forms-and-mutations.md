# 08. フォームとミューテーション・楽観的更新

いまは React の 3 アプリ（Next.js・TanStack Start・React Router）の節だけで、Nuxt・SolidStart・SvelteKit・Angular の節は別の PR で足す。読むほう（データ取得とキャッシュ）は [07 章](07-data-fetching.md)、画面の木は [06 章](06-routing-and-layout.md)、Cookie と Origin は [02 章](02-auth-and-cookies.md)。

## やりたいこと

データを **書く** 操作を 4 つ作る。

| 操作 | 画面 | 使う API | 終わったら |
| --- | --- | --- | --- |
| タスクの作成 | `/projects/:projectId/tasks/new` | `POST /api/projects/:projectId/tasks` | 作ったタスクの詳細へ |
| タスクの編集 | `/projects/:projectId/tasks/:taskId/edit` | `PATCH /api/tasks/:taskId` | タスクの詳細へ |
| ステータスの変更 | タスクの詳細（3 つのボタン） | `PATCH /api/tasks/:taskId`（`{ status }` だけ） | その場で変わる |
| コメントの投稿 | タスクの詳細（一覧の下のフォーム） | `POST /api/tasks/:taskId/comments` | その場で一覧に増える |

作成と編集は「別の画面に移る」、ステータスとコメントは「URL を変えずにその場で変わる」。この違いで道具が分かれる（React Router の `<Form>` と `useFetcher` がわかりやすい）。

書く操作には、読むときにはなかった問題が 5 つある。

1. **送信中の状態**: 押してから返ってくるまで、何を出すか。ボタンを押せないようにする（**二重送信の防止**）
2. **バリデーションエラー**: API の 422（[00 章](00-overview.md#エラー)の `{ error: { code, message, issues: [{ path, message }] } }`）を、入力欄の横に出す。打った値は消さない
3. **書いた後に、古い画面を出さない**: 一覧・詳細はどこかに読んだ結果を持っている（[07 章](07-data-fetching.md#キャッシュはどこにあるのか)）。書いた後にそれを捨てて読み直す（**再検証・無効化**）
4. **楽観的更新**: ステータスやコメントは、API の返事を待たずに画面を先に変える。失敗したら元に戻す
5. **JS を切っても動くか**（プログレッシブエンハンスメント）: `<form>` は本来 JS なしで POST できる。フレームワークがそれを保てるか

## 素の TS ならこう

ブラウザが API を直接呼ぶので、上の 5 つを全部手で書く。

```ts
form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (sending) return                     // 1. 二重送信の防止
  sending = true
  button.disabled = true
  const res = await fetch(`${API}/api/projects/1/tasks`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.fromEntries(new FormData(form))),
  })
  sending = false
  button.disabled = false
  if (res.status === 422) {               // 2. 入力欄の横にエラー
    for (const issue of (await res.json()).error.issues) showError(issue.path, issue.message)
    return
  }
  cache.clear()                           // 3. 持っていた一覧・詳細を捨てる
  navigate(`/projects/1/tasks/${(await res.json()).id}`)
})

statusButton.addEventListener('click', async () => {
  const before = task.status
  drawStatus('done')                      // 4. 先に変える
  const res = await fetch(/* PATCH */)
  if (!res.ok) drawStatus(before)         //    失敗したら戻す
})
```

- 「どの画面が古くなったか」を覚えておいて捨てる（3）のが一番難しい。忘れると、戻ったときに書く前の一覧が出る
- 楽観的更新（4）は「戻す値を覚える」「返事が来たら本物に置き換える」「2 回押されたら順番が狂わないようにする」まで書く
- JS が動かなければ何も送れない（5）

フレームワークは、1〜4 を **「送信中の状態を持つ仕組み」と「書いた後に読み直す仕組み」** で肩代わりする。違うのは、読んだ結果がどこにあるか（07 章）で、それによって「読み直す」の中身が変わる。

## Next.js

### Server Actions: フォームの送り先が「サーバーの関数」

`"use server"` のファイルから export した async 関数は、**Server Action** になる。ブラウザに届くのは関数の中身ではなく「ID と、POST で呼ぶための参照」だけで、`<form action={関数}>` に渡すと、送信でその関数がサーバーで動く（`node_modules/next/dist/docs/app/getting-started/mutating-data.md`）。

```ts
// apps/next/app/(authed)/projects/[projectId]/task-actions.ts
"use server";

export async function createTask(projectId: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const id = checkId(projectId);
  const { json, values } = parseTaskForm(formData);
  const res = await (await client()).api.projects[":projectId"].tasks.$post({
    param: { projectId: String(id) },
    json,
  });
  if (res.status !== 201) return failure(res, values);  // 422 などは state として返す
  const task = await res.json();
  revalidatePath("/(authed)/projects/[projectId]", "layout");
  redirect(`/projects/${id}/tasks/${task.id}`);          // 例外を投げて止まる。revalidate はその前に
}
```

- Server Action は **ページの外からも POST で呼べる**（ガイドの警告）。ログインと権限は API が確かめるので、Cookie を転送する。ブラウザが付けた `Origin` も API に渡し、知らない Origin からの変更は API にも断らせる（Next.js 自身も `Origin` と `Host` を比べる）
- プロジェクトの ID は `.bind(null, projectId)` で渡す（Forms のガイド「Passing additional arguments」）。**bind した引数はブラウザから書き換えて送れる** ので、`checkId` で正の整数だけを通す
- `client()` は 07 章の読む側の `lib/projects.ts` と別に置いた（`Origin` を付けるのは書くときだけ）

### 作成・編集のフォーム: `useActionState`

```tsx
// apps/next/app/(authed)/projects/[projectId]/task-form.tsx（抜粋）
const [state, formAction, pending] = useActionState(action, {});
return (
  <form key={JSON.stringify(state.values ?? null)} action={formAction}>
    <input name="title" required defaultValue={state.values?.title ?? task?.title ?? ""} />
    {state.fieldErrors?.title && <span>{state.fieldErrors.title}</span>}
    <button type="submit" disabled={pending}>{pending ? "保存中…" : "保存"}</button>
  </form>
);
```

- `useActionState(action, 初期値)` は `[今の state, フォームに渡す action, 送信中か]` を返す。action の 1 つ目の引数に前の state が入り、返した値が次の state になる。**API の 422 は例外にせず state として返す**（Forms のガイド「Validation errors」）
- **React は action が終わるとフォームを初期値に戻す**。エラーで返ったときに打った値が消えないよう、送った値（`values`）を state に入れて `defaultValue` に使う。`key` も変えてフォームを作り直し、`<select>` を含めて初期値を確実に入れ直す
- `pending` でボタンを押せなくする（二重送信の防止）。実際に「作成」を続けて 2 回押し、Enter も押したが、作られたのは 1 件（下の「確かめた数字」）

### ステータス: `useOptimistic`

```tsx
// apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/task-status.tsx（抜粋）
const [optimisticStatus, setOptimisticStatus] = useOptimistic(status);
<form action={async (formData) => {
  setOptimisticStatus(formData.get("status") as TaskStatus);  // すぐに効く
  const result = await changeStatus(taskId, String(formData.get("status")));
  if (result.error) setError(result.error);
}}>
  {taskStatuses.map((value) => <button name="status" value={value} disabled={value === optimisticStatus}>…)}
</form>
```

- `useOptimistic(本物の値)` は、**action（transition）が続いている間だけ** 仮の値を返す。終わると本物の値（props）に戻る。成功していれば、その時点で props は Server Action の応答で描き直された新しい値になっているので、戻っても新しい値のまま。失敗していれば props は古いままなので、**勝手に元に戻る**（戻す値を自分で覚えなくてよい）
- これは Next.js の「Building interactive apps」のガイド（Step 2）の形
- 押せるボタンは「今の値以外」だけ。続けて押しても、Next.js は **Server Action を 1 つずつ順番に送る**（Server Actions のガイド「Sequential dispatch on the client」）ので、PATCH の順番が入れ替わらない

### コメント: 送信中のものだけを `useOptimistic` で持つ

コメントの一覧はサーバー（Server Component）で描く。クライアントは **送信中のコメントだけ** を `useOptimistic([])` で持ち、一覧の下に薄く出す（同じガイドの Step 4）。

```tsx
// apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/comment-form.tsx（抜粋）
const [pending, addPending] = useOptimistic<PendingComment[], PendingComment>([], (cur, c) => [...cur, c]);
<form ref={formRef} action={async (formData) => {
  formRef.current?.reset();                 // DOM の操作はすぐ効く
  addPending({ key: crypto.randomUUID(), body });
  const result = await postComment(taskId, body);
  if (result.error) {
    setError(result.error);
    setFailed((prev) => ({ body, count: (prev?.count ?? 0) + 1 }));  // textarea の defaultValue と key に使う
  }
}}>
```

- transition の中では `useState` の更新は終わるまで反映されないが、`useOptimistic` と DOM の操作（`reset()`）はすぐ効く
- 失敗したとき打った文を戻すのも、作成・編集のフォームと同じく **初期値（`defaultValue`）で戻す**。DOM に `value` を入れ直しても、action が終わったときの React のフォームのリセットで消える（レビューで指摘されて直した。同じ文でまた失敗しても戻るよう、失敗の回数を `key` にしている）
- 投稿のボタンは押せないようにしていない。送った瞬間に入力が空になり、`required` が空の送信を止めるので、続けて押しても 2 件目は送られない

### 書いた後: `revalidatePath`

07 章で、タスクの一覧・詳細は **キャッシュしていない**（`use cache` を使っていない）。それでも書いた後に何かを呼ぶのは、ブラウザ側の **Client Cache** と、今の画面を描き直すため。

| 関数 | 何を古くするか | このアプリで |
| --- | --- | --- |
| `refresh()` | 今の画面だけを描き直す。先読み済みの別の画面はそのまま | 使わない（一覧を先読みしていると古い一覧が出うる） |
| `revalidatePath(path, "layout")` | そのレイアウトの下の全部の画面。ブラウザの Client Cache も消す | **使う** |
| `revalidateTag` / `updateTag` | `use cache` に付けたタグ | 使わない（タグを付けたキャッシュがない） |

`revalidatePath("/(authed)/projects/[projectId]", "layout")` は、どのプロジェクトのものでも、一覧・詳細・編集をまとめて古いことにする（ルートグループ込みのパターンで書く。`node_modules/next/dist/docs/app/api-reference/functions/revalidatePath.md`）。

Server Action の中で呼ぶと、Next.js は **action の結果と、描き直した今の画面（RSC Payload）を 1 回の応答で返す**（Server Actions のガイド「A single response carries data and UI」）。ステータスを変えたら、同じ往復で新しい詳細が届く。

### 新規・編集の画面に `loading.tsx` が要った

`tasks/new/` と `tasks/[taskId]/edit/` に `loading.tsx` を置いた。ないと開発中に「Next.js encountered uncached data during prerendering or a navigation（Suspense の外で fetch している）」のエラーが出た。一覧（`projects/[projectId]/loading.tsx` の下）から新規の画面への遷移では、一覧の `loading.tsx` はもう中身を出している境界なので fallback に戻らず、新しい画面を待つ間に出すものがない。遷移先ごとに境界が要る（`cacheComponents: true` のとき）。

## TanStack Start

### TanStack Query を入れた（`useMutation` のためだけ）

07 章では入れなかった `@tanstack/react-query` を、この章で入れた。公式ドキュメントで確かめたこと:

- TanStack Router の「Data Mutations」のガイド: **「TanStack Router は loader の結果をキャッシュするが、ミューテーションや送信の状態は持たない」**。送信の状態は TanStack Query・SWR などのミューテーションを持てるライブラリに任せ、書いた後に `router.invalidate()` で loader の結果を無効にする
- TanStack Start の「TanStack Query」のガイド: Query と一緒に使うのは「ルートをまたいだクエリのキャッシュ、バックグラウンドの更新、**ミューテーションによる無効化** が要るとき」。そして **「データの本当の持ち主を無効にする」**（`queryClient.invalidateQueries` は Query のデータ、`router.invalidate()` は Router の loader のデータ）

このアプリで読むデータの持ち主は Router の loader のまま（07 章の判断を変えない）。Query には **送信の状態（送信中・結果・送った値）だけ** を持たせ、書いた後は `router.invalidate()` で Router の loader を読み直す。

- クエリ（`useQuery`）は使わないので、SSR でクエリを受け渡す `@tanstack/react-router-ssr-query` は入れていない
- `QueryClient` は **`getRouter` の中で作る**（同じガイド。サーバーではリクエストごとにルーターが作られるので、モジュールの上で作ると別の人の状態と混ざる）。ルーターの `Wrap` で `QueryClientProvider` を渡す

```tsx
// apps/tanstack/src/router.tsx
export function getRouter() {
  const queryClient = new QueryClient()
  return createTanStackRouter({
    routeTree,
    Wrap: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
    // ...
  })
}
```

Query を入れずに `useState` で送信中と結果を持つこともできる（#6 のログインのフォームはそうしている）。入れたのは、issue の見どころが `useMutation` であることと、「送った値を楽観的に出す」「読み直しが終わるまで送信中にしておく」を Query の決まった形（下）で書けるから。

### サーバー関数（POST）: 失敗は値で返す

```ts
// apps/tanstack/src/server/tasks.ts（抜粋）
export const createTask = createServerFn({ method: 'POST' })
  .validator((data: { projectId: number; values: TaskValues }) => ({
    projectId: checkId(data.projectId),
    values: toTaskValues(data.values),   // RPC として誰からでも呼べるので、形もここで揃える
  }))
  .handler(async ({ data }): Promise<SaveResult<Saved>> => {
    const res = await client().api.projects[':projectId'].tasks.$post({ ... })
    if (res.status !== 201) return failure(res)   // 401 は redirect を投げ、422 などは { ok: false, ... }
    const task = await res.json()
    return { ok: true, value: { id: task.id, projectId: task.projectId } }
  })
```

- 07 章の読む側と同じく、Cookie を転送し、ブラウザの `Origin` も API に渡す
- 401 は `redirect({ to: '/login' })` を投げる。`useServerFn` で包んで呼ぶと、redirect は自動で遷移になる（その呼び出しは `undefined` を返す）

### 作成・編集のフォーム: `useMutation` と `clearCache`

```tsx
// apps/tanstack/src/components/TaskForm.tsx（抜粋）
const mutation = useMutation({
  mutationFn: save,                    // useServerFn(createTask) を呼ぶ関数
  onSuccess: async (result) => {
    if (!result?.ok) return            // 422 などはフォームに出す
    router.clearCache()
    await router.navigate({ to: '/projects/$projectId/tasks/$taskId', params: { ... } })
  },
})
<form method="post" onSubmit={(event) => {
  event.preventDefault()
  if (sending.current) return
  sending.current = true
  mutation.mutate(toTaskValues(new FormData(event.currentTarget)))
}}>
```

- **`invalidate()` でなく `clearCache()` にした理由**: 編集の画面には詳細の画面から来るので、詳細の loader の結果がルーターのキャッシュに残っている。`router.invalidate()` はそれに「古い」の印を付けるだけで、詳細に移ると **古い結果を出したまま裏で読み直す**（07 章の stale-while-revalidate）。実際に `invalidate()` で試すと、保存した後に **直す前のタイトルが約 1 秒** 出てから新しいタイトルに替わった。`clearCache()` で捨てておくと、詳細は読み込み中（`pendingComponent`）を出してから新しいタイトルを出す
- **二重送信**: ボタンは `mutation.isPending` で押せなくするが、`isPending` が変わるのは次の描画。最初は `isPending` だけで止めていて、「作成」を続けて 2 回押し Enter も押すと **3 件作られた**。`useRef` の旗で同期的に止めて 1 件になった
- JS なしでは送れない（`onSubmit` で止めてサーバー関数を呼ぶ形。下の「JS を切ると」）

### ステータス・コメント: `mutation.variables` で先に見せる

TanStack Query の楽観的更新には「キャッシュを書き換える」形と「**UI で見せる**」形がある（Optimistic Updates のガイド）。データの持ち主は Router の loader で Query のキャッシュにはないので、UI の形を使う。送信中は `mutation.variables`（送った値）を出す。

```tsx
// apps/tanstack/src/components/TaskStatusControl.tsx（抜粋）
const mutation = useMutation({
  mutationFn: (next: TaskStatus) => changeStatusFn({ data: { taskId, status: next } }),
  onSettled: async () => {
    router.clearCache()                          // 一覧など、キャッシュにある別の画面の古い結果を捨てる
    await router.invalidate({ sync: true })      // 今の画面の loader を読み直し、終わるまで待つ
    sending.current = false
  },
})
const shown = mutation.isPending ? mutation.variables : status
```

- **`onSettled` で読み直しの Promise を返す（await する）のが要点**。返さないと、送信が終わった時点で `isPending` が false になり、loader の新しい値が届くまでの間 **古い status に一度戻って見える**（ガイドの「return the Promise from the query invalidation so that the mutation stays in pending state until the refetch is finished」を、Router の `invalidate({ sync: true })` に当てはめた）
- `invalidate()` の既定は「古い結果を出したまま裏で読み直す」。`{ sync: true }` で読み直しの終わりまで待つ（Data Mutations のガイド）
- 失敗したら `isPending` が false になり、`status`（loader の古い値）に戻る。Next.js の `useOptimistic` と同じく、戻す値を覚えなくてよい
- 送信中はボタンを全部押せなくした。Next.js と違い、サーバー関数の呼び出しは並んで走るので、続けて押すと 2 つの PATCH の着く順番で結果が変わりうる

## React Router

### 作成・編集: `<Form method="post">` と action

React Router の action は、loader と同じく `Request` を受けるただの関数。`<Form method="post">` は同じ URL のルートの action に送る。

```tsx
// apps/react-router/app/routes/task-new.tsx（抜粋）
export async function action({ request, params }: Route.ActionArgs) {
  const projectId = parseId(params.projectId);
  const values = toTaskValues(await request.formData());
  const res = await mutationClient(request).api.projects[":projectId"].tasks.$post({ ... });
  if (res.status !== 201) return actionFailure(request, res, values);   // data({ ... }, { status: 422 })
  const task = await res.json();
  return redirect(`/projects/${projectId}/tasks/${task.id}`);
}

export default function NewTask({ actionData }: Route.ComponentProps) {
  return <TaskForm members={members} failure={actionData} cancelTo={...} />;
}
```

- 成功したら `redirect`。**action の後、React Router は自動で loader を動かし直す**（再検証）。redirect 先の詳細も、親のプロジェクトのヘッダーも新しい値で描かれる。キャッシュがない（07 章）ので、「どれを捨てるか」を考えなくてよい
- 失敗は `data({ ok: false, message, fieldErrors, values }, { status: 422 })` で返し、コンポーネントの `actionData` で受ける。**2xx 以外を返すと再検証しない**（同梱の `docs/how-to/form-validation.md`: 「only 2xx status codes trigger page data revalidation」）。入力のエラーで一覧を読み直す必要はない
- 送信中は `useNavigation()` の `formMethod` が `"POST"`。ボタンを押せなくする
- `<Form>` は JS が動いていれば `fetch` で送り、JS なしならブラウザの普通の POST になる。JS なしで失敗したときはページ全体がサーバーで描き直されるので、送った値（`values`）を `defaultValue` に戻す

### ステータス・コメント: `useFetcher`

同梱の `docs/explanation/form-vs-fetcher.md` は、**URL を変えたいなら `<Form>`、変えたくないなら `useFetcher`** と分ける。ステータスとコメントはその場で変わるので fetcher。

```tsx
// apps/react-router/app/components/task-status-control.tsx（抜粋）
const fetcher = useFetcher<FormFailure | { ok: true }>();
const sending = fetcher.formData?.get("status");
const shown = taskStatuses.find((value) => value === sending) ?? status;
<fetcher.Form method="post">
  <input type="hidden" name="intent" value="status" />
  {taskStatuses.map((value) => <button name="status" value={value} disabled={value === shown || busy}>…)}
</fetcher.Form>
```

- 楽観的更新は **`fetcher.formData`**（送っているフォームの中身）を出すだけ（同梱の `docs/how-to/fetchers.md`「Optimistic UI」）。`formData` は action と、その後の loader の読み直しが終わるまで残るので、TanStack の `onSettled` で await するようなことを書かなくても、古い値に一度戻ることはない
- 詳細のページには 2 つのフォームがあるので、`intent` の hidden で action の中を分ける
- コメントの入力は、`fetcher.state` が `"submitting"` になったら `reset()` する。`fetcher.Form` の `onSubmit` で空にすると、送る中身まで空になる
- 同じ fetcher で続けて送ると、前の送信は（サーバーでは動いたまま）取り消されるので、送信中はボタンを押せなくした

## 422 をフォームに出す

3 つとも、API の 422 の `issues` を `path` で入力欄に振り分ける関数を、アプリごとに置いた（`lib/task-form.ts`。共通化しない約束なので 3 つある）。

```ts
export function toFieldErrors(issues: Issue[] = []) {
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path);
    if (field) fieldErrors[field] ??= issue.message;   // title・assigneeId など
    else others.push(issue.message);                  // tagIds.0 など、入力欄にないもの
  }
}
```

- 入力欄には `aria-invalid` と `aria-describedby` を付け、エラーの文を `<label>` の外に出す（中に入れると入力欄の名前が「タイトル Too small: …」になる）
- `required` を付けているので、空のタイトルはブラウザが止める。**空白だけのタイトル**（API の `trim().min(1)`）が 422 になる。ブラウザではこれで 3 つとも確かめた（エラーの文が出て、本文の入力は残る）。メンバーでない担当者（`invalid_reference`）は画面の選択肢では選べないので、単体テストだけ
- **メッセージは API（Zod）のまま**。`validation_failed` の `message` は英語（`Too small: expected string to have >=1 characters`）、`invalid_reference` は日本語。日本語にするなら API 側で Zod のロケールを設定するのが筋で、この PR（React の 3 アプリ）では触っていない

## JS を切ると（プログレッシブエンハンスメント）

Playwright の Chromium で `javaScriptEnabled: false` にして確かめた（ログインは JS ありで済ませ、Cookie だけを渡した）。

| | 作成・編集 | 422 の表示と入力の保持 | ステータス | コメント |
| --- | --- | --- | --- | --- |
| Next.js | POST は動く（303 で詳細へ）。ただしブラウザでは画面が見えない（下） | 動く（POST の応答の HTML に入っている） | JS が要る | JS が要る |
| TanStack Start | JS が要る | JS が要る | JS が要る | JS が要る |
| React Router | 動く | 動く | 動く（URL はそのまま） | 動く |

- **Next.js の前提**: 07 章で書いた通り、`loading.tsx` の下のページは **JS なしでは中身が見えない**（ストリーミングで後から届いた中身を差し込むのが JS のため。HTML には `hidden` で入っている）。新規・編集の画面も `loading.tsx` の下なので、JS なしのブラウザではフォームが見えず、押せない。そこで HTML の中のフォーム（`<form action="" method="POST" encType="multipart/form-data">` と hidden の `$ACTION_REF_…`・`$ACTION_KEY`）から、ブラウザが送るのと同じ multipart の POST を組み立てて送った。作成・編集は 303 で詳細へ、422 は 200 でエラーの文と送った値が入った HTML が返った。**Server Action を `useActionState` にそのまま渡したフォームは、JS なしでも送れる**
- Next.js のステータスとコメントは、`useOptimistic` のためにクライアントの関数を `action` に渡している。React はこれを `action="javascript:throw new Error('React form unexpectedly submitted.')"` として描くので、JS なしでは送れない。楽観的更新と JS なしの両立は、この形（公式ガイドの形）ではできない。`useFormStatus()` の `data`（送信中の FormData）で送信中のコメントを出す形なら Server Action をそのまま渡せるはずだが、試していない
- TanStack Start は、フォームを `onSubmit` で止めてサーバー関数を呼ぶ形（#6 のログインと同じ）。JS なしで送ると、そのページの URL に POST するだけで、ページが描き直されて入力が消える（`method="post"` にしてあるのは、JS が動く前に押されたとき入力が URL に載らないようにするため）。サーバー関数には `.url` があり「HTML のフォームから JS なしで使える」と公式ドキュメントにあるが、成功時の redirect（303 にする）と失敗時にエラーをページに戻す仕組みを自分で作ることになるので、この PR ではやっていない
- React Router は全部動く。`<Form>` も `fetcher.Form` も、JS なしでは普通の `<form method="post">` になり、action → loader の順にサーバーで動いてページが返る。fetcher のフォームの失敗は `fetcher.data` ではなくページの `actionData` に入るので、それもフォームに渡している（ブラウザで確かめたのは成功だけ。失敗は単体テストまで）
- 二重送信の防止（ボタンを押せなくする）は、どれも **JS が動いてから** 効く。JS なし・JS が動く前は、ブラウザの二度押しを止められない

## 違いと理由

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| 送り先 | Server Action（`"use server"` の関数） | サーバー関数（`createServerFn`、POST の RPC） | ルートの action |
| 送信の状態 | `useActionState` の `pending` | `useMutation` の `isPending`（TanStack Query） | `useNavigation()`・`fetcher.state` |
| 失敗の受け取り | `useActionState` の state | `mutation.data`（値で返す） | `actionData`・`fetcher.data`（422 のまま） |
| 楽観的更新 | `useOptimistic`（transition の間だけの値） | `mutation.variables`（送った値） | `fetcher.formData`（送っている FormData） |
| 書いた後 | `revalidatePath`（今の画面は同じ応答で描き直し、Client Cache を消す） | `router.clearCache()` + `router.invalidate({ sync: true })` を自分で呼ぶ | 何もしない（action の後に自動で loader が動く） |
| 移る | Server Action の中で `redirect` | `onSuccess` で `router.navigate` | action が `redirect` を返す |
| 続けて押したとき | 1 つずつ順番に送る | 並んで走る（押せなくした） | 前の送信を取り消す（押せなくした） |
| JS なし | 作成・編集は動く（画面は見えない） | 動かない | 全部動く |

- **「書いた後に読み直す」の中身は、読んだ結果がどこにあるか（07 章）で決まる**。React Router はキャッシュを持たないので、action の後に今の画面の loader を全部動かせば済む（自動）。Next.js はサーバーで描き直すので、`revalidatePath` で「どの画面が古いか」をサーバーに伝え、ついでに今の画面を描き直してもらう。TanStack Start はブラウザのルーターが loader の結果を持っているので、**捨てるのも読み直すのもブラウザのコードで書く**。そこを間違えると、古い結果が一瞬出る（`invalidate()` で試した 1 秒）
- **楽観的更新の「元に戻す」は、3 つとも書いていない**。仮の値は「送信中の間だけ」使うものとして持ち（transition・`isPending`・`formData`）、送信が終われば本物（props・loader の値）に戻る。成功していれば本物はもう新しい値。違いは「送信中」がいつ終わるか: Next.js は Server Action の応答（描き直した画面を含む）が届いたとき、React Router は action の後の loader の読み直しが終わったとき（自動）、TanStack は `onSettled` が返した Promise が終わったとき（自分で await を書く）
- **JS なしで動くかは、フォームの送り先が URL かどうか**。React Router の action はルートの URL への POST なので、ブラウザの `<form>` そのまま。Next.js の Server Action も、React が hidden の項目を足して「このページへの POST」にしてくれる（クライアントの関数を挟むと失う）。TanStack Start のサーバー関数は RPC で、画面はブラウザのルーターが描く前提なので、JS なしの面倒は見ない
- **Go で言うと**: React Router の action は `http.HandleFunc` で POST を受けて `http.Redirect(w, r, url, 303)` する素朴な形に一番近い。Next.js の Server Action は、そのハンドラを「関数呼び出し」に見せかけて、応答に描き直した画面を同梱する。TanStack のサーバー関数は JSON の RPC エンドポイントで、画面の更新はクライアントの仕事

## 確かめた数字

API を `API_DELAY_MS=1000`（すべての API を 1 秒遅らせる）で立て、Playwright の Chromium で 100ms ごとに画面を記録した（押した瞬間を 0）。

| 操作 | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| ステータスを押してから仮の値が出るまで | 最初の記録（〜1ms）で出ていた | 約 100ms | 約 100ms |
| ステータスの送信中（ボタンが押せない間） | 押せる（今の値以外） | 約 3.1 秒 | 約 4.1 秒 |
| コメントの送信中のものが出るまで → 一覧に入るまで | 〜1ms → 3.1 秒 | 約 100ms → 3.1 秒 | 約 100ms → 4.1 秒 |
| 編集の「保存」→ 新しいタイトルが出るまで | 2.5 秒（2.2 秒まで編集の画面のまま「保存中…」） | 3.1 秒（1 秒で URL が変わり、2.1 秒から読み込み中） | 4.2 秒（間は編集の画面のまま「保存中…」） |
| 同上、TanStack で `clearCache` の代わりに `invalidate()` | | 2.0 秒で **直す前のタイトル** → 3.1 秒で新しいタイトル | |
| ステータスを変えて「タスクの一覧へ」→ 一覧の行 | 2.2 秒で新しいステータス（古い値は出ない） | 2.1 秒で新しいステータス（古い値は出ない） | 2.1 秒で新しいステータス（古い値は出ない） |
| 「作成」を 2 回押して Enter（作られた件数） | 1 件 | 1 件（`isPending` だけで止めていたときは 3 件） | 1 件 |

- **Next.js** は押した直後の記録で仮の値が出ていた（ガイドの「updates the UI on the current frame」の通り）。TanStack と React Router は、押した直後の記録ではまだ古い値で、次の記録（約 100ms 後）で出ていた。100ms ごとの記録なので実際はそれより短い。どこで遅れているかまでは確かめていない
- **React Router** は 1 回の送信で API の待ちが 4 回分ある（内訳は数字からの見立て）: action の `.data` リクエストの中で middleware の `get-session`（1 秒）→ PATCH（1 秒）、その後の再検証の `.data` で middleware（1 秒）→ loader（1 秒）。ログインの確かめが毎回直列に入るのは 06・07 章と同じウォーターフォール
- **TanStack** は、サーバー関数（PATCH 1 秒）→ `invalidate` の読み直し（`beforeLoad` の `get-session` 1 秒 → loader 1 秒）で 3 秒
- **Next.js** は、Server Action の中で PATCH（1 秒）→ redirect 先の画面をサーバーで描く（ログインの確かめとタスクの取得が並んで 1 秒）で 2 秒あまり。ステータスとコメントでは、描き直した今の画面が action と同じ応答で届く

## テスト

- **入力を API の本文にする関数**: 知らない選択肢を送らない、空の期限・担当者を `null` にする、422 の `issues` を入力欄に振り分ける（[next](../apps/next/lib/task-form.test.ts)・[tanstack](../apps/tanstack/src/lib/task-form.test.ts)）
- **Next.js の Server Action**（[task-actions.test.ts](../apps/next/app/(authed)/projects/[projectId]/task-actions.test.ts)）: `next/headers`・`next/navigation`・`next/cache` を `vi.mock` で差し替えて関数として呼ぶ。Cookie と Origin を付けて POST・`revalidatePath` を呼んでから詳細へ redirect・422 で送った値を返す・401 でログイン画面へ・bind した ID が不正なら API を呼ばない
- **TanStack のサーバー関数**（[tasks.test.ts](../apps/tanstack/src/server/tasks.test.ts)）: 07 章と同じく `createServerFn` を「validator → handler を呼ぶだけ」に差し替える。422 を値で返す・401 で redirect を投げる・知らないステータスと不正な ID は API を呼ぶ前に止める
- **React Router の action**（[mutations.test.ts](../apps/react-router/app/routes/mutations.test.ts)）: FormData の `Request` を作って action をそのまま呼ぶ。成功は 302 で詳細へ・422 は `data()` の status 422 と送った値・`intent` で分ける・知らない `intent` は 400
- **部品**: タスクの詳細に編集へのリンクと、ステータスの欄に差し込んだ部品が出る（Next.js・TanStack）
- フォームの操作（楽観的更新・二重送信・JS なし）は単体テストにせず、上の通り Playwright で確かめた（E2E は #16）

## 読むファイル

- Next.js
  - [app/(authed)/projects/[projectId]/task-actions.ts](../apps/next/app/(authed)/projects/[projectId]/task-actions.ts)（Server Actions）
  - [app/(authed)/projects/[projectId]/task-form.tsx](../apps/next/app/(authed)/projects/[projectId]/task-form.tsx)（`useActionState`）
  - [app/(authed)/projects/[projectId]/tasks/[taskId]/task-status.tsx](../apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/task-status.tsx)・[comment-form.tsx](../apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/comment-form.tsx)（`useOptimistic`）
  - [app/(authed)/projects/[projectId]/tasks/new/page.tsx](../apps/next/app/(authed)/projects/[projectId]/tasks/new/page.tsx)・[tasks/[taskId]/edit/page.tsx](../apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/edit/page.tsx)
  - [lib/task-form.ts](../apps/next/lib/task-form.ts)
- TanStack Start
  - [src/router.tsx](../apps/tanstack/src/router.tsx)（`QueryClient`）
  - [src/server/tasks.ts](../apps/tanstack/src/server/tasks.ts)（サーバー関数）
  - [src/components/TaskForm.tsx](../apps/tanstack/src/components/TaskForm.tsx)・[TaskStatusControl.tsx](../apps/tanstack/src/components/TaskStatusControl.tsx)・[CommentForm.tsx](../apps/tanstack/src/components/CommentForm.tsx)（`useMutation`）
  - [src/routes/_authed/projects/$projectId/tasks/new.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/tasks/new.tsx)・[$taskId_.edit.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/tasks/$taskId_.edit.tsx)
  - [src/lib/task-form.ts](../apps/tanstack/src/lib/task-form.ts)
- React Router
  - [app/routes/task-new.tsx](../apps/react-router/app/routes/task-new.tsx)・[task-edit.tsx](../apps/react-router/app/routes/task-edit.tsx)・[task.tsx](../apps/react-router/app/routes/task.tsx)（action）
  - [app/components/task-form.tsx](../apps/react-router/app/components/task-form.tsx)（`<Form>`）・[task-status-control.tsx](../apps/react-router/app/components/task-status-control.tsx)・[comment-form.tsx](../apps/react-router/app/components/comment-form.tsx)（`useFetcher`）
  - [app/lib/tasks.server.ts](../apps/react-router/app/lib/tasks.server.ts)・[app/lib/task-form.ts](../apps/react-router/app/lib/task-form.ts)
