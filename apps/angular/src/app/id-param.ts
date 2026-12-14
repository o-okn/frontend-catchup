import { CanMatchFn } from '@angular/router';

// URL の :projectId・:taskId は文字列。正の整数だけを ID として通し、それ以外は null
export const parseId = (value: unknown): number | null => {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
};

// ルートの canMatch に付ける。パラメータが正の整数でなければこのルートに合わず、'**'（404）へ進む
export const idParam =
  (name: string): CanMatchFn =>
  (route, segments) => {
    const index = route.path?.split('/').indexOf(`:${name}`) ?? -1;
    return parseId(segments[index]?.path) !== null;
  };
