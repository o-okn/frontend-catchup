import { h } from '../lib/dom.ts'
import type { Page } from '../lib/router.ts'
import './lab-global.css'
import './lab-styling.css'

const accents = ['#b45309', '#7c3aed'] as const
type Accent = (typeof accents)[number]
const accentNames: Record<Accent, string> = { '#b45309': '橙', '#7c3aed': '紫' }

type CardProps = { id: number; label: string; onSelect: (id: number) => void }

/** 子の部品。要素と、選択の状態と色を当て直す関数を返す */
const labCard = ({ id, label, onSelect }: CardProps) => {
  const el = h(
    'button',
    { type: 'button', className: 'lab-card', attrs: { 'data-testid': 'card' }, on: { click: () => onSelect(id) } },
    h('h2', { className: 'lab-card__title', textContent: label, attrs: { 'data-testid': 'card-title' } }),
    h('small', { className: 'lab-card__meta', textContent: '子の .meta', attrs: { 'data-testid': 'card-meta' } }),
  )
  const update = (selected: boolean, accent: Accent) => {
    el.classList.toggle('lab-card--selected', selected)
    el.setAttribute('aria-pressed', String(selected))
    // 値で変わるものはインラインのスタイルで当てる
    el.style.borderColor = selected ? accent : ''
  }
  return { el, update }
}

/**
 * スタイリングの実験（docs/14-styling.md）。
 * CSS は import した時点でページ全体に効く（Vite が 1 つの CSS にまとめる）。スコープは名前の付け方（BEM）で自分で作る。
 */
export const labStylingPage: Page = ({ root }) => {
  let selected = 1
  let accent: Accent = accents[0]

  const accentButton = h('button', {
    type: 'button',
    attrs: { 'data-testid': 'accent' },
    on: {
      click: () => {
        accent = accent === accents[0] ? accents[1] : accents[0]
        render()
      },
    },
  })

  const cards = [1, 2, 3].map((id) =>
    labCard({
      id,
      label: `カード ${id}`,
      onSelect: (next) => {
        selected = next
        render()
      },
    }),
  )

  const render = () => {
    accentButton.textContent = `強調の色を切り替える（今: ${accentNames[accent]}）`
    for (const [i, card] of cards.entries()) card.update(i + 1 === selected, accent)
  }

  root.replaceChildren(
    h(
      'main',
      { className: 'lab-styling', attrs: { 'data-testid': 'lab-styling' } },
      h('h1', {
        className: 'lab-styling__title',
        textContent: 'スタイリングの実験（vanilla）',
        attrs: { 'data-testid': 'page-title' },
      }),
      h('p', {
        textContent:
          '親と子に同じ「title」「meta」を書く。素の CSS にはスコープがないので、BEM の名前（lab-styling__title・lab-card__title）で分ける。',
      }),
      h('p', {
        className: 'lab-styling__meta',
        textContent: '親の lab-styling__meta（子は lab-card__meta。名前で分けているので子のスタイルは届かない）',
        attrs: { 'data-testid': 'page-meta' },
      }),
      h('p', {
        className: 'lab-note lab-styling__note',
        textContent: 'グローバルの .lab-note とコンポーネントの .lab-styling__note を両方当てた段落',
        attrs: { 'data-testid': 'global-vs-component' },
      }),
      h('p', null, accentButton),
      h('div', { className: 'lab-styling__cards' }, ...cards.map((card) => card.el)),
    ),
  )
  render()
}
