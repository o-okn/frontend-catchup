// <ErrorBoundary> の fallback。「もう一度」は query のキャッシュを捨ててから境界を戻す
export default function RouteError(props: {
  error: unknown;
  what: string;
  retry: () => void;
}) {
  return (
    <div role="alert" class="text-red-600">
      {props.what}を読み込めませんでした:{" "}
      {props.error instanceof Error ? props.error.message : String(props.error)}
      <button type="button" class="ml-2 underline" onClick={() => props.retry()}>
        もう一度
      </button>
    </div>
  );
}
