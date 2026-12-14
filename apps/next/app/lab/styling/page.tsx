import "./lab-global.css";
import { StylingLab } from "./styling-lab";

// API を呼ばない実験のページ。ログインは要らない（proxy.ts で /lab/ を通す）。
// グローバルの CSS を先に import する。同じ詳細度のルールは、後に読まれた CSS Modules の .note が勝つ（docs/14）
export default function Page() {
  return <StylingLab />;
}
