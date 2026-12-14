// URL の :projectId・:taskId は文字列。正の整数だけを ID として通し、それ以外は null
export const parseId = (value: unknown): number | null => {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}
