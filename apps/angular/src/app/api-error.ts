import { HttpErrorResponse } from '@angular/common/http';

// 403（メンバーでない）は 404 と同じ「見つかりません」にする（プロジェクトがあることを知らせない）
export const isNotFound = (error: unknown): boolean =>
  error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403);

export const errorMessage = (error: unknown): string => {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { error?: { message?: string } } | null;
    return body?.error?.message ?? `API が ${error.status} を返しました`;
  }
  return error instanceof Error ? error.message : String(error);
};
