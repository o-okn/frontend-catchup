# 08. フォームとミューテーション・楽観的更新

Next.js・TanStack Start・React Router・Nuxt・SolidStart・SvelteKit・Angular の 7 つで、データを書く操作を作る。読むほう（データ取得とキャッシュ）は [07 章](07-data-fetching.md)、画面の木は [06 章](06-routing-and-layout.md)、Cookie と Origin は [02 章](02-auth-and-cookies.md)・[05 章](05-login.md)。

## やりたいこと

データを **書く** 操作を 4 つ作る。

| 操作 | 画面 | 使う API | 終わったら |
| --- | --- | --- | --- |
| タスクの作成 | `/projects/:projectId/tasks/new` | `POST /api/projects/:projectId/tasks` | 作ったタスクの詳細へ |
| タスクの編集 | `/projects/:projectId/tasks/:taskId/edit` | `PATCH /api/tasks/:taskId` | タスクの詳細へ |
| ステータスの変更 | タスクの詳細（3 つのボタン） | `PATCH /api/tasks/:taskId`（`{ status }` だけ） | その場で変わる |
| コメントの投稿 | タスクの詳細（一覧の下のフォーム） | `POST /api/tasks/:taskId/comments` | その場で一覧に増える |

作成と編集は「別の画面に移る」、ステータスとコメントは「URL を変えずにその場で変わる」。この違いで道具が分かれる（React Router の `<Form>` と `useFetcher` がわかりやすい）。画面の文言（「タスクを作る」「編集」「作成」「保存」「保存中…」「完了にする」「投稿」など）と、エラーの出し方は 7 つで揃えた（E2E で同じシナリオを流すため）。タグの編集は作っていない（編集で `tagIds` を送らないので、タグはそのまま残る）。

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

フレームワークは、1〜4 を **「送信中の状態を持つ仕組み」と「書いた後に読み直す仕組み」** で肩代わりする。違うのは、読んだ結果がどこにあるか（07 章。それによって「読み直す」の中身が変わる）と、**フォームの送り先がどこか**（アプリのサーバーの URL か、RPC か、API そのものか）。7 つはここで大きく分かれる。

| | 送り先 | 送信の状態を持つのは |
| --- | --- | --- |
| Next.js | Server Action（`"use server"` の関数。ページへの POST にもなる） | React（`useActionState`・`useOptimistic`） |
| TanStack Start | サーバー関数（`createServerFn`、POST の RPC） | TanStack Query（`useMutation`） |
| React Router | ルートの action（ページの URL への POST） | ルーター（`useNavigation()`・`useFetcher`） |
| Nuxt | 自分のサーバールート（`$fetch`） | 自分（`ref`） |
| SolidStart | サーバー関数（`action`。URL への POST にもなる） | ルーター（`useSubmission`） |
| SvelteKit | ページの URL（form actions） | 自分（`use:enhance` のコールバックで `$state`） |
| Angular | API そのもの（ブラウザの `HttpClient`） | Signal Forms（`submitting()`）と自分（`signal`） |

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

## Nuxt

### 書くのも自分のサーバールート経由: `$fetch`

読むほう（05〜07 章）と同じく、ブラウザは API を直接呼ばず、自分のサーバールート（Nitro）を呼ぶ。書く操作のためにサーバールートを 3 つ足した。ファイル名の `.post`・`.patch` が HTTP メソッドになる。

| サーバールート | API |
| --- | --- |
| [server/api/projects/[projectId]/tasks.post.ts](<../apps/nuxt/server/api/projects/[projectId]/tasks.post.ts>) | `POST /api/projects/:projectId/tasks` |
| [server/api/tasks/[taskId].patch.ts](<../apps/nuxt/server/api/tasks/[taskId].patch.ts>) | `PATCH /api/tasks/:taskId`（編集と、`{ status }` だけのステータスの変更） |
| [server/api/tasks/[taskId]/comments.post.ts](<../apps/nuxt/server/api/tasks/[taskId]/comments.post.ts>) | `POST /api/tasks/:taskId/comments` |

```ts
// apps/nuxt/server/api/projects/[projectId]/tasks.post.ts
export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, 'projectId') ?? ''
  const values = toTaskValues(await readBody(event))   // 誰からでも呼べるので、形を確かめ直す
  const res = await mutationClient(event).api.projects[':projectId'].tasks.$post({
    param: { projectId },
    json: toTaskJson(values),
  })
  if (res.status !== 201) return await formFailure(event, res)   // 422 などは同じステータスで FormFailure を返す
  const task = await res.json()
  setResponseStatus(event, 201)
  return { ok: true as const, id: task.id, projectId: task.projectId }
})
```

- `mutationClient` は読む側の `apiClient` に、ブラウザが付けてきた `Origin` を足したもの（[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)）。ブラウザは同じオリジンへの `fetch` でも POST・PATCH には `Origin` を付けるので、それを API に渡し、知らない Origin からの変更は API にも断らせる（curl で `Origin: http://evil.example.com` を付けて PATCH すると、API が 403 を返した）
- 失敗は `setResponseStatus(event, 422)` で **ステータスはそのまま、本文はフォームに出す形**（`{ ok: false, message, fieldErrors }`）で返す。401 だけは `createError` で 401 を投げ、ページがログイン画面へ移す
- 入力を API の本文にする関数（`toTaskValues`・`toTaskJson`・`toFormFailure`）は [shared/utils/task-form.ts](../apps/nuxt/shared/utils/task-form.ts) に置いた。Nuxt 4 の `shared/` はページ（`app/`）とサーバールート（`server/`）の両方で自動 import される（07 章の `task-query.ts` と同じ）

ページからは `$fetch`（ofetch）で呼ぶ。`$fetch` は 4xx・5xx で例外（`FetchError`）を投げ、サーバールートが返した本文は `error.data` に入る。

### 作成・編集のフォーム: `v-model` と `$fetch`

```vue
<!-- apps/nuxt/app/components/TaskForm.vue（抜粋） -->
<script setup lang="ts">
const values = reactive<TaskValues>({ title: props.task?.title ?? '', /* ... */ })
const pending = ref(false)
const failure = ref<FormFailure | null>(null)

const submit = async () => {
  if (pending.value) return          // ref の書き換えは同期なので、描き直す前の 2 回目もここで止まる
  pending.value = true
  failure.value = null
  try {
    if (props.task) {
      await $fetch(`/api/tasks/${props.task.id}`, { method: 'PATCH', body: values })
      await refreshNuxtData(taskKey(props.task.id))   // 下の「同じ key」を参照
    } else { /* POST して id を受け取る */ }
    await navigateTo(`/projects/${props.projectId}/tasks/${taskId}`)
  } catch (error) {
    pending.value = false
    failure.value = toFailure(error, '保存できませんでした')   // error.data（FormFailure）
  }
}
</script>

<template>
  <form method="post" @submit.prevent="submit">
    <input v-model="values.title" name="title" required v-bind="invalid('title')">
    <span v-if="fieldError('title')" id="title-error">{{ fieldError('title') }}</span>
    <button type="submit" :disabled="pending">{{ pending ? '保存中…' : task ? '保存' : '作成' }}</button>
  </form>
</template>
```

- 入力は `v-model` で `reactive` に持つ。**失敗しても値はそのまま残る**。React（Next.js・React Router）は action の後にフォームを初期値に戻すので送った値を `defaultValue` に戻し直していたが、Vue のフォームは「状態から描く」だけで、送信がフォームを消すことはない
- 二重送信: `pending` は `ref` で、書き換えはその場で効く（描き直しは次のティックでも、`if (pending.value) return` は同期で止まる）。描き直す前に同期で 3 回送っても（`click()`・`click()`・`requestSubmit()`）、POST は 1 回だった。TanStack Start で `isPending` だけでは止められず `useRef` を足したのと違い、Vue のリアクティブな値はそのまま「今の値」を読める
- 成功したら `navigateTo` で詳細へ。移り終わるまで「保存中…」のまま
- `<form method="post">` は、JS が動く前に押されたとき入力が URL に載らないようにするため（TanStack Start と同じ）。JS なしでは送れない（下の「JS を切ると」）

### 書いた後: `useFetch` は開くたびに取り直す。ただし同じ key の画面の間は別

07 章の通り、Nuxt の `useFetch` は **ページを開くたびに取り直す**（`getCachedData` の既定はハイドレーションのときだけ payload を使う）。画面から消えたデータ（`_deps` が 0 になったもの）は捨てられる（`purgeCachedData`）。だから「作成した後に詳細・一覧へ移る」には、何かを無効にする必要がない。移った先の `useFetch` が新しい値を取る。

ただし、**同じ key のデータを使う 2 つの画面の間を移るとき** は取り直さない。編集のページは詳細のページと同じ key（`taskKey(id)` = `task:3`）でタスクを読んでいる。編集から詳細に移るとき、詳細の `useFetch` が作られる時点で、まだ画面にある編集のページがその key のデータを「取得済み（`status: 'success'`）」で持っているので、`useAsyncData` は取り直さない（`node_modules/nuxt/dist/app/composables/asyncData.js` の `else if (opts.immediate && asyncData.status.value !== "success") initialFetch()`）。最初はこれで、**保存した後の詳細に直す前のタイトルが出た**（再読み込みすると新しい）。

