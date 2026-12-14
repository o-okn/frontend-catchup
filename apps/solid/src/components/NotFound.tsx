import { A } from "@solidjs/router";
import { HttpStatusCode } from "@solidjs/start";

// 「見つかりません」。HttpStatusCode は SSR の応答のステータスを 404 にする（HTML を流し始める前に描かれたときだけ）
export default function NotFound(props: { what?: string }) {
  return (
    <div>
      <HttpStatusCode code={404} />
      <h2 class="mb-2 text-xl font-bold">見つかりません</h2>
      <p role="alert" class="text-red-600">
        {props.what ?? "ページ"}が見つかりません。
      </p>
      <A href="/" class="mt-2 inline-block underline">
        プロジェクトの一覧へ
      </A>
    </div>
  );
}
