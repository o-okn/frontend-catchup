import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  // API を呼ばない実験のページ。authed のレイアウトの外なので、ログインは要らない
  route("lab/reactivity", "routes/lab-reactivity.tsx"),
  route("lab/styling", "routes/lab-styling.tsx"),
  // URL に出ないレイアウト。この下はログイン必須（middleware で守る）
  layout("routes/authed.tsx", [
    index("routes/home.tsx"),
    // プロジェクトの画面の共通部分。この下の 2 つは <Outlet /> に入る
    route("projects/:projectId", "routes/project.tsx", [
      index("routes/project-tasks.tsx"),
      // tasks/:taskId より tasks/new（固定の名前）が先に合う
      route("tasks/new", "routes/task-new.tsx"),
      route("tasks/:taskId", "routes/task.tsx"),
      route("tasks/:taskId/edit", "routes/task-edit.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