そこで、保存の後、移る前に `refreshNuxtData(taskKey(id))` で取り直す。取り直した値は同じ key の詳細でそのまま使われるので、API のタスクの取得は 1 回で済む。`clearNuxtData` で捨てる手もあるが、捨てると編集のページの `task` も空になり、移るまでの間にフォームが消える。

| 関数 | 何をするか | このアプリで |
| --- | --- | --- |
| `refresh()`（`useFetch` の戻り値） | その `useFetch` だけを取り直す | 使わない（ステータス・コメントは別の部品から取り直すため、key で指す） |
| `refreshNuxtData(key)` | その key の `useAsyncData`・`useFetch` を取り直す（`key` を省くと画面にある全部） | **使う**: 編集の保存の後（`taskKey`）、ステータス（`taskKey`）、コメント（`commentsKey`） |
| `clearNuxtData(key)` | その key のデータを捨てる（次に使われたときに取る） | 使わない（今の画面の値も消える） |

key はページの `useFetch` に明示的に付けた（[app/utils/project-key.ts](../apps/nuxt/app/utils/project-key.ts)）。key を付けないと URL などから自動で作られ、別の部品から `refreshNuxtData` で指せない。

### ステータス: 送った値を `ref` に持つ

```ts
// apps/nuxt/app/components/TaskStatusControl.vue（抜粋）
const sending = ref<TaskStatus | null>(null)
const shown = computed(() => sending.value ?? props.status)

const change = async (next: TaskStatus) => {
  if (sending.value) return
  sending.value = next                                   // すぐに効く
  try {
    await $fetch(`/api/tasks/${props.taskId}`, { method: 'PATCH', body: { status: next } })
    await refreshNuxtData(taskKey(props.taskId))         // 取り直しが終わるまで sending を残す
  } catch (e) {
    error.value = toFailure(e, '保存できませんでした').message
  } finally {
    sending.value = null                                 // 失敗なら props.status（古い値）に戻る
  }
}
```

- React の 3 つ（`useOptimistic`・`mutation.variables`・`fetcher.formData`）と同じく、「送っている間だけの値」を持ち、終われば本物（`props.status`）に戻す。戻す値を覚えなくてよい
- `refreshNuxtData` を await してから `sending` を消すのが要点。先に消すと、取り直しが終わるまでの間、古い status に一度戻って見える（TanStack の `onSettled` で await するのと同じ理由）
- 送っている間は全部のボタンを押せない（`$fetch` は並んで走るので、2 つの PATCH の着く順番で結果が変わりうる）
- ボタンは `type="button"` の `@click`。フォームにしていないので、JS なしでは何も起きない

### コメント: 送信中の本文を `ref` に持つ

[app/components/CommentForm.vue](../apps/nuxt/app/components/CommentForm.vue) は、送ったら入力欄を空にし、送った本文を `sending` に入れて一覧の下に薄く出す（`aria-label="送信中のコメント"`）。成功したら `refreshNuxtData(commentsKey(taskId))` を await してから消すので、確定したコメントが一覧に入るのと入れ替わりに消える。失敗したら `body.value = text` で打った文を戻す（`v-model` なので代入するだけ。React の `defaultValue` と `key` の工夫は要らない）。

詳細のページのコメントは `lazy` の `useFetch`（06 章）で、最初は「読み込み中…」を `status === 'pending'` で出していた。そのままだと `refreshNuxtData` で取り直す間も `pending` になり、**一覧が「読み込み中…」に置き換わった**。`!comments && status === 'pending'`（まだデータがないときだけ）に直した。取り直しの間、`data` は前の値のまま残る。

## SolidStart

### action: フォームの送り先が「サーバー関数への POST」

Solid Router の `action(fn, name)` は、書き込みの関数を「フォームの送り先にできるもの」にする。中身を `"use server"` にすると SolidStart のサーバー関数になり、ブラウザに届くのは関数の中身ではなく `/_server?id=…` という URL だけ。`<form action={createTask} method="post">` の `action` 属性にはその URL が入る（`@solidjs/router` 1.0.3 の README「action」、`dist/data/action.js`）。

```ts
// apps/solid/src/lib/tasks.ts
export const createTask = action(async (formData: FormData) => {
  "use server";
  return await saveNewTask(formData);
}, "createTask");
```

```ts
// apps/solid/src/lib/server/tasks.ts（抜粋）
export async function saveNewTask(input: FormInput) {
  const projectId = parseFormId(input, "projectId");     // hidden の入力。誰でも作れるので確かめ直す
  const values = toTaskValues(input);
  if (!projectId) return badRequest(values);
  const res = await client().api.projects[":projectId"].tasks.$post({ ... json: toTaskJson(values) });
  if (res.status !== 201) return failure(res, values);   // 422 などは値で返す
  const task = await res.json();
  throw redirect(`/projects/${projectId}/tasks/${task.id}`);
}
```

- 07 章までの `query` と同じく、Cookie を API に転送し、書くときだけブラウザが付けた `Origin` も渡す（知らない Origin からの変更は API にも断らせる）。SolidStart 自身も、サーバー関数への `Sec-Fetch-Site: cross-site`（なければ `Origin` と Host の比較）を 403 で断る（`@solidjs/start` 2.2.5 の `dist/fns/handler.js`）
- 中身を `lib/server/tasks.ts` の普通の関数にしたのは、単体テストのため（`action` で包んだ関数は、ルーターの外から直接呼ぶと開発時に例外になる）。ログインの `lib/auth.ts` → `lib/server/session.ts` と同じ分け方
- **ID は `.with()` ではなく hidden の入力で送る**。README には `action.with(id)` で引数を足す書き方もあるが、`.with` の引数は送り先の URL（`?args=…`）に付く。JS なしで失敗して戻ったときの「送信」（下）は URL で action と照合されるので、`.with` を使うと照合から外れて、エラーも送った値も出せなくなる（`dist/data/action.js` の `useSubmissions` は `s.url === fn.base` で比べる）
- フォームは enctype を付けていないので、ルーターが action に渡すのは `FormData` ではなく `URLSearchParams`（`dist/data/events.js`）。JS なしで戻ったときは `Map`。3 つとも `get(name)` で読めるので、読む関数はそれだけを使う

### 送信中・失敗・入力の保持: `useSubmission`

`useSubmission(action)` は、その action の **最新の送信**（`input`＝送った値、`pending`、`result`）を返す。送信はルーターが持っていて、どの部品からでも読める。

```tsx
// apps/solid/src/components/TaskForm.tsx（抜粋）
const submission = useSubmission(createTask, ([input]) => formText(input, "projectId") === String(props.projectId));
const failure = () => (!submission.pending && submission.result?.ok === false ? submission.result : undefined);
const initial = (name, fallback) => (submission.input?.[0] ? formText(submission.input[0], name) : fallback);

<form action={createTask} method="post">
  <input type="hidden" name="projectId" value={props.projectId} />
  <input name="title" required value={initial("title", props.task?.title ?? "")} />
  <button type="submit" disabled={submission.pending}>{submission.pending ? "保存中…" : "作成"}</button>
</form>
```

- 422 は例外にせず `json(failure, { revalidate: [] })` で返す。`result` に入り、`fieldErrors` を入力欄の横に出す
- **打った値は消えない**。React と違い、Solid はフォームを勝手に初期値に戻さない。ただし `value={…}` は式が変わるたびに DOM の値を書き換えるので、送った後は「送った値」（`submission.input`）を値にしておく（送信中に初期値へ戻って入力が消えるのを防ぐ）
- `<textarea>` は `value` がプロパティなので、サーバーの HTML には出ない。JS なしで戻ったときに中身が入るよう、`textContent` にも同じ値を入れた（ブラウザで確かめて直した）。ただし **中身があるときだけ** 付ける。Solid はハイドレーションのために、空の `textContent` を空白 1 文字にして HTML に出す（`babel-plugin-jsx-dom-expressions` が `value || " "` に書き換える）。それが入力の初期値になり、何も打たずに送ると本文が「 」になった（`API_DELAY_MS` の計測で見つけて直した）
- 二重送信の防止は `disabled={submission.pending}`。送信の印はクリックのイベントの中で同期的に付き、Solid は細かい単位でその場で DOM を直すので、次のクリックの前にボタンは押せなくなっている。「作成」を続けて 2 回押して Enter を押しても、送られた POST は 1 回だった

### 書いた後: 何も書かなくても読み直す（とその止め方）

action が終わると、ルーターは応答の `X-Revalidate` ヘッダー（`redirect`・`reload`・`json` の `revalidate` オプションで付く）を見る。**付いていなければ、持っている `query` の結果を全部古いことにして、今の画面で使っているものを読み直す**（`dist/data/action.js` の `handleResponse` → `cacheKeyOp(undefined, …)` と `revalidate(undefined)`）。

