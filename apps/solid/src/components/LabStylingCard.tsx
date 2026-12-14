import styles from "./LabStylingCard.module.css";

// /lab/styling のカード。親と同じクラス名（.title・.meta）を CSS Modules で書く。ビルドがクラス名をファイルごとのハッシュに変えるので、互いに漏れない
export default function LabStylingCard(props: {
  id: number;
  label: string;
  selected: boolean;
  accent: string;
  onSelect: (id: number) => void;
}) {
  return (
    <button
      type="button"
      classList={{ [styles.card]: true, [styles.selected]: props.selected }}
      style={{ "border-color": props.selected ? props.accent : undefined }}
      data-testid="card"
      aria-pressed={props.selected}
      onClick={() => props.onSelect(props.id)}
    >
      <h2 class={styles.title} data-testid="card-title">
        {props.label}
      </h2>
      {/* 素の meta は、親が :global(.meta) で届かせるための目印 */}
      <small class={`${styles.meta} meta`} data-testid="card-meta">
        子の .meta
      </small>
    </button>
  );
}
