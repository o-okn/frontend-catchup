import { StylingLab } from "~/components/styling-lab";
import labGlobalHref from "~/components/styling-lab-global.css?url";
import type { Route } from "./+types/lab-styling";

// グローバルな CSS は、ルートの links で <link rel="stylesheet"> として出す（このルートに合ったときだけ）。
// CSS Modules はコンポーネントから import するだけ（Vite の CSS の扱い）
export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: labGlobalHref }];

// API を呼ばない実験のページ。routes.ts で authed のレイアウトの外に置くので、ログインは要らない
export default function LabStyling() {
  return <StylingLab />;
}