| action の返し方 | ルーターがすること | このアプリで |
| --- | --- | --- |
| `throw redirect(url)` | 全部古いことにして `url` へ移る | 作成・編集の成功 |
| 何も返さない | 全部古いことにして今の画面を読み直す | ステータス・コメントの成功 |
| `json(値, { revalidate: [] })` | 何も読み直さない（空のキーはどれにも当たらない） | 422 などの失敗 |
| `redirect(url, { revalidate: getTask.keyFor(3) })` | そのキーだけ | 使っていない |

- 07 章の「戻るは 5 分のキャッシュ」も古いことになるので、書いた後に一覧へ戻っても書く前の一覧は出ない。どれを捨てるかを考えなくてよい点は React Router と同じ
- `revalidate: []` は、入力の誤りで画面のデータを読み直さないため（React Router が 2xx 以外で再検証しないのと同じ目的）。空の配列で止まるのは公式ドキュメントに書かれた使い方ではなく、`matchKey` が空のキーを飛ばす作りから読んだもの。ドキュメント（docs.solidjs.com）はいま Solid 2.0 の内容で、Router 1.0 のこのページは見つからなかった

### single flight: 書く・読み直すを 1 往復で

SolidStart は、action の応答に **読み直した結果を同梱する**（single flight。Router の `singleFlight` の既定は `true`）。サーバーは action を動かした後、redirect 先（なければ送ってきたページ）の `preload` と `createAsync` をデータだけ描いて集め、action の結果と一緒に返す（`@solidjs/start` の `dist/fns/handler.js` の `handleSingleFlight`）。

- ブラウザで確かめると、ステータスの変更・コメントの投稿・作成のどれも、出たリクエストは `POST /_server` の 1 本だけで、読み直しの GET は出なかった。Next.js の Server Action が「描き直した画面を同じ応答で返す」のと同じ形
- サーバーの中で読み直すとき、action が書いた `Set-Cookie` を反映したリクエストに差し替える。05 章で `getRequestEvent().request` から Cookie を読むようにしたのはこのため

### ステータス・コメント: 送信中の `input` で先に見せる

```tsx
// apps/solid/src/components/TaskStatusControl.tsx（抜粋）
const submissions = useSubmissions(changeStatus, ([input]) => formText(input, "taskId") === String(props.taskId));
const latest = () => submissions[submissions.length - 1];
const sending = () => (latest()?.pending ? formText(latest()!.input[0], "status") : undefined);
const shown = () => sending() ?? props.status;
<form action={changeStatus} method="post">
  <input type="hidden" name="taskId" value={props.taskId} />
  {taskStatuses.map((value) => <button name="status" value={value} disabled={value === shown() || submissions.pending}>…)}
</form>
```

- README は `useSubmission`/`useSubmissions` を「action が飛んでいる間に楽観的な更新を差し込むためのもの」と説明している。React Router の `fetcher.formData` と同じく、**送っている値を出すだけ**で、戻す値は覚えない
- 送信の `pending` は、action の応答だけでなく **その後の読み直しが終わるまで** `true` のまま（`handleResponse` が `revalidate` を待ってから結果を入れる）。だから古い値に一度戻ることはない。成功すると、何も返さない送信はルーターが消し、`getTask` の新しい値になる
- コメントは、送信中の送信（`pending` のもの）を一覧の下に薄く出す。確定したコメントは読み直した `getComments` に入る
- 入力を空にするのは「送信が 1 つ増えたとき」の effect で `form.reset()`。フォームの `onSubmit` で空にすると、ルーターが `FormData` を読む前に中身まで空になる
- **前の失敗の送信を消す**: 成功した送信はルーターが消すが、失敗した送信は残る。そのままだと、失敗 → 成功の後に「最新の送信」が前の失敗に戻り、エラーと前の本文がまた出た（ブラウザで再現して直した）。新しく送ったら、前の終わった送信を `clear()` する
- 送信中はボタンを押せなくした。サーバー関数の呼び出しは並んで走るので、続けて押すと PATCH の着く順番で結果が変わりうる（TanStack Start と同じ）

### JS なしでは: サーバーが「送信」をクッキーで持ち帰らせる

JS が動いていなければ、`<form action="/_server?id=…" method="post">` はブラウザの普通の POST になる。SolidStart は action を動かした後、

- `redirect` ならそこへ 302
- それ以外は送ってきたページ（Referer）へ 302 し、action の結果と送った値を `flash` という HttpOnly のクッキーに入れる。次のページの描画でルーターがそれを「送信」として読み（`initFromFlash`）、`useSubmission` から見える

なので、エラーの表示と送った値の保持のコードは、JS ありと同じものがそのまま JS なしでも効く（`@solidjs/start` の `dist/fns/handler.js` の `handleNoJS`）。クッキーは 4KB までで、超えると送った値は捨てて結果だけを持ち帰る（同じファイルのコメント）。

## SvelteKit

### 何で書くか: form actions（remote functions はまだ experimental）

SvelteKit 3.5.2 の公式ドキュメントの Form actions のページには「Form actions are feature-complete and will continue to work, but new development is focused on remote functions」とあり、新しく作るなら remote functions（`form` 関数）を勧める書き方に変わっている。ただしインストール済みの 3.5.2 の型定義（`@sveltejs/kit/types/index.d.ts`）では、remote functions は `kit.experimental.remoteFunctions`（既定 `false`、「This feature is not yet stable and may be changed or removed at any time」）の裏にある。experimental の設定を足してまで使わず、**正式な form actions** で書いた（07 章の Angular で experimental を避けたのと同じ判断）。

form actions は、`+page.server.ts` から `actions` を export するだけ。ページの `<form method="POST">` がそのページの URL に POST し、SvelteKit がそれを action に渡す。React Router の action と同じく「ルートの URL への POST」なので、**JS がなくても動くのが前提**。読む側（07 章）と同じく、Cookie とブラウザの `Origin` の転送はサーバー（`+page.server.ts`）に閉じたまま。

```ts
// apps/svelte/src/routes/projects/[projectId=id]/tasks/new/+page.server.ts
export const actions = {
	default: async ({ request, params, url }) => {
		const values = toTaskValues(await request.formData());
		const res = await mutationClient(API_URL, request).api.projects[':projectId'].tasks.$post({
			param: { projectId: String(params.projectId) },
			json: toTaskJson(values)
		});
		if (res.status !== 201) return await actionFailure(res, url, { values }); // fail(422, { ... })
		const task = await res.json();
		redirect(303, `/projects/${params.projectId}/tasks/${task.id}`);
	}
} satisfies Actions;
```

- 失敗は `fail(422, { message, fieldErrors, values })` で **返す**（[src/lib/server/tasks.ts](../apps/svelte/src/lib/server/tasks.ts)）。返したものはページの `form` プロパティに入り、ステータスも 422 になる。成功は `redirect(303, ...)` を **投げる**（POST の後の GET。ドキュメントの「303 See Other … often used after a form POST request」）
- 401 は `redirect(303, '/login?redirect=…')`。戻り先からは `?/status` のような action の名前を落とす
- 書く API クライアント（`mutationClient`）は読むほう（`apiClient`）と分け、書くときだけブラウザの `Origin` を渡す（React の 3 つと同じ方針）
- 編集は `tasks/[taskId=id]/edit/+page.server.ts`。`load` でタスクを読み、`actions.default` で PATCH。`tasks/new` は `[taskId=id]` の matcher（正の整数だけ）に合わないので、ルートはぶつからない

### `use:enhance`: JS があれば fetch に替える

`<form method="POST" use:enhance>` と書くと、JS が動いていれば送信を止めて fetch で送り、結果に応じて「`form` を更新する／redirect なら `goto` で移る／成功なら `refreshAll` でページの `load` を全部動かし直す」をしてくれる（Form actions のページの「Progressive enhancement」）。JS がなければ何もせず、ブラウザの普通の POST のまま。

コールバックを渡すと、送る前と後に割り込める。作成・編集のフォーム（[TaskForm.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/TaskForm.svelte>)）:

```svelte
<form
	method="POST"
	use:enhance={({ cancel }) => {
		if (pending) return cancel();   // 二重送信の防止（同期的に止める）
		pending = true;
		return async ({ update }) => {
			await update({ reset: false }); // 既定の後始末（form の更新・redirect なら goto）
			pending = false;
		};
	}}
>
	<input name="title" required value={failure?.values?.title ?? task?.title ?? ''} aria-invalid=… />
	<button type="submit" disabled={pending}>{pending ? '保存中…' : task ? '保存' : '作成'}</button>
</form>
```

- `update()` は既定の後始末を呼ぶ関数。3.5 の型定義では、オプションは `reset`・`refreshAll`（成功なら既定 `true`、失敗なら `false`）・`navigate`。**`invalidateAll` は `@deprecated Use refreshAll instead`**（07 章で書いた `invalidateAll` → `refreshAll` の置き換えがここにも来ている）
- `update()` は redirect 先への遷移（移った先の `load`）が終わるまで待つので、`pending` は詳細の画面が出るまで「保存中…」のまま
- **二重送信**: ボタンの `disabled={pending}` だけでは足りない。`disabled` が DOM に入るのは次の描画で、同じタスクの中で 2 回押されると 2 回送られる。実際に、コールバックの頭の `if (pending) return cancel()` を外して「作成」を同じタスクで 2 回押し Enter も押すと **2 件作られた**。戻すと 1 件（POST も 1 回）。TanStack の `useRef` の旗と同じ理由
- 失敗したとき打った値を残すのは、`fail()` で返した `values` を各欄の `value` にするから。JS なしで送ったときもページはサーバーで描き直されて `form` に同じものが入るので、**同じ書き方で JS あり・なしの両方が動く**（React Router の `actionData` と同じ）

