import { useState } from 'react'
import styles from './StylingLab.module.css'
import { StylingLabCard } from './StylingLabCard'
// グローバルな CSS（クラス名はそのまま）。ルートのファイルではなく、ルートの component（コード分割される側）から読む。
// ルートのファイルの先頭で読むと、分割されない側に入り、全ページ共通の CSS に混ざる
import './styling-lab-global.css'

const accents = [
  { value: '#b45309', name: '橙' },
  { value: '#7c3aed', name: '紫' },
] as const

const cards = [1, 2, 3].map((id) => ({ id, label: `カード ${id}` }))

/** スタイリングの実験（docs/14-styling.md）。CSS Modules で書く */
export function StylingLab() {
  const [selected, setSelected] = useState(1)
  const [accentIndex, setAccentIndex] = useState(0)
  const accent = accents[accentIndex]

  return (
    <main className={styles.root} data-testid="lab-styling">
      <h1 className={styles.title} data-testid="page-title">
        スタイリングの実験（TanStack Start）
      </h1>
      <p>
        親と子のコンポーネントが同じクラス名（.title・.meta）を CSS Modules
        で書いている。カードを押すと選択が移る。
      </p>
      <p className="meta" data-testid="page-meta">
        親の .meta（子と同じクラス名。親はスタイルを書かない）
      </p>
      <p
        className={`lab-note ${styles.note}`}
        data-testid="global-vs-component"
      >
        グローバルの .lab-note とコンポーネントの .note を両方当てた段落
      </p>
      <p
        className={`text-red-700 ${styles.note}`}
        data-testid="tailwind-vs-component"
      >
        Tailwind の text-red-700 とコンポーネントの .note を両方当てた段落
      </p>
      <button
        type="button"
        className={styles.accent}
        data-testid="accent"
        onClick={() => setAccentIndex((i) => (i + 1) % accents.length)}
      >
        強調の色を切り替える（今: {accent.name}）
      </button>
      <div className={styles.cards}>
        {cards.map((card) => (
          <StylingLabCard
            key={card.id}
            id={card.id}
            label={card.label}
            selected={card.id === selected}
            accent={accent.value}
            onSelect={setSelected}
          />
        ))}
      </div>
    </main>
  )
}
