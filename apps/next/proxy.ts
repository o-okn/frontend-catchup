import { NextResponse, type NextRequest } from "next/server";
import { sessionCookieNames } from "@/lib/session-cookie";

// 楽観的な確かめ: Cookie があるかだけを見る（API には問い合わせない）。
// Cookie が本物かどうかは、データを取るところ（lib/session.ts の getCurrentUser）で確かめる
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // ログイン画面と、API を呼ばない実験のページ（/lab/...）は Cookie がなくても通す
  if (pathname === "/login" || pathname.startsWith("/lab/")) {
    return NextResponse.next();
  }
  const hasSession = sessionCookieNames.some((name) =>
    request.cookies.has(name),
  );
  if (hasSession) {
    return NextResponse.next();
  }
  const url = new URL("/login", request.url);
  url.searchParams.set("redirect", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
