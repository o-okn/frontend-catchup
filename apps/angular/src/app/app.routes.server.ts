import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Server,
    // HTML にユーザーごとのデータ（転送キャッシュ）が入るので、共有のキャッシュに乗せない
    headers: { 'Cache-Control': 'private, no-store' },
  },
];
