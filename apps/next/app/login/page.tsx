import type { Metadata } from "next";
import { Suspense } from "react";
import { safeRedirect } from "@/lib/redirect";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン（Next.js）" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto w-full max-w-sm p-8">
      <h1 className="mb-4 text-2xl font-bold">ログイン</h1>
      <Suspense>
        <LoginFormWithRedirect searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginFormWithRedirect({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { redirect } = await searchParams;
  return <LoginForm redirectTo={safeRedirect(redirect)} />;
}
