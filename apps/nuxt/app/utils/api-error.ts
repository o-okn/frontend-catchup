import type { NuxtError } from '#app'

// useFetch の error（NuxtError）から、サーバールートが返したステータスと文言を取り出す
export const errorStatus = (error: NuxtError | null | undefined): number | undefined =>
  error?.status ?? error?.statusCode

export const errorMessage = (error: NuxtError | null | undefined): string | undefined => {
  // サーバールートの createError の message は、応答の本文（error.data）に入る
  const body = error?.data
  if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
    return body.message
  }
  return error?.message
}

// 403（メンバーでない）は 404 と同じ「見つかりません」にする（プロジェクトがあることを知らせない）
export const isNotFound = (error: NuxtError | null | undefined): boolean => {
  const status = errorStatus(error)
  return status === 404 || status === 403
}
