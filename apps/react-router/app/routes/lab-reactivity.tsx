import { ReactivityLab } from "~/components/reactivity-lab";

// API を呼ばない実験のページ。routes.ts で authed のレイアウトの外に置くので、ログインは要らない
export default function LabReactivity() {
  return <ReactivityLab />;
}
