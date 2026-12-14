"use client";

import { useState } from "react";
import { LabCard } from "./lab-card";
import styles from "./styling-lab.module.css";

const accents = { "#b45309": "橙", "#7c3aed": "紫" } as const;
type Accent = keyof typeof accents;

export function StylingLab() {
  const [selected, setSelected] = useState(1);
  const [accent, setAccent] = useState<Accent>("#b45309");

  return (
    <main data-testid="lab-styling" className="p-4">
      <h1 className={styles.title} data-testid="page-title">
        スタイリングの実験（Next.js）
      </h1>
      <p>
        親と子に同じ .title・.meta を書く。CSS Modules はクラス名をファイルごとに書き換えるので、互いに当たらない。
      </p>
      <p className="meta" data-testid="page-meta">
        親の .meta（子と同じクラス名。親はスタイルを書かない）
      </p>
      <p className={`lab-note ${styles.note}`} data-testid="global-vs-component">
        グローバルの .lab-note とコンポーネントの .note を両方当てた段落
      </p>
      <p className={`text-red-700 ${styles.note}`} data-testid="tailwind-vs-component">
        Tailwind の text-red-700 とコンポーネントの .note を両方当てた段落
      </p>
      <p>
        <button
          type="button"
          data-testid="accent"
          onClick={() => setAccent((a) => (a === "#b45309" ? "#7c3aed" : "#b45309"))}
        >
          強調の色を切り替える（今: {accents[accent]}）
        </button>
      </p>
      <div className={styles.cards}>
        {[1, 2, 3].map((id) => (
          <LabCard
            key={id}
            id={id}
            label={`カード ${id}`}
            selected={id === selected}
            accent={accent}
            onSelect={setSelected}
          />
        ))}
      </div>
    </main>
  );
}
