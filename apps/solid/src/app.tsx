import { MetaProvider, Title } from "@solidjs/meta";
import { revalidate, Router } from "@solidjs/router";
import { HttpStatusCode } from "@solidjs/start";
import { FileRoutes } from "@solidjs/start/router";
import { ErrorBoundary, Suspense } from "solid-js";
import RouteError from "~/components/RouteError";
import "./app.css";

export default function App() {
  return (
    <Router
      root={props => (
        <MetaProvider>
          <Title>タスク管理 - SolidStart</Title>
          {/* いちばん外の境界。ログインの確かめ（getUser）の失敗など、内側の境界の外で投げられたものを受ける */}
          <ErrorBoundary
            fallback={(error, reset) => (
              <main class="mx-auto max-w-2xl p-6">
                <HttpStatusCode code={500} />
                <RouteError
                  error={error}
                  what="ページ"
                  retry={async () => {
                    await revalidate();
                    reset();
                  }}
                />
              </main>
            )}
          >
            <Suspense>{props.children}</Suspense>
          </ErrorBoundary>
        </MetaProvider>
      )}
    >
      <FileRoutes />
    </Router>
  );
}
