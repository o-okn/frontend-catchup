import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  // URL に出ないレイアウト。この下はログイン必須（middleware で守る）
  layout("routes/authed.tsx", [
    index("routes/home.tsx"),
    // プロジェクトの画面の共通部分。この下の 2 つは <Outlet /> に入る
    route("projects/:projectId", "routes/project.tsx", [
      index("routes/project-tasks.tsx"),
      route("tasks/:taskId", "routes/task.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
