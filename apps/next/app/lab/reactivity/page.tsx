import { ReactivityLab } from "./reactivity-lab";

// API を呼ばない実験のページ。ログインは要らない（proxy.ts で通す）
export default function Page() {
  return <ReactivityLab />;
}
