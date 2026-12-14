import { Link, isRouteErrorResponse, useRevalidator } from "react-router";

// ルートの ErrorBoundary の中身。loader が投げた data()（404・503 など）と、それ以外の例外を分ける
export function RouteErrorView({ error }: { error: unknown }) {
  const revalidator = useRevalidator();
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <div>
        <p className="font-semibold">{String(error.data)}</p>
        <Link to="/" className="text-sm underline">
          プロジェクトの一覧へ
        </Link>
      </div>
    );
  }
  return (
    <div role="alert" className="rounded border border-red-300 p-4">
      <p>
        {isRouteErrorResponse(error)
          ? String(error.data)
          : "読み込めませんでした"}
      </p>
      {/* 今のページの loader をもう一度動かす */}
      <button
        type="button"
        className="mt-2 underline"
        disabled={revalidator.state === "loading"}
        onClick={() => revalidator.revalidate()}
      >
        もう一度
      </button>
    </div>
  );
}
