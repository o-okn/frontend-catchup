import type { H3Event } from 'h3'

export type User = { id: string; name: string; email: string }

export const apiUrlOf = (event: H3Event): string => useRuntimeConfig(event).apiUrl

// ブラウザから来たリクエストの Cookie ヘッダーだけを API に渡す
export const requestCookie = (event: H3Event): string => getRequestHeader(event, 'cookie') ?? ''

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
