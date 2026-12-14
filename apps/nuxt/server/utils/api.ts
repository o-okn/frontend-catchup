import type { H3Event } from 'h3'
import { createClient, type ErrorBody } from 'api/client'

export type User = { id: string; name: string; email: string }

export const apiUrlOf = (event: H3Event): string => useRuntimeConfig(event).apiUrl

// ブラウザから来たリクエストの Cookie ヘッダーだけを API に渡す
export const requestCookie = (event: H3Event): string => getRequestHeader(event, 'cookie') ?? ''

// ブラウザの Cookie を付けて API を呼ぶ型付きクライアント
export const apiClient = (event: H3Event) =>
  createClient(apiUrlOf(event), { headers: { cookie: requestCookie(event) } })

// API の失敗（401・403・404・503 など）を、同じステータスのままページへ返す
export const throwApiError = async (res: { status: number; json: () => Promise<unknown> }) => {
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
  throw createError({
    statusCode: res.status,
    message: body?.error?.message ?? `API が ${res.status} を返しました`,
  })
}

// /api/auth/* への POST には Origin が要る。ブラウザが付けてきたものをそのまま渡し、
// 許可するかは API（WEB_ORIGINS）に決めさせる
export const requestOrigin = (event: H3Event): Record<string, string> => {
  const origin = getRequestHeader(event, 'origin')
  return origin ? { Origin: origin } : {}
}

// API の Set-Cookie を、ブラウザへの応答に書き写す
export const copySetCookie = (event: H3Event, res: Response): void => {
  for (const cookie of res.headers.getSetCookie()) {
    appendResponseHeader(event, 'set-cookie', cookie)
  }
}

// 書き込み用の API クライアント。Cookie に加えて、ブラウザが付けた Origin も API に渡す
// （知らない Origin からの変更は API にも断らせる）
export const mutationClient = (event: H3Event) =>
  createClient(apiUrlOf(event), { headers: { cookie: requestCookie(event), ...requestOrigin(event) } })

// 書き込みの失敗を、同じステータスとフォームに出す形の本文（FormFailure）で返す。
// 401 はそのまま 401（ページがログイン画面へ移す）
export const formFailure = async (
  event: H3Event,
  res: { status: number; json: () => Promise<unknown> },
): Promise<FormFailure> => {
  const body = (await res.json().catch(() => null)) as ErrorBody | null
  if (res.status === 401) {
    throw createError({ statusCode: 401, message: body?.error.message ?? 'ログインしてください' })
  }
  setResponseStatus(event, res.status)
  return toFormFailure(res.status, body?.error.issues)
}
