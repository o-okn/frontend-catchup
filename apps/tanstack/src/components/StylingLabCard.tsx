import styles from './StylingLabCard.module.css'

type Props = {
  id: number
  label: string
  selected: boolean
  accent: string
  onSelect: (id: number) => void
}

export function StylingLabCard({
  id,
  label,
  selected,
  accent,
  onSelect,
}: Props) {
  return (
    <button
      type="button"
      data-testid="card"
      aria-pressed={selected}
      className={selected ? `${styles.card} ${styles.selected}` : styles.card}
      style={{ borderColor: selected ? accent : undefined }}
      onClick={() => onSelect(id)}
    >
      <h2 className={styles.title} data-testid="card-title">
        {label}
      </h2>
      <small className={`${styles.meta} meta`} data-testid="card-meta">
        子の .meta
      </small>
    </button>
  )
}
