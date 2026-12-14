import { Form, Link, Outlet, useNavigation } from "react-router";
import type { Route } from "./+types/authed";
import { userContext } from "~/context";
import { requireUser } from "~/lib/session.server";

// v8 では middleware が常に有効。loader は親子で並んで動くので、親の loader では子の loader を守れない。
// middleware は loader より前に、親から子の順に動くので、ここで止めればこの下の loader・action は動かない
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, context }) => {
    context.set(userContext, await requireUser(request));
  },
];

// ヘッダーにユーザーの名前を出すため。loader があるので、ブラウザでの遷移でもサーバーへの
// .data リクエストが起き、そのたびに上の middleware が動く
export function loader({ context }: Route.LoaderArgs) {
  return { user: context.get(userContext) };
}

export default function AuthedLayout({ loaderData }: Route.ComponentProps) {
  // 遷移先の loader を待っている間は "loading"。画面は前のページのまま
  const navigation = useNavigation();
  const loading = navigation.state === "loading";
  return (
    <div className="mx-auto w-full max-w-2xl p-8">
      <header className="mb-6 flex items-center justify-between text-sm">
        <Link to="/" className="font-bold">
          タスク管理
        </Link>
        <Form
          method="post"
          action="/logout"
          className="flex items-center gap-3"
        >
          <span>{loaderData.user.name}</span>
          <button type="submit" className="underline">
            ログアウト
          </button>
        </Form>
      </header>
      {loading && (
        <p role="status" className="mb-2 text-sm text-zinc-600">
          読み込み中…
        </p>
      )}
      <div className={loading ? "opacity-50" : undefined}>
        <Outlet />
      </div>
    </div>
  );
}
