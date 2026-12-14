import { createSignal, For } from "solid-js";
import LabStylingCard from "./LabStylingCard";
import "./lab-styling-global.css";
import styles from "./StylingLab.module.css";

// スタイリングの実験（docs/14-styling.md）。ページは src/routes/lab/styling.tsx。
// このページだけ、Tailwind ではなく CSS Modules（*.module.css）とグローバルの CSS で書く
const accents = { orange: "#b45309", purple: "#7c3aed" } as const;
const cards = [1, 2, 3].map(id => ({ id, label: `カード ${id}` }));

export default function StylingLab() {
  const [selected, setSelected] = createSignal(1);
  const [accent, setAccent] = createSignal<string>(accents.orange);
  const toggleAccent = () =>
    setAccent(a => (a === accents.orange ? accents.purple : accents.orange));

  return (
    <main class={styles.page} data-testid="lab-styling">
      <h1 class={styles.title} data-testid="page-title">
        スタイリングの実験（SolidStart）
      </h1>
      <p>
        親と子の部品に同じクラス名（.title・.meta）を書いても、CSS Modules
        はクラス名をファイルごとに変えるので漏れない。カードを押すと選択が移り、枠の色は style で当てている。
      </p>
      <p class="meta" data-testid="page-meta">
        親の .meta（子と同じクラス名。親はスタイルを書かない）
      </p>
      <p class={`lab-note ${styles.note}`} data-testid="global-vs-component">
        グローバルの .lab-note と、この部品の .note を両方当てた段落
      </p>
      <p class={`text-red-700 ${styles.note}`} data-testid="tailwind-vs-component">
        Tailwind の text-red-700 と、この部品の .note を両方当てた段落
      </p>
      <p>
        <button type="button" data-testid="accent" onClick={toggleAccent}>
          強調の色を切り替える（今: {accent() === accents.orange ? "橙" : "紫"}）
        </button>
      </p>
      <div class={styles.cards}>
        <For each={cards}>
          {card => (
            <LabStylingCard
              id={card.id}
              label={card.label}
              selected={selected() === card.id}
              accent={accent()}
              onSelect={setSelected}
            />
          )}
        </For>
      </div>
    </main>
  );
}