### ステータス・コメント: 名前付きの action と、送った値で先に見せる

詳細のページには 2 つのフォームがあるので、**名前付きの action** にした（ドキュメントの「Named actions」）。`actions = { status, comment }` と書き、フォームは `action="?/status"`・`action="?/comment"` で選ぶ。React Router の `intent` の hidden を、SvelteKit は URL の `?/名前` で持つ。

```ts
// apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.server.ts（抜粋）
export const actions = {
	status: async ({ request, params, url }) => {
		const status = taskStatuses.find((value) => value === form.get('status'));
		if (!status) error(400, 'ステータスが不正です');
		const res = await mutationClient(API_URL, request).api.tasks[':taskId'].$patch({ … json: { status } });
		if (res.status !== 200) return await actionFailure(res, url, { intent: 'status' });
		return { intent: 'status' as const };
	},
	comment: async (…) => { … }
} satisfies Actions;
```

- ページの `form` は 1 つしかないので、`fail()` に `intent` を入れて、どちらのフォームの失敗かを分ける

SvelteKit には `useOptimistic`・`fetcher.formData` のような楽観的更新の部品はない。**`use:enhance` の「送る前」で送った値を `$state` に入れ、「後」で消す**だけ（[TaskStatusControl.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/TaskStatusControl.svelte>)）。

```svelte
<script lang="ts">
	let { status, failure } = $props();
	let sending = $state<TaskStatus | null>(null);
	const shown = $derived(sending ?? status);   // 送っている間は送った値、終われば load の値
</script>

<form method="POST" action="?/status" use:enhance={({ formData, cancel }) => {
	if (sending) return cancel();
	sending = taskStatuses.find((value) => value === formData.get('status')) ?? null;
	return async ({ update }) => {
		await update();     // action → 成功なら load の読み直し（refreshAll）が終わるまで待つ
		sending = null;
	};
}}>
```

- `update()` は action と、その後の `load` の読み直しが終わるまで待つ。だから `sending` を消した時点で `status`（`load` の値）はもう新しい。押してから 20ms ごとに画面を記録すると、ステータスは「未着手 → 完了」と 1 回変わるだけで、古い値に一度戻ることはなかった
- 失敗（`fail()`）なら `refreshAll` は動かず、`status` は古いまま。`sending` を消すと **勝手に元に戻る**（React の 3 つと同じく、戻す値を覚えなくてよい）
- 送っている間はボタンを全部押せなくし、コールバックの頭でも `cancel()` する。`use:enhance` は続けて送ると、それぞれを fetch で並んで送る（TanStack と同じ）

コメント（[CommentForm.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/CommentForm.svelte>)）も同じ形で、送った本文を `sending` に入れて一覧の下に薄く出す。SvelteKit ならではの注意が 2 つあった。

- **コメントの一覧はストリーミング**（06 章。`load` が Promise のまま返す）。`update()` は `load` が返るまでは待つが、**ストリーミングの Promise が解決するまでは待たない**。そのまま `sending` を消すと、新しい一覧が届く前に送信中のものが消える。そこで成功したら `await comments`（読み直しで替わった新しい Promise）を待ってから消す。また、`{#await}` は Promise が替わると「読み込み中…」に戻るので、最後に届いた一覧を `$state` に残して、読み直しの間はそれを出す。20ms ごとの記録で「6 件 → 6 件 + 送信中 → 7 件」と、読み込み中は一度も出なかった
- 打った文は、送った直後に空にし、失敗したら戻す。入力欄の値は `$state`（最初の値は失敗で戻ってきた文。JS なしのサーバーの描画用）にし、送ったときに `body = ''` と代入する。`$effect.pre` で **新しいコメントの失敗が届いたときだけ** 送った文を入れ直す。失敗が返ると `failure` が新しいオブジェクトに替わるので、同じ文でまた失敗しても戻る（React の 2 つで `key` に回数を混ぜたのと同じ問題が、ここでは起きない）。最初は Svelte 5.25 からの書き換えられる `$derived`（`let body = $derived(failure?.values?.body ?? '')`）で書いていたが、ページの `form` は 1 つなので、コメントの失敗の後にステータスを変えると `failure` が消え、打ち直していた文が空に戻った（レビューで指摘されて直した）

### 書いた後: `refreshAll`（`use:enhance` が自動で呼ぶ）

SvelteKit は `load` の結果をブラウザにキャッシュしない（07 章）。**成功した action の後は `use:enhance` が `refreshAll` を呼び、今のページの `load` を全部動かし直す**。作成・編集は redirect なので `goto` で移り、移った先の `load` がサーバーで動く。一覧は次に開いたときに `+page.server.ts` の `load` がまた動くので、「どれを捨てるか」を考えることはない（React Router と同じ）。ステータスを変えて「タスクの一覧へ」を押すと、一覧の行は最初から新しいステータスだった。

- 07 章で使わなかった `invalidate` / `refreshAll` は、ここでも自分では呼んでいない（`use:enhance` の既定に任せた）
- Go で言うと、`http.HandleFunc` で POST を受けて `http.Redirect(w, r, url, 303)` する形（React Router と同じ）に、「JS があれば fetch に替えて、画面を部分的に描き直す」を `use:enhance` 1 つで足したもの

## Angular

### 書き込みは `HttpClient`、フォームは Signal Forms

Angular はこのアプリで唯一、**ブラウザから API を直接呼ぶ**（05 章のログインと同じ。Cookie と `Origin` はブラウザが付け、`credentialsInterceptor` が `withCredentials: true` にする）。アプリのサーバーに「送り先」はなく、書き込みもブラウザの `HttpClient` が `POST`・`PATCH` を送るだけ。公式ガイドは読み込みに `httpResource`、書き込みに `HttpClient` を勧めている（07 章の Angular の節）。

```ts
// apps/angular/src/app/tasks-api.ts（抜粋）
@Injectable({ providedIn: 'root' })
export class TasksApi {
  createTask(projectId: number, values: TaskValues): Promise<Task> {
    return firstValueFrom(
      this.http.post<Task>(`${this.apiUrl}/api/projects/${projectId}/tasks`, toTaskJson(values)),
    );
  }
  changeStatus(taskId: number, status: TaskStatus): Promise<Task> {
    return firstValueFrom(this.http.patch<Task>(`${this.apiUrl}/api/tasks/${taskId}`, { status }));
  }
}
```

フォームは #7 のログインと同じ **Signal Forms**（`@angular/forms/signals`）。22.3 の型定義で `form`・`submit`・`FormRoot`・`FormField` は `@publicApi 22.0`（正式）。公式の概要（angular.dev/guide/forms/signals/overview）は「Signal Forms は signals で作る新しいアプリに最も向く」「既存の Reactive Forms のアプリには Reactive Forms も引き続き確かな選択」と書いている。フォームの一般のページ（angular.dev/guide/forms）はまだ Reactive Forms と Template-driven Forms を比べる内容で、Signal Forms は「New」の別の節。このリポジトリは zoneless・signals で書いているので Signal Forms にした。

### 作成・編集のフォーム: `form()` の `submission`

```ts
// apps/angular/src/app/project/task-form.ts（抜粋）
private readonly model = linkedSignal(() => {
  const task = this.task();
  return task ? toTaskValues(task) : { ...emptyTaskValues };
});

protected readonly taskForm = form(
  this.model,
  (path) => { required(path.title, { message: 'タイトルを入力してください' }); },
  {
    submission: {
      action: async (field) => {
        try {
          saved = task ? await this.api.updateTask(task.id, values) : await this.api.createTask(...);
        } catch (error) {
          const failure = toSaveFailure(error);
          this.message.set(failure.message);
          // 返したエラーは、それぞれの入力欄の errors() に入る
          return taskFields
            .filter((name) => failure.fieldErrors[name])
            .map((name) => ({ kind: 'server', message: failure.fieldErrors[name], fieldTree: field[name] }));
        }
        await this.router.navigate(['/projects', saved.projectId, 'tasks', saved.id]);
        return undefined;
      },
    },
  },
);
```

```html
<!-- apps/angular/src/app/project/task-form.html（抜粋） -->
<form [formRoot]="taskForm" method="post">
  <input [formField]="taskForm.title" [attr.aria-invalid]="error('title') ? true : null" ... />
  <button type="submit" [disabled]="taskForm().submitting()">
    {{ taskForm().submitting() ? '保存中…' : task() ? '保存' : '作成' }}
  </button>
</form>
```

