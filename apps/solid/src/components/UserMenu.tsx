import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { logout } from "~/lib/auth";

export default function UserMenu(props: { user: { name: string } | undefined }) {
  return (
    <header class="flex items-center justify-between gap-3 border-b px-6 py-2 text-sm">
      <A href="/" class="font-semibold">
        タスク管理
      </A>
      <Show when={props.user}>
        {user => (
          <div class="flex items-center gap-3">
            <span>ログイン中: {user().name}</span>
            {/* JS が届く前でも普通のフォームの POST として動く */}
            <form action={logout} method="post">
              <button type="submit" class="rounded border px-2 py-1">
                ログアウト
              </button>
            </form>
          </div>
        )}
      </Show>
    </header>
  );
}
