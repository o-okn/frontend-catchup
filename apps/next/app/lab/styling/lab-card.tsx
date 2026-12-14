import styles from "./lab-card.module.css";

type Props = {
  id: number;
  label: string;
  selected: boolean;
  accent: string;
  onSelect: (id: number) => void;
};

export function LabCard({ id, label, selected, accent, onSelect }: Props) {
  return (
    <button
      type="button"
      data-testid="card"
      aria-pressed={selected}
      // 状態で切り替えるのはクラス、値そのものはインラインのスタイル
      className={selected ? `${styles.card} ${styles.selected}` : styles.card}
      style={{ borderColor: selected ? accent : undefined }}
      onClick={() => onSelect(id)}
    >
      <h2 className={styles.title} data-testid="card-title">
        {label}
      </h2>
      {/* "meta" はそのままの名前でも付け、親の :global(.meta) から届くようにする */}
      <small className={`meta ${styles.meta}`} data-testid="card-meta">
        子の .meta
      </small>
    </button>
  );
}
