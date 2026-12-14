import { getCurrentUser } from "@/lib/session";
import { logout } from "../auth-actions";

export async function CurrentUser() {
  const user = await getCurrentUser();
  return (
    <form action={logout} className="flex items-center gap-3 text-sm">
      <span>{user.name}</span>
      <button type="submit" className="underline">
        ログアウト
      </button>
    </form>
  );
}