- **モデルは `signal`（ここでは `linkedSignal`）で、フォームはそれを読み書きする**。`[formField]` が入力欄とモデルをつなぐ。編集では読み込んだタスクからモデルを作る。送信が失敗してもモデルは書き換えないので、**打った値はそのまま残る**（React の 3 つのように「送った値を初期値に戻す」仕組みが要らない。フォームの状態はずっとブラウザのメモリにあり、ページを描き直さないため）
- `[formRoot]`（`FormRoot`）は `<form>` に `novalidate` を付け、submit の既定の動き（ページの遷移）を止めて `submission.action` を呼ぶ（公式の「Form submission」のガイド）
- **サーバーのエラーは `action` の戻り値で返す**。`fieldTree` を付けた `ValidationError` の配列を返すと、それぞれの入力欄の `errors()` に入る。何も返さなければ成功。ガイドの通り、**その欄をユーザーが打ち直すと、そのエラーは消える**（テストで確かめた）。API の 422 の `issues` を `path` で入力欄に振り分けて返している
- **送信中**: `taskForm().submitting()` が `action` の間 `true`。ボタンを押せなくするのに使う。**`submit()` は送信中なら `action` を呼ばずに `false` を返す**（ガイドと `submit` のソース）ので、二重送信は Signal Forms 自身が止める。TanStack のように同期の旗を自分で持つ必要はなかった。「作成」を 2 回押して Enter を押しても 1 件（下の「確かめた数字」）
- 成功したら `action` の中で `router.navigate` で詳細へ。`action` は遷移が終わるまで待つので、その間ずっと「保存中…」
- `required()` は空のタイトルを API に送る前に止める（`FormRoot` が `novalidate` にするので、ブラウザの吹き出しではなく、送信で全部の欄が「触った」になり、エラーの文が出る）。空白だけのタイトルは `required` を通り、API の 422 になる

### ステータス: 送っている値を signal で持つ

```ts
// apps/angular/src/app/project/task-status.ts（抜粋）
protected readonly sending = signal<TaskStatus | null>(null);
protected readonly shown = computed(() => this.sending() ?? this.status());

protected async change(next: TaskStatus): Promise<void> {
  if (this.sending() !== null) return;
  this.sending.set(next);                     // 先に見せる
  try {
    this.saved.emit(await this.api.changeStatus(this.taskId(), next));  // 親が httpResource の値を置き換える
  } catch (error) {
    this.error.set(toSaveFailure(error).message);
  } finally {
    this.sending.set(null);                   // 成功なら新しい値、失敗なら元の値（status）が出る
  }
}
```

- Angular には `useOptimistic` や `fetcher.formData` のような「送信中の間だけの値」の仕組みはない。**送っている値を signal に持ち、`computed` で本物の値より優先して出す** だけ。それでも「元に戻す値を覚える」は要らない（本物の `status` は書き換えていないので、`sending` を消せば戻る）
- **成功したら読み直さない**。`PATCH` は更新した後のタスクを返すので、詳細の `httpResource` を `set()` でそれに置き換える（`httpResource` は書き込める `WritableResource`）。親に渡して `set()` してから `sending` を消すので、古い値に一度戻ることはない
- 送っている間はボタンを全部押せなくした（`HttpClient` のリクエストは並んで走るので、続けて押すと 2 つの PATCH の着く順で結果が変わりうる）

### コメント: 送信中のものを signal で、確定したら応答を一覧に足す

```ts
// apps/angular/src/app/project/comments.ts（抜粋）
action: async (field) => {
  const body = field.body().value();
  this.sending.set(body);           // 一覧の下に薄く出す
  this.model.set({ body: '' });     // 入力を空に
  try {
    const comment = await this.api.postComment(this.taskId(), body);
    this.comments.update((list) => list && { items: [...list.items, comment] });
  } catch (error) {
    this.error.set(/* 422 なら「コメントを確かめてください（…）」 */);
    if (this.model().body === '') this.model.set({ body });   // 送った文を戻す
  } finally {
    this.sending.set(null);
  }
},
```

- 投稿のフォームも Signal Forms。送信中はボタンを押せない（`submitting()`）
- `POST` は作ったコメント（投稿者の名前付き）を返すので、コメントの `httpResource` に `update()` で足す。ここも読み直さない
- 失敗したら、送った文をモデルに戻す（モデルを書けば入力欄に出る。React の「`defaultValue` と `key` で作り直す」ような工夫は要らない）

### 書いた後: 捨てるキャッシュがない

07 章の通り、Angular のデータは **各コンポーネントの `httpResource`** が持っていて、コンポーネントと一緒に捨てられる。ルートを移ると前のコンポーネントは壊され、次のコンポーネントの `httpResource` が API を呼び直す。

| 書いた後に出る画面 | 何が起きるか |
| --- | --- |
| 作成・編集の後の詳細 | 新しく作られた `TaskDetail` の `httpResource` が API から読む |
| 「タスクの一覧へ」 | 新しく作られた `TaskList` の `httpResource` が API から読む |
| 同じ画面（ステータス・コメント） | 応答で `set()`・`update()`（読み直さない） |

そのため、Next.js の `revalidatePath`・TanStack の `clearCache()` に当たるものは **何も呼んでいない**。古い一覧が出る場所がない（ブラウザで確かめた）。代わりに、一覧 → 詳細 → 一覧と戻るたびに API を呼ぶ（07 章の「戻るとまた読む」）。HTTP の転送キャッシュ（`withHttpTransferCacheOptions`）はハイドレーションのときだけ効くので、書いた後には関係しない。プロジェクトのヘッダー（`ProjectLayout`）は子の画面を移っても壊れないが、タスクの値を持っていない。

## 422 をフォームに出す

7 つとも、API の 422 の `issues` を `path` で入力欄に振り分ける関数 `toFieldErrors` を、アプリごとに置いた（共通化しない約束なので 7 つある。中身は同じ）。

```ts
export function toFieldErrors(issues: Issue[] = []) {
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path);
    if (field) fieldErrors[field] ??= issue.message;   // title・assigneeId など
    else others.push(issue.message);                  // tagIds.0 など、入力欄にないもの
  }
}
```

| | 置き場所 | どこで振り分けるか | フォームまでの渡り方 |
| --- | --- | --- | --- |
| Next.js | [lib/task-form.ts](../apps/next/lib/task-form.ts) | Server Action | state として返す → `useActionState` の state |
| TanStack Start | [src/lib/task-form.ts](../apps/tanstack/src/lib/task-form.ts) | サーバー関数 | `{ ok: false, ... }` を値で返す → `mutation.data` |
| React Router | [app/lib/task-form.ts](../apps/react-router/app/lib/task-form.ts) | ルートの action（[app/lib/tasks.server.ts](../apps/react-router/app/lib/tasks.server.ts)） | `data(..., { status: 422 })` → `actionData`・`fetcher.data` |
| Nuxt | [shared/utils/task-form.ts](../apps/nuxt/shared/utils/task-form.ts) | サーバールート | 422 の応答の本文 → `$fetch` の例外の `data` |
| SolidStart | [src/lib/task-form.ts](../apps/solid/src/lib/task-form.ts) | サーバー関数 | `json(...)` で返した値 → `submission.result` |
| SvelteKit | [src/lib/task-form.ts](../apps/svelte/src/lib/task-form.ts) | `+page.server.ts` の action | `fail(422, ...)` → ページの `form` |
| Angular | [src/app/task-values.ts](../apps/angular/src/app/task-values.ts) | ブラウザ（`submission.action` の中） | `fieldTree` 付きのエラーを返す → 各入力欄の `errors()` |

- 入力欄には `aria-invalid` と `aria-describedby`（`title-error` など）を付け、エラーの文を `<label>` の外に出す（中に入れると入力欄の名前が「タイトル Too small: …」になる）
- **打った値を残す仕組みが 2 通りある**。サーバーで描き直すことがある形（SolidStart・SvelteKit。JS なしで送ったとき）は、送った値を失敗の結果に入れて入力欄の初期値に戻す（React Router・Next.js と同じ）。ブラウザのメモリにフォームの状態を持つ形（Nuxt の `v-model`、Angular の Signal Forms のモデル）は、失敗しても状態を書き換えないので何もしなくても残る
- `required` を付けているので、空のタイトルはブラウザが止める。**空白だけのタイトル**（API の `trim().min(1)`）が 422 になる。ブラウザではこれで 7 つとも確かめた（エラーの文が出て、本文の入力は残る）。メンバーでない担当者（`invalid_reference`）は画面の選択肢では選べないので、単体テストだけ
- Angular だけは、`[formRoot]` が `<form>` に `novalidate` を付けるので、空のタイトルはブラウザではなく Signal Forms の `required()` が止めて「タイトルを入力してください」を出す（ほかの 6 つにはない文言）
- **メッセージは API（Zod）のまま**。`validation_failed` の `message` は英語（`Too small: expected string to have >=1 characters`）、`invalid_reference` は日本語。日本語にするなら API 側で Zod のロケールを設定するのが筋で、7 つのアプリの側では触っていない

## JS を切ると（プログレッシブエンハンスメント）

Playwright の Chromium で `javaScriptEnabled: false` にして確かめた（ログインは JS ありで済ませ、Cookie だけを渡した）。

