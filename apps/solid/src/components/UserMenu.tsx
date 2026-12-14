import { Show } from "solid-js";
import { logout } from "~/lib/auth";

export default function UserMenu(props: { user: { name: string } | undefined }) {
  return (
    <Show when={props.user}>
      {user => (
        <header class="flex items-center justify-end gap-3 border-b px-6 py-2 text-sm">
          <span>ログイン中: {user().name}</span>
          {/* JS が届く前でも普通のフォームの POST として動く */}
          <form action={logout} method="post">
            <button type="submit" class="rounded border px-2 py-1">
              ログアウト
            </button>
          </form>
        </header>
      )}
    </Show>
  );
}
