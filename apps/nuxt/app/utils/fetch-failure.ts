// $fetch の例外（FetchError）から、ステータスとサーバールートが返した FormFailure を取り出す
export const fetchStatus = (error: unknown): number | undefined =>
  (error as { statusCode?: number } | null)?.statusCode

export const toFailure = (error: unknown, fallback: string): FormFailure => {
  const data = (error as { data?: unknown } | null)?.data
  return data && typeof data === 'object' && (data as { ok?: unknown }).ok === false
    ? (data as FormFailure)
    : { ok: false, message: fallback, fieldErrors: {} }
}