| | 作成・編集 | 422 の表示と入力の保持 | ステータス | コメント |
| --- | --- | --- | --- | --- |
| Next.js | POST は動く（303 で詳細へ）。ただしブラウザでは画面が見えない（下） | 動く（POST の応答の HTML に入っている） | JS が要る | JS が要る |
| TanStack Start | JS が要る | JS が要る | JS が要る | JS が要る |
| React Router | 動く | 動く | 動く（URL はそのまま） | 動く |
| Nuxt | JS が要る | JS が要る | JS が要る | JS が要る |
| SolidStart | 動く（302 で詳細へ） | 動く（`flash` のクッキーで戻る） | 動く（302 で同じページへ） | 動く。ただしフォームは `<Suspense>` の中（下） |
| SvelteKit | 動く（303 で詳細へ） | 動く | 動く（URL が `…?/status` のまま残る） | 投稿は動くが、**コメントの一覧が見えない**（下） |
| Angular | JS が要る | JS が要る | JS が要る | JS が要る（一覧もフォームも `@defer` の中） |

- **Next.js の前提**: 07 章で書いた通り、`loading.tsx` の下のページは **JS なしでは中身が見えない**（ストリーミングで後から届いた中身を差し込むのが JS のため。HTML には `hidden` で入っている）。新規・編集の画面も `loading.tsx` の下なので、JS なしのブラウザではフォームが見えず、押せない。そこで HTML の中のフォーム（`<form action="" method="POST" encType="multipart/form-data">` と hidden の `$ACTION_REF_…`・`$ACTION_KEY`）から、ブラウザが送るのと同じ multipart の POST を組み立てて送った。作成・編集は 303 で詳細へ、422 は 200 でエラーの文と送った値が入った HTML が返った。**Server Action を `useActionState` にそのまま渡したフォームは、JS なしでも送れる**
- Next.js のステータスとコメントは、`useOptimistic` のためにクライアントの関数を `action` に渡している。React はこれを `action="javascript:throw new Error('React form unexpectedly submitted.')"` として描くので、JS なしでは送れない。楽観的更新と JS なしの両立は、この形（公式ガイドの形）ではできない。`useFormStatus()` の `data`（送信中の FormData）で送信中のコメントを出す形なら Server Action をそのまま渡せるはずだが、試していない
- TanStack Start は、フォームを `onSubmit` で止めてサーバー関数を呼ぶ形（#6 のログインと同じ）。JS なしで送ると、そのページの URL に POST するだけで、ページが描き直されて入力が消える（`method="post"` にしてあるのは、JS が動く前に押されたとき入力が URL に載らないようにするため）。サーバー関数には `.url` があり「HTML のフォームから JS なしで使える」と公式ドキュメントにあるが、成功時の redirect（303 にする）と失敗時にエラーをページに戻す仕組みを自分で作ることになるので、やっていない
- React Router は全部動く。`<Form>` も `fetcher.Form` も、JS なしでは普通の `<form method="post">` になり、action → loader の順にサーバーで動いてページが返る。fetcher のフォームの失敗は `fetcher.data` ではなくページの `actionData` に入るので、それもフォームに渡している（ブラウザで確かめたのは成功だけ。失敗は単体テストまで）
- **Nuxt** にはページにフォームの送り先（action）を書く仕組みがなく、送信は `@submit.prevent` で止めて `$fetch` でサーバールートを呼ぶ形（05 章のログインと同じ）。JS なしで「作成」を押すと、`<form method="post">` がそのページの URL に POST し、Nuxt はページを描き直して 200 を返す。作られず、入力は消える。ステータスのボタンは `type="button"` なので何も起きない。サーバールートを `application/x-www-form-urlencoded` で受けて 303 で戻すように書けば JS なしでも送れるが、失敗をページに戻す仕組みを自分で作ることになるのでやっていない（TanStack Start と同じ判断）
- **SolidStart** は全部動く。`action` の送り先はサーバー関数の URL（`/_server?id=…`）で、`<form method="post">` のまま。JS なしの POST には、サーバーが 302 で返し（`redirect` ならその先、そうでなければ Referer）、失敗の結果と送った値は `flash` のクッキーで次のページに渡る。`useSubmission` が JS ありのときと同じ形で返すので、表示のコードは 1 つで済む。ただし **コメントの一覧とフォームは 06 章からの `<Suspense>` の中**（ストリーミング）。API が速ければタスクの本文と同時に届いて最初の HTML に入るが、`API_DELAY_MS=1000` で開くと「コメントを読み込み中…」のままで、JS なしではフォームも出なかった（本文は `deferStream` なので出る）
- **SvelteKit** の form actions はページの URL への POST なので、JS なしでも同じ action が動き、`fail()` の結果はサーバーが描き直すページの `form` に入る。ただし
  - **コメントの一覧は「コメントを読み込み中…」のまま**。06 章でコメントを `load` から Promise のまま返す（ストリーミング）にしたため。届いた中身を差し込むのは JS なので、JS なしでは出ない（Next.js の `loading.tsx` と同じ理由）。投稿のフォームは `{#await}` の外なので投稿はできるが、投稿したものを JS なしで見られない
  - 名前付きの action は、JS なしで送るとブラウザの URL が `?/status`・`?/comment` のまま残る。成功のとき値を返す（redirect しない）標準の形なので、**その画面で再読み込みすると POST をもう一度送る**（ブラウザが確かめる）。JS ありなら URL は変わらない
- **Angular** の SSR は「最初の HTML」を作るだけで、フォームの送信を受ける仕組みはない。書き込みはハイドレーションの後のブラウザの `HttpClient` の仕事。JS なしで「作成」を押すと、アプリのサーバー（Express の `AngularNodeAppEngine`）の同じ URL に POST し、ページがもう一度描かれるだけ（200。作られない）。新規・編集の画面そのものは SSR で出る（選択肢の今の値も `[attr.selected]` で HTML に出した。07 章の絞り込みのフォームと同じ直し）
- Nuxt・Angular で `<form method="post">` にしてあるのは、JS が動く前に押されたとき入力が URL の検索パラメータに載らないようにするため（TanStack Start と同じ）
- 二重送信の防止（ボタンを押せなくする）は、どれも **JS が動いてから** 効く。JS なし・JS が動く前は、ブラウザの二度押しを止められない

## 違いと理由

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 送り先 | Server Action（`"use server"` の関数） | サーバー関数（`createServerFn`、POST の RPC） | ルートの action | 自分のサーバールート（`server/api/*.post.ts`・`*.patch.ts`）を `$fetch` で | `action` で包んだサーバー関数（`/_server?id=…` への POST） | ページの `+page.server.ts` の `actions`（名前付きは `?/status`） | API そのもの（ブラウザの `HttpClient`） |
| 送信の状態 | `useActionState` の `pending` | `useMutation` の `isPending`（TanStack Query） | `useNavigation()`・`fetcher.state` | 自分の `ref` | `useSubmission`・`useSubmissions` の `pending`（ルーターが持つ） | `use:enhance` のコールバックで自分の `$state` | Signal Forms の `submitting()`、ステータスは自分の `signal` |
| 失敗の受け取り | `useActionState` の state | `mutation.data`（値で返す） | `actionData`・`fetcher.data`（422 のまま） | `$fetch` の例外の `data`（サーバールートが 422 のまま返す） | `submission.result`（`json(値, { revalidate: [] })`） | `fail(422, …)` → ページの `form` | `HttpErrorResponse` → `submission.action` が返すエラー → 各欄の `errors()` |
| 楽観的更新 | `useOptimistic`（transition の間だけの値） | `mutation.variables`（送った値） | `fetcher.formData`（送っている FormData） | 送った値を `ref` に持ち、`refreshNuxtData` の後に消す | `submission.input`（送っている FormData） | 送る前に `$state` に入れ、`await update()` の後に消す | 送っている値を `signal` に持ち、`computed` で本物より優先 |
| 書いた後 | `revalidatePath`（今の画面は同じ応答で描き直し、Client Cache を消す） | `router.clearCache()` + `router.invalidate({ sync: true })` を自分で呼ぶ | 何もしない（action の後に自動で loader が動く） | 移った先の `useFetch` が取る。同じ key の画面の間・今の画面は `refreshNuxtData(key)` | 何もしない（全部の `query` を古いことにして読み直す。single flight で同じ応答に入る） | 何もしない（`use:enhance` が成功の後に `refreshAll`。ストリーミングの分は自分で待つ） | 何もしない（画面を移るとコンポーネントごと読み直す）。同じ画面は応答で `set()`・`update()` |
| 移る | Server Action の中で `redirect` | `onSuccess` で `router.navigate` | action が `redirect` を返す | `navigateTo` | action が `redirect` を投げる | action が `redirect(303, …)` を投げる（`use:enhance` が `goto`） | `submission.action` の中で `router.navigate` |
| 続けて押したとき | 1 つずつ順番に送る | 並んで走る（押せなくした） | 前の送信を取り消す（押せなくした） | 並んで走る（押せなくした。`ref` の旗で同期に止まる） | 並んで走る（押せなくした） | 並んで送る（押せなくし、コールバックで `cancel()`） | フォームは `submit()` が送信中に `action` を呼ばない。ステータスは押せなくした |
| JS なし | 作成・編集は動く（画面は見えない） | 動かない | 全部動く | 動かない | 全部動く（コメントのフォームは API が遅いと出ない） | 全部送れる（コメントの一覧は見えない） | 動かない |

