// /lab/reactivity（docs/09-reactivity.md）の数え役。
// 直前の操作で何が何回動いたか。signal にすると数えること自体が変更検知を起こすので、ただのオブジェクトにする
export interface LabTask {
  id: number;
  title: string;
  done: boolean;
}

export const initialTasks = (): LabTask[] =>
  Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    title: `タスク ${i + 1}`,
    done: (i + 1) % 3 === 0,
  }));

const counts = { page: 0, rows: 0, derived: 0, effect: 0 };
type CountKey = keyof typeof counts;

// テンプレートの式から呼ぶ。null を返すので、[attr.…] に使っても属性は付かない
export const count = (key: CountKey): null => {
  counts[key] += 1;
  return null;
};

let op = 0;
// 変更検知が終わった後（次のフレームの後）に、数を DOM へ直接書く
export const report = (label: string) => {
  requestAnimationFrame(() =>
    setTimeout(() => {
      op += 1;
      const output = document.getElementById('lab-counts');
      if (output) {
        output.textContent = `#${op} ${label}\n${Object.entries(counts)
          .map(([key, value]) => `${key}=${value}`)
          .join(' ')}`;
      }
    }),
  );
};

export const run = (label: string, action: () => void) => {
  for (const key of Object.keys(counts) as CountKey[]) counts[key] = 0;
  action();
  report(label);
};
