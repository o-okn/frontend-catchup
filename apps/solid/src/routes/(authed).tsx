import {
  createAsync,
  useIsRouting,
  useLocation,
  type RouteDefinition,
  type RouteSectionProps
} from "@solidjs/router";
import { Show } from "solid-js";
import UserMenu from "~/components/UserMenu";
import { getUser } from "~/lib/auth";

// ログイン後の全画面で共通の枠。(authed) はフォルダ名のかっこで、URL には出ない（ルートグループ）
const here = (location: { pathname: string; search: string }) =>
  location.pathname + location.search;

export const route = {
  preload: ({ location }) => {
    void getUser(here(location));
  }
} satisfies RouteDefinition;

export default function AuthedLayout(props: RouteSectionProps) {
  const location = useLocation();
  // deferStream: ログインを確かめ終わるまで HTML を流し始めない（未ログインなら 302 で返せる）。
  // 戻り先（path）が query のキーに入るので、遷移のたびに確かめ直す
  const user = createAsync(() => getUser(here(location)), { deferStream: true });
  // 遷移は transition の中で進む。データがそろうまで前の画面を出したままなので、その間を知らせる
  const isRouting = useIsRouting();

  return (
    <>
      <UserMenu user={user()} />
      <Show when={isRouting()}>
        <p class="fixed top-2 left-1/2 -translate-x-1/2 rounded bg-blue-600 px-2 py-1 text-sm text-white">
          読み込み中…
        </p>
      </Show>
      <div classList={{ "opacity-50": isRouting() }}>{props.children}</div>
    </>
  );
}