- **「書いた後に読み直す」の中身は、読んだ結果がどこにあるか（07 章）で決まる**。React Router はキャッシュを持たないので、action の後に今の画面の loader を全部動かせば済む（自動）。Next.js はサーバーで描き直すので、`revalidatePath` で「どの画面が古いか」をサーバーに伝え、ついでに今の画面を描き直してもらう。TanStack Start はブラウザのルーターが loader の結果を持っているので、**捨てるのも読み直すのもブラウザのコードで書く**。そこを間違えると、古い結果が一瞬出る（`invalidate()` で試した 1 秒）。SolidStart は `query` の結果をブラウザに持つが、action の後はルーターが **全部** を古いことにして読み直す（どれを捨てるかを書かない。TanStack Start が自分で `clearCache()` を書くのと逆）。SvelteKit は `load` の結果をブラウザに持たないので、今のページの `load` を動かし直せば済む（React Router と同じ）。Nuxt は `useFetch` が開くたびに取り直すので、ほとんど何もしなくてよいが、**同じ key を使う 2 つの画面の間**（編集 → 詳細）では取り直さないので、そこだけ `refreshNuxtData` を書く（書かないと直す前のタイトルが出た）。Angular はデータをコンポーネントが持ち、画面を移ると捨てるので、古い一覧が出る場所がない
- **楽観的更新の「元に戻す」は、7 つとも書いていない**。仮の値は「送信中の間だけ」使うものとして持ち（transition・`isPending`・`formData`）、送信が終われば本物（props・loader の値）に戻る。成功していれば本物はもう新しい値。違いは「送信中」がいつ終わるか: Next.js は Server Action の応答（描き直した画面を含む）が届いたとき、React Router は action の後の loader の読み直しが終わったとき（自動）、TanStack は `onSettled` が返した Promise が終わったとき（自分で await を書く）。SolidStart は React Router の `fetcher.formData` と同じく、ルーターが「送信中の値」を持ち、読み直しが終わるまで消さない。Nuxt・SvelteKit・Angular は仕組みがなく、自分の状態（`ref`・`$state`・`signal`）で持つ。その場合、**読み直しが終わってから消す**（Nuxt は `refreshNuxtData` を await、SvelteKit は `update()` を await。SvelteKit のストリーミングのコメントは、新しい Promise まで待つ）のを自分で書く。先に消すと古い値が一度見える
- **JS なしで動くかは、フォームの送り先が「ページの URL への POST」かどうか**。React Router の action と SvelteKit の form actions はページの URL への POST そのもので、ブラウザの `<form>` そのまま。Next.js の Server Action も、React が hidden の項目を足して「このページへの POST」にしてくれる（クライアントの関数を挟むと失う）。SolidStart の `action` はサーバー関数の URL への POST で、JS なしのときはサーバーが 302 とクッキーで「送信」を持ち帰らせて、同じ形にする。TanStack Start のサーバー関数・Nuxt のサーバールートは JSON を受ける RPC で、画面はブラウザが描く前提なので、JS なしの面倒は見ない。Angular にはそもそもアプリのサーバーの送り先がない
- **二重送信は、「送信中」の印がいつ付くか** で決まる。SolidStart（ルーターがクリックの中で同期に印を付け、細かい単位で DOM を直す）・Nuxt（`ref` を同期に読む）・Angular（Signal Forms の `submit()` が送信中を見る）は、ボタンを押せなくする・旗を見るだけで止まった。SvelteKit は `disabled` が DOM に入るのが次の描画なので、同じタスクの中の 2 回目の送信を `cancel()` で止める必要があった（外すと 2 件作られた。TanStack Start の `useRef` と同じ）
- **Go で言うと**: React Router の action は `http.HandleFunc` で POST を受けて `http.Redirect(w, r, url, 303)` する素朴な形に一番近い。Next.js の Server Action は、そのハンドラを「関数呼び出し」に見せかけて、応答に描き直した画面を同梱する。TanStack のサーバー関数は JSON の RPC エンドポイントで、画面の更新はクライアントの仕事。SvelteKit の form actions は `http.HandleFunc` で POST を受けて `http.Redirect(w, r, url, 303)` する形（React Router と同じ）に、`use:enhance` で「JS があれば fetch に替えて部分的に描き直す」を足したもの。SolidStart は同じ形を「関数呼び出し」に見せかけ、JS なしのときは失敗をフラッシュメッセージのクッキーで持ち帰らせ、JS があるときは読み直した結果まで同じ応答に入れる。Nuxt は自分の JSON の API（BFF）をブラウザから叩く SPA。Angular は BFF もなく、SPA から本物の API を直接叩く

## 確かめた数字

API を `API_DELAY_MS=1000`（すべての API を 1 秒遅らせる）で立て、Playwright の Chromium で 100ms ごとに画面を記録した（押した瞬間を 0。7 つとも同じスクリプト）。

| 操作 | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ステータスを押してから仮の値が出るまで | 最初の記録（〜1ms）で出ていた | 約 100ms | 約 100ms | 最初の記録（〜1ms）で出ていた | 最初の記録（〜1ms） | 最初の記録（〜1ms） | 約 100ms |
| ステータスの送信中（ボタンが押せない間） | 押せる（今の値以外） | 約 3.1 秒 | 約 4.1 秒 | 約 2.1 秒 | 約 2.1 秒 | 約 4.2 秒 | 約 1.0 秒 |
| コメントの送信中のものが出るまで → 一覧に入るまで | 〜1ms → 3.1 秒 | 約 100ms → 3.1 秒 | 約 100ms → 4.1 秒 | 〜1ms → 2.1 秒 | 〜1ms → 2.1 秒 | 〜1ms → 4.2 秒 | 約 100ms → 1.0 秒 |
| 編集の「保存」→ 新しいタイトルが出るまで | 2.5 秒（2.2 秒まで編集の画面のまま「保存中…」） | 3.1 秒（1 秒で URL が変わり、2.1 秒から読み込み中） | 4.2 秒（間は編集の画面のまま「保存中…」） | 3.1 秒（間は編集の画面のまま「保存中…」） | 2.1 秒（間は編集の画面のまま「保存中…」） | 4.2 秒（間は編集の画面のまま「保存中…」） | 2.1 秒（1.0 秒で詳細に移り、読み込み中） |
| 同上、TanStack で `clearCache` の代わりに `invalidate()` |  | 2.0 秒で **直す前のタイトル** → 3.1 秒で新しいタイトル |  |  |  |  |  |
| ステータスを変えて「タスクの一覧へ」→ 一覧の行 | 2.2 秒で新しいステータス（古い値は出ない） | 2.1 秒で新しいステータス（古い値は出ない） | 2.1 秒で新しいステータス（古い値は出ない） | 2.1 秒で新しいステータス（古い値は出ない） | 1.0 秒で新しいステータス（古い値は出ない） | 2.1 秒で新しいステータス（古い値は出ない） | 1.0 秒で新しいステータス（古い値は出ない） |
| 「作成」を 2 回押して Enter（作られた件数） | 1 件 | 1 件（`isPending` だけで止めていたときは 3 件） | 1 件 | 1 件 | 1 件 | 1 件（`cancel()` を外すと 2 件） | 1 件 |

- **Next.js** は押した直後の記録で仮の値が出ていた（ガイドの「updates the UI on the current frame」の通り）。TanStack・React Router・Angular は、押した直後の記録ではまだ古い値で、次の記録（約 100ms 後）で出ていた。100ms ごとの記録なので実際はそれより短い。どこで遅れているかまでは確かめていない（Angular は zoneless の変更検知の予約の後と思われる）
- **Next.js** は、Server Action の中で PATCH（1 秒）→ redirect 先の画面をサーバーで描く（ログインの確かめとタスクの取得が並んで 1 秒）で 2 秒あまり。ステータスとコメントでは、描き直した今の画面が action と同じ応答で届く
- **TanStack** は、サーバー関数（PATCH 1 秒）→ `invalidate` の読み直し（`beforeLoad` の `get-session` 1 秒 → loader 1 秒）で 3 秒
- **React Router** は 1 回の送信で API の待ちが 4 回分ある（内訳は数字からの見立て）: action の `.data` リクエストの中で middleware の `get-session`（1 秒）→ PATCH（1 秒）、その後の再検証の `.data` で middleware（1 秒）→ loader（1 秒）。ログインの確かめが毎回直列に入るのは 06・07 章と同じウォーターフォール
- **Nuxt** は、サーバールートの PATCH（1 秒）→ `refreshNuxtData` でサーバールートの GET（1 秒）で 2 秒。編集は、PATCH → 取り直し → `navigateTo` の `auth` ミドルウェアの get-session（1 秒）で 3 秒（内訳は数字からの見立て）
- **SolidStart** は、action の中の PATCH（1 秒）→ 同じ応答の中でサーバーが読み直す（タスクとコメントが並んで 1 秒）で 2 秒。書いた後のリクエストは `POST /_server` の 1 本だけだった（single flight）
- **SvelteKit** は 1 回の送信で API の待ちが 4 回分ある（数字からの見立て）: action の POST の中で `handle` の get-session（1 秒）→ PATCH（1 秒）、その後の `refreshAll` の `__data.json` でまた `handle`（1 秒）→ `load`（1 秒）。ログインの確かめが毎回直列に入るのは 06・07 章と同じウォーターフォールで、React Router と同じ形
- **Angular** が一番短いのは、書いた後に読み直さず、PATCH・POST の応答をそのまま使うから（1 秒 = API 1 回分）。そのかわり、別の人の書き込みは画面を移るまで見えない

