export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'validation_failed'
  | 'invalid_reference'
  | 'not_found'
  | 'simulated_failure'
  | 'internal_error'

export type Issue = { path: string; message: string }

export type ErrorBody = {
  error: {
    code: ErrorCode
    message: string
    issues?: Issue[]
  }
}

export const errorBody = (
  code: ErrorCode,
  message: string,
  issues?: Issue[],
): ErrorBody => ({
  error: issues ? { code, message, issues } : { code, message },
})

export const notMember = () =>
  errorBody('forbidden', 'このプロジェクトのメンバーではありません')
