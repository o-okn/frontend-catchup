// URL の `$projectId` などは文字列。正の整数だけを数に変える。
// ルートの `params.parse` が false を返すと、そのルートには合わなかったことになり、404 になる
export function parseId(value: string): number | false {
  return /^[1-9]\d*$/.test(value) ? Number(value) : false
}
