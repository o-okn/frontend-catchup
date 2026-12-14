import { createContext } from "react-router";
import type { User } from "./lib/session.server";

// middleware がログイン中のユーザーを入れ、この下の loader・action が読む。
// 既定値なしなので、入れる前に読むと例外になる
export const userContext = createContext<User>();