## テスト

- **入力を API の本文にする関数**: 知らない選択肢を送らない、空の期限・担当者を `null` にする、422 の `issues` を入力欄に振り分ける（[next](../apps/next/lib/task-form.test.ts)・[tanstack](../apps/tanstack/src/lib/task-form.test.ts)）
- **Next.js の Server Action**（[task-actions.test.ts](../apps/next/app/(authed)/projects/[projectId]/task-actions.test.ts)）: `next/headers`・`next/navigation`・`next/cache` を `vi.mock` で差し替えて関数として呼ぶ。Cookie と Origin を付けて POST・`revalidatePath` を呼んでから詳細へ redirect・422 で送った値を返す・401 でログイン画面へ・bind した ID が不正なら API を呼ばない
- **TanStack のサーバー関数**（[tasks.test.ts](../apps/tanstack/src/server/tasks.test.ts)）: 07 章と同じく `createServerFn` を「validator → handler を呼ぶだけ」に差し替える。422 を値で返す・401 で redirect を投げる・知らないステータスと不正な ID は API を呼ぶ前に止める
- **React Router の action**（[mutations.test.ts](../apps/react-router/app/routes/mutations.test.ts)）: FormData の `Request` を作って action をそのまま呼ぶ。成功は 302 で詳細へ・422 は `data()` の status 422 と送った値・`intent` で分ける・知らない `intent` は 400
- **部品**: タスクの詳細に編集へのリンクと、ステータスの欄に差し込んだ部品が出る（Next.js・TanStack）
- **Nuxt**（[mutations.test.ts](../apps/nuxt/test/nuxt/mutations.test.ts)）: 入力を API の本文にする関数・422 の振り分け・403/404 の文言。`TaskForm` が 422 で入力欄の横にエラーを出して入力を残す（`registerEndpoint` でサーバールートを差し替え、送った本文も確かめる）、詳細のステータスが PATCH の後に取り直して変わる・失敗で元に戻る、コメントの失敗で本文が戻る。サーバールートは Nitro の自動 import に頼るので単体テストせず、curl とブラウザで確かめた（05 章からの方針）
- **SolidStart**（[task-form.test.ts](../apps/solid/src/lib/task-form.test.ts)・[server/tasks.test.ts](../apps/solid/src/lib/server/tasks.test.ts)・[views.test.tsx](../apps/solid/src/components/views.test.tsx)）: フォームの値を API の本文にする関数（`URLSearchParams`・`Map` からも読む）・422 の振り分け・hidden の ID。サーバー関数の中身は `getRequestEvent` を差し替えて呼ぶ: Cookie と Origin を付けて POST し詳細へ redirect・422 は `json` の結果と送った値（`X-Revalidate` が空）・401 は Referer を戻り先にログイン画面へ・不正な ID と知らないステータスは API を呼ばない。部品は詳細の編集リンクとステータスの差し込み口、一覧の「タスクを作る」
- **SvelteKit**（[mutations.test.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/mutations.test.ts>)・[task-form.test.ts](../apps/svelte/src/lib/task-form.test.ts)・[forms.svelte.test.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/forms.svelte.test.ts>)）: FormData の `Request` を作って `actions.default`・`actions.status`・`actions.comment` をそのまま呼ぶ（React Router の action のテストと同じ形）。Cookie と Origin を付けて POST・成功は 303 で詳細へ・422 は `fail(422)` の `fieldErrors` と送った値・401 でログイン画面へ（`?/status` を残さない）・403/404 は「見つかりません」・知らないステータスは API を呼ばずに 400。フォームの部品は 422 の表示と値の保持・編集のリンク・ステータスのボタン
- **Angular**（[task-values.spec.ts](../apps/angular/src/app/task-values.spec.ts)・[mutations.spec.ts](../apps/angular/src/app/mutations.spec.ts)）: 入力を API の本文にする関数と 422・403・404・401 の振り分け。アプリと同じルートと設定で `RouterTestingHarness` + `HttpTestingController`: 作成の 422 で入力欄の横にエラーと打った値が残り、打ち直すとその欄のエラーが消え、直して送ると詳細へ移る・続けて submit しても POST は 1 回・編集は読み込んだ値が入り PATCH の後に詳細へ・ステータスは押した直後に変わり送信中は押せず、成功は応答で確定、503 なら元に戻して理由を出す・コメントは送信中のものを出して入力を空にし、応答を一覧に足す、422 なら理由と送った文を戻す
- フォームの操作（楽観的更新の見え方・二重送信・JS なし）は、上の通り Playwright で確かめた（React の 3 つは単体テストにしていない）。E2E（[11 章](11-testing.md)）は作成・ステータス・コメントの成功の 1 通りだけを流す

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
- Nuxt
  - [server/api/projects/[projectId]/tasks.post.ts](<../apps/nuxt/server/api/projects/[projectId]/tasks.post.ts>)・[server/api/tasks/[taskId].patch.ts](<../apps/nuxt/server/api/tasks/[taskId].patch.ts>)・[server/api/tasks/[taskId]/comments.post.ts](<../apps/nuxt/server/api/tasks/[taskId]/comments.post.ts>)・[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)（サーバールート）
  - [app/components/TaskForm.vue](../apps/nuxt/app/components/TaskForm.vue)（`v-model` と `$fetch`）・[TaskStatusControl.vue](../apps/nuxt/app/components/TaskStatusControl.vue)・[CommentForm.vue](../apps/nuxt/app/components/CommentForm.vue)（`refreshNuxtData`）
  - [pages/projects/[projectId]/tasks/new.vue](<../apps/nuxt/app/pages/projects/[projectId]/tasks/new.vue>)・[tasks/[taskId]/edit.vue](<../apps/nuxt/app/pages/projects/[projectId]/tasks/[taskId]/edit.vue>)・[tasks/[taskId]/index.vue](<../apps/nuxt/app/pages/projects/[projectId]/tasks/[taskId]/index.vue>)
  - [shared/utils/task-form.ts](../apps/nuxt/shared/utils/task-form.ts)・[app/utils/project-key.ts](../apps/nuxt/app/utils/project-key.ts)
- SolidStart
  - [src/lib/tasks.ts](../apps/solid/src/lib/tasks.ts)（`action`）・[src/lib/server/tasks.ts](../apps/solid/src/lib/server/tasks.ts)（中身のサーバー関数）
  - [src/components/TaskForm.tsx](../apps/solid/src/components/TaskForm.tsx)（`useSubmission`）・[TaskStatusControl.tsx](../apps/solid/src/components/TaskStatusControl.tsx)・[CommentForm.tsx](../apps/solid/src/components/CommentForm.tsx)（`useSubmissions`）
  - [src/routes/(authed)/projects/[projectId]/tasks/new.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/tasks/new.tsx>)・[tasks/[taskId]/edit.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/tasks/[taskId]/edit.tsx>)・[tasks/[taskId]/index.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/tasks/[taskId]/index.tsx>)
  - [src/lib/task-form.ts](../apps/solid/src/lib/task-form.ts)
- SvelteKit
  - [tasks/new/+page.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/new/+page.server.ts>)・[tasks/[taskId=id]/edit/+page.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/edit/+page.server.ts>)・[tasks/[taskId=id]/+page.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.server.ts>)（actions）
  - [tasks/TaskForm.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/TaskForm.svelte>)（`use:enhance`）・[TaskStatusControl.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/TaskStatusControl.svelte>)・[CommentForm.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/CommentForm.svelte>)（楽観的更新）・[tasks/[taskId=id]/+page.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.svelte>)
  - [src/lib/server/tasks.ts](../apps/svelte/src/lib/server/tasks.ts)・[src/lib/task-form.ts](../apps/svelte/src/lib/task-form.ts)
- Angular
  - [src/app/tasks-api.ts](../apps/angular/src/app/tasks-api.ts)（`HttpClient` で書く）・[src/app/task-values.ts](../apps/angular/src/app/task-values.ts)
  - [src/app/project/task-form.ts](../apps/angular/src/app/project/task-form.ts)・[task-form.html](../apps/angular/src/app/project/task-form.html)（Signal Forms の `submission`）
  - [src/app/project/task-new.ts](../apps/angular/src/app/project/task-new.ts)・[task-edit.ts](../apps/angular/src/app/project/task-edit.ts)・[src/app/app.routes.ts](../apps/angular/src/app/app.routes.ts)
  - [src/app/project/task-status.ts](../apps/angular/src/app/project/task-status.ts)（ステータスの楽観的更新）・[task-detail.ts](../apps/angular/src/app/project/task-detail.ts)（`httpResource` の `set()`）・[comments.ts](../apps/angular/src/app/project/comments.ts)
