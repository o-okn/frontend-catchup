type Child = Node | string | number | null | undefined | false

type Events = {
  [E in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[E]) => void
}

export type Props<K extends keyof HTMLElementTagNameMap> = Partial<
  Omit<HTMLElementTagNameMap[K], 'style' | 'dataset' | 'children'>
> & {
  /** setAttribute で付ける属性（`aria-*`・`data-*` など） */
  attrs?: Record<string, string>
  on?: Events
}

/**
 * `document.createElement` の薄い包み。文字列の子は `Text` ノードになるので、
 * API から来た文字列に `<script>` が入っていても HTML として解釈されない。
 */
export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<K> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag)
  if (props) {
    const { attrs, on, ...rest } = props
    Object.assign(el, rest)
    for (const [name, value] of Object.entries(attrs ?? {})) {
      el.setAttribute(name, value)
    }
    for (const [type, listener] of Object.entries(on ?? {})) {
      el.addEventListener(type, listener as EventListener)
    }
  }
  el.append(...toNodes(children))
  return el
}

const toNodes = (children: Child[]): (Node | string)[] =>
  children.flatMap((child) =>
    child === null || child === undefined || child === false
      ? []
      : typeof child === 'number'
        ? [String(child)]
        : [child],
  )
